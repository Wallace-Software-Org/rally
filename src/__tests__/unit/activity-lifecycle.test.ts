import { describe, it, expect } from "vitest";
import {
  activityDurationMs,
  effectiveEndsAt,
  getActivityPhase,
  isActivityEnded,
  notEndedFilter,
} from "@/lib/utils/activity-lifecycle";

const NOW = Date.parse("2026-12-17T19:00:00.000Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

describe("getActivityPhase", () => {
  it("is upcoming before the start", () => {
    expect(getActivityPhase({ starts_at: at(10), ends_at: at(70) }, NOW)).toBe(
      "upcoming",
    );
  });

  it("is live from the start up to (not including) the end", () => {
    expect(getActivityPhase({ starts_at: at(0), ends_at: at(60) }, NOW)).toBe(
      "live",
    );
    expect(getActivityPhase({ starts_at: at(-59), ends_at: at(1) }, NOW)).toBe(
      "live",
    );
  });

  it("is ended at and after the end", () => {
    expect(getActivityPhase({ starts_at: at(-60), ends_at: at(0) }, NOW)).toBe(
      "ended",
    );
    expect(isActivityEnded({ starts_at: at(-120), ends_at: at(-60) }, NOW)).toBe(
      true,
    );
  });

  it("treats a null ends_at as start + 1 hour", () => {
    expect(getActivityPhase({ starts_at: at(-30), ends_at: null }, NOW)).toBe(
      "live",
    );
    expect(getActivityPhase({ starts_at: at(-60), ends_at: null }, NOW)).toBe(
      "ended",
    );
    expect(getActivityPhase({ starts_at: at(-61) }, NOW)).toBe("ended");
  });

  it("accepts a Date for now", () => {
    expect(
      getActivityPhase({ starts_at: at(-30), ends_at: at(30) }, new Date(NOW)),
    ).toBe("live");
  });

  it("treats an activity with no start time as upcoming", () => {
    expect(getActivityPhase({ starts_at: null, ends_at: null }, NOW)).toBe(
      "upcoming",
    );
  });
});

describe("effective end and duration", () => {
  it("uses ends_at when set, else start + 1 hour", () => {
    expect(effectiveEndsAt({ starts_at: at(0), ends_at: at(120) })).toBe(at(120));
    expect(effectiveEndsAt({ starts_at: at(0), ends_at: null })).toBe(at(60));
    expect(effectiveEndsAt({ starts_at: null, ends_at: null })).toBeNull();
  });

  it("measures the duration, defaulting to 1 hour", () => {
    expect(activityDurationMs({ starts_at: at(0), ends_at: at(150) })).toBe(
      150 * 60_000,
    );
    expect(activityDurationMs({ starts_at: at(0), ends_at: null })).toBe(
      60 * 60_000,
    );
  });
});

describe("notEndedFilter", () => {
  it("keeps future ends_at, or a null ends_at started within the last hour", () => {
    expect(notEndedFilter(NOW)).toBe(
      "ends_at.gt.2026-12-17T19:00:00.000Z,and(ends_at.is.null,starts_at.gt.2026-12-17T18:00:00.000Z)",
    );
  });
});
