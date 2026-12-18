import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, within } from "@testing-library/react";
import HostingManager from "@/components/profile/hosting-manager";
import { COPY_FEEDBACK_MS } from "@/lib/brand";
import { repeatActivity } from "@/lib/actions/activities";
import type { HostedActivity } from "@/types";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/actions/activities", () => ({
  repeatActivity: vi.fn(),
  cancelActivity: vi.fn(),
}));

vi.mock("@/hooks/use-realtime-participants", () => ({
  useRealtimeParticipants: ({
    initialParticipants,
  }: {
    initialParticipants: unknown[];
  }) => ({
    participants: initialParticipants,
    participantCount: initialParticipants.length,
    addParticipant: vi.fn(),
    removeParticipantByUserId: vi.fn(),
  }),
}));

vi.mock("@/components/activities/group-chat-modal", () => ({
  default: () => null,
}));
vi.mock("@/components/ui/share-story-modal", () => ({ default: () => null }));

const FUTURE = new Date(Date.now() + 3 * 24 * 3_600_000).toISOString();

function hosted(over: Partial<HostedActivity>): HostedActivity {
  return {
    id: "a1",
    title: "Morning run",
    sport: "running",
    description: "Nice easy pace along the canal",
    location_name: "Papago Park",
    skill_level: "Beginner",
    starts_at: FUTURE,
    ends_at: null,
    max_participants: 6,
    visibility: "public",
    status: "open",
    participants: [
      { id: "p1", user_id: "host-1", profiles: null },
      { id: "p2", user_id: "u2", profiles: null },
    ],
    ...over,
  };
}

beforeEach(() => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("HostingManager action row", () => {
  it("renders Edit, Copy link, and Share to Story", () => {
    render(<HostingManager activities={[hosted({})]} isOwner hostId="host-1" />);
    expect(screen.getByRole("link", { name: "Edit" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy link" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Share to Story" }),
    ).toBeInTheDocument();
  });

  // Group chat setup is a one-time action and lives on the activity detail page.
  it("does not render a Group chat action", () => {
    render(<HostingManager activities={[hosted({})]} isOwner hostId="host-1" />);
    expect(
      screen.queryByRole("button", { name: "Group chat" }),
    ).not.toBeInTheDocument();
  });

  // Full labels from md: Edit, Copy link, Share to Story, Repeat.
  it("shows the full action labels from md", () => {
    render(<HostingManager activities={[hosted({})]} isOwner hostId="host-1" />);
    for (const label of ["Edit", "Copy link", "Share to Story", "Repeat"]) {
      const full = screen
        .getAllByText(label)
        .find((el) => el.classList.contains("md:inline"));
      expect(full).toHaveClass("hidden", "md:inline");
    }
  });

  it("does not render any Cancel control on the card", () => {
    render(<HostingManager activities={[hosted({})]} isOwner hostId="host-1" />);
    expect(screen.queryByText(/Cancel activity/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Cancel this activity/i)).not.toBeInTheDocument();
  });

  it("labels copy as 'Copy invite link' for private activities", () => {
    render(
      <HostingManager
        activities={[hosted({ visibility: "private" })]}
        isOwner
        hostId="host-1"
      />,
    );
    expect(
      screen.getByRole("button", { name: "Copy invite link" }),
    ).toBeInTheDocument();
  });

  it("hides owner actions for non-owners", () => {
    render(
      <HostingManager
        activities={[hosted({})]}
        isOwner={false}
        hostId="host-1"
      />,
    );
    expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Share to Story" }),
    ).not.toBeInTheDocument();
  });
});

describe("HostingManager empty state", () => {
  it("shows the owner empty state with a link to post one", () => {
    render(<HostingManager activities={[]} isOwner hostId="host-1" />);
    expect(screen.getByText("Nothing hosted yet")).toBeInTheDocument();
    const link = screen.getByText("Post your first one");
    expect(link).toBeInTheDocument();
    expect(link.closest("a")).toHaveAttribute("href", "/activity/new");
  });

  it("shows the visitor empty state with no action", () => {
    render(
      <HostingManager activities={[]} isOwner={false} hostId="host-1" />,
    );
    expect(screen.getByText("Nothing hosted yet")).toBeInTheDocument();
    expect(screen.queryByText("Post your first one")).not.toBeInTheDocument();
  });
});

describe("HostingManager copy feedback", () => {
  it("swaps Copy link to a confirmed 'Copied' state and reverts after ~2s", async () => {
    vi.useFakeTimers();
    render(<HostingManager activities={[hosted({})]} isOwner hostId="host-1" />);

    const copy = screen.getByRole("button", { name: "Copy link" });
    await act(async () => {
      fireEvent.click(copy);
    });

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining("/activity/a1"),
    );
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Copy link" }),
    ).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(2000);
    });

    expect(
      screen.getByRole("button", { name: "Copy link" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Copied" }),
    ).not.toBeInTheDocument();
  });
});

