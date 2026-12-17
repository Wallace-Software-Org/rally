-- Add ends_at to get_activity_for_viewer().
--
-- The activity detail page (getActivityById), the share card route, and email
-- notifications read a single activity through this function rather than a
-- plain select (see 20261015130000_restrict_activities_visibility.sql). The
-- activity lifecycle (upcoming / live / ended, join cutoff) is driven by
-- ends_at, so the function has to return it. Everything else is unchanged:
-- same SECURITY DEFINER body, same single-id argument, same grants.
--
-- Adding a column changes the function's return type, which CREATE OR REPLACE
-- cannot do, so it is dropped and recreated inside one transaction. Existing
-- callers name the columns they read, so the extra trailing column is
-- harmless to code deployed before this migration, and code deployed after it
-- falls back to starts_at + 1 hour if ends_at is missing.
begin;

drop function if exists public.get_activity_for_viewer(uuid);

create function public.get_activity_for_viewer(p_activity_id uuid)
returns table (
  id uuid,
  title text,
  sport text,
  description text,
  external_link text,
  location_name text,
  starts_at timestamptz,
  max_participants int,
  skill_level text,
  lat float8,
  lng float8,
  status text,
  creator_id uuid,
  visibility text,
  ends_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.title, a.sport, a.description, a.external_link,
         a.location_name, a.starts_at, a.max_participants, a.skill_level,
         a.lat, a.lng, a.status, a.creator_id, a.visibility, a.ends_at
    from public.activities a
   where a.id = p_activity_id
$$;

-- Same grants as the original: anon and authenticated both need it (an
-- anonymous visitor with a private link resolves the row once to get the
-- "this is private, log in" gate). Supabase auto-grants execute on new
-- public-schema functions, so revoke explicitly before granting back.
revoke all on function public.get_activity_for_viewer(uuid) from public;
revoke execute on function public.get_activity_for_viewer(uuid) from anon;
revoke execute on function public.get_activity_for_viewer(uuid) from authenticated;
grant execute on function public.get_activity_for_viewer(uuid) to anon;
grant execute on function public.get_activity_for_viewer(uuid) to authenticated;

commit;
