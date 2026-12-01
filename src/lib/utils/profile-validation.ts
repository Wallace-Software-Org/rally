// City rules, shared by the edit form and updateProfile so the two cannot
// drift. They live here rather than in the action because a "use server" file
// can only export async functions.

export const CITY_MAX = 40;

/**
 * Trims, and collapses an empty or all-whitespace value to null: profiles.city
 * is nullable and stores null for "not set", never an empty string.
 *
 * A non-string from an untrusted caller normalizes to null rather than
 * throwing, which is the same safe-to-store answer as a blank input.
 */
export function normalizeCity(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value.trim() || null;
}

/** Length cap, measured on the normalized value, so trailing space never counts. */
export function isValidCity(city: string | null): boolean {
  return city === null || city.length <= CITY_MAX;
}
