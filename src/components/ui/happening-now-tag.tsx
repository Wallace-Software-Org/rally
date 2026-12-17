// "Happening now": shown in place of the time label while an activity is live
// (started, not yet ended; see activity-lifecycle). Same pill shape as
// ActivityPill, solid teal (tag-live) with a small warm-muted dot.
export default function HappeningNowTag({
  className = "",
}: {
  className?: string;
}) {
  return (
    <span
      className={`tag-live inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}
    >
      <span
        aria-hidden="true"
        className="w-1.5 h-1.5 rounded-full bg-brand-warm-muted flex-none"
      />
      Happening now
    </span>
  );
}
