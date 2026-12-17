import { createClient } from "@/lib/supabase/server";
import type {
  ActivityDetail,
  ActivityHostSummary,
  ActivityWithParticipants,
  DetailParticipantProfile,
  ParticipantProfile,
} from "@/types";
import type { Database } from "@/types/supabase";
import { toVisibility } from "@/lib/utils/visibility";
import { notEndedFilter } from "@/lib/utils/activity-lifecycle";
import { countHostedActivities } from "@/lib/queries/activity-counts";

type ActivityRow = Database["public"]["Tables"]["activities"]["Row"];
type ParticipantRow = Database["public"]["Tables"]["participants"]["Row"];

// The feed query row as returned by Supabase for the select below. Scalar
// columns come straight from the generated row type; the embedded host (to-one)
// and participants (to-many) are spelled out to match the select. host.username
// is optional because the main feed omits it and the personal feed includes it.
type FeedActivityRow = Pick<
  ActivityRow,
  | "id"
  | "creator_id"
  | "title"
  | "sport"
  | "external_link"
  | "location_name"
  | "starts_at"
  | "ends_at"
  | "visibility"
  | "max_participants"
  | "skill_level"
  | "lat"
  | "lng"
> & {
  host: {
    full_name: string | null;
    avatar_url: string | null;
    username?: string | null;
  } | null;
  participants: (Pick<ParticipantRow, "id" | "user_id"> & {
    profiles: { full_name: string | null; avatar_url: string | null } | null;
  })[];
};

// Feed and map: open activities that have not ended yet (ends_at in the
// future, null ends_at counting as starts_at + 1 hour; see activity-lifecycle).
// `now` is the page's request time, so the server render and the client's
// first render agree on what is ended.
export async function getActivities(
  now: number = Date.now(),
): Promise<ActivityWithParticipants[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const baseQuery = supabase
    .from("activities")
    .select(
      `
      id, creator_id, title, sport, external_link, location_name, starts_at,
      ends_at, visibility, max_participants, skill_level, lat, lng,
      host:profiles!activities_creator_id_fkey ( full_name, avatar_url ),
      participants ( id, user_id, profiles ( full_name, avatar_url ) )
    `,
    )
    .eq("status", "open")
    .or(notEndedFilter(now));

  if (!user) {
    const { data } = await baseQuery
      .eq("visibility", "public")
      .order("starts_at", { ascending: true });
    return normalize(data);
  }

  // Fetch activity IDs the user is a participant in so private activities they
  // joined can be included. PostgREST's .or() can't reference a foreign table
  // directly, so we resolve the IDs in a separate query and fold them in.
  const { data: participantRows } = await supabase
    .from("participants")
    .select("activity_id")
    .eq("user_id", user.id);

  const participantIds = (participantRows ?? []).map((r) => r.activity_id);

  let orFilter = `visibility.eq.public,creator_id.eq.${user.id}`;
  if (participantIds.length > 0) {
    orFilter += `,id.in.(${participantIds.join(",")})`;
  }

  const { data } = await baseQuery
    .or(orFilter)
    .order("starts_at", { ascending: true });

  return normalize(data);
}

// Not-yet-ended (upcoming or live) public activities a profile is hosting OR attending, for the personal
// feed at /feed/[username]. Same select shape as getActivities so the feed cards
// render identically (host select adds username so attending cards can link the
// "Hosted by" line); no visibility folding (private activities are unlisted), no
// filters, no radius logic.
//
// Implemented as two queries — hosted (creator_id) and joined (a participant
// row) — merged and deduped by activity id, since a host also has a participant
// row on their own activities. Sorted by starts_at asc.
export async function getActivitiesByUser(
  userId: string,
  now: number = Date.now(),
): Promise<ActivityWithParticipants[]> {
  const supabase = await createClient();
  const notEnded = notEndedFilter(now);
  const select = `
    id, creator_id, title, sport, external_link, location_name, starts_at,
    ends_at, visibility, max_participants, skill_level, lat, lng,
    host:profiles!activities_creator_id_fkey ( full_name, avatar_url, username ),
    participants ( id, user_id, profiles ( full_name, avatar_url ) )
  `;

  const [{ data: joinedRows }, { data: hosted }] = await Promise.all([
    supabase.from("participants").select("activity_id").eq("user_id", userId),
    supabase
      .from("activities")
      .select(select)
      .eq("creator_id", userId)
      .eq("status", "open")
      .eq("visibility", "public")
      .or(notEnded),
  ]);

  const joinedIds = (joinedRows ?? [])
    .map((r) => r.activity_id)
    .filter((id): id is string => id !== null);
  const { data: joined } =
    joinedIds.length > 0
      ? await supabase
          .from("activities")
          .select(select)
          .in("id", joinedIds)
          .eq("status", "open")
          .eq("visibility", "public")
          .or(notEnded)
      : { data: [] };

  // Merge, dedupe by id (a hosted activity is also a joined row), sort asc.
  const byId = new Map<string, ActivityWithParticipants>();
  for (const a of normalize(hosted)) byId.set(a.id, a);
  for (const a of normalize(joined)) byId.set(a.id, a);

  return [...byId.values()].sort((a, b) =>
    a.starts_at < b.starts_at ? -1 : a.starts_at > b.starts_at ? 1 : 0,
  );
}

