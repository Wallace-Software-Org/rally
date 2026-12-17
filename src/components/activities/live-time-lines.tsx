import { LiveDot } from "@/components/ui/happening-now-tag";
import { formatUntil } from "@/lib/utils/format-time";

// Text version of the live state for a card's two-line time slot ("6:00 PM" /
// "Fri · Dec 18"). The caller passes the exact classes of its time and date
// lines, so the live slot has the same typography and line heights and the
// card's title stays aligned with its neighbors. Only the dot is teal.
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
