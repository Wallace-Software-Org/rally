import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import ActivityPill from "@/components/ui/activity-pill";

describe("ActivityPill", () => {
  it("renders a listed activity as a teal pill", () => {
    render(<ActivityPill sport="climbing" />);
    const pill = screen.getByText("Climbing");
    expect(pill).toHaveClass("tag-teal");
    expect(pill).not.toHaveClass("tag-neutral");
  });

  it("renders Other as the neutral gray pill", () => {
    render(<ActivityPill sport="other" />);
    expect(screen.getByText("Other")).toHaveClass("tag-neutral");
  });

  it("renders an activity no longer in the list as the gray Other pill", () => {
    render(<ActivityPill sport="boxing" />);
    expect(screen.queryByText("Boxing")).not.toBeInTheDocument();
    const pill = screen.getByText("Other");
    expect(pill).toHaveClass("tag-neutral");
    expect(pill).not.toHaveClass("tag-teal");
  });
});
