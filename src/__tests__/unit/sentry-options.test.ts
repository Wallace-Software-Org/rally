import { describe, it, expect } from "vitest";
import type { ErrorEvent } from "@sentry/nextjs";
import {
  scrubEvent,
  stripQueryAndFragment,
  baseSentryOptions,
} from "@/lib/utils/sentry-options";

function event(over: Partial<ErrorEvent> = {}): ErrorEvent {
  return { type: undefined, ...over } as ErrorEvent;
}

describe("stripQueryAndFragment", () => {
  it.each([
    ["https://rallytime.xyz/auth/callback?code=secret", "https://rallytime.xyz/auth/callback"],
    ["https://rallytime.xyz/activity/1#join", "https://rallytime.xyz/activity/1"],
    ["https://rallytime.xyz/a?x=1#y", "https://rallytime.xyz/a"],
    ["/auth/callback?code=secret", "/auth/callback"],
    ["/profile/wallace", "/profile/wallace"],
  ])("%s -> %s", (input, expected) => {
    expect(stripQueryAndFragment(input)).toBe(expected);
  });

  it("leaves non-strings alone", () => {
    expect(stripQueryAndFragment(undefined)).toBeUndefined();
    expect(stripQueryAndFragment(42)).toBe(42);
  });
});

describe("scrubEvent", () => {
  it("strips the query string and fragment from the request URL", () => {
    const out = scrubEvent(
      event({
        request: {
          url: "https://rallytime.xyz/auth/callback?code=abc123#top",
          query_string: "code=abc123",
          cookies: { "sb-access-token": "x" },
          headers: { Referer: "https://rallytime.xyz/login?next=/x", cookie: "a=b" },
        },
      }),
    );
    expect(out.request?.url).toBe("https://rallytime.xyz/auth/callback");
    expect(out.request?.query_string).toBeUndefined();
    expect(out.request?.cookies).toBeUndefined();
    expect(out.request?.headers?.cookie).toBeUndefined();
    expect(out.request?.headers?.Referer).toBe("https://rallytime.xyz/login");
  });

  it("strips query strings and fragments from breadcrumb URLs", () => {
    const out = scrubEvent(
      event({
        breadcrumbs: [
          { category: "fetch", data: { url: "/api/activity/1/card?v=2", method: "GET" } },
          { category: "navigation", data: { from: "/login?code=abc", to: "/activity/9#join" } },
          { category: "console", message: "hello" },
        ],
      }),
    );
    const [fetchCrumb, navCrumb, consoleCrumb] = out.breadcrumbs!;
    expect(fetchCrumb.data).toEqual({ url: "/api/activity/1/card", method: "GET" });
    expect(navCrumb.data).toEqual({ from: "/login", to: "/activity/9" });
    expect(consoleCrumb.message).toBe("hello");
  });

  it("drops email and every other user field except id", () => {
    const out = scrubEvent(
      event({
        user: { id: "u1", email: "someone@example.com", username: "someone", ip_address: "1.2.3.4" },
      }),
    );
    expect(out.user).toEqual({ id: "u1" });
  });

  it("drops the user entirely when there is no id", () => {
    const out = scrubEvent(event({ user: { email: "someone@example.com" } }));
    expect(out.user).toBeUndefined();
  });

  it("passes an event without request, breadcrumbs, or user through", () => {
    const e = event({ message: "boom" });
    expect(scrubEvent(e)).toBe(e);
  });
});

describe("baseSentryOptions", () => {
  it("is errors only and privacy first", () => {
    expect(baseSentryOptions.sendDefaultPii).toBe(false);
    expect(baseSentryOptions.tracesSampleRate).toBe(0);
    expect(baseSentryOptions.beforeSend).toBe(scrubEvent);
  });

  it("stays off without a DSN (local dev and CI)", () => {
    // The test env sets no NEXT_PUBLIC_SENTRY_DSN.
    expect(baseSentryOptions.dsn).toBeUndefined();
    expect(baseSentryOptions.enabled).toBe(false);
  });
});
