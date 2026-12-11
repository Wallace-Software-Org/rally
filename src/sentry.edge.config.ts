// Edge runtime Sentry init, loaded from src/instrumentation.ts. Errors only.
import * as Sentry from "@sentry/nextjs";
import { baseSentryOptions } from "@/lib/utils/sentry-options";

Sentry.init(baseSentryOptions);
