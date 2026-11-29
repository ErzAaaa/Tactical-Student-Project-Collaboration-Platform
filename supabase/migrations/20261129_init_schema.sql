-- Tactical Student Project Collaboration Platform
-- Initial Schema, RLS Policies, Auth Trigger, and Reliability RPC

create extension if not exists pgcrypto;

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role_title text,
  avatar_url text,
  bio text,
  skills text[] not null default '{}',
  github_username text,
  github_url text,
  github_verified boolean not null default false,
  reliability_score numeric not null default 100,
  reliability_tier text not null default 'Explorer'
    check (reliability_tier in ('Top Contributor', 'Reliable', 'Explorer', 'At Risk')),
  total_projects_joined integer not null default 0,
  completed_projects integer not null default 0,
  valid_withdrawals integer not null default 0,
  late_withdrawals integer not null default 0,
  ghosted_count integer not null default 0,
  peer_review_sum numeric not null default 0,
  peer_review_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. PROJECTS
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null,
  title text not null,
  description text not null,
  category text not null,
  required_skills text[] not null default '{}',
  target_members integer not null default 1 check (target_members >= 1),
  deadline timestamptz not null,
  status text not null default 'open'
    check (status in ('open', 'in_progress', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_creator_id_fkey
    foreign key (creator_id) references public.profiles(id) on delete cascade
);

-- 3. APPLICATIONS
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  applicant_id uuid not null,
  cover_letter text not null,
  github_repo_link text,
  status text not null default 'pending'
    check (status in ('pending', 'shortlisted', 'accepted', 'rejected', 'withdrawn')),
  rejection_reason text,
  withdraw_reason text,
  applied_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint applications_project_id_fkey
    foreign key (project_id) references public.projects(id) on delete cascade,
  constraint applications_applicant_id_fkey
    foreign key (applicant_id) references public.profiles(id) on delete cascade,
  constraint applications_project_applicant_unique
    unique (project_id, applicant_id)
);

-- Indexes for common queries
create index if not exists idx_projects_creator_id on public.projects(creator_id);
create index if not exists idx_projects_status on public.projects(status);
create index if not exists idx_applications_project_id on public.applications(project_id);
create index if not exists idx_applications_applicant_id on public.applications(applicant_id);

-- 4. UPDATED_AT TRIGGER
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

drop trigger if exists trg_applications_updated_at on public.applications;
create trigger trg_applications_updated_at
  before update on public.applications
  for each row execute function public.set_updated_at();

-- 5. AUTO-CREATE PROFILE ON AUTH SIGNUP (GitHub OAuth)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  gh_username text;
  gh_url text;
  is_gh boolean;
begin
  gh_username := coalesce(
    new.raw_user_meta_data ->> 'user_name',
    new.raw_user_meta_data ->> 'preferred_username'
  );
  is_gh := coalesce((new.raw_app_meta_data ->> 'provider') = 'github', false)
           or gh_username is not null;
  gh_url := case
    when gh_username is not null then 'https://github.com/' || gh_username
    else null
  end;

  insert into public.profiles (
    id,
    full_name,
    avatar_url,
    github_username,
    github_url,
    github_verified
  )
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', gh_username),
    new.raw_user_meta_data ->> 'avatar_url',
    gh_username,
    gh_url,
    is_gh
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 6. RELIABILITY SCORE RPC
create or replace function public.recalculate_reliability(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_withdrawn integer;
  v_completed integer;
  v_late integer;
  v_ghosted integer;
  v_score numeric;
  v_tier text;
begin
  select count(*) into v_withdrawn
  from public.applications
  where applicant_id = target_user_id and status = 'withdrawn';

  select completed_projects, late_withdrawals, ghosted_count
  into v_completed, v_late, v_ghosted
  from public.profiles
  where id = target_user_id;

  v_score := greatest(
    0,
    least(
      100,
      100 + (coalesce(v_completed, 0) * 2) - (v_withdrawn * 2) - (coalesce(v_late, 0) * 10) - (coalesce(v_ghosted, 0) * 20)
    )
  );

  v_tier := case
    when v_score >= 90 and coalesce(v_completed, 0) >= 3 then 'Top Contributor'
    when v_score >= 75 then 'Reliable'
    when v_score >= 50 then 'Explorer'
    else 'At Risk'
  end;

  update public.profiles
  set
    valid_withdrawals = v_withdrawn,
    reliability_score = v_score,
    reliability_tier = v_tier
  where id = target_user_id;
end;
$$;

-- 7. ROW LEVEL SECURITY (RLS)
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.applications enable row level security;

-- Profiles policies
drop policy if exists "Profiles are viewable by everyone" on public.profiles;
create policy "Profiles are viewable by everyone"
  on public.profiles for select
  using (true);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- Projects policies
drop policy if exists "Projects are viewable by everyone" on public.projects;
create policy "Projects are viewable by everyone"
  on public.projects for select
  using (true);

drop policy if exists "Authenticated users can create projects" on public.projects;
create policy "Authenticated users can create projects"
  on public.projects for insert
  with check (auth.uid() = creator_id);

drop policy if exists "Creators can update own projects" on public.projects;
create policy "Creators can update own projects"
  on public.projects for update
  using (auth.uid() = creator_id);

drop policy if exists "Creators can delete own projects" on public.projects;
create policy "Creators can delete own projects"
  on public.projects for delete
  using (auth.uid() = creator_id);

-- Applications policies
drop policy if exists "Applicants and project creators can view applications" on public.applications;
create policy "Applicants and project creators can view applications"
  on public.applications for select
  using (
    auth.uid() = applicant_id
    or exists (
      select 1 from public.projects p
      where p.id = applications.project_id and p.creator_id = auth.uid()
    )
  );

drop policy if exists "Authenticated users can apply to open projects" on public.applications;
create policy "Authenticated users can apply to open projects"
  on public.applications for insert
  with check (auth.uid() = applicant_id);

drop policy if exists "Applicants can withdraw own applications" on public.applications;
create policy "Applicants can withdraw own applications"
  on public.applications for update
  using (auth.uid() = applicant_id);

drop policy if exists "Project creators can update application status" on public.applications;
create policy "Project creators can update application status"
  on public.applications for update
  using (
    exists (
      select 1 from public.projects p
      where p.id = applications.project_id and p.creator_id = auth.uid()
    )
  );