describe("HostingManager md threshold", () => {
  it("gates the description behind md, but not the button labels", () => {
    render(
      <HostingManager
        activities={[hosted({ description: "Canal loop, easy pace" })]}
        isOwner
        hostId="host-1"
      />,
    );

    // Description is present in the DOM but only shown from md up.
    const desc = screen.getByText("Canal loop, easy pace");
    expect(desc).toHaveClass("hidden", "md:block");

    // The full label shows from md; below md the short one does.
    const copy = screen.getByRole("button", { name: "Copy link" });
    expect(within(copy).getByText("Copy link")).toHaveClass("hidden", "md:inline");
    expect(within(copy).getByText("Link")).toHaveClass("md:hidden");
  });
});

describe("HostingManager action row on phones", () => {
  it("is one row of 4 equal columns: Edit, Link, Share, Repeat", () => {
    render(<HostingManager activities={[hosted({})]} isOwner hostId="host-1" />);
    const edit = screen.getByRole("link", { name: "Edit" });
    const row = edit.parentElement!;
    expect(row).toHaveClass("grid", "grid-cols-4", "md:flex");
    const actions = Array.from(row.children) as HTMLElement[];
    expect(actions).toHaveLength(4);

    const short = actions.map(
      (a) => a.querySelector(".md\\:hidden")?.textContent,
    );
    expect(short).toEqual(["Edit", "Link", "Share", "Repeat"]);
    for (const a of actions) {
      // Icon stacked over the label, 44px touch height, small text, phones only.
      expect(a).toHaveClass("max-md:flex-col", "max-md:min-h-11", "max-md:text-xs");
      expect(a.querySelector("svg")).not.toBeNull();
    }
    // Same tiers as today: Edit warm fill, the rest outline.
    expect(actions[0]).toHaveClass("btn-tier-2");
    expect(actions[1]).toHaveClass("btn-tier-3");
    expect(actions[2]).toHaveClass("btn-tier-3");
    expect(actions[3]).toHaveClass("btn-tier-3");
  });

  it("Link switches to Copied, then back after the feedback window", async () => {
    vi.useFakeTimers();
    try {
      render(<HostingManager activities={[hosted({})]} isOwner hostId="host-1" />);
      const link = screen.getByRole("button", { name: "Copy link" });
      await act(async () => {
        fireEvent.click(link);
      });
      const copied = screen.getByRole("button", { name: "Copied" });
      expect(copied.querySelector(".md\\:hidden")).toHaveTextContent("Copied");
      await act(async () => {
        vi.advanceTimersByTime(COPY_FEEDBACK_MS);
      });
      const back = screen.getByRole("button", { name: "Copy link" });
      expect(back.querySelector(".md\\:hidden")).toHaveTextContent("Link");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("HostingManager — lifecycle", () => {
  const minutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

  it("keeps a live activity in Upcoming with Happening now and 'until {end}'", () => {
    render(
      <HostingManager
        activities={[hosted({ starts_at: minutes(-20), ends_at: minutes(40) })]}
        isOwner
        hostId="host-1"
      />,
    );
    expect(screen.getByText("Upcoming (1)")).toBeInTheDocument();
    const label = screen.getByText("Happening now");
    // The shared live text, not a pill.
    expect(label.closest(".tag-teal")).toBeNull();
    expect(label.closest("p")).toHaveTextContent(
      /Happening now · until \d{1,2}:\d{2} (AM|PM) · Papago Park/,
    );
  });

  it("does not show Happening now before the start", () => {
    render(<HostingManager activities={[hosted({})]} isOwner hostId="host-1" />);
    expect(screen.queryByText("Happening now")).not.toBeInTheDocument();
  });

  it("moves an ended activity to Past", () => {
    render(
      <HostingManager
        activities={[hosted({ starts_at: minutes(-120), ends_at: minutes(-60) })]}
        isOwner
        hostId="host-1"
      />,
    );
    expect(screen.getByText("Upcoming (0)")).toBeInTheDocument();
    expect(screen.getByText("Past (1)")).toBeInTheDocument();
  });
});

describe("HostingManager cancelled activities", () => {
  const host = { id: "p1", user_id: "host-1", profiles: null };
  const guest = (n: number) => ({ id: `g${n}`, user_id: `guest-${n}`, profiles: null });

  it("puts a future cancelled activity under Past, not Upcoming", () => {
    render(
      <HostingManager
        activities={[
          hosted({ id: "c1", title: "Cancelled run", status: "cancelled" }),
        ]}
        isOwner
        hostId="host-1"
      />,
    );
    // Upcoming matches the tab count (upcomingOpenCount excludes cancelled).
    expect(screen.getByText("Upcoming (0)")).toBeInTheDocument();
    expect(screen.getByText("Past (1)")).toBeInTheDocument();
    expect(screen.queryByText("Cancelled run")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Past \(1\)/ }));
    const title = screen.getByText("Cancelled run");
    expect(title).toHaveClass("line-through");
    expect(screen.getByText("Cancelled")).toBeInTheDocument();
  });

  it("renders as the compact past row with the going copy and Repeat", () => {
    render(
      <HostingManager
        activities={[
          hosted({
            id: "c1",
            title: "Cancelled run",
            status: "cancelled",
            starts_at: "2026-12-24T16:00:00.000Z",
            participants: [host, guest(1)],
          }),
          hosted({
            id: "p1",
            title: "Old run",
            starts_at: "2026-11-01T16:00:00.000Z",
            ends_at: "2026-11-01T17:00:00.000Z",
          }),
        ]}
        isOwner
        hostId="host-1"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Past \(2\)/ }));

    const title = screen.getByText("Cancelled run");
    const row = title.closest("div.rounded-xl") as HTMLElement;
    const oldRow = screen.getByText("Old run").closest("div.rounded-xl");
    // Same compact row as other past items, not a full-size card.
    expect(row.className).toBe(oldRow?.className);
    expect(title).toHaveClass("line-through");
    expect(row).toHaveTextContent("Cancelled");
    expect(
      within(row).getByText(/^Dec 24, 2026 · Papago Park · 1 person was going$/),
    ).toBeInTheDocument();
    expect(row.querySelector("button")).toHaveTextContent("Repeat");
    // No pill or full-card meta: the row only holds the title line and meta.
    expect(row.querySelector(".tag-teal")).toBeNull();
  });

  it("hides Repeat on cancelled rows for visitors (they never see them)", () => {
    render(
      <HostingManager
        activities={[hosted({ status: "cancelled" })]}
        isOwner={false}
        hostId="host-1"
      />,
    );
    expect(screen.queryByRole("button", { name: /Repeat/ })).not.toBeInTheDocument();
  });

  it.each([
    [[host], "No one else had joined"],
    [[host, guest(1)], "1 person was going"],
    [[host, guest(1), guest(2)], "2 people were going"],
  ])("shows who was going on the cancelled card (%#)", (participants, text) => {
    render(
      <HostingManager
        activities={[hosted({ status: "cancelled", participants })]}
        isOwner
        hostId="host-1"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Past \(1\)/ }));
    expect(screen.getByText(new RegExp(`Papago Park · ${text}$`))).toBeInTheDocument();
  });

  it("never shows cancelled activities to visitors", () => {
    render(
      <HostingManager
        activities={[
          hosted({ id: "c1", title: "Cancelled run", status: "cancelled" }),
          hosted({ id: "o1", title: "Open run" }),
        ]}
        isOwner={false}
        hostId="host-1"
      />,
    );
    expect(screen.getByText("Upcoming (1)")).toBeInTheDocument();
    expect(screen.queryByText(/Past/)).not.toBeInTheDocument();
    expect(screen.queryByText("Cancelled run")).not.toBeInTheDocument();
  });
});

