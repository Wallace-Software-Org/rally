"use client";

import { useEffect, useState } from "react";

// Stable default, so the effect does not re-run on every render. Callers pass
// a module-level constant for the same reason.
const NONE: readonly string[] = [];

/**
 * One-shot confirmation signalled by a query param on a redirect (?posted=true
 * after create, ?updated=1 after Edit profile). The server page reads the param
 * and passes `initial`; this shows the banner once and strips the param from the
 * URL so a refresh or a shared link does not show it again.
 *
 * The strip uses history.replaceState rather than router.replace: the page is
 * already rendered, so there is nothing to refetch. The banner also hides on
 * pagehide, because a back navigation can restore the page from the bfcache with
 * the banner still up.
 */
export function useFlashParam(
  param: string,
  initial: boolean,
  // Companion params stripped with it (e.g. ?from=profile beside ?posted).
  alsoStrip: readonly string[] = NONE,
) {
  const [show, setShow] = useState(initial);

  useEffect(() => {
    if (!initial) return;

    function hide() {
      setShow(false);
    }

    const url = new URL(window.location.href);
    url.searchParams.delete(param);
    for (const p of alsoStrip) url.searchParams.delete(p);
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );

    window.addEventListener("pagehide", hide);
    return () => window.removeEventListener("pagehide", hide);
  }, [param, initial, alsoStrip]);

  return [show, () => setShow(false)] as const;
}
