import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import { ActivityCardDesktop } from "@/components/activities/activity-card";
import { resetParticipantWaiverOverride } from "@/hooks/use-participant-waiver";
import type { ActivityWithParticipants } from "@/types";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh }),
  usePathname: () => "/",
}));

// The join modal imports this server action; nothing here reaches it because the
// waiver is treated as already accepted.
vi.mock("@/lib/actions/waivers", () => ({ acceptWaiver: vi.fn() }));

// Tapping Join on the card opens the join modal; the join itself runs when the
// user confirms there.
function confirmJoinInModal() {
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Join activity" }));
}

const mockActivity: ActivityWithParticipants = {
  id: "act-1",
  creator_id: "creator-999",
  title: "Morning Run at Papago Park",
  sport: "running",
  location_name: "Papago Park",
  starts_at: new Date(Date.now() + 3_600_000).toISOString(),
  ends_at: null,
  visibility: "public",
  max_participants: 10,
  skill_level: "beginner",
  lat: 33.4584,
  lng: -111.9503,
  host: {
    full_name: "Host Person",
    avatar_url: null,
  },
  participants: [],
};

const base = {
  activity: mockActivity,
  userId: "user-123",
  participantWaiverAccepted: true,
  isActive: false,
  showDetails: true,
  isJoined: false,
  isJoining: false,
  isLeaving: false,
  onSelect: vi.fn(),
  onJoin: vi.fn(() => Promise.resolve({ ok: true, full: false })),
  onLeave: vi.fn(),
};

