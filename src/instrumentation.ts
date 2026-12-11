import * as Sentry from "@sentry/nextjs";

// Loads the Sentry init for whichever runtime this server instance is.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

// Reports errors thrown while rendering server components, route handlers,
// server actions, and the proxy.
export const onRequestError = Sentry.captureRequestError;
