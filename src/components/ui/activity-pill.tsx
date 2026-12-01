import { getSportLabel, isOtherSport } from "@/lib/utils/sport-config";

// Listed activities are teal. "Other", and any stored activity no longer in the
// list, render as the neutral gray Other pill.
export default function ActivityPill({ sport }: { sport: string }) {
  const tone = isOtherSport(sport) ? "tag-neutral" : "tag-teal";
  return (
    <span
      className={`${tone} w-min rounded-full px-2.5 py-0.5 text-xs font-medium`}
    >
      {getSportLabel(sport)}
    </span>
  );
}
