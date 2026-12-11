import type { NextConfig } from "next";
import path from "path";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  devIndicators: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "*.supabase.co" },
    ],
  },
  turbopack: {
    // Pin the project root so Turbopack doesn't get confused by lockfiles
    // elsewhere on the filesystem (e.g. a stray ~/package-lock.json)
    root: path.resolve(__dirname),
  },
  experimental: {
    // Client router cache lifetimes. Every page here renders dynamically (the
    // Supabase server client reads cookies), and the default dynamic staleTime
    // of 0 means each Link navigation refetches a page already visited, so
    // skeletons flash on the way back. Mutations still call revalidatePath, and
    // realtime corrects counts and avatars after paint, so a briefly stale card
    // heals itself.
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
    // Headroom, not the fix: avatars are resized in the browser to well under
    // 200KB before they reach the action. This stops the default 1MB limit from
    // rejecting anything that reaches the server unresized.
    serverActions: {
      bodySizeLimit: "5mb",
    },
  },
};

// Sentry build step: errors only (see src/lib/utils/sentry-options.ts for the
// runtime side). Source maps upload only when SENTRY_AUTH_TOKEN is set (Vercel),
// so local and CI builds skip it, and client maps are always removed from the
// build output so they never ship publicly. The /monitoring tunnel is set up in
// the runtime inits, not here: tunnelRoute is deprecated in @sentry/nextjs 11.
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN;

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: sentryAuthToken,
  silent: !!process.env.CI,
  sourcemaps: {
    upload: Boolean(sentryAuthToken),
    delete: true,
  },
  widenClientFileUpload: true,
  telemetry: false,
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
  },
});
