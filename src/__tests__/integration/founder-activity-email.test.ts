import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Covers the founder new-activity notice end to end: which creates trigger it
// (public only, never private or edits), that a failing send never fails the
// create, and that the send itself goes to FOUNDER_NOTIFY_EMAIL through the
// shared Resend path (so EMAIL_TEST_REDIRECT applies).

const {
  mockGetUser,
  mockFrom,
  revalidatePath,
  redirect,
  afterCallbacks,
  notifyFounderNewActivity,
  resendSend,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  afterCallbacks: [] as (() => Promise<void>)[],
  notifyFounderNewActivity: vi.fn(),
  resendSend: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
    rpc: vi.fn(),
  })),
}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect,
  RedirectType: { replace: "replace" },
}));
// Collect after() callbacks so each test can run them after the action returns,
// the way Next runs them after the response.
vi.mock("next/server", () => ({
  after: (cb: () => Promise<void>) => afterCallbacks.push(cb),
}));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: resendSend };
  },
}));

// The action tests swap notify for a spy; the send tests use the real one.
vi.mock("@/lib/email/notify", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/email/notify")>();
  return { ...real, notifyFounderNewActivity };
});

import { createActivity, updateActivity } from "@/lib/actions/activities";
import { WAIVERS } from "@/lib/waivers";
import { FOUNDER_NOTIFY_EMAIL } from "@/lib/legal";
import { fakeWaiverTable } from "@/test/fake-waiver-table";

const futureIso = () => new Date(Date.now() + 3 * 24 * 3_600_000).toISOString();
function validActivity(over: Record<string, unknown> = {}) {
  return {
    sport: "running",
    title: "Morning run",
    description: "An easy pace along the canal, all levels welcome.",
    starts_at: futureIso(),
    ends_at: null,
    visibility: "public" as const,
    max_participants: 6,
    skill_level: "All levels",
    external_link: null,
    location_name: "Papago Park",
    lat: 33.45,
    lng: -111.95,
    ...over,
  };
}

function serveCreateTables() {
  const waivers = fakeWaiverTable([
    { user_id: "host-1", waiver_type: "host", version: WAIVERS.host.version },
  ]);
  const update = vi.fn(() => {
    const chain = { eq: () => chain, then: (r: (v: unknown) => unknown) => r({ error: null }) };
    return chain;
  });
  mockFrom.mockImplementation((table: string) => {
    if (table === "waiver_acceptances") return waivers.query();
    if (table === "activities")
      return {
        insert: () => ({
          select: () => ({
            single: () => Promise.resolve({ data: { id: "new-1" }, error: null }),
          }),
        }),
        update,
      };
    if (table === "participants")
      return { insert: () => Promise.resolve({ error: null }) };
    throw new Error(`unexpected table ${table}`);
  });
  return { update };
}

async function runAfter() {
  for (const cb of afterCallbacks.splice(0)) await cb();
}

beforeEach(() => {
  vi.clearAllMocks();
  afterCallbacks.length = 0;
  mockGetUser.mockResolvedValue({ data: { user: { id: "host-1" } } });
});

describe("createActivity founder notice", () => {
  it("sends the notice for a public create", async () => {
    serveCreateTables();
    const input = validActivity();

    await createActivity(input);
    await runAfter();

    expect(notifyFounderNewActivity).toHaveBeenCalledTimes(1);
    expect(notifyFounderNewActivity).toHaveBeenCalledWith(
      expect.anything(),
      {
        id: "new-1",
        title: "Morning run",
        sport: "running",
        startsAt: input.starts_at,
        locationName: "Papago Park",
        maxParticipants: 6,
      },
      "host-1",
    );
  });

  it("treats a missing visibility as public", async () => {
    serveCreateTables();
    await createActivity(validActivity({ visibility: undefined }));
    await runAfter();
    expect(notifyFounderNewActivity).toHaveBeenCalledTimes(1);
  });

  it("does not send for a private create", async () => {
    serveCreateTables();
    await createActivity(validActivity({ visibility: "private" }));
    await runAfter();
    expect(afterCallbacks).toHaveLength(0);
    expect(notifyFounderNewActivity).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalled();
  });

  it("does not send for an edit", async () => {
    const { update } = serveCreateTables();
    const res = await updateActivity("a1", validActivity());
    await runAfter();
    expect(res).toEqual({ error: null });
    expect(update).toHaveBeenCalled();
    expect(notifyFounderNewActivity).not.toHaveBeenCalled();
  });

  it("still creates and redirects when the send throws, and logs the error", async () => {
    serveCreateTables();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    notifyFounderNewActivity.mockRejectedValueOnce(new Error("resend down"));

    await createActivity(validActivity());
    expect(redirect).toHaveBeenCalledWith(
      "/activity/new-1?posted=true",
      "replace",
    );
    await expect(runAfter()).resolves.toBeUndefined();

    expect(consoleError).toHaveBeenCalledWith(
      "[email] founder new activity notice failed",
      expect.any(Error),
    );
    consoleError.mockRestore();
  });
});

describe("notifyFounderNewActivity send", () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    process.env.RESEND_API_KEY = "re_test";
    resendSend.mockResolvedValue({ data: { id: "m1" }, error: null });
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.restoreAllMocks();
  });

  async function realNotify() {
    const real = await vi.importActual<typeof import("@/lib/email/notify")>(
      "@/lib/email/notify",
    );
    const profileQuery = {
      select: () => profileQuery,
      eq: () => profileQuery,
      maybeSingle: () =>
        Promise.resolve({
          data: { full_name: "Dana Ortiz", username: "dana" },
          error: null,
        }),
    };
    const supabase = { from: vi.fn(() => profileQuery) };
    await real.notifyFounderNewActivity(
      supabase as never,
      {
        id: "new-1",
        title: "Morning run",
        sport: "running",
        startsAt: "2026-08-15T02:00:00Z",
        locationName: "Papago Park",
        maxParticipants: 6,
      },
      "host-1",
    );
    return supabase;
  }

  it("emails FOUNDER_NOTIFY_EMAIL with the activity details", async () => {
    delete process.env.EMAIL_TEST_REDIRECT;
    const supabase = await realNotify();

    expect(supabase.from).toHaveBeenCalledWith("profiles");
    expect(resendSend).toHaveBeenCalledTimes(1);
    const [payload, options] = resendSend.mock.calls[0];
    expect(payload.to).toBe(FOUNDER_NOTIFY_EMAIL);
    expect(payload.subject).toBe("New activity: Morning run");
    expect(payload.text).toContain("Host: Dana Ortiz (@dana)");
    expect(options).toEqual({ idempotencyKey: "founder-new:new-1" });
  });

  it("respects EMAIL_TEST_REDIRECT", async () => {
    process.env.EMAIL_TEST_REDIRECT = "test@example.com";
    await realNotify();

    const [payload] = resendSend.mock.calls[0];
    expect(payload.to).toBe("test@example.com");
    expect(payload.subject).toBe(
      `[test -> ${FOUNDER_NOTIFY_EMAIL}] New activity: Morning run`,
    );
  });

  it("does not throw when Resend throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    resendSend.mockRejectedValueOnce(new Error("network"));
    await expect(realNotify()).resolves.toBeDefined();
  });
});
