import { describe, it, expect, vi, beforeEach } from "vitest";
import { fakeSupabase, type Tables } from "@/test/fake-supabase";

// The real count queries run against fixture rows through a fake query
// builder (src/test/fake-supabase.ts), so these assert what gets counted, not
// just which filters were called.

const { client } = vi.hoisted(() => ({
  client: { value: null as unknown },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => client.value),
}));

import {
  countAttendedActivities,
  countHostedActivities,
} from "@/lib/queries/activity-counts";
import { getProfileByUsername } from "@/lib/queries/profiles";
import { getActivityById } from "@/lib/queries/activities";

const NOW = Date.parse("2026-12-18T19:00:00.000Z");
const at = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();

const HOST = "host-1";
const GUEST = "guest-1";

type Timing = { starts_at: string; ends_at: string | null };
const upcoming: Timing = { starts_at: at(24), ends_at: at(25) };
const live: Timing = { starts_at: at(-0.5), ends_at: at(0.5) };
const ended: Timing = { starts_at: at(-3), ends_at: at(-2) };
// null ends_at counts as start + 1 hour.
const endedNullEnd: Timing = { starts_at: at(-1.5), ends_at: null };
const liveNullEnd: Timing = { starts_at: at(-0.5), ends_at: null };

let seq = 0;
function activity(
  creator: string,
  timing: Timing,
  status: "open" | "cancelled" = "open",
) {
  seq += 1;
  return {
    id: `a${seq}`,
    creator_id: creator,
    status,
    visibility: "public",
    title: `Activity ${seq}`,
    sport: "running",
    description: null,
    external_link: null,
    location_name: "Papago Park",
    max_participants: null,
    skill_level: null,
    lat: null,
    lng: null,
    ...timing,
  };
}

// Hosts auto-join their own activities; guests join with a participant row.
function tablesFor(
  acts: ReturnType<typeof activity>[],
  guestJoins: string[] = [],
): Tables {
  return {
    profiles: [
      { id: HOST, username: "host", full_name: "Host", avatar_url: null, city: null, bio: null, instagram_handle: null, sports: [] },
      { id: GUEST, username: "guest", full_name: "Guest", avatar_url: null, city: null, bio: null, instagram_handle: null, sports: [] },
    ],
    activities: acts,
    participants: [
      ...acts.map((a) => ({ id: `p-${a.id}-host`, activity_id: a.id, user_id: a.creator_id })),
      ...guestJoins.map((id) => ({ id: `p-${id}-guest`, activity_id: id, user_id: GUEST })),
    ],
  };
}

async function counts(tables: Tables, user: string) {
  // The queries take the typed client; the fake implements the parts they use.
  const supabase = fakeSupabase(tables) as unknown as Parameters<
    typeof countHostedActivities
  >[0];
  return {
    hosted: await countHostedActivities(supabase, user, NOW),
    attended: await countAttendedActivities(supabase, user, NOW),
  };
}

beforeEach(() => {
  seq = 0;
});

describe("profile Hosted / Attended counts", () => {
  it("a new user with one upcoming hosted activity shows 0 / 0", async () => {
    const tables = tablesFor([activity(HOST, upcoming)]);
    // Before: 1 hosted (any creation) and 1 attended (the host's auto-join).
    expect(await counts(tables, HOST)).toEqual({ hosted: 0, attended: 0 });
  });

  it("an ended hosted activity counts as Hosted only, never Attended", async () => {
    const tables = tablesFor([activity(HOST, ended)]);
    expect(await counts(tables, HOST)).toEqual({ hosted: 1, attended: 0 });
  });

  it("an ended activity joined as a guest counts as Attended", async () => {
    const a = activity(HOST, ended);
    const tables = tablesFor([a], [a.id]);
    expect(await counts(tables, GUEST)).toEqual({ hosted: 0, attended: 1 });
    expect(await counts(tables, HOST)).toEqual({ hosted: 1, attended: 0 });
  });

  it("treats a null ends_at as start + 1 hour", async () => {
    const done = activity(HOST, endedNullEnd);
    const going = activity(HOST, liveNullEnd);
    const tables = tablesFor([done, going], [done.id, going.id]);
    expect(await counts(tables, HOST)).toEqual({ hosted: 1, attended: 0 });
    expect(await counts(tables, GUEST)).toEqual({ hosted: 0, attended: 1 });
  });

  it("cancelled, live, and upcoming activities count toward neither", async () => {
    const acts = [
      activity(HOST, ended, "cancelled"),
      activity(HOST, live),
      activity(HOST, upcoming),
      activity(HOST, upcoming, "cancelled"),
    ];
    const tables = tablesFor(acts, acts.map((a) => a.id));
    expect(await counts(tables, HOST)).toEqual({ hosted: 0, attended: 0 });
    expect(await counts(tables, GUEST)).toEqual({ hosted: 0, attended: 0 });
  });

  it("counts a mix correctly", async () => {
    const hosted = [
      activity(HOST, ended),
      activity(HOST, ended),
      activity(HOST, ended, "cancelled"),
      activity(HOST, upcoming),
    ];
    const byGuest = [activity(GUEST, ended), activity(GUEST, upcoming)];
    const tables = tablesFor([...hosted, ...byGuest], [hosted[0].id, hosted[2].id, hosted[3].id]);
    expect(await counts(tables, HOST)).toEqual({ hosted: 2, attended: 0 });
    // Guest: hosted 1 ended of their own; attended only the open, ended one.
    expect(await counts(tables, GUEST)).toEqual({ hosted: 1, attended: 1 });
  });
});

describe("detail page hosted pill matches the profile", () => {
  it("getActivityById's hosted_count equals getProfileByUsername's", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    try {
      const acts = [
        activity(HOST, ended),
        activity(HOST, endedNullEnd),
        activity(HOST, ended, "cancelled"),
        activity(HOST, live),
        activity(HOST, upcoming),
      ];
      const tables = tablesFor(acts);
      client.value = fakeSupabase(tables, {
        get_activity_for_viewer: ({ p_activity_id }) =>
          tables.activities.filter((a) => a.id === p_activity_id),
        get_participants_for_viewer: ({ p_activity_id }) =>
          tables.participants.filter((p) => p.activity_id === p_activity_id),
      });

      const profile = await getProfileByUsername("host", null);
      const detail = await getActivityById(acts[4].id, null);

      expect(profile?.hosted_count).toBe(2);
      expect(detail).not.toBeNull();
      expect(detail).not.toBe("private");
      expect((detail as { hosted_count: number }).hosted_count).toBe(
        profile?.hosted_count,
      );
      expect(profile?.attended_count).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
