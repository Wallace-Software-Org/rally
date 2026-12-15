import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import ProfileLoading from "@/app/(app)/profile/[username]/loading";
import EditProfileLoading from "@/app/(app)/profile/edit/loading";

// Both layout trees mount (mobile + xl), so each part appears once per tree.
describe("profile loading skeleton", () => {
  it("renders the identity card, the tab row, and exactly one card per tree", () => {
    render(<ProfileLoading />);
    expect(screen.getAllByTestId("skeleton-identity")).toHaveLength(2);
    expect(screen.getAllByTestId("skeleton-tabs")).toHaveLength(2);
    expect(screen.getAllByTestId("skeleton-card")).toHaveLength(2);
  });

  it("sizes the identity placeholders like the real card", () => {
    render(<ProfileLoading />);
    const [identity] = screen.getAllByTestId("skeleton-identity");
    // Avatar: 60px, 90px at xl, as AvatarCircle.
    expect(identity.querySelector(".w-15.h-15.xl\\:w-22\\.5.xl\\:h-22\\.5")).not.toBeNull();
    // Instagram button: 46px, same radius.
    expect(identity.querySelector(".h-\\[46px\\].rounded-\\[10px\\]")).not.toBeNull();
    // Activity pills row sits after Instagram at xl, as in the real card.
    expect(identity.querySelector(".xl\\:order-1")).not.toBeNull();
  });

  it("uses the real card shell and tab button height", () => {
    render(<ProfileLoading />);
    const [card] = screen.getAllByTestId("skeleton-card");
    expect(card.firstElementChild).toHaveClass("p-4", "rounded-xl", "gap-3");
    const [tabs] = screen.getAllByTestId("skeleton-tabs");
    const tab = tabs.firstElementChild!;
    expect(tab).toHaveClass("py-3", "border-b-2", "-mb-px");
    expect(within(tab as HTMLElement).queryByText(/./)).toBeNull();
  });

  it("is decorative to assistive tech", () => {
    const { container } = render(<ProfileLoading />);
    for (const el of container.querySelectorAll(".skeleton-block")) {
      expect(el).toHaveAttribute("aria-hidden", "true");
    }
  });
});

describe("edit profile loading skeleton", () => {
  it("mirrors the form: avatar, the 3x4 activities grid, and both buttons", () => {
    const { container } = render(<EditProfileLoading />);
    expect(screen.getByRole("heading", { name: "Edit profile" })).toBeInTheDocument();
    expect(container.querySelector(".w-24.h-24.rounded-full")).not.toBeNull();
    const grid = container.querySelector(".grid.grid-cols-3")!;
    expect(grid.children).toHaveLength(12);
    // Save changes (48px) and Sign out (50px).
    expect(container.querySelector(".h-12.w-full")).not.toBeNull();
    expect(container.querySelector(".h-\\[50px\\].w-full")).not.toBeNull();
  });
});