describe("ActivityCardDesktop", () => {
  beforeEach(() => {
    refresh.mockClear();
    // The "accepted" answer is shared client state; don't let one test leak it.
    resetParticipantWaiverOverride();
  });

  it("flips to Full when a join is rejected for capacity", async () => {
    const onJoin = vi.fn(() => Promise.resolve({ ok: false, full: true }));
    render(<ActivityCardDesktop {...base} onJoin={onJoin} />);

    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    confirmJoinInModal();

    await waitFor(() =>
      expect(screen.getAllByText("Full").length).toBeGreaterThanOrEqual(1),
    );
    expect(
      screen.queryByRole("button", { name: "Join" }),
    ).not.toBeInTheDocument();
  });

  it("does not join on tap: it opens the join modal first", () => {
    const onJoin = vi.fn(() => Promise.resolve({ ok: true, full: false }));
    render(<ActivityCardDesktop {...base} onJoin={onJoin} />);

    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(
      screen.getByRole("heading", { name: `Join ${mockActivity.title}?` }),
    ).toBeInTheDocument();
    expect(onJoin).not.toHaveBeenCalled();
  });

  it("opens the first-time waiver modal when the waiver is not accepted", () => {
    const onJoin = vi.fn(() => Promise.resolve({ ok: true, full: false }));
    render(
      <ActivityCardDesktop
        {...base}
        participantWaiverAccepted={false}
        onJoin={onJoin}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(screen.getByText("Before you join")).toBeInTheDocument();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(onJoin).not.toHaveBeenCalled();
  });

  it("calls router.refresh on a full-rejected join", async () => {
    const onJoin = vi.fn(() => Promise.resolve({ ok: false, full: true }));
    render(<ActivityCardDesktop {...base} onJoin={onJoin} />);

    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    confirmJoinInModal();

    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("clears the Full override once live data catches up, so a later leave reopens the spot", async () => {
    const onJoin = vi.fn(() => Promise.resolve({ ok: false, full: true }));
    const other = (id: string) => ({
      id: `p-${id}`,
      user_id: id,
      profiles: { full_name: id, avatar_url: null },
    });
    const activity: ActivityWithParticipants = {
      ...mockActivity,
      max_participants: 2,
      participants: [other("other-a")],
    };
    const { rerender } = render(
      <ActivityCardDesktop {...base} activity={activity} onJoin={onJoin} />,
    );

    // One spot left → Join is available.
    expect(screen.getByRole("button", { name: "Join" })).toBeInTheDocument();

    // A full-rejected join flips to Full via the override, before live catches up.
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    confirmJoinInModal();
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Join" }),
      ).not.toBeInTheDocument(),
    );

    // Live count reaches max (the re-seed): the override clears, but the real
    // count keeps the card Full.
    rerender(
      <ActivityCardDesktop
        {...base}
        activity={{ ...activity, participants: [other("other-a"), other("other-b")] }}
        onJoin={onJoin}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Join" }),
    ).not.toBeInTheDocument();

    // Someone leaves (realtime DELETE lowers the count): with the override gone,
    // the live count reopens the spot instead of staying stuck on Full.
    rerender(
      <ActivityCardDesktop
        {...base}
        activity={{ ...activity, participants: [other("other-a")] }}
        onJoin={onJoin}
      />,
    );
    expect(screen.getByRole("button", { name: "Join" })).toBeInTheDocument();
  });

  it("renders title, sport tag, and location", () => {
    render(<ActivityCardDesktop {...base} />);
    expect(screen.getByText("Morning Run at Papago Park")).toBeInTheDocument();
    expect(screen.getByText("Running")).toBeInTheDocument();
    expect(screen.getByText("Papago Park")).toBeInTheDocument();
  });

  // ── showDetails=true (xl): div wrapper, onSelect, Details pill ────────────

  it("card wrapper is a div[role=button] when showDetails=true", () => {
    const { container } = render(<ActivityCardDesktop {...base} showDetails={true} />);
    const card = container.firstChild as HTMLElement;
    expect(card.tagName).toBe("DIV");
    expect(card).toHaveAttribute("role", "button");
  });

  it("clicking the card calls onSelect when showDetails=true", () => {
    const onSelect = vi.fn();
    const { container } = render(
      <ActivityCardDesktop {...base} showDetails={true} onSelect={onSelect} />,
    );
    fireEvent.click(container.firstChild as HTMLElement);
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("has teal border when isActive=true and showDetails=true", () => {
    const { container } = render(
      <ActivityCardDesktop {...base} showDetails={true} isActive={true} />,
    );
    expect((container.firstChild as HTMLElement).className).toContain("border-brand-teal");
  });

  it("does not have teal border when isActive=false", () => {
    const { container } = render(
      <ActivityCardDesktop {...base} showDetails={true} isActive={false} />,
    );
    expect((container.firstChild as HTMLElement).className).not.toContain("border-brand-teal");
  });

  it("renders Details link when showDetails=true", () => {
    render(<ActivityCardDesktop {...base} showDetails={true} />);
    expect(screen.queryByRole("link", { name: "Details" })).not.toBeInTheDocument();
  });

  it("clicking the logged-out Join button does not propagate to onSelect", () => {
    const onSelect = vi.fn();
    render(<ActivityCardDesktop {...base} showDetails={true} onSelect={onSelect} userId={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("clicking Join button does not propagate to onSelect", () => {
    const onSelect = vi.fn();
    render(<ActivityCardDesktop {...base} showDetails={true} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(onSelect).not.toHaveBeenCalled();
  });

  // ── showDetails=false (< xl): Link wrapper, no Details pill ──────────────

  it("card wrapper is a Link to the activity when showDetails=false", () => {
    const { container } = render(
      <ActivityCardDesktop {...base} showDetails={false} />,
    );
    const card = container.firstChild as HTMLElement;
    expect(card.tagName).toBe("A");
    expect(card).toHaveAttribute("href", "/activity/act-1");
  });

  it("does not render Details link when showDetails=false", () => {
    render(<ActivityCardDesktop {...base} showDetails={false} />);
    expect(screen.queryByRole("link", { name: "Details" })).not.toBeInTheDocument();
  });

  // ── Shared ────────────────────────────────────────────────────────────────

  it('shows a "Join" button (not "Sign in") when userId is null', () => {
    render(<ActivityCardDesktop {...base} userId={null} />);
    expect(
      screen.getByRole("button", { name: "Join" }),
    ).toBeInTheDocument();
  });

  it("shows location text when userId is null", () => {
    render(<ActivityCardDesktop {...base} userId={null} />);
    expect(screen.getByText("Papago Park")).toBeInTheDocument();
    expect(screen.queryByText("••••••••••••")).not.toBeInTheDocument();
  });

  it("keeps host avatar sharp and blurs participant avatars when userId is null", () => {
    render(
      <ActivityCardDesktop
        {...base}
        userId={null}
        activity={{
          ...mockActivity,
          participants: [
            {
              id: "other-participant",
              user_id: "participant-1",
              profiles: { full_name: "Participant Avery", avatar_url: null },
            },
            {
              id: "host-participant",
              user_id: "creator-999",
              profiles: { full_name: "Wrong Host", avatar_url: null },
            },
          ],
        }}
      />,
    );

    const hostAvatar = screen.getByText("HP");
    const participantAvatar = screen.getByText("PA");

    expect(screen.queryByText("WH")).not.toBeInTheDocument();
    expect(
      hostAvatar.compareDocumentPosition(participantAvatar) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(hostAvatar).not.toHaveClass("blur-sm");
    expect(participantAvatar).toHaveClass("blur-sm");
  });

  it("shows spots remaining when max_participants is set", () => {
    render(<ActivityCardDesktop {...base} />);
    expect(screen.getByText("10 spots left")).toBeInTheDocument();
  });

  it('shows "Open" when max_participants is null', () => {
    render(
      <ActivityCardDesktop {...base} activity={{ ...mockActivity, max_participants: null }} />,
    );
    expect(screen.getByText("Open")).toBeInTheDocument();
  });
});

describe("ActivityCardDesktop — lifecycle", () => {
  const minutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

  it("shows Happening now as text (no pill) with 'until {end}' while live", () => {
    render(
      <ActivityCardDesktop
        {...base}
        activity={{ ...mockActivity, starts_at: minutes(-15), ends_at: minutes(45) }}
      />,
    );
    const line = screen.getByText("Happening now");
    expect(line).not.toHaveClass("tag-teal");
    expect(line.className).not.toMatch(/rounded-full/);
    expect(screen.getByText(/^until \d{1,2}:\d{2} (AM|PM)$/)).toBeInTheDocument();
    expect(screen.queryByText("Today")).not.toBeInTheDocument();
    // Joining stays open while live.
    expect(screen.getByRole("button", { name: "Join" })).toBeInTheDocument();
  });

  it("shows the time label, not Happening now, before the start", () => {
    render(<ActivityCardDesktop {...base} />);
    expect(screen.queryByText("Happening now")).not.toBeInTheDocument();
  });

  it("gives the live slot the same structure and line classes as the time/date slot", () => {
    const slotOf = (el: HTMLElement) => el.parentElement!;
    const lineClasses = (el: HTMLElement) =>
      el.className
        .split(" ")
        .filter((c) => c && !["inline-flex", "items-center", "gap-1"].includes(c))
        .sort()
        .join(" ");

    const { unmount } = render(<ActivityCardDesktop {...base} />);
    const timeLine = screen.getByText(/^\d{1,2}:\d{2} (AM|PM)$/);
    const normalSlot = slotOf(timeLine);
    const normal = {
      slot: normalSlot.className,
      count: normalSlot.children.length,
      line1: lineClasses(normalSlot.children[0] as HTMLElement),
      line2: lineClasses(normalSlot.children[1] as HTMLElement),
    };
    unmount();

    render(
      <ActivityCardDesktop
        {...base}
        activity={{ ...mockActivity, starts_at: minutes(-15), ends_at: minutes(45) }}
      />,
    );
    const liveSlot = slotOf(screen.getByText("Happening now"));
    expect(liveSlot.className).toBe(normal.slot);
    expect(liveSlot.children.length).toBe(normal.count);
    expect(lineClasses(liveSlot.children[0] as HTMLElement)).toBe(normal.line1);
    expect(lineClasses(liveSlot.children[1] as HTMLElement)).toBe(normal.line2);
  });

  it("closes the modal and reads Ended on an 'ended' join answer", async () => {
    const onJoin = vi.fn(() =>
      Promise.resolve({
        ok: false,
        full: false,
        ended: true,
        error: "This activity has ended",
      }),
    );
    render(<ActivityCardDesktop {...base} onJoin={onJoin} />);
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    confirmJoinInModal();

    await waitFor(() => expect(screen.getByText("Ended")).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.queryByRole("button", { name: "Join" })).not.toBeInTheDocument();
  });
});
