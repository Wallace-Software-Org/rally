"use client";

import { useEffect, useState, type ReactNode } from "react";
import { NowContext, NOW_TICK_MS } from "@/hooks/use-now";

// Supplies useNow(). `now` is the server's request time, picked once per
// request by the page and passed down, so the first client render matches the
// server render. After mount it follows the browser clock on a light interval.
export default function NowProvider({
  now,
  children,
}: {
  now: number;
  children: ReactNode;
}) {
  const [current, setCurrent] = useState(now);

  useEffect(() => {
    const tick = () => setCurrent(Date.now());
    // First correction right after mount (the server time is a request old by
    // now), then on the interval. Deferred so it never runs during hydration.
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, NOW_TICK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  return <NowContext.Provider value={current}>{children}</NowContext.Provider>;
}
