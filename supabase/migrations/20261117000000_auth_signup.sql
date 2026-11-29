-- AUBAINE JOB — inscription et authentification
-- À exécuter APRÈS 20261115000000_initial_schema.sql.
--
-- Objectif : dès qu'un compte est créé dans Supabase Auth, préparer son espace
-- (profil + critères de recherche par défaut) sans exposer de clé secrète au frontend.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, '')
  )
  on conflict (user_id) do nothing;

  insert into public.search_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Prépare aussi l'espace des comptes créés avant l'installation du trigger.
insert into public.profiles (user_id, email)
select id, coalesce(email, '')
from auth.users
on conflict (user_id) do nothing;

insert into public.search_preferences (user_id)
select id
from auth.users
on conflict (user_id) do nothing;

-- Le trigger s'exécute avec les droits de son propriétaire (postgres) et peut
-- donc insérer malgré RLS. Aucun accès supplémentaire n'est accordé au client.
revoke all on function public.handle_new_user() from public, anon, authenticated;
