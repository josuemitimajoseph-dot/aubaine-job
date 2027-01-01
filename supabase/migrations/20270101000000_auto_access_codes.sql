-- AUBAINE JOB — génération automatique des codes d'accès (décision du 01/01/2027)
-- À exécuter dans Supabase SQL Editor si la migration 20261231000000_access_requests.sql
-- a déjà été exécutée avant le 01/01/2027. Sinon, exécuter directement le fichier complet
-- 20261231000000_access_requests.sql (mis à jour, il contient tout).
--
-- Garanties :
--   * seul le propriétaire (public.is_app_owner()) peut générer, renouveler, approuver,
--     refuser ou révoquer un accès ; un utilisateur ne peut jamais s'auto-approuver ;
--   * le code est généré aléatoirement côté serveur (pgcrypto, 8 caractères sans ambiguïté),
--     valable 7 jours, à usage unique ; la vérification utilise son empreinte SHA-256 ;
--   * le code en clair est conservé dans access_code_vault, lisible uniquement par le
--     propriétaire (RLS stricte), pour qu'il puisse le transmettre sur WhatsApp ou e-mail ;
--   * chaque demande (insertion ou remise en attente) reçoit automatiquement son code ;
--     le propriétaire peut aussi générer un code pour une adresse e-mail directe ;
--   * l'utilisateur active son accès avec redeem_access_code.

alter table public.access_requests
  add column if not exists phone text not null default '',
  add column if not exists access_code_hash text,
  add column if not exists access_code_expires_at timestamptz,
  add column if not exists code_attempts integer not null default 0,
  add column if not exists code_used_at timestamptz;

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

/* ---------------- Activation par code (côté utilisateur) ---------------- */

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

create or replace function public.issue_access_code(
  p_request_id uuid default null,
  p_email text default null,
  p_full_name text default '',
  p_phone text default ''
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
  expires timestamptz := now() + interval '7 days';
  target public.access_requests%rowtype;
  normalized_email text;
  i integer;
begin
  if auth.uid() is null then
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
    'message', 'Code d''accès généré automatiquement.'
  );
end;
$$;

revoke all on function public.issue_access_code(uuid, text, text, text) from public;
grant execute on function public.issue_access_code(uuid, text, text, text) to authenticated;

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
