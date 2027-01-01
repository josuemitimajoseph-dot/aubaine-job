-- AUBAINE JOB — accès privé sur autorisation du propriétaire (décision du 31/12/2026)
-- À exécuter APRÈS les migrations 20261115, 20261117, 20261119, 20261120.
--
-- Effets :
--   1. Crée la table public.access_requests (demandes d'accès : pending / approved / refused)
--      avec les colonnes de code d'accès (code haché SHA-256, expiration, tentatives).
--   2. Seuls le propriétaire et les comptes approuvés peuvent lire/écrire les données
--      (profiles, search_preferences, applications, cv_documents, cv_adaptations,
--      sauvegardes privées). Les autres utilisateurs connectés sont bloqués par RLS,
--      même s'ils contournent l'interface.
--   3. Chaque demande reçoit automatiquement un code d'accès à usage unique (8 caractères,
--      7 jours) ; l'utilisateur l'active via redeem_access_code, et le propriétaire peut
--      aussi générer un code pour une adresse e-mail directe.
--   4. Le code en clair est conservé dans le coffre access_code_vault, lisible uniquement
--      par le propriétaire (RLS stricte) ; la vérification utilise l'empreinte SHA-256.
--   5. Déconnecte toutes les sessions existantes (jetons de rafraîchissement et sessions).
--
-- Ce fichier est autonome. Le fichier 20261231010000_access_codes.sql contient le même
-- ajout de colonnes/fonction pour les bases où la première version de ce script a déjà
-- été exécutée : il peut être exécuté sans risque (opérations idempotentes).
--
-- Seul administrateur (accès permanent, seul à pouvoir approuver/refuser) :
--   josuemitimajoseph@gmail.com
-- Pour changer d'administrateur : modifier public.is_app_owner() ci-dessous.

create table if not exists public.access_requests (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  full_name text not null default '',
  phone text not null default '',
  reason text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'refused')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  decided_at timestamptz,
  decided_by text
);

alter table public.access_requests
  add column if not exists phone text not null default '',
  add column if not exists access_code_hash text,
  add column if not exists access_code_expires_at timestamptz,
  add column if not exists code_attempts integer not null default 0,
  add column if not exists code_used_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'access_requests_email_key'
  ) then
    alter table public.access_requests add constraint access_requests_email_key unique (email);
  end if;
end $$;

create index if not exists access_requests_status_created_idx
  on public.access_requests (status, created_at desc);

drop trigger if exists access_requests_set_updated_at on public.access_requests;
create trigger access_requests_set_updated_at
before update on public.access_requests
for each row execute function public.set_updated_at();

/* ---------------- Fonctions d'autorisation ---------------- */

create or replace function public.is_app_owner()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'josuemitimajoseph@gmail.com'
      or coalesce(auth.role(), '') = 'service_role';
$$;

create or replace function public.has_app_access()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select public.is_app_owner()
    or exists (
      select 1
      from public.access_requests ar
      where ar.email = lower(coalesce(auth.jwt() ->> 'email', ''))
        and ar.status = 'approved'
    );
$$;

revoke all on function public.is_app_owner() from public;
revoke all on function public.has_app_access() from public;
grant execute on function public.is_app_owner() to authenticated, anon, service_role;
grant execute on function public.has_app_access() to authenticated;

/* ---------------- RLS de access_requests ---------------- */

alter table public.access_requests enable row level security;

drop policy if exists "access_requests select own or owner" on public.access_requests;
create policy "access_requests select own or owner"
on public.access_requests for select to authenticated
using (
  email = lower(coalesce(auth.jwt() ->> 'email', ''))
  or public.is_app_owner()
);

drop policy if exists "access_requests insert own pending" on public.access_requests;
create policy "access_requests insert own pending"
on public.access_requests for insert to authenticated
with check (
  email = lower(coalesce(auth.jwt() ->> 'email', ''))
  and status = 'pending'
  and decided_at is null
  and decided_by is null
  and access_code_hash is null
  and access_code_expires_at is null
  and code_attempts = 0
  and code_used_at is null
);

