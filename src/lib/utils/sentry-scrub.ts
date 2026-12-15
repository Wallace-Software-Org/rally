import type { ErrorEvent } from "@sentry/nextjs";

// Shared beforeSend for the browser, server, and edge Sentry inits. Strips
// query strings and fragments from every URL an event carries (OAuth callbacks
// carry ?code=, invite links carry ids), drops cookies, and keeps only user.id.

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
    const headers = event.request.headers;
    if (headers) {
      for (const key of Object.keys(headers)) {
        const lower = key.toLowerCase();
        if (lower === "cookie") delete headers[key];
        else if (lower === "referer") headers[key] = stripQueryAndFragment(headers[key]);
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

// Sends only from Vercel production and preview deployments; local dev and CI
// send nothing. NEXT_PUBLIC_SENTRY_ENV is set from VERCEL_ENV in next.config.ts.
export const sentryEnvironment = process.env.NEXT_PUBLIC_SENTRY_ENV ?? "development";
export const sentryEnabled =
  process.env.NEXT_PUBLIC_SENTRY_ENV === "production" ||
  process.env.NEXT_PUBLIC_SENTRY_ENV === "preview";