describe("HostingManager Repeat on upcoming and live cards", () => {
  const minutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

  it.each([
    ["upcoming", {}],
    ["live", { starts_at: minutes(-20), ends_at: minutes(40) }],
  ])("shows Repeat on a %s host card", (_, timing) => {
    render(
      <HostingManager
        activities={[hosted(timing)]}
        isOwner
        hostId="host-1"
      />,
    );
    const repeat = screen.getByRole("button", { name: "Repeat" });
    expect(repeat).toHaveAttribute("aria-label", "Repeat");
    expect(repeat.querySelector(".md\\:hidden")).toHaveTextContent("Repeat");
  });

  it("opens the repeat form marked as coming from the profile", () => {
    render(<HostingManager activities={[hosted({})]} isOwner hostId="host-1" />);
    fireEvent.click(screen.getByRole("button", { name: "Repeat" }));
    expect(repeatActivity).toHaveBeenCalledWith("a1", { from: "profile" });
  });

  it("past rows repeat from the profile too", () => {
    render(
      <HostingManager
        activities={[hosted({ starts_at: minutes(-120), ends_at: minutes(-60) })]}
        isOwner
        hostId="host-1"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Past \(1\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Repeat" }));
    expect(repeatActivity).toHaveBeenCalledWith("a1", { from: "profile" });
  });

  it("visitors get no Repeat", () => {
    render(
      <HostingManager activities={[hosted({})]} isOwner={false} hostId="host-1" />,
    );
    expect(screen.queryByRole("button", { name: "Repeat" })).not.toBeInTheDocument();
  });
});
