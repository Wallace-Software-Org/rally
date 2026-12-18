import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

const { nav } = vi.hoisted(() => ({
  nav: { pathname: "/", back: vi.fn(), push: vi.fn() },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ back: nav.back, push: nav.push }),
}));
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
vi.mock("next/image", () => ({ default: () => null }));

import AppNav from "@/components/nav/app-nav";
import { resetInAppHistoryForTests } from "@/hooks/use-in-app-history";
import type { Profile } from "@/types";

const PROFILE = {
  username: "jane",
  full_name: "Jane Smith",
  avatar_url: null,
} as unknown as Profile;

function renderNav(pathname: string, signedIn = true) {
  nav.pathname = pathname;
  return render(
    <AppNav
      profile={signedIn ? PROFILE : (null as unknown as Profile)}
      userId={signedIn ? "u1" : null}
    />,
  );
}

beforeEach(() => {
  nav.back.mockReset();
  nav.push.mockReset();
  resetInAppHistoryForTests();
  Object.defineProperty(document, "referrer", {
    value: "",
    configurable: true,
  });
  window.history.replaceState(null, "", "/");
});

describe("AppNav back control", () => {
  it.each(["/", "/profile/jane", "/feed/jane"])(
    "is absent on top-level %s",
    (path) => {
      renderNav(path);
      expect(
        screen.queryByRole("button", { name: "Back" }),
      ).not.toBeInTheDocument();
    },
  );

  it.each([
    "/activity/abc",
    "/activity/abc/edit",
    "/activity/new",
    "/activity/duplicate",
    "/profile/edit",
    "/waiver",
    "/privacy",
    "/terms",
  ])("shows on sub-page %s, before the logo", (path) => {
    const { container } = renderNav(path);
    const back = screen.getByRole("button", { name: "Back" });
    const bar = container.querySelector("header > div")!;
    expect(bar.firstElementChild).toBe(back);
    expect(back.nextElementSibling).toHaveTextContent("Rally");
    // Small chevron, 44px tap target, brand text color.
    expect(back).toHaveClass("w-11", "h-11", "text-brand-text");
  });

  it("shows for signed-out visitors too, with the right side unchanged", () => {
    renderNav("/waiver", false);
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
    expect(screen.getByText("Log in")).toBeInTheDocument();
    expect(screen.getByText("Sign up")).toBeInTheDocument();
  });

  it("goes back in history after an in-app navigation", () => {
    const view = renderNav("/activity/abc");
    nav.pathname = "/activity/abc/edit";
    view.rerender(<AppNav profile={PROFILE} userId="u1" />);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(nav.back).toHaveBeenCalledTimes(1);
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("goes back when opened from another Rally page", () => {
    Object.defineProperty(document, "referrer", {
      value: `${window.location.origin}/profile/jane`,
      configurable: true,
    });
    renderNav("/activity/abc/edit");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(nav.back).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["/activity/abc/edit", "", "/activity/abc"],
    ["/activity/abc", "", "/"],
    ["/profile/edit", "", "/profile/jane"],
    ["/activity/new", "?from=profile", "/profile/jane"],
  ])(
    "with no in-app history, %s%s falls back to %s",
    (path, search, fallback) => {
      Object.defineProperty(document, "referrer", {
        value: "https://instagram.com/",
        configurable: true,
      });
      window.history.replaceState(null, "", `${path}${search}`);
      renderNav(path);
      fireEvent.click(screen.getByRole("button", { name: "Back" }));
      expect(nav.back).not.toHaveBeenCalled();
      expect(nav.push).toHaveBeenCalledWith(fallback);
    },
  );
});
