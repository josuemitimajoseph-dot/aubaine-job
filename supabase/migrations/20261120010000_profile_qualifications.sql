-- Qualifications complémentaires du profil maître, protégées par la RLS de public.profiles.
alter table public.profiles
  add column if not exists certifications text not null default '',
  add column if not exists other_qualifications text not null default '';
