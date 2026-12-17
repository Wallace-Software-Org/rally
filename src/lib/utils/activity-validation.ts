import { isKnownSport } from "@/lib/utils/sport-config";
import { MAX_ACTIVITY_DURATION_MS } from "@/lib/utils/activity-lifecycle";

export const TITLE_MAX = 120;
export const DESCRIPTION_MIN = 20;
export const DESCRIPTION_MAX = 2000;
export const LOCATION_MAX = 200;
export const MAX_PARTICIPANTS_MIN = 2;
export const MAX_PARTICIPANTS_MAX = 20;

// Only activities in the current list are accepted on save. A removed one
// (e.g. Boxing) is rejected here even though old rows may still hold it.
export function isValidSport(sport: string): boolean {
  return isKnownSport(sport);
}

export const END_BEFORE_START_ERROR = "End time must be after start time.";
export const END_TOO_LATE_ERROR = "An activity can last at most 24 hours.";

// "HH:MM" (the form's time picker values) to minutes since midnight.
export function timeToMinutes(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

// Latest end time on the start's date.
export const LAST_END_TIME = "23:59";

// The end time the form fills in by itself (prefill, or following a moved
// start): start + duration, capped at 11:59 PM when that would pass midnight,
// since an end is always on the start's date. Capping instead of wrapping means
// the app never produces "End time must be after start time." on its own; only
// an end the user picks can. A start of 11:59 PM leaves no valid end, so the
// cap equals the start and endTimeError reports it.
export function autoEndTime(startTime: string, durationMinutes: number): string {
  const total = timeToMinutes(startTime) + durationMinutes;
  if (total > timeToMinutes(LAST_END_TIME)) return LAST_END_TIME;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

// Form check for an end time on the start's date. Empty end is an error too:
// the End time field is always shown and always prefilled.
export function endTimeError(startTime: string, endTime: string): string | null {
  if (!endTime) return END_BEFORE_START_ERROR;
  if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
    return END_BEFORE_START_ERROR;
  }
  return null;
}

// Server check for a full ends_at instant. null is allowed (the end then
// defaults to starts_at + 1 hour); otherwise it must be after the start and at
// most 24 hours later.
export function endsAtError(
  startsAt: string,
  endsAt: string | null | undefined,
): string | null {
  if (endsAt == null) return null;
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  if (!Number.isFinite(end)) return "Invalid end time";
  if (!Number.isFinite(start)) return null; // the start check reports it
  if (end <= start) return END_BEFORE_START_ERROR;
  if (end - start > MAX_ACTIVITY_DURATION_MS) return END_TOO_LATE_ERROR;
  return null;
}

export type ActivityInput = {
  sport: string;
  title: string;
  description: string;
  starts_at: string;
  ends_at?: string | null;
  max_participants: number | null;
  location_name: string;
  lat: number | null;
  lng: number | null;
};

// Server-side bounds check mirroring the create/edit form. Returns an error
// string, or null when the input is valid. requireFuture is set on create so a
// new activity can't be scheduled in the past (edits may keep an existing date).
export function validateActivityInput(
  data: ActivityInput,
  opts: { requireFuture: boolean },
): string | null {
  if (!isValidSport(data.sport)) return "Choose a valid activity";

  const title = data.title.trim();
  if (!title) return "Title is required";
  if (title.length > TITLE_MAX) return "Title is too long";

  const description = data.description.trim();
  if (description.length < DESCRIPTION_MIN)
    return `Description must be at least ${DESCRIPTION_MIN} characters`;
  if (description.length > DESCRIPTION_MAX) return "Description is too long";

  if (!data.location_name.trim()) return "Location is required";
  if (data.location_name.length > LOCATION_MAX) return "Location is too long";

  if (data.max_participants !== null) {
    if (
      !Number.isInteger(data.max_participants) ||
      data.max_participants < MAX_PARTICIPANTS_MIN ||
      data.max_participants > MAX_PARTICIPANTS_MAX
    ) {
      return `Spots must be between ${MAX_PARTICIPANTS_MIN} and ${MAX_PARTICIPANTS_MAX}`;
    }
  }

  if (
    data.lat !== null &&
    (!Number.isFinite(data.lat) || data.lat < -90 || data.lat > 90)
  )
    return "Invalid location";
  if (
    data.lng !== null &&
    (!Number.isFinite(data.lng) || data.lng < -180 || data.lng > 180)
  )
    return "Invalid location";

  const endError = endsAtError(data.starts_at, data.ends_at);
  if (endError) return endError;

  if (opts.requireFuture) {
    const t = new Date(data.starts_at).getTime();
    if (!Number.isFinite(t)) return "Invalid date";
    if (t <= Date.now()) return "Start time must be in the future";
  }

  return null;
}
