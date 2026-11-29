-- ShowUp production core: additive migration
-- Run only on staging first. This migration is not applied automatically.

create extension if not exists pgcrypto;

alter table public.profiles
  add column if not exists institution text,
  add column if not exists faculty text,
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists privacy_consent_at timestamptz;

create table if not exists public.pow_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('github', 'behance', 'figma', 'drive', 'other')),
  title text not null,
  url text not null,
  level text not null check (level in ('verified', 'self_declared', 'platform_earned')),
  summary text not null default '',
  skills text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pow_items_summary_limit check (char_length(summary) <= 200),
  constraint pow_items_url_limit check (char_length(url) <= 2048)
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  skills text[] not null default '{}',
  slots integer not null check (slots between 1 and 5),
  filled integer not null default 0 check (filled >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint roles_filled_within_slots check (filled <= slots),
  constraint roles_name_limit check (char_length(name) <= 80)
);

insert into public.roles (id, project_id, name, skills, slots, filled)
select
  gen_random_uuid(),
  p.id,
  coalesce(nullif(trim(p.category), ''), 'Contributor'),
  coalesce(p.required_skills, '{}'::text[]),
  greatest(1, least(5, coalesce(p.target_members, 1))),
  (select count(*)::integer
   from public.applications a
   where a.project_id = p.id and a.status = 'accepted')
from public.projects p
where not exists (
  select 1 from public.roles r where r.project_id = p.id
);

alter table public.applications
  add column if not exists role_id uuid,
  add column if not exists pitch text,
  add column if not exists pow_snapshot jsonb not null default '[]'::jsonb,
  add column if not exists decline_template text,
  add column if not exists decline_note text,
  add column if not exists decision_due_at timestamptz,
  add column if not exists decided_at timestamptz,
  add column if not exists created_at timestamptz;

update public.applications a
set
  role_id = r.id,
  pitch = coalesce(nullif(trim(a.cover_letter), ''), ''),
  created_at = coalesce(a.created_at, a.applied_at),
  decision_due_at = coalesce(a.decision_due_at, a.applied_at + interval '7 days'),
  decided_at = case
    when a.status in ('accepted', 'rejected', 'withdrawn') then coalesce(a.decided_at, a.updated_at)
    else null
  end
from public.roles r
where r.project_id = a.project_id
  and a.role_id is null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'applications_role_id_fkey'
      and conrelid = 'public.applications'::regclass
  ) then
    alter table public.applications
      add constraint applications_role_id_fkey
      foreign key (role_id) references public.roles(id) on delete restrict;
  end;
end $$;

alter table public.applications
  alter column pitch set not null,
  alter column created_at set not null,
  alter column decision_due_at set not null;

alter table public.applications
  drop constraint if exists applications_status_check;
alter table public.applications
  add constraint applications_status_check
  check (status in (
    'pending',
    'shortlisted',
    'accepted',
    'declined',
    'rejected',
    'expired',
    'withdrawn'
  ));

alter table public.applications
  drop constraint if exists applications_project_applicant_unique;
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'applications_role_applicant_unique'
      and conrelid = 'public.applications'::regclass
  ) then
    alter table public.applications
      add constraint applications_role_applicant_unique
      unique (role_id, applicant_id);
  end if;
end $$;

