import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/app/(auth)/onboarding/actions", () => ({ createProfile: vi.fn() }));

import OnboardingFlow from "@/app/(auth)/onboarding/onboarding-flow";

function renderFlow(defaultName = "Jane Smith") {
  return render(<OnboardingFlow defaultName={defaultName} redirectTo="/" />);
}

const continueBtn = () => screen.getByRole("button", { name: "Continue" });

describe("OnboardingFlow step 1", () => {
  it("asks for a Display name only, with no Profile link field", () => {
    renderFlow();
    expect(screen.getByLabelText("Display name")).toHaveValue("Jane Smith");
    expect(screen.queryByText("Full name")).toBeNull();
    expect(screen.queryByLabelText("Profile link")).toBeNull();
    expect(screen.queryByText("Your shareable profile address")).toBeNull();
    expect(screen.queryByText(/\/profile\//)).toBeNull();
  });

  it("continues on a name alone", () => {
    renderFlow("");
    expect(continueBtn()).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "Jane" },
    });
    expect(continueBtn()).toBeEnabled();
  });
});

describe("OnboardingFlow copy", () => {
  it("step 2 subline", () => {
    renderFlow();
    fireEvent.click(continueBtn());
    expect(
      screen.getByText("Pick at least one. These show first in your feed."),
    ).toBeInTheDocument();
  });

  it("step 3 Instagram and Bio copy", () => {
    renderFlow();
    fireEvent.click(continueBtn());
    fireEvent.click(screen.getByRole("button", { name: "Running" }));
    fireEvent.click(continueBtn());

    const ig = screen.getByLabelText(/Instagram handle/);
    expect(ig.closest("div")).toHaveTextContent("Instagram handle (optional)");
    expect(ig).toHaveAttribute("placeholder", "@yourhandle");
    expect(
      screen.getByText("So people can find you after activities."),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(
        "Your level, what you're training for, or just who you are.",
      ),
    ).toBeInTheDocument();
  });
});
