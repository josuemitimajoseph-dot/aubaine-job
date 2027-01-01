-- AUBAINE JOB — durées de validité des codes d'accès (7 / 14 / 30 / 90 / 180 / 365 jours)
-- et propriétaire unique (josuemitimajoseph@gmail.com).
--
-- À exécuter une fois dans le Supabase SQL Editor du projet rqfmlnxkrnbldcktoeph
-- si la migration 20261231000000_access_requests.sql a déjà été exécutée.
-- Sans danger : remplace la fonction existante à 4 paramètres par la version à 5 paramètres.
--
-- Garanties :
--   * seul le propriétaire (public.is_app_owner()) ou la clé service_role (console locale du
--     concepteur, jamais exposée dans l'application) peut générer un code ;
--   * p_validity_days est borné entre 1 et 365 jours (7 par défaut) ;
--   * le code reste à 8 caractères, à usage unique, vérifié par empreinte SHA-256.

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

revoke all on function public.is_app_owner() from public;
grant execute on function public.is_app_owner() to authenticated, anon, service_role;

-- Remplace l'ancienne signature (4 arguments) par la nouvelle (5 arguments).
drop function if exists public.issue_access_code(uuid, text, text, text);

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
