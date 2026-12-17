import { describe, it, expect } from "vitest";
import {
  ACTIVITY_TIME_ZONE,
  activityDayKey,
  formatActivityDate,
  formatActivityTime,
  formatCardMeta,
  formatClock,
  formatDetailDate,
  formatUntil,
} from "@/lib/utils/format-time";

// Every in-app activity time renders in America/Phoenix (UTC-7, no DST), the
// same on the server and in any browser, so React never sees a hydration
// mismatch (#418). The test runner's own time zone must not matter.

// 2026-12-17 01:30 UTC is Dec 16, 6:30 PM in Phoenix: a different calendar day
// from UTC, the case that used to render differently server vs browser.
const EVENING = "2026-12-17T01:30:00.000Z";
// "now" = Dec 16, 9:00 AM Phoenix.
const NOW = Date.parse("2026-12-16T16:00:00.000Z");

describe("activity time formatter (America/Phoenix)", () => {
  it("pins the zone to America/Phoenix", () => {
    expect(ACTIVITY_TIME_ZONE).toBe("America/Phoenix");
  });

  it("formats the clock in Phoenix time with a plain space", () => {
    expect(formatClock(EVENING)).toBe("6:30 PM");
    // Never the narrow no-break space newer ICU builds emit.
    expect(formatClock(EVENING)).not.toMatch(/ /);
  });

  it("buckets the day by Phoenix, not UTC", () => {
    expect(activityDayKey(EVENING)).toBe("2026-12-16");
  });

  it('labels "Today" against the Phoenix day of now', () => {
    expect(formatActivityTime(EVENING, NOW)).toBe("Today · 6:30pm");
    expect(formatActivityDate(EVENING, NOW)).toEqual({
      time: "6:30 PM",
      date: "Today",
    });
  });

  it("uses the weekday and date when not today", () => {
    const tomorrow = NOW + 24 * 60 * 60 * 1000;
    expect(formatActivityTime(EVENING, tomorrow)).toBe("Wed · 6:30pm");
    expect(formatActivityDate(EVENING, tomorrow)).toEqual({
      time: "6:30 PM",
      date: "Wed · Dec 16",
    });
  });

  it("formats profile and detail dates in Phoenix", () => {
    expect(formatCardMeta(EVENING)).toEqual({
      date: "Dec 16, 2026",
      time: "6:30 PM",
    });
    expect(formatDetailDate(EVENING)).toBe("Wednesday, December 16 · 6:30 PM");
  });

  it('reads "until {end}" for a live activity', () => {
    expect(formatUntil("2026-12-17T03:00:00.000Z")).toBe("until 8:00 PM");
  });
});
