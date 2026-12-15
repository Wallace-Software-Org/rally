import { describe, it, expect } from "vitest";
import {
  SPORTS_LIST,
  SPORT_KEYS,
  normalizeSportKeys,
  profileSportKeys,
  getSportLabel,
  isKnownSport,
  isOtherSport,
  toKnownSport,
} from "@/lib/utils/sport-config";
import { isValidSport } from "@/lib/utils/activity-validation";
import { getInvitePhrase } from "@/lib/utils/invite-phrase";

const ACTIVITIES = [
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

const REMOVED = [
  "boxing",
  "gym",
  "camping",
  "swimming",
  "soccer",
  "basketball",
  "other",
];

describe("SPORTS_LIST", () => {
  it("is All followed by the twelve activities, in order", () => {
    expect(SPORTS_LIST).toEqual(["All", ...ACTIVITIES]);
  });

  it("offers no Other option", () => {
    expect(SPORTS_LIST).not.toContain("Other");
    expect(SPORT_KEYS.has("other")).toBe(false);
  });

  it.each(REMOVED)("does not list %s", (key) => {
    expect(SPORT_KEYS.has(key)).toBe(false);
  });
});

describe("unlisted activity fallback", () => {
  it.each(REMOVED)("renders stored %s as the internal Other", (key) => {
    expect(toKnownSport(key)).toBe("other");
    expect(isOtherSport(key)).toBe(true);
    expect(getSportLabel(key)).toBe("Other");
  });

  it("is case and whitespace insensitive", () => {
    expect(toKnownSport(" Boxing ")).toBe("other");
    expect(toKnownSport(" Camping ")).toBe("other");
    expect(toKnownSport("Pilates")).toBe("pilates");
  });

  it("keeps listed activities as themselves", () => {
    for (const label of ACTIVITIES) {
      const key = label.toLowerCase();
      expect(toKnownSport(key)).toBe(key);
      expect(isOtherSport(key)).toBe(false);
      expect(getSportLabel(key)).toBe(label);
    }
  });
});

describe("share card invite phrases", () => {
  it.each([
    ["running", "Let's go running!"],
    ["hiking", "Let's go hiking!"],
    ["walking", "Let's go for a walk!"],
    ["pickleball", "Let's go play pickleball!"],
    ["tennis", "Let's go play tennis!"],
    ["padel", "Let's go play padel!"],
    ["yoga", "Let's do yoga!"],
    ["pilates", "Let's do Pilates!"],
    ["climbing", "Let's go climbing!"],
    ["cycling", "Let's go cycling!"],
    ["golf", "Let's go play golf!"],
    ["paddleboard", "Let's go paddleboarding!"],
  ])("%s reads %s", (key, phrase) => {
    expect(getInvitePhrase(key)).toBe(phrase);
  });

  it.each(REMOVED)("stored %s falls back to Let's go!", (key) => {
    expect(getInvitePhrase(key)).toBe("Let's go!");
  });
});

describe("canonical activity keys", () => {
  it("normalizeSportKeys lowercases, trims, and dedupes, keeping order", () => {
    expect(normalizeSportKeys(["Running", " HIKING ", "running", "Boxing"])).toEqual([
      "running",
      "hiking",
      "boxing",
    ]);
  });

  it("profileSportKeys returns canonical keys and drops unlisted entries", () => {
    expect(
      profileSportKeys(["Running", "Boxing", "camping", "Other", "Yoga", "RUNNING"]),
    ).toEqual(["running", "yoga"]);
    expect(profileSportKeys([])).toEqual([]);
    expect(isKnownSport("Gym")).toBe(false);
  });
});

describe("validation", () => {
  it.each(REMOVED)("rejects %s for new saves", (key) => {
    expect(isValidSport(key)).toBe(false);
    expect(isValidSport(key.toUpperCase())).toBe(false);
  });

  it.each(ACTIVITIES)("accepts %s", (label) => {
    expect(isValidSport(label)).toBe(true);
    expect(isValidSport(label.toLowerCase())).toBe(true);
  });
});
