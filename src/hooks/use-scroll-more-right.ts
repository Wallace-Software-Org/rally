"use client";

import { type RefObject, useEffect, useState } from "react";

// True when a horizontal scroller overflows and is not scrolled to its end:
// there is more content to the right. A 1px tolerance absorbs subpixel
// widths, so a row that fits (or sits at its end) never reads as overflowing.
export function hasMoreToRight({
  scrollWidth,
  clientWidth,
  scrollLeft,
}: {
  scrollWidth: number;
  clientWidth: number;
  scrollLeft: number;
}): boolean {
  if (scrollWidth - clientWidth <= 1) return false;
  return scrollLeft + clientWidth < scrollWidth - 1;
}

// Tracks hasMoreToRight for the element in `ref`: measured on mount, on its
// scroll, and whenever it or its content resizes (ResizeObserver covers
// rotation, tablet widths, and pill labels changing).
export function useScrollMoreRight(
  ref: RefObject<HTMLElement | null>,
): boolean {
  const [more, setMore] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setMore(hasMoreToRight(el));
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(measure)
        : null;
    ro?.observe(el);
    for (const child of Array.from(el.children)) ro?.observe(child);
    return () => {
      el.removeEventListener("scroll", measure);
      ro?.disconnect();
    };
  }, [ref]);

  return more;
}
