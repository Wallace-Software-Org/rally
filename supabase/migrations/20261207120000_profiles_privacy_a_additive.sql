-- Profiles column privacy, part A of 2: additive only, safe to run BEFORE the
-- app deploy that reads get_my_notification_emails().
--
-- Nothing here removes access, so the currently deployed code keeps working.
-- Part B (20261207120100_profiles_privacy_b_column_grants) does the revoke
-- and must run only after the new code is live, because the old code still
-- selects profiles.notification_emails directly.
--
-- Safe to run twice: add column if not exists, create or replace, and
-- revoke/grant are all idempotent.

-- city was created in the dashboard; record it so the repo matches.
alter table public.profiles
  add column if not exists city text;

-- The owner's own email preference, for Edit profile. No argument: keyed on
-- auth.uid() internally, so there is no way to ask for another user's row.
-- Returns null when there is no session or no row; the app defaults to true.
create or replace function public.get_my_notification_emails()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p.notification_emails
    from public.profiles p
   where p.id = auth.uid()
$$;

-- Supabase auto-grants execute on new public functions to anon and
-- authenticated directly (not via PUBLIC), so revoke anon explicitly.
revoke all on function public.get_my_notification_emails() from public;
revoke execute on function public.get_my_notification_emails() from anon;
grant execute on function public.get_my_notification_emails() to authenticated;
