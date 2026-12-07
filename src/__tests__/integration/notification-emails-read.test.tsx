import { describe, it, expect, vi, beforeEach } from "vitest";

const { rpc, profileRow } = vi.hoisted(() => ({
  rpc: vi.fn(),
  profileRow: {
    value: {
      id: "u1",
      username: "jane",
      full_name: "Jane",
      avatar_url: null,
      city: null,
      bio: null,
      instagram_handle: null,
      sports: ["running"],
    } as Record<string, unknown>,
  },
}));
const selects: string[] = [];

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    rpc,
    from: () => ({
      select: (cols: string) => {
        selects.push(cols);
        return { eq: () => ({ single: async () => ({ data: profileRow.value }) }) };
      },
    }),
  })),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/components/profile/edit-profile-form", () => ({ default: () => null }));
vi.mock("@/components/ui/back-button", () => ({ default: () => null }));

import { getMyNotificationEmails } from "@/lib/queries/profiles";
import EditProfilePage from "@/app/(app)/profile/edit/page";
import { createClient } from "@/lib/supabase/server";

beforeEach(() => {
  rpc.mockReset();
  selects.length = 0;
});

describe("getMyNotificationEmails", () => {
  it("reads through get_my_notification_emails()", async () => {
    rpc.mockResolvedValue({ data: false });
    const supabase = await createClient();
    expect(await getMyNotificationEmails(supabase)).toBe(false);
    expect(rpc).toHaveBeenCalledWith("get_my_notification_emails");
  });

  it("defaults to true when there is no row or no session", async () => {
    rpc.mockResolvedValue({ data: null });
    const supabase = await createClient();
    expect(await getMyNotificationEmails(supabase)).toBe(true);
  });
});

describe("Edit profile page", () => {
  it("seeds notification_emails from the function, never a profiles select", async () => {
    rpc.mockResolvedValue({ data: false });
    const el = (await EditProfilePage()) as React.ReactElement<{
      children: React.ReactElement<{ profile: Record<string, unknown> }>[];
    }>;
    const form = el.props.children[1];
    expect(form.props.profile.notification_emails).toBe(false);
    expect(form.props.profile.username).toBe("jane");
    for (const cols of selects) {
      expect(cols).not.toMatch(/notification_emails|\blat\b|\blng\b/);
    }
    expect(selects.length).toBeGreaterThan(0);
  });
});