-- Un utilisateur peut soumettre ou remettre en attente sa propre demande tant qu'elle
-- n'est pas approuvée et qu'aucun code n'a été émis ; il ne peut jamais s'approuver
-- lui-même ni fabriquer un code (colonnes de code réservées au propriétaire).
drop policy if exists "access_requests update own pending" on public.access_requests;
create policy "access_requests update own pending"
on public.access_requests for update to authenticated
using (
  email = lower(coalesce(auth.jwt() ->> 'email', ''))
  and status <> 'approved'
  and access_code_hash is null
)
with check (
  email = lower(coalesce(auth.jwt() ->> 'email', ''))
  and status = 'pending'
  and decided_at is null
  and decided_by is null
  and access_code_hash is null
  and access_code_expires_at is null
  and code_attempts = 0
  and code_used_at is null
);

drop policy if exists "access_requests owner all" on public.access_requests;
create policy "access_requests owner all"
on public.access_requests for all to authenticated
using (public.is_app_owner())
with check (public.is_app_owner());

/* ---------------- Verrouillage des données de l'application ---------------- */

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles',
    'search_preferences',
    'applications',
    'cv_documents',
    'cv_adaptations'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "Access approved only" on public.%I', t);
      execute format(
        'create policy "Access approved only" on public.%I as restrictive for all to authenticated using (public.has_app_access()) with check (public.has_app_access())',
        t
      );
    end if;
  end loop;
end $$;

-- Sauvegardes privées (bucket aubaine-job-backups) : seuls les comptes approuvés y accèdent.
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists "AUBAINE JOB backups approved only" on storage.objects';
    execute 'create policy "AUBAINE JOB backups approved only" on storage.objects as restrictive for all to authenticated
      using (bucket_id <> ''aubaine-job-backups'' or public.has_app_access())
      with check (bucket_id <> ''aubaine-job-backups'' or public.has_app_access())';
  end if;
end $$;

/* ---------------- Coffre des codes (lisible uniquement par le propriétaire) ---------------- */

create table if not exists public.access_code_vault (
  request_id uuid primary key references public.access_requests(id) on delete cascade,
  email text not null,
  code text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.access_code_vault enable row level security;
revoke all on table public.access_code_vault from anon, authenticated;
grant select, insert, update, delete on table public.access_code_vault to authenticated;

drop policy if exists "access_code_vault owner only" on public.access_code_vault;
create policy "access_code_vault owner only"
on public.access_code_vault for all to authenticated
using (public.is_app_owner())
with check (public.is_app_owner());

/* ---------------- Activation par code d'accès ---------------- */

-- Active l'accès d'un utilisateur qui présente le code émis par le propriétaire.
-- Le code est comparé à son empreinte SHA-256 (jamais stocké en clair).
create or replace function public.redeem_access_code(p_email text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  req public.access_requests%rowtype;
  cleaned text;
  hashed text;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'message', 'Connectez-vous d''abord.');
  end if;

  cleaned := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));

  select * into req
    from public.access_requests
   where email = lower(trim(coalesce(p_email, '')))
     and email = lower(coalesce(auth.jwt() ->> 'email', ''))
   for update;

  if req.id is null then
    return jsonb_build_object('ok', false, 'message', 'Aucune demande d''accès n''a été trouvée pour ce compte.');
  end if;

  if req.status = 'approved' then
    return jsonb_build_object('ok', true, 'message', 'Votre accès est déjà actif.');
  end if;

  if req.status = 'refused' then
    return jsonb_build_object('ok', false, 'message', 'Votre demande a été refusée. Contactez le propriétaire.');
  end if;

  if req.access_code_hash is null then
    return jsonb_build_object('ok', false, 'message', 'Aucun code d''accès n''a encore été émis. Demandez-le au propriétaire.');
  end if;

  if req.access_code_expires_at is not null and req.access_code_expires_at < now() then
    return jsonb_build_object('ok', false, 'message', 'Ce code a expiré. Demandez un nouveau code au propriétaire.');
  end if;

  if req.code_attempts >= 10 then
    return jsonb_build_object('ok', false, 'message', 'Trop de tentatives. Demandez un nouveau code au propriétaire.');
  end if;

  if cleaned = '' then
    return jsonb_build_object('ok', false, 'message', 'Saisissez votre code d''accès.');
  end if;

  hashed := encode(digest(cleaned, 'sha256'), 'hex');

  if req.access_code_hash <> hashed then
    update public.access_requests
       set code_attempts = code_attempts + 1
     where id = req.id;
    return jsonb_build_object('ok', false, 'message', 'Code d''accès incorrect.');
  end if;

  update public.access_requests
     set status = 'approved',
         decided_at = timezone('utc', now()),
         decided_by = 'code:' || coalesce(auth.jwt() ->> 'email', ''),
         code_used_at = timezone('utc', now()),
         access_code_hash = null
   where id = req.id;

  delete from public.access_code_vault where request_id = req.id;

  return jsonb_build_object('ok', true, 'message', 'Code validé : votre accès est activé.');
