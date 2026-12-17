-- Join cutoff after an activity ends.
--
-- Same function as 20260708120000_join_activity_capacity.sql (SECURITY
-- DEFINER, row lock, status + capacity checks, ON CONFLICT DO NOTHING), plus
-- one rule: once the activity has ended, joining is refused with 'ended' and
-- nothing is inserted. The end is ends_at, or starts_at + 1 hour when ends_at
-- is null, matching effectiveEndsAt() in src/lib/utils/activity-lifecycle.ts.
-- Joining stays open while the activity is live (started, not yet ended).
--
-- Apply BEFORE deploying the app code that maps 'ended' (joinActivity). The
-- old app code treats any unknown status as a generic join failure, so this
-- migration is safe to run ahead of the deploy.
create or replace function public.join_activity(p_activity_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
  v_max int;
  v_count int;
  v_starts_at timestamptz;
  v_ends_at timestamptz;
begin
  if v_uid is null then
    return 'unauthenticated';
  end if;

  select status, max_participants, starts_at, ends_at
    into v_status, v_max, v_starts_at, v_ends_at
    from public.activities
   where id = p_activity_id
   for update;

  if not found then
    return 'not_found';
  end if;

  if v_status <> 'open' then
    return 'closed';
  end if;

  if coalesce(v_ends_at, v_starts_at + interval '1 hour') <= now() then
    return 'ended';
  end if;

  if v_max is not null then
    select count(*)
      into v_count
      from public.participants
     where activity_id = p_activity_id;

    if v_count >= v_max then
      return 'full';
    end if;
  end if;

  insert into public.participants (activity_id, user_id, status)
  values (p_activity_id, v_uid, 'joined')
  on conflict (activity_id, user_id) do nothing;

  return 'ok';
end;
$$;

revoke all on function public.join_activity(uuid) from public;
grant execute on function public.join_activity(uuid) to authenticated;
