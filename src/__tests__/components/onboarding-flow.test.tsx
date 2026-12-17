import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/app/(auth)/onboarding/actions", () => ({ createProfile: vi.fn() }));

import OnboardingFlow from "@/app/(auth)/onboarding/onboarding-flow";
import { createProfile } from "@/app/(auth)/onboarding/actions";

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
    expect(screen.getByText(/^Instagram handle/).closest("label")).toHaveTextContent(
      "Instagram handle (optional)",
    );
    // Same field as Edit profile: fixed "@" prefix, so the placeholder has none.
    expect(ig).toHaveAttribute("placeholder", "yourhandle");
    expect(ig.parentElement).toHaveTextContent("@");
    expect(
      screen.getByText("Hosts use it to add you to the group chat."),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(
        "Your level, what you're training for, or just who you are.",
      ),
    ).toBeInTheDocument();
  });
});

describe("OnboardingFlow Instagram handle", () => {
  function toStep3() {
    renderFlow();
    fireEvent.click(continueBtn());
    fireEvent.click(screen.getByRole("button", { name: "Running" }));
    fireEvent.click(continueBtn());
    return screen.getByLabelText(/Instagram handle/);
  }

  it("shows a fixed @ prefix with placeholder yourhandle", () => {
    const ig = toStep3();
    const prefix = Array.from(ig.parentElement!.children).find(
      (el) => el !== ig && el.textContent === "@",
    );
    expect(prefix).toBeDefined();
    expect(prefix).toHaveClass("text-brand-muted");
    expect(ig).toHaveAttribute("placeholder", "yourhandle");
  });

  it('strips @ and spaces, so typing "@me" stores "me"', async () => {
    vi.mocked(createProfile).mockResolvedValue({ error: undefined } as never);
    const ig = toStep3();
    fireEvent.change(ig, { target: { value: "@me" } });
    expect(ig).toHaveValue("me");
    fireEvent.change(ig, { target: { value: " @m e " } });
    expect(ig).toHaveValue("me");

    fireEvent.click(screen.getByRole("button", { name: "Start using Rally" }));
    await waitFor(() =>
      expect(createProfile).toHaveBeenCalledWith(
        expect.objectContaining({ instagram_handle: "me" }),
      ),
    );
  });
});
