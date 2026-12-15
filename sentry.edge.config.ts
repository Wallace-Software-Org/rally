// This file configures the initialization of Sentry for edge features (middleware, edge routes, and so on).
// The config you add here will be used whenever one of the edge features is loaded.
// Note that this config is unrelated to the Vercel Edge Runtime and is also required when running locally.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import {
  scrubEvent,
  sentryEnabled,
  sentryEnvironment,
} from "@/lib/utils/sentry-scrub";

Sentry.init({
  dsn: "https://0e2688450a4412052dfbb35c2b612090@o4512583961870336.ingest.us.sentry.io/4512583969931264",

  // Errors only, from Vercel production and preview. No tracing, replay, or
  // logs. URLs scrubbed and user reduced to id before anything leaves.
  enabled: sentryEnabled,
  environment: sentryEnvironment,
  beforeSend: scrubEvent,

  // Turns off collection of data that could identify users. Adjust per category:
  // https://docs.sentry.io/platforms/javascript/configuration/options/#dataCollection
  dataCollection: {
    userInfo: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    databaseQueryData: false,
    queues: false,
    httpBodies: [],
    httpHeaders: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
    cookies: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
    urlQueryParams: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
  },
});