alter table public.applications
  add constraint applications_pitch_limit check (char_length(pitch) <= 300),
  add constraint applications_decline_note_limit
    check (decline_note is null or char_length(decline_note) <= 200);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in (
    'new_application',
    'decision',
    'decision_due_reminder',
    'expired'
  )),
  application_id uuid references public.applications(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_pow_items_owner on public.pow_items(owner_id);
create index if not exists idx_roles_project on public.roles(project_id);
create index if not exists idx_applications_role on public.applications(role_id);
create index if not exists idx_applications_applicant on public.applications(applicant_id);
create index if not exists idx_notifications_user on public.notifications(user_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_pow_items_updated_at on public.pow_items;
create trigger trg_pow_items_updated_at
  before update on public.pow_items
  for each row execute function public.set_updated_at();

drop trigger if exists trg_roles_updated_at on public.roles;
create trigger trg_roles_updated_at
  before update on public.roles
  for each row execute function public.set_updated_at();

-- Default deny: enable RLS on every core table.
alter table public.profiles enable row level security;
alter table public.pow_items enable row level security;
alter table public.projects enable row level security;
alter table public.roles enable row level security;
alter table public.applications enable row level security;
alter table public.notifications enable row level security;

-- Existing broad policies are replaced.
drop policy if exists "Profiles are viewable by everyone" on public.profiles;
drop policy if exists "Profiles are viewable by signed-in users" on public.profiles;
create policy "Profiles are viewable by owner"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Projects are viewable by everyone" on public.projects;
create policy "Signed-in users read projects"
  on public.projects for select
  to authenticated
  using (auth.uid() is not null);

drop policy if exists "Authenticated users can create projects" on public.projects;
create policy "Creators insert projects"
  on public.projects for insert
  to authenticated
  with check (auth.uid() = creator_id);

drop policy if exists "Creators can update own projects" on public.projects;
create policy "Creators update projects"
  on public.projects for update
  to authenticated
  using (auth.uid() = creator_id)
  with check (auth.uid() = creator_id);

drop policy if exists "Creators can delete own projects" on public.projects;
create policy "Creators delete projects"
  on public.projects for delete
  to authenticated
  using (auth.uid() = creator_id);

create policy "Signed-in users read roles"
  on public.roles for select
  to authenticated
  using (auth.uid() is not null);

create policy "Creators insert roles"
  on public.roles for insert
  to authenticated
  with check (exists (
    select 1 from public.projects p
    where p.id = roles.project_id and p.creator_id = auth.uid()
  ));

create policy "Creators update roles"
  on public.roles for update
  to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = roles.project_id and p.creator_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.projects p
    where p.id = roles.project_id and p.creator_id = auth.uid()
  ));

create policy "Creators delete roles"
  on public.roles for delete
  to authenticated
  using (exists (
    select 1 from public.projects p
    where p.id = roles.project_id and p.creator_id = auth.uid()
  ));

-- PoW is private to its owner. Application snapshots protect creator access.
create policy "Owners read PoW"
  on public.pow_items for select
  to authenticated
  using (auth.uid() = owner_id);

create policy "Owners insert PoW"
  on public.pow_items for insert
  to authenticated
  with check (auth.uid() = owner_id);

create policy "Owners update PoW"
  on public.pow_items for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

create policy "Owners delete PoW"
  on public.pow_items for delete
  to authenticated
  using (auth.uid() = owner_id);

-- Applications have read-only RLS. Writes are only through security-definer functions.
drop policy if exists "Applicants and project creators can view applications" on public.applications;
drop policy if exists "Authenticated users can apply to open projects" on public.applications;
drop policy if exists "Applicants can withdraw own applications" on public.applications;
drop policy if exists "Project creators can update application status" on public.applications;

create policy "Applicant or creator reads application"
  on public.applications for select
  to authenticated
  using (
    auth.uid() = applicant_id
    or exists (
      select 1
      from public.roles r
      join public.projects p on p.id = r.project_id
      where r.id = applications.role_id
        and p.creator_id = auth.uid()
    )
  );

create policy "Notifications are private"
  on public.notifications for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users mark own notifications read"
  on public.notifications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- A public, safe profile projection for signed-in users.
drop view if exists public.profiles_public;
create view public.profiles_public
with (security_invoker = false) as
select id, full_name as name, institution, faculty, github_username
from public.profiles;

grant select on public.profiles_public to authenticated;
revoke all on public.profiles_public from anon;

revoke insert, update, delete on public.applications from anon, authenticated;
revoke insert, update, delete on public.notifications from anon, authenticated;

