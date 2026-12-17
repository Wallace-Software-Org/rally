// "Happening now" pill, shown while an activity is live (started, not yet
// ended; see activity-lifecycle) where a pill fits: the detail page, profile
// cards, and the map popup header. Same outlined teal look as ActivityPill
// (tag-teal), plus a small teal dot. Feed cards use the text version instead
// (LiveTimeLines), so the card's time slot keeps its height.
export default function HappeningNowTag({
  className = "",
}: {
  className?: string;
}) {
  return (
    <span
      className={`tag-teal inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}
    >
      <LiveDot />
      Happening now
    </span>
  );
}

// The small teal dot that marks a live activity, in the pill and the text
// version alike.
export function LiveDot() {
  return (
    <span
      aria-hidden="true"
      className="w-1.5 h-1.5 rounded-full bg-brand-teal flex-none"
    />
  );
}