end;
$$;

revoke all on function public.redeem_access_code(text, text) from public;
grant execute on function public.redeem_access_code(text, text) to authenticated;

/* ---------------- Génération automatique (propriétaire uniquement) ---------------- */

-- Le propriétaire génère un code aléatoire côté serveur pour une demande existante
-- (p_request_id) ou pour une adresse e-mail (p_email, la demande est créée au besoin).
create or replace function public.issue_access_code(
  p_request_id uuid default null,
  p_email text default null,
  p_full_name text default '',
  p_phone text default '',
  p_validity_days integer default 7
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  generated text := '';
  hashed text;
  v_days integer := greatest(1, least(365, coalesce(p_validity_days, 7)));
  expires timestamptz := now() + make_interval(days => greatest(1, least(365, coalesce(p_validity_days, 7))));
  target public.access_requests%rowtype;
  normalized_email text;
  i integer;
begin
  if auth.uid() is null and coalesce(auth.role(), '') <> 'service_role' then
    return jsonb_build_object('ok', false, 'message', 'Authentification requise.');
  end if;

  if not public.is_app_owner() then
    return jsonb_build_object('ok', false, 'message', 'Action réservée au propriétaire de l''application.');
  end if;

  if p_request_id is not null then
    select * into target
      from public.access_requests
     where id = p_request_id
     for update;
    if target.id is null then
      return jsonb_build_object('ok', false, 'message', 'Demande d''accès introuvable.');
    end if;
    if target.status = 'approved' then
      return jsonb_build_object('ok', false, 'message', 'Ce compte est déjà approuvé. Révoquez-le d''abord pour générer un nouveau code.');
    end if;
  else
    normalized_email := lower(trim(coalesce(p_email, '')));
    if normalized_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then
      return jsonb_build_object('ok', false, 'message', 'Adresse e-mail invalide.');
    end if;

    select * into target
      from public.access_requests
     where email = normalized_email
     for update;

    if target.id is null then
      insert into public.access_requests (email, full_name, phone, reason, status)
      values (
        normalized_email,
        trim(coalesce(p_full_name, '')),
        trim(coalesce(p_phone, '')),
        'Demande créée par le propriétaire',
        'pending'
      )
      returning * into target;
    else
      if target.status = 'approved' then
        return jsonb_build_object('ok', false, 'message', 'Ce compte est déjà approuvé. Révoquez-le d''abord pour générer un nouveau code.');
      end if;
      update public.access_requests
         set full_name = case when trim(coalesce(p_full_name, '')) <> '' then trim(p_full_name) else full_name end,
             phone = case when trim(coalesce(p_phone, '')) <> '' then trim(p_phone) else phone end
       where id = target.id
       returning * into target;
    end if;
  end if;

  bytes := gen_random_bytes(8);
  for i in 0..7 loop
    generated := generated || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;

  hashed := encode(digest(generated, 'sha256'), 'hex');

  update public.access_requests
     set status = 'pending',
         access_code_hash = hashed,
         access_code_expires_at = expires,
         code_attempts = 0,
         code_used_at = null,
         decided_at = null,
         decided_by = null
   where id = target.id
   returning * into target;

  insert into public.access_code_vault (request_id, email, code, expires_at)
  values (target.id, target.email, generated, expires)
  on conflict (request_id) do update
    set email = excluded.email,
        code = excluded.code,
        expires_at = excluded.expires_at,
        created_at = timezone('utc', now());

  return jsonb_build_object(
    'ok', true,
    'id', target.id,
    'email', target.email,
    'code', generated,
    'expires_at', to_char(expires at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'validity_days', v_days,
    'message', 'Code d''accès généré automatiquement.'
  );
end;
$$;

revoke all on function public.issue_access_code(uuid, text, text, text, integer) from public;
grant execute on function public.issue_access_code(uuid, text, text, text, integer) to authenticated, service_role;

/* ---------------- Déconnexion de tous les utilisateurs ---------------- */

do $$
begin
  begin
    delete from auth.refresh_tokens;
  exception when others then
    raise notice 'Jetons de rafraîchissement non révoqués automatiquement : %', sqlerrm;
  end;
  begin
    delete from auth.sessions;
  exception when others then
    raise notice 'Sessions non révoquées automatiquement : %', sqlerrm;
  end;
end $$;

/* ---------------- Code automatique à chaque demande ---------------- */

-- Dès qu'une demande est créée (ou remise en attente) sans code, un code aléatoire est
-- généré côté serveur, son empreinte est enregistrée sur la demande et le code en clair
-- est placé dans le coffre accessible uniquement au propriétaire.
create or replace function public.access_requests_auto_code()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  generated text := '';
  hashed text;
  expires timestamptz := now() + interval '7 days';
  i integer;
begin
  if NEW.status = 'pending' and NEW.access_code_hash is null then
    bytes := gen_random_bytes(8);
    for i in 0..7 loop
      generated := generated || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    hashed := encode(digest(generated, 'sha256'), 'hex');

    update public.access_requests
       set access_code_hash = hashed,
           access_code_expires_at = expires,
           code_attempts = 0,
           code_used_at = null,
           decided_at = null,
           decided_by = null
     where id = NEW.id;

    insert into public.access_code_vault (request_id, email, code, expires_at)
    values (NEW.id, NEW.email, generated, expires)
    on conflict (request_id) do update
      set email = excluded.email,
          code = excluded.code,
          expires_at = excluded.expires_at,
          created_at = timezone('utc', now());
  elsif NEW.status <> 'pending' then
    delete from public.access_code_vault where request_id = NEW.id;
  end if;

  return NEW;
end;
$$;

drop trigger if exists access_requests_auto_code_insert on public.access_requests;
create trigger access_requests_auto_code_insert
after insert on public.access_requests
for each row execute function public.access_requests_auto_code();

drop trigger if exists access_requests_auto_code_update on public.access_requests;
create trigger access_requests_auto_code_update
after update of status, access_code_hash on public.access_requests
for each row execute function public.access_requests_auto_code();

-- Backfill : les demandes déjà en attente sans code reçoivent immédiatement leur code.
do $$
declare
  pending_request record;
begin
  for pending_request in
    select id from public.access_requests
     where status = 'pending' and access_code_hash is null
  loop
    update public.access_requests
       set access_code_hash = null
     where id = pending_request.id;
  end loop;
end $$;
