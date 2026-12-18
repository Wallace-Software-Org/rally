"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// Whether this tab has navigated inside the app since it loaded. Module state,
// so it survives AppNav remounting across layouts; a full reload starts over.
let navigatedInApp = false;

// Mounted once by AppNav: flips the flag on the first client-side route change.
export function useTrackInAppHistory() {
  const pathname = usePathname();
  const first = useRef(pathname);
  useEffect(() => {
    if (pathname !== first.current) navigatedInApp = true;
  }, [pathname]);
}

// True when router.back() lands on a Rally page: we have navigated in-app, or
// the page was opened from another Rally page (same-origin referrer, which
// also covers a reload). Otherwise back would leave the site, so callers use
// their fallback instead.
export function canGoBackInApp(): boolean {
  if (navigatedInApp) return true;
  try {
    return (
      document.referrer !== "" &&
      new URL(document.referrer).origin === window.location.origin
    );
  } catch {
    return false;
  }
}

// Test hook: reset the module flag between tests.
export function resetInAppHistoryForTests() {
  navigatedInApp = false;
}
