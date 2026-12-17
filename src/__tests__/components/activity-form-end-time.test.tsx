import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ActivityForm from "@/components/activities/activity-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/actions/activities", () => ({ cancelActivity: vi.fn() }));
vi.mock("@mapbox/search-js-react", () => ({ SearchBox: () => null }));

beforeAll(() => {
  // The time picker scrolls its open list to the current value; jsdom has no
  // layout, so give it a no-op.
  Element.prototype.scrollIntoView = vi.fn();
});

// The form reads and writes times in the viewer's local zone, so build the
// fixtures from local components too: 9:00 AM local, a few months out.
const start = new Date(2027, 2, 10, 9, 0);
const hours = (h: number) =>
  new Date(start.getTime() + h * 60 * 60 * 1000).toISOString();

// The time triggers are the buttons showing a time label (or a placeholder).
function startTrigger() {
  return screen.getAllByRole("button").find((b) =>
    b.closest("div.grid")?.firstElementChild?.contains(b),
  )!;
}
function endTrigger() {
  const grid = startTrigger().closest("div.grid")!;
  return grid.lastElementChild!.querySelector("button")!;
}
function pickSlot(trigger: HTMLElement, label: string) {
  fireEvent.click(trigger);
  const panel = trigger.parentElement!;
  const slot = Array.from(panel.querySelectorAll("button")).find(
    (b) => b !== trigger && b.textContent === label,
  )!;
  fireEvent.click(slot);
}

describe("ActivityForm End time", () => {
  it("is always visible next to Start time, with no (+) toggle", () => {
    render(<ActivityForm mode="new" onSubmit={vi.fn()} />);
    expect(screen.getByText("Start time")).toBeInTheDocument();
    expect(screen.getByText("End time", { selector: "label" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add end time" })).toBeNull();
  });

  it("prefills End time to start + 1 hour on a new activity", () => {
    render(<ActivityForm mode="new" onSubmit={vi.fn()} />);
    pickSlot(startTrigger(), "10:00 AM");
    expect(endTrigger()).toHaveTextContent("11:00 AM");
  });

  it("keeps the current duration when the start moves", () => {
    render(
      <ActivityForm
        mode="edit"
        initialData={{ id: "a1", starts_at: hours(0), ends_at: hours(2) }}
        onSubmit={vi.fn()}
      />,
    );
    expect(startTrigger()).toHaveTextContent("9:00 AM");
    expect(endTrigger()).toHaveTextContent("11:00 AM");

    pickSlot(startTrigger(), "10:30 AM");
    expect(endTrigger()).toHaveTextContent("12:30 PM");
  });

  it("keeps a user-set duration when the start moves", () => {
    render(<ActivityForm mode="new" onSubmit={vi.fn()} />);
    pickSlot(startTrigger(), "8:00 AM");
    pickSlot(endTrigger(), "11:00 AM"); // 3 hours
    pickSlot(startTrigger(), "9:00 AM");
    expect(endTrigger()).toHaveTextContent("12:00 PM");
  });

  it("loads a saved null ends_at as start + 1 hour", () => {
    render(
      <ActivityForm
        mode="edit"
        initialData={{ id: "a1", starts_at: hours(0), ends_at: null }}
        onSubmit={vi.fn()}
      />,
    );
    expect(endTrigger()).toHaveTextContent("10:00 AM");
  });

  it("carries the source duration into a duplicate", () => {
    render(
      <ActivityForm
        mode="duplicate"
        initialData={{ starts_at: hours(0), ends_at: hours(1.5) }}
        onSubmit={vi.fn()}
      />,
    );
    expect(endTrigger()).toHaveTextContent("10:30 AM");
  });

  it("caps the prefilled end at 11:59 PM for a late start, with no error", () => {
    render(<ActivityForm mode="new" onSubmit={vi.fn()} />);
    pickSlot(startTrigger(), "11:30 PM");
    expect(endTrigger()).toHaveTextContent("11:59 PM");
    expect(
      screen.queryByText("End time must be after start time."),
    ).not.toBeInTheDocument();
  });

  it("caps the end at 11:59 PM when a moved start would pass midnight", () => {
    render(<ActivityForm mode="new" onSubmit={vi.fn()} />);
    pickSlot(startTrigger(), "9:00 PM");
    pickSlot(endTrigger(), "11:00 PM"); // 2 hours
    pickSlot(startTrigger(), "11:00 PM");
    expect(endTrigger()).toHaveTextContent("11:59 PM");
    expect(
      screen.queryByText("End time must be after start time."),
    ).not.toBeInTheDocument();
    // The 2 hour duration is kept, so moving the start back restores it.
    pickSlot(startTrigger(), "8:00 PM");
    expect(endTrigger()).toHaveTextContent("10:00 PM");
  });

  it("shows the error for a start of 11:59 PM, which leaves no valid end", () => {
    const lastMinute = new Date(2027, 2, 10, 23, 59).toISOString();
    render(
      <ActivityForm
        mode="edit"
        initialData={{ id: "a1", starts_at: lastMinute, ends_at: null }}
        onSubmit={vi.fn()}
      />,
    );
    expect(endTrigger()).toHaveTextContent("11:59 PM");
    expect(
      screen.getByText("End time must be after start time."),
    ).toBeInTheDocument();
  });

  it.each([
    ["before", "8:00 AM"],
    ["equal to", "9:00 AM"],
  ])("rejects an end %s the start, never as the next day", (_label, end) => {
    render(
      <ActivityForm
        mode="edit"
        initialData={{
          id: "a1",
          title: "Morning run",
          sport: "running",
          description: "An easy pace along the canal, all levels welcome.",
          location_name: "Papago Park",
          lat: 33.45,
          lng: -111.95,
          starts_at: hours(0),
          ends_at: hours(1),
        }}
        onSubmit={vi.fn()}
      />,
    );
    // Valid as loaded, so the end time is the only thing that changes.
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    pickSlot(endTrigger(), end);
    expect(
      screen.getByText("End time must be after start time."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });
});