create or replace function public.create_application(role_id uuid, pitch text)
returns public.applications
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role public.roles%rowtype;
  v_project public.projects%rowtype;
  v_application public.applications%rowtype;
  v_pitch text := btrim(coalesce(pitch, ''));
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if char_length(v_pitch) = 0 or char_length(v_pitch) > 300 then
    raise exception 'Invalid pitch';
  end if;

  select * into v_role
  from public.roles
  where id = create_application.role_id
  for update;
  if not found then
    raise exception 'Role not found';
  end if;

  select * into v_project
  from public.projects
  where id = v_role.project_id
  for update;

  if v_project.creator_id = auth.uid() then
    raise exception 'Cannot apply to own project';
  end if;
  if v_project.status <> 'open' or v_role.filled >= v_role.slots then
    raise exception 'Role is not open';
  end if;
  if v_project.deadline <= now() then
    raise exception 'Application deadline passed';
  end if;
  if (select count(*) from public.projects
      where creator_id = auth.uid() and status = 'open') >= 5 then
    raise exception 'Open project limit reached';
  end if;
  if exists (
    select 1 from public.applications
    where applicant_id = auth.uid()
      and created_at >= now() - interval '1 day'
  ) and (
    select count(*) from public.applications
    where applicant_id = auth.uid()
      and created_at >= now() - interval '1 day'
  ) >= 20 then
    raise exception 'Daily application limit reached';
  end if;

  insert into public.applications (
    role_id, project_id, applicant_id, pitch, cover_letter,
    pow_snapshot, status, created_at, applied_at, decision_due_at
  )
  values (
    v_role.id, v_project.id, auth.uid(), v_pitch, v_pitch,
    coalesce((
      select jsonb_agg(to_jsonb(p) - 'owner_id')
      from public.pow_items p
      where p.owner_id = auth.uid()
    ), '[]'::jsonb),
    'pending',
    now(),
    now(),
    now() + interval '7 days'
  )
  returning * into v_application;

  insert into public.notifications (
    user_id, kind, application_id, project_id, title, body
  )
  values (
    v_project.creator_id,
    'new_application',
    v_application.id,
    v_project.id,
    'New application',
    'A student applied to one of your project roles.'
  );

  return v_application;
exception
  when unique_violation then
    raise exception 'Duplicate application';
end;
$$;

