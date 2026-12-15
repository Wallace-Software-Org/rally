// The fixed activity list. Display names here; stored lowercase on activities.
// "All" is a filter sentinel, not an activity. Slated to move to a Supabase
// lookup table once stable.
//
// "Other" is not selectable anywhere and fails validation. It survives only as
// an internal fallback: any stored value not in the list (a removed activity,
// or an old "other" row) renders via toKnownSport as the gray Other pill
// (tag-neutral), so old rows keep rendering without a migration. Listed
// activities render teal (tag-teal).
export const SPORTS_LIST = [
  "All",
  // Grouped in threes on purpose: the 3-column pickers (Edit profile,
  // onboarding) read as four related rows.
  "Running",
  "Hiking",
  "Walking",
  "Pickleball",
  "Tennis",
  "Padel",
  "Yoga",
  "Pilates",
  "Climbing",
  "Cycling",
  "Golf",
  "Paddleboard",
];

export const OTHER_SPORT = "other";

// Lowercase keys of every selectable activity (no "All", no "other").
export const SPORT_KEYS: ReadonlySet<string> = new Set(
  SPORTS_LIST.filter((s) => s !== "All").map((s) => s.toLowerCase()),
);

export function isKnownSport(sport: string): boolean {
  return SPORT_KEYS.has(sport.trim().toLowerCase());
}

// The lowercase key to render for a stored value: itself when listed,
// otherwise the internal "other" fallback.
export function toKnownSport(sport: string): string {
  const key = sport.trim().toLowerCase();
  return SPORT_KEYS.has(key) ? key : OTHER_SPORT;
}

export function isOtherSport(sport: string): boolean {
  return toKnownSport(sport) === OTHER_SPORT;
}

export function getSportLabel(sport: string): string {
  const key = toKnownSport(sport);
  return key.charAt(0).toUpperCase() + key.slice(1);
}

// Canonical activity keys are lowercase, matching activities.sport.
// profiles.sports may hold display names ("Running", from older onboarding
// saves) or duplicates; save paths run this before validation so only keys are
// written. Order is kept, first occurrence wins.
export function normalizeSportKeys(sports: readonly string[]): string[] {
  return [...new Set(sports.map((s) => s.trim().toLowerCase()))];
}

// The one read helper for profiles.sports wherever it is shown or compared to
// activity values: canonical keys, minus anything no longer in the list (so a
// removed activity drops on the next profile save).
export function profileSportKeys(sports: readonly string[]): string[] {
  return normalizeSportKeys(sports).filter((key) => SPORT_KEYS.has(key));
}
