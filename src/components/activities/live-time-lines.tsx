import { formatUntil } from "@/lib/utils/format-time";

// The one live style (see activity-lifecycle): a small teal dot, "Happening
// now" in brand text, and "until {end}" in muted text. No pill anywhere.

// The small teal dot that marks a live activity.
export function LiveDot() {
  return (
    <span
      aria-hidden="true"
      className="w-1.5 h-1.5 rounded-full bg-brand-teal flex-none"
    />
  );
}

// Two-line version for a card's time slot ("6:00 PM" / "Fri · Dec 18"). The
// caller passes the exact classes of its time and date lines, so the live slot
// has the same typography and line heights and the card's title stays aligned
// with its neighbors. Only the dot is teal.
export default function LiveTimeLines({
  endsAt,
  lineClassName,
  subLineClassName,
}: {
  endsAt: string;
  lineClassName: string;
  subLineClassName: string;
}) {
  return (
    <>
      <span className={`${lineClassName} inline-flex items-center gap-1`}>
        <LiveDot />
        Happening now
      </span>
      <span className={subLineClassName}>{formatUntil(endsAt)}</span>
    </>
  );
}

// One-line version: dot, "Happening now", then " · until {end}" when endsAt is
// given. The caller's className sets size and layout. iconSlot centers the dot
// in a 14px box with an 8px gap, the calendar icon's footprint on the detail
// page's date row, so "Happening now" starts where the date text does.
export function LiveLine({
  endsAt,
  iconSlot = false,
  className = "",
}: {
  endsAt?: string | null;
  iconSlot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center min-w-0 ${iconSlot ? "gap-2" : "gap-1.5"} ${className}`}
    >
      {iconSlot ? (
        <span
          data-live-dot-slot
          className="w-3.5 h-3.5 flex items-center justify-center flex-none"
        >
          <LiveDot />
        </span>
      ) : (
        <LiveDot />
      )}
      <span className="whitespace-nowrap">
        <span className="font-medium text-brand-text">Happening now</span>
        {endsAt && (
          <span className="text-brand-muted"> · {formatUntil(endsAt)}</span>
        )}
      </span>
    </span>
  );
}
