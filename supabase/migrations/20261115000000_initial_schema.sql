create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text not null default '',
  city text not null default '',
  country text not null default '',
  headline text not null default '',
  summary text not null default '',
  experience text not null default '',
  education text not null default '',
  skills text[] not null default '{}',
  languages text[] not null default '{}',
  achievements text not null default '',
  missing_facts text not null default '',
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.search_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  target_titles text[] not null default '{}',
  sectors text[] not null default '{}',
  locations text[] not null default '{}',
  work_modes text[] not null default '{}',
  contract_types text[] not null default '{}',
  minimum_salary numeric,
  salary_currency text not null default 'CDF',
  recency_days integer not null default 7 check (recency_days in (7, 30)),
  score_threshold integer not null default 70 check (score_threshold between 0 and 100),
  source_channels text[] not null default '{published}',
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  company text not null,
  role text not null,
  location text not null default '',
  source text not null default '',
  url text not null default '',
  published_at date,
  contract_type text not null default '',
  work_mode text not null default '',
  salary text not null default '',
  match_score integer check (match_score between 0 and 100),
  match_factors jsonb,
  disqualifier_reason text not null default '',
  status text not null default 'discovered' check (status in (
    'discovered',
    'analyzed',
    'prepared',
    'awaiting_approval',
    'submitted',
    'confirmation_unverified',
    'follow_up',
    'interview',
    'rejected',
    'offer_received',
    'closed'
  )),
  applied_at date,
  cv_version text not null default '',
  cover_letter text not null default '',
  recruiter_message text not null default '',
  recruiter_contact text not null default '',
  follow_up_at date,
  notes text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists applications_user_updated_idx
  on public.applications (user_id, updated_at desc);
create index if not exists applications_user_status_idx
  on public.applications (user_id, status);
create index if not exists applications_user_applied_idx
  on public.applications (user_id, applied_at desc);
create unique index if not exists applications_user_company_role_uniq
  on public.applications (user_id, lower(trim(company)), lower(trim(role)));
create unique index if not exists applications_user_url_uniq
  on public.applications (user_id, url)
  where url <> '';

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists search_preferences_set_updated_at on public.search_preferences;
create trigger search_preferences_set_updated_at
before update on public.search_preferences
for each row execute function public.set_updated_at();

drop trigger if exists applications_set_updated_at on public.applications;
create trigger applications_set_updated_at
before update on public.applications
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.search_preferences enable row level security;
alter table public.applications enable row level security;

drop policy if exists "Users manage their own profile" on public.profiles;
create policy "Users manage their own profile"
on public.profiles for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their own search preferences" on public.search_preferences;
create policy "Users manage their own search preferences"
on public.search_preferences for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their own applications" on public.applications;
create policy "Users manage their own applications"
on public.applications for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
