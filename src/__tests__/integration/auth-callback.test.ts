import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { USERNAME_RE } from "@/lib/utils/username";

const { mockExchangeCode, mockGetUser, mockMaybeSingle, mockInsert, takenUsernames } =
  vi.hoisted(() => ({
    mockExchangeCode: vi.fn(),
    mockGetUser: vi.fn(),
    // The "does this user have a profile" lookup (by id).
    mockMaybeSingle: vi.fn(),
    mockInsert: vi.fn(),
    // Usernames already in profiles, for the generator's availability check.
    takenUsernames: new Set<string>(),
  }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      exchangeCodeForSession: mockExchangeCode,
      getUser: mockGetUser,
    },
    from: vi.fn(() => ({
      select: () => ({
        eq: (col: string, val: string) => ({
          maybeSingle:
            col === "username"
              ? async () => ({ data: takenUsernames.has(val) ? { id: "other" } : null })
              : mockMaybeSingle,
        }),
      }),
      insert: mockInsert,
    })),
  })),
}));

import { GET } from "@/app/auth/callback/route";

function requestFor(params: Record<string, string>): NextRequest {
  const url = new URL("https://rallytime.xyz/auth/callback");
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return { url: url.toString() } as unknown as NextRequest;
}

function locationOf(response: Response): string | null {
  return response.headers.get("location");
}

beforeEach(() => {
  vi.clearAllMocks();
  takenUsernames.clear();
  mockExchangeCode.mockResolvedValue({ error: null });
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
  // Existing profile by default: most tests here are about a returning user.
  mockMaybeSingle.mockResolvedValue({ data: { id: "user-1" } });
});

describe("auth callback return path", () => {
  it("returns an existing, signed-in user to a plain activity return (the private gate), not the feed", async () => {
    const res = await GET(requestFor({ code: "abc", next: "/activity/act-1" }));
    expect(locationOf(res)).toBe("https://rallytime.xyz/activity/act-1");
  });

  it("still returns to the activity and opens the join modal when join=true (quick-join, unaffected by the fix)", async () => {
    const res = await GET(
      requestFor({ code: "abc", next: "/activity/act-1", join: "true" }),
    );
    expect(locationOf(res)).toBe("https://rallytime.xyz/activity/act-1?join=true");
  });

  it("falls back to the feed when there is no return path", async () => {
    const res = await GET(requestFor({ code: "abc" }));
    expect(locationOf(res)).toBe("https://rallytime.xyz/");
  });

  it("ignores a next outside /activity, so it cannot be used as an open redirect", async () => {
    const res = await GET(
      requestFor({ code: "abc", next: "https://evil.example.com" }),
    );
    expect(locationOf(res)).toBe("https://rallytime.xyz/");
  });

  it("sends a brand new user (no profile yet) to onboarding even with a plain activity return", async () => {
    mockMaybeSingle.mockResolvedValue({ data: null });
    const res = await GET(requestFor({ code: "abc", next: "/activity/act-1" }));
    expect(locationOf(res)).toBe("https://rallytime.xyz/onboarding");
  });

  it("still fast-tracks a brand new user straight to the activity via quick-join (unaffected by the fix)", async () => {
    mockMaybeSingle.mockResolvedValue({ data: null });
    mockInsert.mockResolvedValue({ error: null });
    const res = await GET(
      requestFor({ code: "abc", next: "/activity/act-1", join: "true" }),
    );
    expect(locationOf(res)).toBe("https://rallytime.xyz/activity/act-1?join=true");
    expect(mockInsert).toHaveBeenCalled();
  });

  it("sends back to login with an error flag when the code exchange fails", async () => {
    mockExchangeCode.mockResolvedValue({ error: { message: "bad code" } });
    const res = await GET(requestFor({ code: "abc", next: "/activity/act-1" }));
    expect(locationOf(res)).toBe("https://rallytime.xyz/login?error=auth");
  });
});

describe("quick-join signup profile", () => {
  const quickJoin = () =>
    GET(requestFor({ code: "abc", next: "/activity/act-1", join: "true" }));
  const withName = (full_name: string | undefined) =>
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", user_metadata: full_name ? { full_name } : {} } },
    });
  const inserted = () =>
    mockInsert.mock.calls.at(-1)![0] as { id: string; full_name: string | null; username: string };

  beforeEach(() => {
    // Brand new user: no profile row yet.
    mockMaybeSingle.mockResolvedValue({ data: null });
    mockInsert.mockResolvedValue({ error: null });
  });

  it("skips a taken name and still lands on the activity", async () => {
    withName("Jane Smith");
    takenUsernames.add("janesmith");
    const res = await quickJoin();
    expect(inserted().username).toBe("janesmith2");
    expect(inserted().username).toMatch(USERNAME_RE);
    expect(locationOf(res)).toBe("https://rallytime.xyz/activity/act-1?join=true");
  });

  it("caps a long name at 20 characters", async () => {
    withName("Bartholomew Montgomery-Smythe the Third");
    await quickJoin();
    expect(inserted().username).toBe("bartholomewmontgomer");
    expect(inserted().username).toMatch(USERNAME_RE);
    expect(inserted().full_name).toBe("Bartholomew Montgomery-Smythe the Third");
  });

  it.each(["李明", "Al", undefined])(
    "gives a short or non-Latin name (%s) a valid username",
    async (name) => {
      withName(name);
      const res = await quickJoin();
      expect(inserted().username).toBe("rallier");
      expect(inserted().username).toMatch(USERNAME_RE);
      expect(locationOf(res)).toBe("https://rallytime.xyz/activity/act-1?join=true");
    },
  );

  it("retries with a random suffix when a racing signup takes the name", async () => {
    withName("Jane Smith");
    mockInsert
      .mockResolvedValueOnce({ error: { code: "23505", message: "duplicate key" } })
      .mockResolvedValueOnce({ error: null });
    const res = await quickJoin();
    expect(mockInsert).toHaveBeenCalledTimes(2);
    expect(inserted().username).toMatch(/^janesmith-[0-9a-f]{6}$/);
    expect(locationOf(res)).toBe("https://rallytime.xyz/activity/act-1?join=true");
  });

  it("logs and falls back to onboarding when the insert keeps failing", async () => {
    withName("Jane Smith");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mockInsert.mockResolvedValue({ error: { code: "23505", message: "duplicate key" } });
    const res = await quickJoin();
    expect(mockInsert).toHaveBeenCalledTimes(3);
    expect(log).toHaveBeenCalledWith(
      "Quick-join profile insert failed",
      expect.objectContaining({ userId: "user-1", code: "23505" }),
    );
    expect(locationOf(res)).toBe(
      "https://rallytime.xyz/onboarding?next=%2Factivity%2Fact-1",
    );
    log.mockRestore();
  });

  it("does not retry a non-unique error, and still never continues without a profile", async () => {
    withName("Jane Smith");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mockInsert.mockResolvedValue({ error: { code: "42501", message: "rls" } });
    const res = await quickJoin();
    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalled();
    expect(locationOf(res)).toContain("/onboarding");
    log.mockRestore();
  });
});
