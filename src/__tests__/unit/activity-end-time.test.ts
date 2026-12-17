import { describe, it, expect } from "vitest";
import {
  autoEndTime,
  endTimeError,
  LAST_END_TIME,
} from "@/lib/utils/activity-validation";

describe("autoEndTime", () => {
  it("adds the duration within the day", () => {
    expect(autoEndTime("09:00", 60)).toBe("10:00");
    expect(autoEndTime("21:00", 150)).toBe("23:30");
  });

  it("caps at 11:59 PM instead of wrapping past midnight", () => {
    expect(autoEndTime("23:30", 60)).toBe(LAST_END_TIME);
    expect(autoEndTime("23:00", 120)).toBe("23:59");
    expect(endTimeError("23:30", autoEndTime("23:30", 60))).toBeNull();
  });

  it("lands exactly on 11:59 PM without capping", () => {
    expect(autoEndTime("22:59", 60)).toBe("23:59");
  });

  it("leaves no valid end for an 11:59 PM start", () => {
    expect(autoEndTime("23:59", 60)).toBe("23:59");
    expect(endTimeError("23:59", autoEndTime("23:59", 60))).toBe(
      "End time must be after start time.",
    );
  });
});
