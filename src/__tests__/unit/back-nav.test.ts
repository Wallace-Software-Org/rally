import { describe, it, expect } from "vitest";
import { backFallbackHref } from "@/lib/utils/back-nav";

describe("backFallbackHref", () => {
  it.each(["/", "/profile/jane", "/feed/jane", "/login", "/onboarding"])(
    "top-level %s has no back control",
    (path) => {
      expect(backFallbackHref(path, "", "jane")).toBeNull();
    },
  );

  it.each([
    ["/activity/abc", "", "/"],
    ["/activity/abc/edit", "", "/activity/abc"],
    ["/activity/new", "", "/"],
    ["/activity/new", "?title=Run&from=profile", "/profile/jane"],
    ["/activity/duplicate", "?title=Run", "/"],
    ["/profile/edit", "", "/profile/jane"],
    ["/waiver", "", "/"],
    ["/privacy", "", "/"],
    ["/terms", "", "/"],
  ])("sub-page %s%s falls back to %s", (path, search, fallback) => {
    expect(backFallbackHref(path, search, "jane")).toBe(fallback);
  });

  it("profile fallbacks go to the feed without a username", () => {
    expect(backFallbackHref("/profile/edit", "", null)).toBe("/");
    expect(backFallbackHref("/activity/new", "?from=profile", null)).toBe("/");
  });

  it("ignores a trailing slash", () => {
    expect(backFallbackHref("/profile/jane/", "", "jane")).toBeNull();
    expect(backFallbackHref("/activity/abc/edit/", "", null)).toBe(
      "/activity/abc",
    );
  });
});
