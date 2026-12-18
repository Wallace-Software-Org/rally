import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import CalendarView from "@/components/activities/calendar-view";
import type { ActivityWithParticipants } from "@/types";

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

// Activities bucket by their Phoenix day, so starts_at is an explicit -07:00
// instant (stable under any TZ, CI runs UTC).
function act(id: string, startsAt: string): ActivityWithParticipants {
  return {
    id,
    title: `Run ${id}`,
    starts_at: startsAt,
    ends_at: null,
    location_name: "Papago Park",
    max_participants: null,
    participants: [],
  } as unknown as ActivityWithParticipants;
}

const NOW = new Date(2027, 0, 10, 9, 0);
const JAN = { year: 2027, month: 0 };
const ACTIVITIES = [
  act("a", "2027-01-20T07:00:00-07:00"),
  act("b", "2027-01-20T18:00:00-07:00"),
  act("c", "2027-01-25T07:00:00-07:00"),
];

let scrollTo: ReturnType<typeof vi.fn>;
beforeEach(() => {
  scrollTo = vi.fn();
  Element.prototype.scrollTo = scrollTo as unknown as typeof Element.prototype.scrollTo;
});
afterEach(() => {
  vi.restoreAllMocks();
});

function renderCalendar(selectedKey: string | null) {
  return render(
    <CalendarView
      activities={ACTIVITIES}
      now={NOW}
      month={JAN}
      onMonthChange={() => {}}
      selectedKey={selectedKey}
      onSelectDay={() => {}}
    />,
  );
}

function barOf(title: string) {
  return screen
    .getByText(title)
    .closest("a")!
    .querySelector("[data-agenda-bar]")!;
}

describe("CalendarView selected day", () => {
  it("gives the selected day's entries the brand teal bar, others stay pale", () => {
    renderCalendar("2027-01-20");
    expect(barOf("Run a")).toHaveClass("bg-brand-teal");
    expect(barOf("Run b")).toHaveClass("bg-brand-teal");
    expect(barOf("Run c")).toHaveClass("bg-brand-teal-muted");
    expect(barOf("Run c")).not.toHaveClass("bg-brand-teal");
  });

  it("turns the selected day's label teal, other days unchanged", () => {
    const { container } = renderCalendar("2027-01-20");
    const selected = container.querySelector("[data-selected-day]")!;
    expect(selected.textContent).toContain("20");
    expect(selected.textContent).toContain("Wed");
    for (const label of selected.querySelectorAll("span")) {
      expect(label).toHaveClass("text-brand-teal-text");
    }
    const other = screen.getByText("Run c").closest(".flex.gap-3")!;
    expect(other.querySelector(".text-brand-teal-text")).toBeNull();
  });

  it("with nothing selected, every bar is pale", () => {
    renderCalendar(null);
    for (const t of ["Run a", "Run b", "Run c"]) {
      expect(barOf(t)).toHaveClass("bg-brand-teal-muted");
    }
  });

  it("an empty selected day shows a quiet line in date order", () => {
    const { container } = renderCalendar("2027-01-18");
    const line = screen.getByText("Nothing on Jan 18");
    expect(line).toHaveClass("text-brand-muted");
    // In the agenda position: before Jan 20, with its own teal day label.
    const days = Array.from(
      container.querySelectorAll(".flex.gap-3 > div:first-child > span:first-child"),
    ).map((el) => el.textContent);
    expect(days).toEqual(["18", "20", "25"]);
    expect(container.querySelector("[data-selected-day]")).toContainElement(line);
  });

  it("an empty selected day in an otherwise empty month still shows the line", () => {
    render(
      <CalendarView
        activities={[]}
        now={NOW}
        month={JAN}
        onMonthChange={() => {}}
        selectedKey="2027-01-18"
        onSelectDay={() => {}}
      />,
    );
    expect(screen.getByText("Nothing on Jan 18")).toBeInTheDocument();
  });

  it("does not scroll when the selected day is already in view", () => {
    // jsdom rects are all zero, so the target sits inside the container.
    renderCalendar("2027-01-25");
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("scrolls to the selected day when it is out of view", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const isTarget = this.hasAttribute("data-selected-day");
        const top = isTarget ? 900 : 0;
        return { top, bottom: top + 400, left: 0, right: 0, width: 0, height: 400, x: 0, y: top, toJSON() {} } as DOMRect;
      },
    );
    renderCalendar("2027-01-25");
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});

describe("CalendarView month change", () => {
  // Stateful harness: the feed owns month and selection.
  function Harness() {
    const [month, setMonth] = useState(JAN);
    const [selected, setSelected] = useState<string | null>("2027-01-25");
    return (
      <CalendarView
        activities={ACTIVITIES}
        now={NOW}
        month={month}
        onMonthChange={setMonth}
        selectedKey={selected}
        onSelectDay={setSelected}
      />
    );
  }

  function agendaScroller(container: HTMLElement) {
    return container.querySelector(".overflow-y-auto") as HTMLElement;
  }

  it.each(["Next month", "Previous month"])(
    "%s scrolls the agenda to the top instantly and clears the selected day",
    (label) => {
      // Start in February so Previous month is enabled too.
      const { container } = render(<Harness />);
      if (label === "Previous month") {
        fireEvent.click(screen.getByRole("button", { name: "Next month" }));
      }
      const scroller = agendaScroller(container);
      scroller.scrollTop = 600;
      scrollTo.mockClear();

      fireEvent.click(screen.getByRole("button", { name: label }));

      expect(scroller.scrollTop).toBe(0);
      // Instant, not the smooth day scroll.
      expect(scrollTo).not.toHaveBeenCalled();
      expect(container.querySelector("[aria-pressed='true']")).toBeNull();
      expect(container.querySelector("[data-selected-day]")).toBeNull();
    },
  );

  it("a day tap within the month keeps the scroll position", () => {
    const { container } = render(<Harness />);
    const scroller = agendaScroller(container);
    scroller.scrollTop = 300;
    fireEvent.click(screen.getByRole("button", { name: /^20,/ }));
    expect(scroller.scrollTop).toBe(300);
    expect(container.querySelector("[data-selected-day]")).toHaveTextContent("20");
  });
});
