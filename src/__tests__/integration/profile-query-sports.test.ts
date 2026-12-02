import { describe, it, expect, vi } from "vitest";

const { row } = vi.hoisted(() => ({ row: { value: null as unknown } }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    from: () => ({
      select: () => ({ eq: () => ({ single: async () => ({ data: row.value }) }) }),
    }),
  })),
}));

import { getProfileById } from "@/lib/queries/profiles";

describe("getProfileById sports", () => {
  it("reads an onboarding-saved row as canonical keys", async () => {
    row.value = { id: "u1", sports: ["Running", "Hiking", "Gym"] };
    expect((await getProfileById("u1"))?.sports).toEqual(["running", "hiking"]);
  });

  it("keeps a null sports column null", async () => {
    row.value = { id: "u1", sports: null };
    expect((await getProfileById("u1"))?.sports).toBeNull();
  });
});
