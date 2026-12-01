// The fixed activity list. Display names here; stored lowercase on activities.
// "All" is a filter sentinel, not an activity. Slated to move to a Supabase
// lookup table once stable.
//
// Pill colors: every listed activity renders tag-teal; "Other" renders
// tag-neutral (gray). Stored values that are no longer in the list (a removed
// activity, e.g. Boxing) fall back to "other" everywhere via toKnownSport, so
// old rows keep rendering without a migration.
export const SPORTS_LIST = [
  "All",
  "Running",
  "Walking",
  "Hiking",
  "Camping",
  "Gym",
  "Yoga",
  "Cycling",
  "Pickleball",
  "Tennis",
  "Swimming",
  "Soccer",
  "Basketball",
  "Golf",
  "Pilates",
  "Paddleboard",
  "Other",
];

export const OTHER_SPORT = "other";

// Lowercase keys of every real activity (no "All").
export const SPORT_KEYS: ReadonlySet<string> = new Set(
  SPORTS_LIST.filter((s) => s !== "All").map((s) => s.toLowerCase()),
);

export function isKnownSport(sport: string): boolean {
  return SPORT_KEYS.has(sport.trim().toLowerCase());
}

// The lowercase key to render for a stored value: itself when listed,
// otherwise "other".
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

// Drops entries that are no longer in the list (profiles.sports may still hold
// a removed activity). Keeps the stored spelling of the ones that remain.
export function filterKnownSports(sports: readonly string[]): string[] {
  return sports.filter(isKnownSport);
}
