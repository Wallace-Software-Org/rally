"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import "./globals.css";

// Last-resort boundary for errors in the root layout itself. It replaces the
// whole document, so it brings its own html, body, and stylesheet. Same copy and
// treatment as the segment error boundaries, on the brand background.
export default function GlobalError({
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
    <html lang="en">
      <body className="h-dvh flex flex-col bg-brand-bg font-sans">
        <main className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center gap-3">
          <p className="text-base font-medium text-brand-text">
            Something went wrong
          </p>
          <p className="text-sm text-brand-muted">
            Something went wrong on our end.
          </p>
          <button onClick={reset} className="btn-tier-1 mt-1 px-6 cursor-pointer">
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
