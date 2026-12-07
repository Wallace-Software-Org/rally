-- Profiles column privacy, part B of 2: run AFTER the app deploy that reads
-- notification_emails through get_my_notification_emails() (part A). The
-- previously deployed code selects notification_emails directly and would
-- fail once this runs.
--
-- Makes profiles.lat, lng, and notification_emails owner-only for real.
-- 20261015120000_restrict_profile_coordinates revoked SELECT (lat, lng) at
-- the column level, but anon and authenticated still held Supabase's default
-- table-wide SELECT on public.profiles. In Postgres a column-level REVOKE
-- does nothing while a table-level grant covers the same column, so both
-- columns stayed readable by anyone with the publishable key. Confirmed on
-- prod and staging: a plain REST select of lat/lng succeeded as anon.
--
-- This replaces the table-wide grant with an explicit column list. Only the
-- public columns are selectable; lat, lng, and notification_emails are not
-- selectable by any client role. The owner reads them through SECURITY
-- DEFINER functions keyed on auth.uid(): get_my_coordinates() and
-- get_my_notification_emails(). service_role is untouched.
--
-- Writes are unaffected: INSERT and UPDATE privileges are separate from
-- SELECT, and RLS still limits writes to the row's owner. UPDATE ... WHERE
-- id = ... and upsert ON CONFLICT (id) only need SELECT on id, which stays
-- granted. updateUserLocation can still write lat/lng.
--
-- Side effect, intended: any column added to profiles later is not
-- selectable by anon/authenticated until it is added to the grant below.
--
-- Safe to run twice: revoke and grant are idempotent.

-- Drop the table-wide SELECT, and any leftover column-level SELECT on the
-- owner-only columns, from every client role.
revoke select on public.profiles from public, anon, authenticated;
revoke select (lat, lng, notification_emails)
  on public.profiles from public, anon, authenticated;

-- Grant back only the public columns.
grant select (
  id,
  username,
  full_name,
  avatar_url,
  bio,
  city,
  sports,
  instagram_handle,
  created_at
) on public.profiles to anon, authenticated;
