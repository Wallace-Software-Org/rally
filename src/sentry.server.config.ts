// Node.js server Sentry init, loaded from src/instrumentation.ts. Errors only.
// serveTunnelIntegration answers the browser's /monitoring posts and forwards
// them to Sentry for this DSN only.
import * as Sentry from "@sentry/nextjs";
import {
  baseSentryOptions,
  SENTRY_TUNNEL_PATH,
} from "@/lib/utils/sentry-options";

Sentry.init({
  ...baseSentryOptions,
  integrations: [Sentry.serveTunnelIntegration({ path: SENTRY_TUNNEL_PATH })],
});
