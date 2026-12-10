import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ActivityForm, {
  type ActivityFormInitialData,
  type ActivityFormMode,
} from "@/components/activities/activity-form";

vi.mock("@/lib/actions/waivers", () => ({ acceptWaiver: vi.fn() }));
vi.mock("@/lib/actions/activities", () => ({ cancelActivity: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@mapbox/search-js-react", () => ({ SearchBox: () => null }));

// The Public activity switch is ON for public. New activities start public;
// repeat (new mode, prefilled) and edit carry the source activity's visibility.
function renderForm(mode: ActivityFormMode, initialData?: ActivityFormInitialData) {
  render(
    <ActivityForm
      mode={mode}
      initialData={initialData}
      hostWaiverAccepted
      onSubmit={vi.fn(() => Promise.resolve({ error: null })) as never}
    />,
  );
  return screen.getByRole("switch", { name: "Public activity" });
}

describe("ActivityForm visibility toggle", () => {
  it("defaults to on (public) for a new activity", () => {
    const toggle = renderForm("new");
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Anyone can find and join")).toBeInTheDocument();
  });

  it("keeps a private source activity private on repeat", () => {
    const toggle = renderForm("new", { title: "Morning run", visibility: "private" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("Only joinable via link")).toBeInTheDocument();
  });

  it("keeps a public source activity public on repeat", () => {
    const toggle = renderForm("new", { title: "Morning run", visibility: "public" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
  });

  it.each(["private", "public"] as const)(
    "keeps a %s activity's visibility on edit",
    (visibility) => {
      const toggle = renderForm("edit", { id: "a1", title: "Morning run", visibility });
      expect(toggle).toHaveAttribute(
        "aria-checked",
        visibility === "public" ? "true" : "false",
      );
    },
  );

  it("turning it off makes the activity private", () => {
    const toggle = renderForm("new");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("Private activity")).toBeInTheDocument();
  });
});
