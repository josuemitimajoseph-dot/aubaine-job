-- CV importés et adaptations par offre.
-- À exécuter après 20261115000000_initial_schema.sql.

alter table public.applications
  add column if not exists job_description text not null default '';

create table if not exists public.cv_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  source_text text not null default '',
  is_primary boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists cv_documents_user_created_idx
  on public.cv_documents (user_id, created_at desc);

create unique index if not exists cv_documents_one_primary_idx
  on public.cv_documents (user_id)
  where is_primary;

create table if not exists public.cv_adaptations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  application_id uuid not null references public.applications (id) on delete cascade,
  headline text not null default '',
  summary text not null default '',
  skills text not null default '',
  experience text not null default '',
  education text not null default '',
  cover_letter text not null default '',
  interview_questions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, application_id)
);

create index if not exists cv_adaptations_user_updated_idx
  on public.cv_adaptations (user_id, updated_at desc);

drop trigger if exists cv_documents_set_updated_at on public.cv_documents;
create trigger cv_documents_set_updated_at
before update on public.cv_documents
for each row execute function public.set_updated_at();

drop trigger if exists cv_adaptations_set_updated_at on public.cv_adaptations;
create trigger cv_adaptations_set_updated_at
before update on public.cv_adaptations
for each row execute function public.set_updated_at();

alter table public.cv_documents enable row level security;
alter table public.cv_adaptations enable row level security;

drop policy if exists "Users manage their own CV documents" on public.cv_documents;
create policy "Users manage their own CV documents"
on public.cv_documents for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their own CV adaptations" on public.cv_adaptations;
create policy "Users manage their own CV adaptations"
on public.cv_adaptations for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
