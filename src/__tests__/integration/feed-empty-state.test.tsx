import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type { ActivityWithParticipants } from "@/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/lib/actions/activities", () => ({
  joinActivity: vi.fn(),
  leaveActivity: vi.fn(),
}));
vi.mock("@/lib/actions/profiles", () => ({ updateUserLocation: vi.fn() }));

import ActivityFeed from "@/components/activities/activity-feed";

function renderFeed(
  userId: string | null,
  activities: ActivityWithParticipants[] = [],
  coords: { lat: number; lng: number } | null = null,
) {
  return render(
    <ActivityFeed
      activities={activities}
      userId={userId}
      participantWaiverAccepted={false}
      userActivities={[]}
      profileLat={coords?.lat ?? null}
      profileLng={coords?.lng ?? null}
    />,
  );
}

describe("feed empty state", () => {
  it("signed out: invites the visitor to post, linking to sign up", () => {
    renderFeed(null);

    expect(screen.getAllByText("Nothing posted yet").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Be the first. Post a run, hike, or anything you're up for.")
        .length,
    ).toBeGreaterThan(0);
    // The old copy repeated the hero and offered no next step.
    expect(screen.queryByText(/Check back soon/)).not.toBeInTheDocument();

    const links = screen.getAllByRole("link", { name: "Post an activity" });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      // Same destination as the header's Sign up button.
      expect(link).toHaveAttribute("href", "/login");
      expect(link).toHaveClass("link-action", "text-sm");
    }
  });

  it("signed in: unchanged, with Post activity to the create form", () => {
    renderFeed("u1");

    expect(screen.getAllByText("Nothing posted yet").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Post what you are doing this week and see who comes along.")
        .length,
    ).toBeGreaterThan(0);
    for (const link of screen.getAllByRole("link", { name: "Post activity" })) {
      expect(link).toHaveAttribute("href", "/activity/new");
    }
    // The signed-out sign-up link is not offered (the signed-in page has its
    // own Post bar linking to the create form).
    for (const link of screen.queryAllByRole("link", { name: "Post an activity" })) {
      expect(link).not.toHaveAttribute("href", "/login");
    }
  });

  it("filtered out: unchanged, with Clear filters", () => {
    // An activity ~360 mi away is hidden by the 100 mi default radius.
    const far: ActivityWithParticipants = {
      id: "far-1",
      creator_id: "host-1",
      title: "Griffith Park loop",
      sport: "running",
      location_name: "Griffith Park",
      starts_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      ends_at: null,
      visibility: "public",
      max_participants: 6,
      skill_level: null,
      lat: 34.05,
      lng: -118.24,
      participants: [],
      host: null,
    };
    renderFeed(null, [far], { lat: 33.45, lng: -112.07 });

    expect(
      screen.getAllByText("No activities match your filters").length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText("Nothing posted yet")).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Clear filters" })[0]);
    expect(screen.getAllByText(far.title).length).toBeGreaterThan(0);
  });
});
