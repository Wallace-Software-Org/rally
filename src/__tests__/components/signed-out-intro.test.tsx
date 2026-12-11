import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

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

const HEADLINE = "Hobbies are better with people.";
const SUBLINE = "See who's running or hiking near you. Join in, or post your own.";

function renderFeed(userId: string | null) {
  return render(
    <ActivityFeed
      activities={[]}
      userId={userId}
      participantWaiverAccepted={false}
      userActivities={[]}
      profileLat={null}
      profileLng={null}
    />,
  );
}

describe("signed-out feed intro", () => {
  it("renders for signed-out visitors, mobile and desktop copy", () => {
    renderFeed(null);
    const mobile = screen.getByTestId("signed-out-intro-mobile");
    const desktop = screen.getByTestId("signed-out-intro-desktop");

    expect(within(mobile).getByRole("heading", { name: HEADLINE })).toBeInTheDocument();
    expect(within(mobile).getByText(SUBLINE)).toBeInTheDocument();
    expect(within(desktop).getByRole("heading", { name: HEADLINE })).toBeInTheDocument();
    expect(within(desktop).getByText(SUBLINE)).toBeInTheDocument();
  });

  it("renders the same subtext in both variants", () => {
    renderFeed(null);
    const sub = (id: string) =>
      within(screen.getByTestId(id)).getByText(/near you/).textContent;
    expect(sub("signed-out-intro-mobile")).toBe(SUBLINE);
    expect(sub("signed-out-intro-desktop")).toBe(sub("signed-out-intro-mobile"));
    expect(screen.queryByText(/already going/)).toBeNull();
  });

  it("has no button", () => {
    renderFeed(null);
    for (const id of ["signed-out-intro-mobile", "signed-out-intro-desktop"]) {
      expect(within(screen.getByTestId(id)).queryByRole("button")).toBeNull();
      expect(within(screen.getByTestId(id)).queryByRole("link")).toBeNull();
    }
  });

  it("sits in the mobile tree on mobile and is xl-only otherwise", () => {
    renderFeed(null);
    expect(screen.getByTestId("signed-out-intro-mobile")).toHaveClass("xl:hidden");
    expect(screen.getByTestId("signed-out-intro-desktop").closest(".xl\\:flex")).not.toBeNull();
  });

  it("comes before the filter pills in both trees", () => {
    renderFeed(null);
    const mobile = screen.getByTestId("signed-out-intro-mobile");
    const desktop = screen.getByTestId("signed-out-intro-desktop");
    // The next sibling of each intro is the filter bar holding the pills.
    expect(mobile.nextElementSibling).toHaveClass("border-b");
    expect(desktop.nextElementSibling).toHaveClass("border-b");
  });

  it("replaces the old teal sign-in banner", () => {
    renderFeed(null);
    expect(screen.queryByText(/save your spot/i)).toBeNull();
  });

  it("is absent for signed-in users", () => {
    renderFeed("u1");
    expect(screen.queryByText(HEADLINE)).toBeNull();
    expect(screen.queryByTestId("signed-out-intro-mobile")).toBeNull();
    expect(screen.queryByTestId("signed-out-intro-desktop")).toBeNull();
  });
});