// Flatten the embedded host relation (Supabase returns it as an object for this
// to-one join) and the participant->profiles relations into the domain shape.
// toVisibility bridges the DB's plain visibility string to the domain union; the
// NOT NULL constraints make everything else line up without an assertion.
function normalize(data: FeedActivityRow[] | null): ActivityWithParticipants[] {
  return (data ?? []).map((a) => ({
    ...a,
    visibility: toVisibility(a.visibility),
    host: normalizeRelation<ActivityHostSummary>(a.host),
    participants: a.participants.map((p) => ({
      ...p,
      profiles: normalizeRelation<ParticipantProfile>(p.profiles),
    })),
  }));
}

function normalizeRelation<T>(value: unknown): T | null {
  const normalized = Array.isArray(value) ? value[0] : value;
  return (normalized ?? null) as T | null;
}

// Row shape returned by get_activity_for_viewer() (see
// restrict_activities_visibility). Not yet in the generated types: that
// migration isn't reflected in src/types/supabase.ts until it's regenerated,
// so the cast below is temporary — once regenerated, this type and the cast
// can go and the call becomes a plain
// `supabase.rpc("get_activity_for_viewer", ...)`.
type ActivityCoreRow = {
  id: string;
  title: string;
  sport: string;
  description: string | null;
  external_link: string | null;
  location_name: string;
  starts_at: string | null;
  max_participants: number | null;
  skill_level: string | null;
  lat: number | null;
  lng: number | null;
  status: string;
  creator_id: string;
  visibility: string;
  // Added by 20261217120100_activity_for_viewer_ends_at. Optional so a
  // database without that migration still works (null falls back to
  // starts_at + 1 hour in activity-lifecycle).
  ends_at?: string | null;
};

export async function getActivityById(
  id: string,
  requesterId: string | null = null,
): Promise<ActivityDetail | "private" | null> {
  const supabase = await createClient();

  // activities' policy now hides a private row from anyone but its creator
  // and current participants (see restrict_activities_visibility), so a
  // plain select here would 404 an anonymous visitor with a private link
  // instead of showing the "this is private, log in" gate below.
  // get_activity_for_viewer() is keyed on the id alone — the application,
  // not the function, still decides what an anonymous caller sees with it.
  //
  // participants goes through the same kind of function for the same
  // reason: its own policy (restrict_participants_visibility) only admits
  // the creator, current participants, or anyone viewing a public activity,
  // with no id-is-the-credential exception of its own, so an invite-link
  // viewer who hasn't joined yet would otherwise see the activity but an
  // empty participant list. get_participants_for_viewer() returns only
  // (id, user_id), not an embedded profiles relation — PostgREST's relation
  // embedding isn't dependable through an RPC call the way it is on a plain
  // table select, so profiles are fetched separately below instead.
  const [{ data: rows }, { data: participantRows }] = await Promise.all([
    (
      supabase.rpc as unknown as (
        fn: "get_activity_for_viewer",
        args: { p_activity_id: string },
      ) => PromiseLike<{ data: ActivityCoreRow[] | null }>
    )("get_activity_for_viewer", { p_activity_id: id }),
    (
      supabase.rpc as unknown as (
        fn: "get_participants_for_viewer",
        args: { p_activity_id: string },
      ) => PromiseLike<{ data: { id: string; user_id: string }[] | null }>
    )("get_participants_for_viewer", { p_activity_id: id }),
  ]);

  const data = rows?.[0] ?? null;
  if (!data) return null;

  // profiles' own policy is unrestricted for these columns (only lat/lng are
  // column-revoked, see restrict_profile_coordinates), so a plain bulk
  // select works regardless of who the viewer is.
  const participantUserIds = [
    ...new Set((participantRows ?? []).map((p) => p.user_id)),
  ];
  const participantProfiles: ({ id: string } & DetailParticipantProfile)[] =
    participantUserIds.length > 0
      ? ((
          await supabase
            .from("profiles")
            .select("id, full_name, avatar_url, instagram_handle, username")
            .in("id", participantUserIds)
        ).data ?? [])
      : [];
  const profileById = new Map(participantProfiles.map((p) => [p.id, p]));

  // Private means unlisted, not invite-only: any authenticated user who has the
  // direct link can view and join. Only logged-out visitors hit the gate, so
  // they can log in and then view. Feed/map exclusion is handled by getActivities.
  if (data.visibility === "private" && requesterId === null) {
    return "private";
  }

  // creator_id is nullable in the schema but always set for a real activity;
  // narrow it here so the host lookups below are typed and treat a creatorless
  // row as not found.
  if (!data.creator_id) return null;

  // hosted_count uses the same definition as the profile header (past,
  // non-cancelled; see activity-counts), so the pill and the profile agree.
  // It also reflects what this specific viewer is allowed to see
  // under the activities policy, not the host's true total: a viewer who is
  // neither the host nor a participant on the host's OTHER private
  // activities no longer sees those counted. Deliberate side effect of
  // closing the visibility gap, not a bug — a public tally that included
  // hidden private activities would itself leak their existence.
  const [{ data: host }, hostedCount] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, avatar_url, instagram_handle, username")
      .eq("id", data.creator_id)
      .single(),
    countHostedActivities(supabase, data.creator_id),
  ]);

  if (!host) return null;

  // toVisibility bridges the DB's plain visibility string to the domain union.
  // host.full_name stays nullable (see HostProfile) and is handled at render.
  return {
    ...data,
    ends_at: data.ends_at ?? null,
    visibility: toVisibility(data.visibility),
    participants: (participantRows ?? []).map((p) => ({
      id: p.id,
      user_id: p.user_id,
      profiles: profileById.get(p.user_id) ?? null,
    })),
    host,
    hosted_count: hostedCount,
  };
}
