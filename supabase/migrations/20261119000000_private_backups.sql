-- Sauvegardes chiffrées : accès limité au propriétaire, aucun lien public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'aubaine-job-backups',
  'aubaine-job-backups',
  false,
  12582912,
  array['application/json']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Aubaine backups insert own files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'aubaine-job-backups'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "Aubaine backups read own files"
on storage.objects for select to authenticated
using (
  bucket_id = 'aubaine-job-backups'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "Aubaine backups delete own files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'aubaine-job-backups'
  and (storage.foldername(name))[1] = (select auth.uid()::text)
);
