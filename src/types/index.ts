export type UsernameStatus =
  | "idle"
  | "checking"
  | "available"
  | "taken"
  | "invalid"
  | "error";

// Activity visibility. Stored as text + a check constraint (not a Postgres
// enum), so generated types surface plain string; toVisibility() narrows the DB
// string to this union at the query boundary.
export type Visibility = "public" | "private";

export type ParticipantProfile = {
  full_name: string | null;
  avatar_url: string | null;
};

export type Participant = {
  id: string;
  user_id: string;
  profiles: ParticipantProfile | null;
};

export type ActivityHostSummary = {
  full_name: string | null;
  avatar_url: string | null;
  // Present on the personal feed (getActivitiesByUser) so an attending card can
  // link its "Hosted by" line to the creator's profile; omitted by the main feed.
  username?: string | null;
};

export type Activity = {
  id: string;
  creator_id: string;
  title: string;
  sport: string;
  external_link?: string | null;
  location_name: string;
  starts_at: string;
  ends_at: string | null;
  visibility: Visibility;
  max_participants: number | null;
  skill_level: string | null;
  lat: number | null;
  lng: number | null;
};

export type ActivityWithParticipants = Activity & {
  participants: Participant[];
  host: ActivityHostSummary | null;
};

// Used by AppNav — includes username so the avatar can link to own profile.
// full_name is nullable: the profiles column has no NOT NULL constraint and
// updateProfile writes null for an empty name.
export type Profile = {
  avatar_url: string | null;
  full_name: string | null;
  city: string | null;
  username: string | null;
  instagram_handle: string | null;
} | null;

// ── Detail page types ────────────────────────────────────────────────────────

export type DetailParticipantProfile = {
  full_name: string | null;
  avatar_url: string | null;
  instagram_handle: string | null;
  username: string | null;
};

export type DetailParticipant = {
  id: string;
  user_id: string;
  profiles: DetailParticipantProfile | null;
};

export type HostProfile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  instagram_handle: string | null;
  username: string | null;
};

// ── Profile page types ───────────────────────────────────────────────────────

// Richer participant shape for the host management cards: enough to render the
// avatar strip and hand off to the Instagram group-chat modal.
export type HostParticipantProfile = {
  full_name: string | null;
  avatar_url: string | null;
  username: string | null;
  instagram_handle: string | null;
};

export type HostParticipant = {
  id: string;
  user_id: string;
  profiles: HostParticipantProfile | null;
};

// A hosted activity as shown in the Hosting management hub. Includes past and
// cancelled activities (unlike the discovery feed), plus the data the
// management card needs.
export type HostedActivity = {
  id: string;
  title: string;
  sport: string;
  description: string | null;
  location_name: string;
  skill_level: string | null;
  starts_at: string;
  // null means starts_at + 1 hour (see activity-lifecycle).
  ends_at: string | null;
  max_participants: number | null;
  visibility: Visibility;
  status: string; // 'open' | 'cancelled'
  participants: HostParticipant[];
};

// Host summary for the Attending cards' "Hosted by" line.
export type AttendedHost = {
  full_name: string | null;
  avatar_url: string | null;
  username: string | null;
};

// An attended activity (joined, not hosted) as shown in the Attending hub.
// Same shape as a hosted activity plus the host profile.
export type AttendedActivity = HostedActivity & {
  host: AttendedHost | null;
};

export type ProfilePage = {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  // User-entered, optional, and never derived from coordinates.
  city: string | null;
  bio: string | null;
  instagram_handle: string | null;
  sports: string[];
  hosted_count: number;
  attended_count: number;
  going: AttendedActivity[];
  hosting: HostedActivity[];
};

export type ActivityDetail = {
  id: string;
  title: string;
  sport: string;
  description: string | null;
  external_link?: string | null;
  location_name: string;
  starts_at: string | null;
  // null means starts_at + 1 hour (see activity-lifecycle).
  ends_at: string | null;
  max_participants: number | null;
  skill_level: string | null;
  lat: number | null;
  lng: number | null;
  status: string;
  creator_id: string;
  visibility: Visibility;
  participants: DetailParticipant[];
  host: HostProfile;
  hosted_count: number;
};

// Outcome of a join attempt as every join surface sees it (feed card, map popup,
// detail page). `full` flips the surface to Full; `waiverRequired` means the
// server refused because the participant waiver is not accepted at the current
// version, so the first-time modal must open. `error` is a user-facing message
// for any other failure.
export type JoinResult = {
  ok: boolean;
  full: boolean;
  // The activity has ended (join_activity() returned 'ended'): the surface
  // closes the modal, shows its ended state, and refreshes.
  ended?: boolean;
  waiverRequired?: boolean;
  error?: string | null;
};
