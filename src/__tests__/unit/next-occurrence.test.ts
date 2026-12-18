import { describe, it, expect } from "vitest";
import {
  nextWeeklyOccurrence,
  repeatStartsAt,
} from "@/lib/utils/next-occurrence";

// 2026-07-01 17:00 UTC is a Wednesday.
const WED_1700 = "2026-07-01T17:00:00.000Z";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const weekday = (iso: string) => new Date(iso).getUTCDay();

describe("nextWeeklyOccurrence", () => {
  it("advances a past date to the next future occurrence of the same weekday/time", () => {
    // now = Sunday 2026-07-05, so the next Wednesday 17:00 is 2026-07-08.
    const now = new Date("2026-07-05T12:00:00.000Z");
    const result = nextWeeklyOccurrence(WED_1700, now);
    expect(result).toBe("2026-07-08T17:00:00.000Z");
    expect(weekday(result)).toBe(weekday(WED_1700));
  });

  it("returns today when the weekday matches and the time is still ahead", () => {
    // now = Wednesday 2026-07-08 at 09:00, source time 17:00 is later today.
    const now = new Date("2026-07-08T09:00:00.000Z");
    expect(nextWeeklyOccurrence(WED_1700, now)).toBe("2026-07-08T17:00:00.000Z");
  });

  it("rolls to next week when the weekday matches but the time has passed", () => {
    // now = Wednesday 2026-07-08 at 18:00, past the 17:00 time.
    const now = new Date("2026-07-08T18:00:00.000Z");
    expect(nextWeeklyOccurrence(WED_1700, now)).toBe("2026-07-15T17:00:00.000Z");
  });

  it("rolls to next week when the instant equals now exactly", () => {
    const now = new Date(WED_1700);
    expect(nextWeeklyOccurrence(WED_1700, now)).toBe("2026-07-08T17:00:00.000Z");
  });

  it("never returns a past instant, even for very old sources", () => {
    const old = "2024-01-03T17:00:00.000Z"; // also a Wednesday
    const now = new Date("2026-07-05T12:00:00.000Z");
    const result = new Date(nextWeeklyOccurrence(old, now)).getTime();
    expect(result).toBeGreaterThan(now.getTime());
    expect(weekday(new Date(result).toISOString())).toBe(weekday(old));
    // A whole number of weeks after the source.
    expect((result - new Date(old).getTime()) % WEEK_MS).toBe(0);
  });
});

describe("repeatStartsAt", () => {
  // Sunday Dec 20 2026, 7:00 AM Phoenix (14:00 UTC), one hour long.
  const SUN = "2026-12-20T14:00:00.000Z";
  const source = (over: Record<string, unknown> = {}) => ({
    starts_at: SUN,
    ends_at: "2026-12-20T15:00:00.000Z",
    status: "open",
    ...over,
  });

  it("an upcoming source repeats exactly 7 days after its own start", () => {
    // Today (Fri Dec 18): the next occurrence would be Dec 20 itself.
    const now = new Date("2026-12-18T19:00:00.000Z");
    expect(repeatStartsAt(source(), now)).toBe("2026-12-27T14:00:00.000Z");
  });

  it("a live source repeats 7 days after its start, not today", () => {
    const now = new Date("2026-12-20T14:30:00.000Z");
    expect(repeatStartsAt(source(), now)).toBe("2026-12-27T14:00:00.000Z");
  });

  it("a live source with a null end (start + 1h) still counts as not ended", () => {
    const now = new Date("2026-12-20T14:59:00.000Z");
    expect(repeatStartsAt(source({ ends_at: null }), now)).toBe(
      "2026-12-27T14:00:00.000Z",
    );
  });

  it("an ended source keeps the next occurrence from now", () => {
    // Tuesday Dec 22: the next Sunday 7:00 AM is Dec 27.
    const now = new Date("2026-12-22T19:00:00.000Z");
    expect(repeatStartsAt(source(), now)).toBe(
      nextWeeklyOccurrence(SUN, now),
    );
    expect(repeatStartsAt(source(), now)).toBe("2026-12-27T14:00:00.000Z");
  });

  it("a cancelled source keeps the next occurrence from now, even if upcoming", () => {
    const now = new Date("2026-12-18T19:00:00.000Z");
    expect(repeatStartsAt(source({ status: "cancelled" }), now)).toBe(SUN);
  });

  it("chains a week at a time: Dec 20 -> Dec 27 -> Jan 3", () => {
    const now = new Date("2026-12-18T19:00:00.000Z");
    const second = repeatStartsAt(source(), now);
    const third = repeatStartsAt(
      source({
        starts_at: second,
        ends_at: new Date(Date.parse(second) + 3_600_000).toISOString(),
      }),
      now,
    );
    expect(second).toBe("2026-12-27T14:00:00.000Z");
    expect(third).toBe("2027-01-03T14:00:00.000Z");
    expect(weekday(third)).toBe(weekday(SUN));
  });
});
