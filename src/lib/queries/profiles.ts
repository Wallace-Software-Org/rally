import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type {
  AttendedActivity,
  AttendedHost,
  HostedActivity,
  HostParticipantProfile,
  ProfilePage,
} from "@/types";
import type { Database } from "@/types/supabase";
import { toVisibility } from "@/lib/utils/visibility";
import {
  countAttendedActivities,
  countHostedActivities,
} from "@/lib/queries/activity-counts";
import { profileSportKeys } from "@/lib/utils/sport-config";
import { toBaseUsername, withUsernameSuffix } from "@/lib/utils/username";
import type { SupabaseClient } from "@supabase/supabase-js";

type ActivityRow = Database["public"]["Tables"]["activities"]["Row"];
type ParticipantRow = Database["public"]["Tables"]["participants"]["Row"];

// Query rows as returned by Supabase for the Hosting/Attending selects below.
// Scalars come from the generated row type; the embedded relations are spelled
// out to match each select.
type HostingRow = Pick<
  ActivityRow,
  | "id"
  | "title"
  | "sport"
  | "description"
  | "location_name"
  | "skill_level"
  | "starts_at"
  | "ends_at"
  | "max_participants"
  | "visibility"
  | "status"
> & {
  participants: (Pick<ParticipantRow, "id" | "user_id"> & {
    profiles: {
      full_name: string | null;
      avatar_url: string | null;
      username: string | null;
      instagram_handle: string | null;
    } | null;
  })[];
};

type AttendingRow = HostingRow & {
  host: {
    full_name: string | null;
    avatar_url: string | null;
    username: string | null;
  } | null;
};

// Username suggestion from a display name: the base, then base2..base99, then
// a random suffix, skipping any that are taken. Always returns a value that
// matches USERNAME_RE. Uniqueness is checked here and enforced by the unique
// index; callers that insert retry on a conflict (see createProfile).
export async function findAvailableUsername(
  supabase: SupabaseClient<Database>,
  displayName: string,
): Promise<string> {
  const base = toBaseUsername(displayName);
  const isFree = async (candidate: string) => {
    const { data } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", candidate)
      .maybeSingle();
    return !data;
  };

  if (await isFree(base)) return base;
  for (let i = 2; i <= 99; i++) {
    const candidate = withUsernameSuffix(base, String(i));
    if (await isFree(candidate)) return candidate;
  }
  return randomUsername(base);
}

// Last resort: a 6 hex digit random suffix, e.g. "janesmith-3fa91c".
export function randomUsername(base: string): string {
  const hex = Math.floor(Math.random() * 0xffffff)
    .toString(16)
    .padStart(6, "0");
  return withUsernameSuffix(base, `-${hex}`);
}

// Postgres unique_violation: another signup took the username between the
// availability check and the write.
const UNIQUE_VIOLATION = "23505";
export const USERNAME_WRITE_ATTEMPTS = 3;

type WriteResult = PromiseLike<{
  error: { code?: string; message: string } | null;
}>;

// Writes a profile row with a generated username, shared by onboarding and the
// quick-join auth callback. `write` performs the insert or upsert for a given
// username. The first try uses findAvailableUsername; on a unique clash it
// retries with a random suffix, up to USERNAME_WRITE_ATTEMPTS writes in all.
// A fixedUsername (an existing row's) is written as is and never regenerated.
// Returns the final error, never swallows it.
export async function writeProfileWithUsername(
  supabase: SupabaseClient<Database>,
  displayName: string,
  write: (username: string) => WriteResult,
  opts: { fixedUsername?: string | null } = {},
): Promise<{ username: string; error: { code?: string; message: string } | null }> {
  let username =
    opts.fixedUsername || (await findAvailableUsername(supabase, displayName));

  for (let attempt = 1; ; attempt++) {
    const { error } = await write(username);
    if (!error) return { username, error: null };
    const retryable = error.code === UNIQUE_VIOLATION && !opts.fixedUsername;
    if (!retryable || attempt >= USERNAME_WRITE_ATTEMPTS) {
      return { username, error };
    }
    username = randomUsername(toBaseUsername(displayName));
  }
}

// Columns anon and authenticated may select on public.profiles (migration
// 20261207120100_profiles_privacy_b_column_grants grants exactly these). lat, lng, and
// notification_emails are owner-only: the owner reads them through
// get_my_coordinates() and get_my_notification_emails(), never a select.
export const PUBLIC_PROFILE_COLUMNS = [
  "id",
  "username",
  "full_name",
  "avatar_url",
  "bio",
  "city",
  "sports",
  "instagram_handle",
  "created_at",
] as const;

export const OWNER_ONLY_PROFILE_COLUMNS = [
  "lat",
  "lng",
  "notification_emails",
] as const;

// The signed-in user's own email preference. notification_emails is not
// selectable by any client role; get_my_notification_emails() reads it for
// auth.uid() only. Defaults to true (the column default) when there is no row.
//
// Not yet in the generated types (src/types/supabase.ts is generated from the
// live schema), so the rpc is cast here, the same way the feed page casts
// get_my_coordinates. Drop the cast after regenerating types.
export async function getMyNotificationEmails(
  supabase: SupabaseClient<Database>,
): Promise<boolean> {
  const { data } = await (
    supabase.rpc as unknown as (
      fn: "get_my_notification_emails",
    ) => PromiseLike<{ data: boolean | null }>
  )("get_my_notification_emails");
  return data ?? true;
}

