// Activity lifecycle: ends_at is the single rule.
//
//   upcoming : now < starts_at
//   live     : starts_at <= now < end         ("Happening now", joining open)
//   ended    : end <= now                     (off the feed, joining closed)
//
// The end is ends_at, or starts_at + 1 hour when ends_at is null (the same
// default createActivity writes and join_activity() applies in SQL). Every
// time comparison about an activity's phase goes through this file; never
// compare times inline.

export const DEFAULT_ACTIVITY_DURATION_MS = 60 * 60 * 1000;
export const MAX_ACTIVITY_DURATION_MS = 24 * 60 * 60 * 1000;

export type ActivityPhase = "upcoming" | "live" | "ended";

type Timed = {
  starts_at: string | null;
  ends_at?: string | null;
};

// The server's "now" for one request. A page calls it once and passes the
// value to its queries and to NowProvider, so the server render and the
// client's first render agree on every phase and "Today" label. A named helper
// rather than Date.now() in the page body, which the React purity lint rule
// (rightly) flags for components in general.
export function requestNow(): number {
  return Date.now();
}

function toMs(now: number | Date): number {
  return typeof now === "number" ? now : now.getTime();
}

// The effective end instant in ms, or null when there is no start time at all.
export function effectiveEndsAtMs(activity: Timed): number | null {
  if (activity.ends_at) return new Date(activity.ends_at).getTime();
  if (!activity.starts_at) return null;
  return new Date(activity.starts_at).getTime() + DEFAULT_ACTIVITY_DURATION_MS;
}

// ISO form of the effective end, for rendering ("until 7:30 AM") and for
// carrying a duration into duplicate / repeat.
export function effectiveEndsAt(activity: Timed): string | null {
  const ms = effectiveEndsAtMs(activity);
  return ms === null ? null : new Date(ms).toISOString();
}

export function getActivityPhase(
  activity: Timed,
  now: number | Date,
): ActivityPhase {
  const t = toMs(now);
  // No start time: nothing to place it in time with, so treat it as upcoming.
  if (!activity.starts_at) return "upcoming";
  const start = new Date(activity.starts_at).getTime();
  const end = effectiveEndsAtMs(activity)!;
  if (t < start) return "upcoming";
  if (t < end) return "live";
  return "ended";
}

export function isActivityEnded(activity: Timed, now: number | Date): boolean {
  return getActivityPhase(activity, now) === "ended";
}

// Duration in ms between start and effective end (1 hour when ends_at is null).
export function activityDurationMs(activity: Timed): number {
  if (!activity.starts_at) return DEFAULT_ACTIVITY_DURATION_MS;
  const end = effectiveEndsAtMs(activity)!;
  return end - new Date(activity.starts_at).getTime();
}

// PostgREST filter for "has not ended yet" at `now`: ends_at in the future, or
// a null ends_at whose start + 1 hour is in the future. Pass to .or(); repeated
// .or() calls are ANDed, so it combines with a visibility .or().
export function notEndedFilter(now: number | Date): string {
  const t = toMs(now);
  const nowIso = new Date(t).toISOString();
  const nullEndCutoff = new Date(t - DEFAULT_ACTIVITY_DURATION_MS).toISOString();
  return `ends_at.gt.${nowIso},and(ends_at.is.null,starts_at.gt.${nullEndCutoff})`;
}

// PostgREST filter for "has ended" at `now`, the exact complement of
// notEndedFilter: ends_at at or before now, or a null ends_at whose start + 1
// hour is at or before now. Used by the Hosted / Attended counts.
export function endedFilter(now: number | Date): string {
  const t = toMs(now);
  const nowIso = new Date(t).toISOString();
  const nullEndCutoff = new Date(t - DEFAULT_ACTIVITY_DURATION_MS).toISOString();
  return `ends_at.lte.${nowIso},and(ends_at.is.null,starts_at.lte.${nullEndCutoff})`;
}
