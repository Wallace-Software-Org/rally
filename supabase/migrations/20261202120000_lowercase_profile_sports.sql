-- Canonical activity keys are lowercase, matching activities.sport.
-- Onboarding used to save display names ("Running"), so profiles.sports holds
-- a mix. The app now normalizes on every save (normalizeSportKeys) and on read
-- (profileSportKeys); this brings stored rows in line.
--
-- Lowercases and trims each entry and drops duplicates, keeping the first
-- occurrence's position. Values no longer in the activity list are kept as
-- they are (lowercased): the app ignores them on read and drops them on the
-- next profile save. Idempotent: rows already canonical are skipped.

update public.profiles p
set sports = coalesce(
  (
    select array_agg(d.key order by d.first_pos)
    from (
      select lower(btrim(u.s)) as key, min(u.ord) as first_pos
      from unnest(p.sports) with ordinality as u(s, ord)
      group by lower(btrim(u.s))
    ) d
  ),
  '{}'::text[]
)
where p.sports is not null
  and p.sports is distinct from coalesce(
    (
      select array_agg(d.key order by d.first_pos)
      from (
        select lower(btrim(u.s)) as key, min(u.ord) as first_pos
        from unnest(p.sports) with ordinality as u(s, ord)
        group by lower(btrim(u.s))
      ) d
    ),
    '{}'::text[]
  );
