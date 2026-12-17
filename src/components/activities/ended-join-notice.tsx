"use client";

import { useEffect } from "react";
import Banner from "@/components/ui/banner";
import { NOTICE_AUTO_DISMISS_MS } from "@/lib/brand";

// Feed and personal feed: a join that came back 'ended' (see activity-lifecycle).
// The refresh that follows drops the card, so the card or popup can't carry the
// message; this notice sits in the feed's own state, overlaid at the top of the
// page, so it stays readable while the list re-seeds. Dismisses itself after
// NOTICE_AUTO_DISMISS_MS, or on the dismiss button. The detail page keeps its
// in-place ended line instead.
export default function EndedJoinNotice({
  onDismiss,
}: {
  onDismiss: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, NOTICE_AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <div className="absolute inset-x-0 top-3 z-30 flex justify-center px-4 pointer-events-none">
      {/* Opaque backing: the Banner's tint is translucent and this floats over
          the map and cards. */}
      <div className="w-full max-w-md rounded-xl bg-brand-bg pointer-events-auto">
        <Banner onDismiss={onDismiss} className="flex items-center">
          <span className="min-h-8 flex items-center">
            This activity just ended
          </span>
        </Banner>
      </div>
    </div>
  );
}