export async function getProfileById(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select(
      "id, username, full_name, avatar_url, city, bio, instagram_handle, sports",
    )
    .eq("id", userId)
    .single();
  // Canonical lowercase keys, minus activities no longer in the list. The
  // edit form seeds from this, so removed ones drop on the next save.
  return data
    ? { ...data, sports: data.sports ? profileSportKeys(data.sports) : null }
    : null;
}

// Lean username lookup for the personal feed at /feed/[username]. Same
// convention as getProfileByUsername (resolve by username, null when missing)
// but without the hosting/attending payload, so it can run in both
// generateMetadata and the page without the heavier joins. Wrapped in React
// cache() so those two callers dedupe to a single query per request.
export const getHostByUsername = cache(async (username: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, username, full_name, avatar_url, instagram_handle")
    .eq("username", username)
    .single();
  return data;
});

// `viewerId` is the signed-in user, or null. Attending is owner-only, so the
// list is fetched only when the viewer owns the profile: hiding the tab in the
// UI alone would still ship a stranger's joined activities in the page payload.
export async function getProfileByUsername(
  username: string,
  viewerId: string | null = null,
): Promise<ProfilePage | null> {
  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "id, username, full_name, avatar_url, city, bio, instagram_handle, sports",
    )
    .eq("username", username)
    .single();

  if (!profile) return null;

  const isOwnerView = viewerId != null && viewerId === profile.id;

  const now = Date.now();
  const [
    hostedCount,
    attendedCount,
    { data: hosting },
    { data: participantRows },
  ] = await Promise.all([
    // Only past, non-cancelled activities count (see activity-counts).
    countHostedActivities(supabase, profile.id, now),
    countAttendedActivities(supabase, profile.id, now),
    // Hosting is a management surface: include past and cancelled activities,
    // plus the participant data the management cards render.
    supabase
      .from("activities")
      .select(
        `
        id, title, sport, description, location_name, skill_level, starts_at,
        ends_at, max_participants, visibility, status,
        participants (
          id, user_id,
          profiles ( full_name, avatar_url, username, instagram_handle )
        )
      `,
      )
      .eq("creator_id", profile.id)
      .order("starts_at", { ascending: true }),
    // Owner only, per above. A visitor gets no rows, so `going` stays empty.
    isOwnerView
      ? supabase
          .from("participants")
          .select("activity_id")
          .eq("user_id", profile.id)
      : Promise.resolve({ data: null }),
  ]);

  // Attending is a read-only hub mirroring Hosting: include past and cancelled
  // activities the user joined (but does not host), with host + participant data.
  const activityIds = (participantRows ?? [])
    .map((p) => p.activity_id)
    .filter((id): id is string => id !== null);
  let going: AttendedActivity[] = [];
  if (activityIds.length > 0) {
    const { data: goingData } = await supabase
      .from("activities")
      .select(
        `
        id, title, sport, description, location_name, skill_level, starts_at,
        ends_at, max_participants, visibility, status,
        host:profiles!activities_creator_id_fkey ( full_name, avatar_url, username ),
        participants (
          id, user_id,
          profiles ( full_name, avatar_url, username, instagram_handle )
        )
      `,
      )
      .in("id", activityIds)
      .neq("creator_id", profile.id)
      .order("starts_at", { ascending: true });
    going = normalizeAttending(goingData);
  }

  return {
    ...profile,
    sports: profileSportKeys(profile.sports ?? []),
    hosted_count: hostedCount,
    attended_count: attendedCount,
    going,
    hosting: normalizeHosting(hosting),
  };
}

function normalizeRelation<T>(value: unknown): T | null {
  return (Array.isArray(value) ? (value[0] ?? null) : (value ?? null)) as
    | T
    | null;
}

function normalizeParticipants(
  participants: HostingRow["participants"] | null,
) {
  return (participants ?? []).map((p) => ({
    id: p.id,
    user_id: p.user_id,
    profiles: normalizeRelation<HostParticipantProfile>(p.profiles),
  }));
}

// Flatten the embedded host relation into the domain shape. toVisibility bridges
// the DB's plain visibility string to the domain union; the NOT NULL constraints
// make everything else line up without an assertion. Profile full_name stays
// nullable (see the profile types) and is handled at render.
function normalizeAttending(data: AttendingRow[] | null): AttendedActivity[] {
  return (data ?? []).map((a) => ({
    ...a,
    visibility: toVisibility(a.visibility),
    host: normalizeRelation<AttendedHost>(a.host),
    participants: normalizeParticipants(a.participants),
  }));
}

function normalizeHosting(data: HostingRow[] | null): HostedActivity[] {
  return (data ?? []).map((a) => ({
    ...a,
    visibility: toVisibility(a.visibility),
    participants: normalizeParticipants(a.participants),
  }));
}
