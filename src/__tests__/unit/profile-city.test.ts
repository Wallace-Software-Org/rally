import { describe, it, expect } from "vitest";
import {
  CITY_MAX,
  isValidCity,
  normalizeCity,
} from "@/lib/utils/profile-validation";

// The rules themselves. updateProfile's use of them, including the row it
// writes, is covered in the profile-actions integration tests.
describe("normalizeCity", () => {
  it("trims the stored value", () => {
    expect(normalizeCity("  Scottsdale  ")).toBe("Scottsdale");
    expect(normalizeCity("Scottsdale")).toBe("Scottsdale");
  });

  it("turns an empty or blank value into null, never an empty string", () => {
    expect(normalizeCity("")).toBeNull();
    expect(normalizeCity("   ")).toBeNull();
    expect(normalizeCity("\t\n")).toBeNull();
  });

  it("normalizes a non-string from an untrusted caller to null", () => {
    expect(normalizeCity(undefined)).toBeNull();
    expect(normalizeCity(null)).toBeNull();
    expect(normalizeCity(42)).toBeNull();
    expect(normalizeCity(["Scottsdale"])).toBeNull();
  });

  it("keeps a city that is already within the cap untouched", () => {
    expect(normalizeCity("Paradise Valley")).toBe("Paradise Valley");
  });
});

describe("isValidCity", () => {
  it("accepts up to 40 characters", () => {
    expect(CITY_MAX).toBe(40);
    expect(isValidCity("a".repeat(CITY_MAX))).toBe(true);
    expect(isValidCity("Scottsdale")).toBe(true);
  });

  it("rejects more than 40 characters", () => {
    expect(isValidCity("a".repeat(CITY_MAX + 1))).toBe(false);
  });

  it("measures the cap after trimming, so padding never costs characters", () => {
    expect(isValidCity(normalizeCity(`  ${"a".repeat(CITY_MAX)}  `))).toBe(true);
  });

  it("accepts null, which is how an unset city is stored", () => {
    expect(isValidCity(null)).toBe(true);
  });
});
