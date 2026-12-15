import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Sentry environment, inlined at build time into client, server, and edge
  // bundles. VERCEL_ENV is always set during Vercel builds (production or
  // preview) and unset locally and in CI, where Sentry stays off.
  env: {
    NEXT_PUBLIC_SENTRY_ENV: process.env.VERCEL_ENV ?? "development",
  },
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

export default withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/sourcemaps/uploading/bundler-plugin-options/

  org: "wallace-software",

  project: "rally",

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: "/monitoring",

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
});
