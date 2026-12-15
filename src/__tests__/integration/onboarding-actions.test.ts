import { describe, it, expect, vi, beforeEach } from "vitest";

// A tiny in-memory profiles table: taken usernames plus the caller's own row.
const { db, upsert } = vi.hoisted(() => {
  const db = {
    taken: new Set<string>(),
    existingUsername: null as string | null,
    // Usernames that collide at write time (a racing signup).
    raceOn: new Set<string>(),
  };
  const upsert = vi.fn(async (row: Record<string, unknown>) => {
    const u = row.username as string;
    if (db.raceOn.has(u)) {
      return { error: { code: "23505", message: "duplicate key" } };
    }
    return { error: null };
  });
  return { db, upsert };
});

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: () => ({
      select: () => ({
        eq: (col: string, val: string) => ({
          maybeSingle: async () => {
            if (col === "id") {
              return {
                data: db.existingUsername ? { username: db.existingUsername } : null,
              };
            }
            return { data: db.taken.has(val) ? { id: "someone" } : null };
          },
        }),
      }),
      upsert,
    }),
  })),
}));

import { createProfile } from "@/app/(auth)/onboarding/actions";
import { USERNAME_RE } from "@/lib/utils/username";

const base = { full_name: "Jane Smith", bio: "", instagram_handle: "" };
const saved = () => upsert.mock.calls.at(-1)![0] as Record<string, unknown>;

beforeEach(() => {
  upsert.mockClear();
  db.taken.clear();
  db.raceOn.clear();
  db.existingUsername = null;
});

describe("createProfile activities", () => {
  it("saves lowercase keys matching activities.sport", async () => {
    const res = await createProfile({ ...base, sports: ["Running", " HIKING ", "running"] });
    expect(res.error).toBeUndefined();
    expect(saved()).toMatchObject({ sports: ["running", "hiking"] });
  });

  it("rejects activities not in the list after normalizing, without writing", async () => {
    const res = await createProfile({ ...base, sports: ["Running", "Camping"] });
    expect(res.error).toBe("Choose activities from the list");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("accepts the newly listed activities", async () => {
    const res = await createProfile({
      ...base,
      sports: ["Padel", "Yoga", "Pilates", "Climbing"],
    });
    expect(res.error).toBeUndefined();
    expect(saved()).toMatchObject({ sports: ["padel", "yoga", "pilates", "climbing"] });
  });
});

describe("createProfile generated username", () => {
  it("derives it from the display name", async () => {
    await createProfile({ ...base, sports: ["running"] });
    expect(saved().username).toBe("janesmith");
    expect(saved().full_name).toBe("Jane Smith");
  });

  it("skips taken names with a numeric suffix", async () => {
    db.taken.add("janesmith");
    db.taken.add("janesmith2");
    await createProfile({ ...base, sports: ["running"] });
    expect(saved().username).toBe("janesmith3");
  });

  it("falls back to a random suffix when 2 to 99 are all taken", async () => {
    db.taken.add("janesmith");
    for (let i = 2; i <= 99; i++) db.taken.add(`janesmith${i}`);
    await createProfile({ ...base, sports: ["running"] });
    const u = saved().username as string;
    expect(u).toMatch(/^janesmith-[0-9a-f]{6}$/);
    expect(u).toMatch(USERNAME_RE);
  });

  it("retries with a random suffix when a racing signup takes the name", async () => {
    db.raceOn.add("janesmith");
    const res = await createProfile({ ...base, sports: ["running"] });
    expect(res.error).toBeUndefined();
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(saved().username).toMatch(/^janesmith-[0-9a-f]{6}$/);
  });

  it("uses a valid fallback for names with no usable characters", async () => {
    await createProfile({ ...base, full_name: "李", sports: ["running"] });
    expect(saved().username).toBe("rallier");
    expect(saved().username).toMatch(USERNAME_RE);
  });

  it("caps long names at 20 characters", async () => {
    await createProfile({
      ...base,
      full_name: "Bartholomew Montgomery-Smythe",
      sports: ["running"],
    });
    expect(saved().username).toBe("bartholomewmontgomer");
    expect((saved().username as string).length).toBe(20);
  });

  it("keeps the existing username on a repeat visit", async () => {
    db.existingUsername = "jane-custom";
    await createProfile({ ...base, sports: ["running"] });
    expect(saved().username).toBe("jane-custom");
  });

  it("requires a display name", async () => {
    const res = await createProfile({ ...base, full_name: "  ", sports: ["running"] });
    expect(res.error).toBe("Display name is required");
    expect(upsert).not.toHaveBeenCalled();
  });
});
