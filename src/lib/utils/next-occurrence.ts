import { getActivityPhase } from "@/lib/utils/activity-lifecycle";

// Next future occurrence of the source's weekday at its original time of day.
// A fixed instant plus whole weeks preserves both weekday and time of day
// (Arizona has no DST), so we step forward one week at a time until the instant
// is in the future. Never returns a past instant: if today matches the weekday
// and the time is still ahead, today is returned; otherwise the next week is.
export function nextWeeklyOccurrence(
  startsAtIso: string,
  now: Date = new Date(),
): string {
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  const nowMs = now.getTime();
  let t = new Date(startsAtIso).getTime();
  while (t <= nowMs) t += WEEK_MS;
  return new Date(t).toISOString();
}

// The start a Repeat proposes. From an activity that has not ended (upcoming
// or live): the same weekday and time exactly one week after the source's own
// start, so repeating the new copy chains another week out (Dec 20 -> Dec 27
// -> Jan 3). From an ended or cancelled activity: the next future occurrence
// from now (nextWeeklyOccurrence). The caller carries the source duration.
export function repeatStartsAt(
  source: { starts_at: string; ends_at?: string | null; status: string },
  now: Date = new Date(),
): string {
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  if (
    source.status !== "cancelled" &&
    getActivityPhase(source, now) !== "ended"
  ) {
    return new Date(new Date(source.starts_at).getTime() + WEEK_MS).toISOString();
  }
  return nextWeeklyOccurrence(source.starts_at, now);
}
