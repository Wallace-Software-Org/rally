"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

// Duplicate activity form error boundary. Reached from the Repeat action on a
// card, so the app is already around it: no second action.
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
    Sentry.captureException(error);
  }, [error]);

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center gap-3">
      <p className="text-base font-medium text-brand-text">
        Could not load this form
      </p>
      <p className="text-sm text-brand-muted">
        Something went wrong on our end.
      </p>
      <button onClick={reset} className="btn-tier-1 mt-1 px-6 cursor-pointer">
        Try again
      </button>
    </div>
  );
}
