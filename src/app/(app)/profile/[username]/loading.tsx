import Skeleton, { SkeletonLine } from "@/components/ui/skeleton";
import { CardShell } from "@/components/profile/activity-card-parts";

// Profile skeleton. Mirrors profile-view.tsx box for box so nothing jumps when
// the page lands: the same layout wrappers, and every placeholder sized to the
// element it stands in for (text lines at their line-height). Owner view: the
// tab row and the card's action row show, as they do for the owner.

// IdentityCard: one tree with xl: utilities, like the real card. Avatar beside
// the name column on mobile (left-justified), stacked and centered at xl.
function IdentityCardSkeleton() {
  return (
    <div data-testid="skeleton-identity" className="flex flex-col gap-4 xl:items-center">
      <div className="w-full flex items-center gap-3.5 xl:flex-col xl:gap-4">
        {/* AvatarCircle: 60px, 90px at xl */}
        <Skeleton className="w-15 h-15 xl:w-22.5 xl:h-22.5 rounded-full flex-none" />
        <div className="min-w-0 flex-1 flex flex-col xl:flex-none xl:items-center">
          {/* Name row: text-lg beside the 24px copy-link button */}
          <SkeletonLine line="h-6" bar="h-4.5 w-36" delayIndex={1} />
          {/* City: mt-1, 15px text at the inherited 1.5 line-height */}
          <SkeletonLine line="mt-1 h-[22.5px]" bar="h-3.5 w-24" delayIndex={2} />
          {/* Counts line, mobile only: mt-1, 13px at 1.5 */}
          <SkeletonLine
            line="xl:hidden mt-1 h-[19.5px]"
            bar="h-3 w-32"
            delayIndex={3}
          />
        </div>
      </div>

      {/* Bio: text-sm leading-relaxed, two lines */}
      <div className="w-full flex flex-col xl:items-center">
        <SkeletonLine line="w-full h-[22.75px] xl:justify-center" bar="h-3.5 w-full" delayIndex={1} />
        <SkeletonLine line="w-full h-[22.75px] xl:justify-center" bar="h-3.5 w-2/3" delayIndex={2} />
      </div>

      {/* Activity pills (ActivityPill is 22px tall). Above Instagram on
          mobile, below it at xl, same as the real card. */}
      <div className="w-full xl:order-1 flex flex-wrap gap-2 xl:justify-center">
        <Skeleton className="h-5.5 w-18 rounded-full" delayIndex={3} />
        <Skeleton className="h-5.5 w-15 rounded-full" delayIndex={4} />
        <Skeleton className="h-5.5 w-16 rounded-full" delayIndex={5} />
      </div>

      {/* Instagram button: py-3 + text-sm + 1px border, 46px */}
      <Skeleton className="w-full h-[46px] rounded-[10px]" delayIndex={4} />
    </div>
  );
}

// TabBar: two flex-1 buttons, py-3 + text-sm + 2px bottom border (46px), over
// the container's 1px border.
function TabRowSkeleton() {
  return (
    <div data-testid="skeleton-tabs" className="flex border-b border-brand-border">
      {[0, 1].map((i) => (
        <div
          key={i}
          className="flex-1 py-3 border-b-2 border-transparent -mb-px flex justify-center"
        >
          <SkeletonLine line="h-5" bar="h-3.5 w-20" delayIndex={i} />
        </div>
      ))}
    </div>
  );
}

// Hosting tab body: the "Upcoming (N)" section header over one UpcomingCard,
// in the real CardShell. Pill + title beside the avatar strip and spots line,
// the meta line, then the owner action row (Edit, Copy link, Share to Story at
// their real widths, wrapping the same way on narrow phones).
function HostingSectionSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <SkeletonLine line="h-4" bar="h-3 w-24" />
      <div data-testid="skeleton-card">
        <CardShell className="gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1.5 min-w-0 flex-1">
              <Skeleton className="h-5.5 w-18 rounded-full" />
              {/* Title: text-base leading-snug */}
              <SkeletonLine line="h-5.5" bar="h-4 w-3/4" delayIndex={1} />
            </div>
            <div className="flex flex-col items-end gap-1 flex-none">
              <div className="flex items-center">
                {[0, 1, 2].map((i) => (
                  <Skeleton
                    key={i}
                    className={`w-7 h-7 rounded-full flex-none ${i > 0 ? "-ml-2" : ""}`}
                    delayIndex={i}
                  />
                ))}
              </div>
              <SkeletonLine line="h-4" bar="h-3 w-20" delayIndex={2} />
            </div>
          </div>

          <SkeletonLine line="h-4" bar="h-3 w-2/3" delayIndex={2} />

          <div className="border-t border-brand-border/70 pt-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Skeleton className="h-11 w-[73px] rounded-[10px]" delayIndex={1} />
              <Skeleton className="h-11 w-[108px] rounded-[10px]" delayIndex={2} />
              <Skeleton className="h-11 w-[141px] rounded-[10px]" delayIndex={3} />
            </div>
          </div>
        </CardShell>
      </div>
    </div>
  );
}

export default function Loading() {
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-brand-bg">
      {/* Below xl */}
      <div className="xl:hidden flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-140 mx-auto">
            <div className="px-6 pt-6 pb-7 flex flex-col gap-5">
              <IdentityCardSkeleton />
            </div>
            <TabRowSkeleton />
            <div className="px-4 py-4">
              <HostingSectionSkeleton />
            </div>
          </div>
        </div>
      </div>

      {/* xl */}
      <div className="hidden xl:flex flex-1 min-h-0 overflow-hidden">
        <div className="flex-1 max-w-6xl xl:max-w-7xl mx-auto flex min-h-0 pt-6 xl:pt-12 gap-6">
          <div className="flex flex-col overflow-y-auto px-5 py-6 gap-4 xl:w-96">
            <div className="w-full bg-brand-surface border border-brand-border rounded-xl p-5">
              <IdentityCardSkeleton />
            </div>
            {/* Stats card: text-2xl leading-none over a text-sm label */}
            <div className="w-full bg-brand-surface border border-brand-border rounded-xl overflow-hidden">
              <div className="grid grid-cols-2 divide-x divide-brand-border">
                {[0, 1].map((i) => (
                  <div key={i} className="py-4 flex flex-col items-center gap-0.5">
                    <Skeleton className="h-6 w-7 rounded" delayIndex={i} />
                    <SkeletonLine line="h-5" bar="h-3.5 w-16" delayIndex={i + 1} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col min-h-0 overflow-hidden px-6 xl:w-2xl 2xl:w-3xl">
            <div className="flex-none">
              <TabRowSkeleton />
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4">
              <HostingSectionSkeleton />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
