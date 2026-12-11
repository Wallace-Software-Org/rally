// Browser Sentry init. Errors only: no tracing, replay, or feedback widget. See
// src/lib/utils/sentry-options.ts for the shared, privacy-first options.
import * as Sentry from "@sentry/nextjs";
import {
  baseSentryOptions,
  SENTRY_TUNNEL_PATH,
} from "@/lib/utils/sentry-options";

Sentry.init({
  ...baseSentryOptions,
  // Post to our own origin; the server forwards to Sentry without cookies.
  tunnel: { path: SENTRY_TUNNEL_PATH },
});

// Router navigation hook the SDK expects. With tracesSampleRate 0 it records no
// spans; exporting it keeps the build from warning.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
