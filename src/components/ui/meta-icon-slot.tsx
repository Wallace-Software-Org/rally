import type { ReactNode } from "react";

// Fixed 16px icon column for a header meta row (icon + text), such as the
// activity detail page's date / Happening now / location rows. Every row puts
// its icon (calendar, live dot, map pin) centered in this slot and keeps the
// same gap (gap-2) to its text, so the texts all start at the same x.
export const META_ROW_GAP = "gap-2";

export default function MetaIconSlot({ children }: { children: ReactNode }) {
  return (
    <span
      data-meta-icon-slot
      aria-hidden="true"
      className="w-4 h-4 flex items-center justify-center flex-none"
    >
      {children}
    </span>
  );
}
