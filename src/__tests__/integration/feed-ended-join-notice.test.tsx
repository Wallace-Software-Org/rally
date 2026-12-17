import { describe, it, expect, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  within,
  waitFor,
  act,
} from "@testing-library/react";
import type { ActivityWithParticipants } from "@/types";
import { NOTICE_AUTO_DISMISS_MS } from "@/lib/brand";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn(), refresh }),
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
  joinActivity: vi.fn(async () => ({ ok: false, error: "This activity has ended" })),
  leaveActivity: vi.fn(),
}));
vi.mock("@/lib/actions/profiles", () => ({ updateUserLocation: vi.fn() }));
vi.mock("@/lib/actions/waivers", () => ({ acceptWaiver: vi.fn() }));

import ActivityFeed from "@/components/activities/activity-feed";
import { joinActivity } from "@/lib/actions/activities";

// Live as far as the client knows (it ends in a minute), but the server says
// it has ended by the time the join lands.
const almostOver: ActivityWithParticipants = {
  id: "act-1",
  creator_id: "host-1",
  title: "Sunset loop",
  sport: "running",
  location_name: "Papago Park",
  starts_at: new Date(Date.now() - 59 * 60 * 1000).toISOString(),
  ends_at: new Date(Date.now() + 60 * 1000).toISOString(),
  visibility: "public",
  max_participants: 6,
  skill_level: null,
  lat: 33.45,
  lng: -111.95,
  participants: [],
  host: null,
};

function feed(activities: ActivityWithParticipants[]) {
  return (
    <ActivityFeed
      activities={activities}
      userId="viewer-1"
      participantWaiverAccepted={true}
      userActivities={[]}
      profileLat={null}
      profileLng={null}
    />
  );
}

afterEach(() => vi.useRealTimers());

describe("feed: join that comes back ended", () => {
  it("shows a page-level notice that survives the refresh, then dismisses itself", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { rerender } = render(feed([almostOver]));

    // Join from the card, confirm in the modal.
    fireEvent.click(screen.getAllByRole("button", { name: "Join" })[0]);
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Join activity" }));

    await waitFor(() => expect(joinActivity).toHaveBeenCalled());
    expect(await screen.findByText("This activity just ended")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // The refresh re-seeds the feed without the ended activity: the card goes,
    // the notice stays.
    rerender(feed([]));
    expect(screen.queryAllByText("Sunset loop")).toHaveLength(0);
    expect(screen.getByText("This activity just ended")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(NOTICE_AUTO_DISMISS_MS);
    });
    expect(screen.queryByText("This activity just ended")).not.toBeInTheDocument();
  });

  it("can be dismissed by hand", async () => {
    render(feed([almostOver]));
    fireEvent.click(screen.getAllByRole("button", { name: "Join" })[0]);
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Join activity" }),
    );
    const notice = await screen.findByText("This activity just ended");
    fireEvent.click(
      within(notice.closest("[role=status]") as HTMLElement).getByRole("button", {
        name: "Dismiss",
      }),
    );
    expect(screen.queryByText("This activity just ended")).not.toBeInTheDocument();
  });
});
