"use client";

import { createContext, useContext, useState } from "react";

// How often client surfaces re-evaluate activity phase (upcoming / live /
// ended), so a card flips to "Happening now" or drops off without a reload.
export const NOW_TICK_MS = 60_000;

export const NowContext = createContext<number | null>(null);

// The current time for rendering anything phase- or "Today"-dependent.
//
// Inside a NowProvider (every page that renders activities), the first render
// returns the server's request time, so the client's first render matches the
// server HTML (no hydration mismatch). After mount the provider switches to
// the browser clock and ticks every NOW_TICK_MS.
//
// Outside a provider (isolated components, tests), it falls back to the time
// of first render, held stable for the component's life.
export function useNow(): number {
  const fromProvider = useContext(NowContext);
  const [fallback] = useState(() => Date.now());
  return fromProvider ?? fallback;
}
