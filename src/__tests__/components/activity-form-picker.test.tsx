import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ActivityForm from "@/components/activities/activity-form";
import { LEGAL_CONTACT_EMAIL } from "@/lib/legal";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/actions/activities", () => ({ cancelActivity: vi.fn() }));
vi.mock("@mapbox/search-js-react", () => ({ SearchBox: () => null }));

const base = {
  id: "a1",
  title: "Morning run",
  location_name: "Papago Park",
  starts_at: new Date().toISOString(),
};

describe("ActivityForm activity picker", () => {
  it("labels the picker Activity, never Sport", () => {
    render(<ActivityForm mode="new" onSubmit={vi.fn()} />);
    expect(screen.getByText("Activity")).toBeInTheDocument();
    expect(screen.queryByText("Sport")).not.toBeInTheDocument();
  });

  it("links the missing-activity line to the contact email", () => {
    render(<ActivityForm mode="new" onSubmit={vi.fn()} />);
    expect(screen.getByText(/Missing an activity\? Tell us at/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: LEGAL_CONTACT_EMAIL })).toHaveAttribute(
      "href",
      `mailto:${LEGAL_CONTACT_EMAIL}`,
    );
  });

  it("prefills a listed activity", () => {
    render(
      <ActivityForm
        mode="edit"
        initialData={{ ...base, sport: "climbing" }}
        onSubmit={vi.fn()}
      />,
    );
    // The custom Select shows the chosen label (or the placeholder) as its
    // button text.
    expect(screen.getByRole("button", { name: /Climbing/ })).toBeInTheDocument();
    expect(screen.queryByText("Select an activity")).toBeNull();
  });

  it.each(["other", "camping"])(
    "leaves a stored %s unselected, since Other is not an option",
    (sport) => {
      render(
        <ActivityForm mode="edit" initialData={{ ...base, sport }} onSubmit={vi.fn()} />,
      );
      expect(screen.getByText("Select an activity")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^(Other|Camping)$/ })).toBeNull();
    },
  );
});
