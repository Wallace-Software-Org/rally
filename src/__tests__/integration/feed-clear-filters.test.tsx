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

// Viewer in Phoenix; the only activity is in Los Angeles (~360 mi), so the
// 100 mi first-load default hides it and the feed shows the Clear filters state.
const PHOENIX = { lat: 33.45, lng: -112.07 };

const farActivity: ActivityWithParticipants = {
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

function renderFeed() {
  return render(
    <ActivityFeed
      activities={[farActivity]}
      userId={null}
      participantWaiverAccepted={false}
      userActivities={[]}
      profileLat={PHOENIX.lat}
      profileLng={PHOENIX.lng}
    />,
  );
}

describe("Clear filters", () => {
  it("starts at the 100 mi default on first load", () => {
    renderFeed();
    expect(screen.getAllByRole("button", { name: "100 mi" }).length).toBeGreaterThan(0);
    expect(screen.queryByText(farActivity.title)).toBeNull();
  });

  it("resets Distance to Any distance, not the 100 mi default", () => {
    renderFeed();
    fireEvent.click(screen.getAllByRole("button", { name: "Clear filters" })[0]);

    expect(screen.queryAllByRole("button", { name: "100 mi" })).toHaveLength(0);
    expect(screen.getAllByRole("button", { name: "Any distance" }).length).toBeGreaterThan(0);
    expect(screen.getAllByText(farActivity.title).length).toBeGreaterThan(0);
  });
});

describe("Mobile filter bar", () => {
  it("pins the view toggle outside the scrolling pills, no affordance when they fit", () => {
    const { container } = renderFeed();
    const slot = container.querySelector("[data-view-toggle-slot]") as HTMLElement;
    const fade = container.querySelector("[data-pill-fade]") as HTMLElement;
    const scroller = fade.previousElementSibling as HTMLElement;

    // The toggle sits beside the scroller, never inside it.
    expect(scroller).toHaveClass("overflow-x-auto");
    expect(scroller.contains(slot)).toBe(false);
    expect(slot).toHaveClass("flex-none");
    expect(slot.parentElement).toBe(scroller.parentElement!.parentElement);

    // jsdom lays nothing out, so the pills "fit": fade and divider hidden.
    expect(fade).toHaveClass("opacity-0");
    expect(slot).toHaveClass("border-transparent");
  });
});
