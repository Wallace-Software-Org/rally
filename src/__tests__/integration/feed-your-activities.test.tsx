import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

// The feed page reads profiles.sports for the signed-in user. Older onboarding
// saved display names ("Running"); the page must hand the feed canonical keys
// so "Your activities" groups them correctly.
const { profileSports } = vi.hoisted(() => ({
  profileSports: { value: [] as string[] | null },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: { sports: profileSports.value } }),
        }),
      }),
    }),
    rpc: async () => ({ data: [] }),
  })),
}));
vi.mock("@/lib/queries/activities", () => ({ getActivities: vi.fn(async () => []) }));
vi.mock("@/lib/queries/waivers", () => ({ hasAcceptedWaiver: vi.fn(async () => false) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import HomePage from "@/app/(app)/page";
import { ActivitiesPicker } from "@/components/activities/activity-filters";

async function feedUserActivities(sports: string[] | null): Promise<string[]> {
  profileSports.value = sports;
  // Suspense > NowProvider > ActivityFeed
  const el = (await HomePage()) as React.ReactElement<{
    children: React.ReactElement<{
      children: React.ReactElement<{ userActivities: string[] }>;
    }>;
  }>;
  return el.props.children.props.children.props.userActivities;
}

const before = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("feed Your activities with an onboarding-saved profile", () => {
  it("passes canonical lowercase keys to the feed", async () => {
    expect(await feedUserActivities(["Running", "Hiking", "Camping", "running"])).toEqual([
      "running",
      "hiking",
    ]);
    expect(await feedUserActivities(null)).toEqual([]);
  });

  it("groups the saved activities under Your activities", async () => {
    const userActivities = await feedUserActivities(["Running", "Hiking"]);
    render(<ActivitiesPicker selected={[]} onChange={vi.fn()} userActivities={userActivities} />);
    fireEvent.click(screen.getByRole("button", { name: /Activities/ }));

    const yours = screen.getByText("Your activities");
    const other = screen.getByText("Other activities");
    const running = screen.getByRole("button", { name: "Running" });
    const hiking = screen.getByRole("button", { name: "Hiking" });
    const golf = screen.getByRole("button", { name: "Golf" });

    expect(before(yours, running) && before(running, other)).toBe(true);
    expect(before(yours, hiking) && before(hiking, other)).toBe(true);
    expect(before(other, golf)).toBe(true);
  });
});
