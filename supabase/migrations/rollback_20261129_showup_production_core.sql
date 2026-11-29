-- Rollback ShowUp production core migration.
-- Review staged data and notifications before running.

revoke execute on function public.expire_stale_applications() from service_role;
revoke execute on function public.decide_application(uuid, text, text, text) from authenticated;
revoke execute on function public.create_application(uuid, text) from authenticated;

drop function if exists public.expire_stale_applications();
drop function if exists public.decide_application(uuid, text, text, text);
drop function if exists public.create_application(uuid, text);

drop view if exists public.profiles_public;
drop table if exists public.notifications;
drop table if exists public.pow_items;

alter table public.applications
  drop constraint if exists applications_pitch_limit,
  drop constraint if exists applications_decline_note_limit,
  drop constraint if exists applications_role_id_fkey,
  drop column if exists role_id,
  drop column if exists pitch,
  drop column if exists pow_snapshot,
  drop column if exists decline_template,
  drop column if exists decline_note,
  drop column if exists decision_due_at,
  drop column if exists decided_at,
  drop column if exists created_at;

drop table if exists public.roles;

alter table public.profiles
  drop column if exists institution,
  drop column if exists faculty,
  drop column if exists onboarding_completed,
  drop column if exists privacy_consent_at;