create or replace function public.decide_application(
  application_id uuid,
  action text,
  template text default null,
  note text default null
)
returns public.applications
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_application public.applications%rowtype;
  v_project public.projects%rowtype;
  v_role public.roles%rowtype;
  v_template text := nullif(btrim(template), '');
  v_note text := nullif(btrim(note), '');
  v_title text;
  v_body text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if v_note is not null and char_length(v_note) > 200 then
    raise exception 'Invalid decline note';
  end if;
  if action not in ('shortlist', 'accept', 'decline') then
    raise exception 'Invalid action';
  end if;

  select * into v_application
  from public.applications
  where id = decide_application.application_id
  for update;
  if not found then raise exception 'Application not found'; end if;
  if v_application.status in ('accepted', 'declined', 'rejected', 'expired', 'withdrawn') then
    raise exception 'Final application state is immutable';
  end if;

  select r.* into v_role
  from public.roles r
  where r.id = v_application.role_id
  for update;

  select p.* into v_project
  from public.projects p
  where p.id = v_role.project_id
  for update;
  if v_project.creator_id <> auth.uid() then
    raise exception 'Only the project creator can decide';
  end if;

  if action = 'shortlist' then
    if v_application.status <> 'pending' then
      raise exception 'Invalid state transition';
    end if;
    update public.applications
      set status = 'shortlisted', updated_at = now()
      where id = v_application.id
      returning * into v_application;
  elsif action = 'decline' then
    if v_application.status not in ('pending', 'shortlisted') then
      raise exception 'Invalid state transition';
    end if;
    if v_template is null then raise exception 'Decline template required'; end if;
    if v_template not in (
      'The role has been filled',
      'Skills are not a close match for this role',
      'The schedule or commitment does not fit'
    ) then raise exception 'Invalid decline template'; end if;

    update public.applications
      set status = 'declined',
          decline_template = v_template,
          decline_note = v_note,
          rejection_reason = v_template,
          decided_at = now(),
          updated_at = now()
      where id = v_application.id
      returning * into v_application;
  else
    if v_application.status not in ('pending', 'shortlisted') then
      raise exception 'Invalid state transition';
    end if;
    if v_role.filled >= v_role.slots then
      raise exception 'Role is already filled';
    end if;

    update public.applications
      set status = 'accepted', decided_at = now(), updated_at = now()
      where id = v_application.id
      returning * into v_application;

    update public.roles
      set filled = filled + 1
      where id = v_role.id
      returning * into v_role;

    if v_role.filled >= v_role.slots then
      update public.applications
        set status = 'declined',
            decline_template = 'The role has been filled',
            decided_at = now(),
            updated_at = now()
        where role_id = v_role.id
          and status in ('pending', 'shortlisted')
          and id <> v_application.id;
    end;

    if not exists (
      select 1 from public.roles
      where project_id = v_project.id and filled < slots
    ) then
      update public.projects
        set status = 'in_progress', updated_at = now()
        where id = v_project.id;
    end if;
  end if;

  v_title := case
    when action = 'decline' then 'Application declined'
    when action = 'accept' then 'Application accepted'
    else 'Application shortlisted'
  end;
  v_body := case
    when action = 'decline' then
      'Decision: ' || v_template ||
      case when v_note is not null then '. ' || v_note else '' end
    when action = 'accept' then 'Your application was accepted.'
    else 'Your application was shortlisted.'
  end;

  insert into public.notifications (
    user_id, kind, application_id, project_id, title, body
  )
  values (
    v_application.applicant_id,
    'decision',
    v_application.id,
    v_project.id,
    v_title,
    v_body
  );

  return v_application;
end;
$$;

create or replace function public.expire_stale_applications()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer := 0;
  v_application record;
begin
  for v_application in
    select a.*
    from public.applications a
    where a.status in ('pending', 'shortlisted')
      and a.decision_due_at <= now()
    for update
  loop
    update public.applications
      set status = 'expired', decided_at = now(), updated_at = now()
      where id = v_application.id;

    insert into public.notifications (
      user_id, kind, application_id, project_id, title, body
    )
    values (
      v_application.applicant_id,
      'expired',
      v_application.id,
      v_application.project_id,
      'Application expired',
      'No decision was made before the application deadline.'
    );
    v_count := v_count + 1;
  end loop;

  insert into public.notifications (
    user_id, kind, application_id, project_id, title, body
  )
  select
    r.project_creator_id,
    'decision_due_reminder',
    r.application_id,
    r.project_id,
    'Application reminder',
    'An application is still awaiting a decision.'
  from (
    select
      p.creator_id as project_creator_id,
      a.id as application_id,
      p.id as project_id
    from public.applications a
    join public.roles rr on rr.id = a.role_id
    join public.projects p on p.id = rr.project_id
    where a.status in ('pending', 'shortlisted')
      and a.created_at <= now() - interval '3 days'
      and not exists (
        select 1
        from public.notifications n
        where n.application_id = a.id
          and n.kind = 'decision_due_reminder'
      )
  ) r;

  return v_count;
end;
$$;

revoke all on function public.create_application(uuid, text) from public, anon;
revoke all on function public.decide_application(uuid, text, text, text) from public, anon;
revoke all on function public.expire_stale_applications() from public, anon, authenticated;
grant execute on function public.create_application(uuid, text) to authenticated;
grant execute on function public.decide_application(uuid, text, text, text) to authenticated;
grant execute on function public.expire_stale_applications() to service_role;
