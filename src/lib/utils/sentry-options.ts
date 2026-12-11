import type { ErrorEvent } from "@sentry/nextjs";

// Shared Sentry init options for the browser, server, and edge runtimes.
// Errors only and privacy first: no tracing, replay, profiling, or logs, no
// default PII, and URLs scrubbed of query strings and fragments before an event
// leaves the app (OAuth callbacks carry ?code=, invite links carry ids).
// Enabled only when NEXT_PUBLIC_SENTRY_DSN is set, so local dev and CI send
// nothing.

// Same-origin path the browser posts events to, so ad blockers don't drop them.
// The server answers it (serveTunnelIntegration in sentry.server.config.ts), and
// proxy.ts lets it through without a session.
export const SENTRY_TUNNEL_PATH = "/monitoring";

// Cuts everything from the first ? or #. Works on absolute and relative URLs and
// leaves anything that isn't a string alone.
export function stripQueryAndFragment<T>(url: T): T {
  if (typeof url !== "string") return url;
  const cut = url.search(/[?#]/);
  return (cut === -1 ? url : url.slice(0, cut)) as T;
}

// Breadcrumb data keys that hold URLs: fetch/xhr (url), navigation (from, to).
const BREADCRUMB_URL_KEYS = ["url", "from", "to"] as const;

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    event.request.url = stripQueryAndFragment(event.request.url);
    delete event.request.query_string;
    delete event.request.cookies;
    if (event.request.headers) {
      const headers = event.request.headers;
      delete headers.cookie;
      delete headers.Cookie;
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === "referer") {
          headers[key] = stripQueryAndFragment(headers[key]);
        }
      }
    }
  }

  for (const crumb of event.breadcrumbs ?? []) {
    if (!crumb.data) continue;
    for (const key of BREADCRUMB_URL_KEYS) {
      if (key in crumb.data) crumb.data[key] = stripQueryAndFragment(crumb.data[key]);
    }
  }

  // Keep only the user id, never email, name, or IP.
  if (event.user) {
    event.user = event.user.id !== undefined ? { id: event.user.id } : undefined;
  }

  return event;
}

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

export const baseSentryOptions = {
  dsn,
  enabled: Boolean(dsn),
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV || "development",
  sendDefaultPii: false,
  tracesSampleRate: 0,
  beforeSend: scrubEvent,
};
