import { describe, it, expect } from "vitest";
import {
  SPORTS_LIST,
  SPORT_KEYS,
  filterKnownSports,
  getSportLabel,
  isKnownSport,
  isOtherSport,
  toKnownSport,
} from "@/lib/utils/sport-config";
import { isValidSport } from "@/lib/utils/activity-validation";
import { getInvitePhrase } from "@/lib/utils/invite-phrase";

describe("SPORTS_LIST", () => {
  it("no longer lists Boxing", () => {
    expect(SPORTS_LIST).not.toContain("Boxing");
    expect(SPORT_KEYS.has("boxing")).toBe(false);
  });

  it("lists Camping right after Hiking", () => {
    const i = SPORTS_LIST.indexOf("Hiking");
    expect(SPORTS_LIST[i + 1]).toBe("Camping");
    expect(SPORT_KEYS.has("camping")).toBe(true);
  });

  it("keeps All first and Other last", () => {
    expect(SPORTS_LIST[0]).toBe("All");
    expect(SPORTS_LIST.at(-1)).toBe("Other");
    expect(SPORT_KEYS.has("all")).toBe(false);
  });
});

describe("unlisted activity fallback", () => {
  it("maps a removed activity to other, any case", () => {
    expect(toKnownSport("boxing")).toBe("other");
    expect(toKnownSport(" Boxing ")).toBe("other");
    expect(isOtherSport("boxing")).toBe(true);
    expect(getSportLabel("boxing")).toBe("Other");
  });

  it("keeps listed activities as themselves", () => {
    expect(toKnownSport("Camping")).toBe("camping");
    expect(isOtherSport("camping")).toBe(false);
    expect(getSportLabel("pickleball")).toBe("Pickleball");
    expect(getSportLabel("camping")).toBe("Camping");
  });

  it("gives every listed activity a non-empty label", () => {
    for (const key of SPORT_KEYS) {
      expect(getSportLabel(key).toLowerCase()).toBe(key);
    }
  });

  it("falls back to the Other invite phrase on the share card", () => {
    expect(getInvitePhrase("boxing")).toBe("Let's go!");
    expect(getInvitePhrase("camping")).toBe("Let's go camping!");
  });
});

describe("profile sports", () => {
  it("drops unlisted entries and keeps the stored spelling of the rest", () => {
    expect(filterKnownSports(["Running", "Boxing", "camping"])).toEqual([
      "Running",
      "camping",
    ]);
    expect(isKnownSport("Boxing")).toBe(false);
  });
});

describe("validation", () => {
  it("rejects Boxing and accepts Camping for new saves", () => {
    expect(isValidSport("boxing")).toBe(false);
    expect(isValidSport("Boxing")).toBe(false);
    expect(isValidSport("camping")).toBe(true);
    expect(isValidSport("Camping")).toBe(true);
  });
});
