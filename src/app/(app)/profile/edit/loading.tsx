import Skeleton, { SkeletonLine } from "@/components/ui/skeleton";

// Placeholder for edit-profile-form.tsx, field for field: avatar, Display name,
// City, Your activities grid, Profile link, Bio, Instagram handle, email
// notifications, Save changes, Sign out. Single max-w-lg column at every width,
// as the real form is. Inputs are py-3 + text-base (text-sm at xl) + border, so
// 50px, 46px at xl; labels are 14px at the inherited 1.5 line-height (21px);
// helper lines are text-xs (16px).

const INPUT = "w-full h-[50px] xl:h-[46px] rounded-xl";

function Label({ width, delayIndex = 0 }: { width: string; delayIndex?: number }) {
  return <SkeletonLine line="h-[21px]" bar={`h-3.5 ${width}`} delayIndex={delayIndex} />;
}

function Helper({ width, delayIndex = 0 }: { width: string; delayIndex?: number }) {
  return <SkeletonLine line="h-4" bar={`h-3 ${width}`} delayIndex={delayIndex} />;
}

// Section dividers: mt-2 + 0.5px rule + pt-2, as in the form.
function Divider() {
  return <div className="mt-2 border-t-[0.5px] border-brand-border pt-2" />;
}

export default function Loading() {
  return (
    <div className="flex-1 min-h-0 flex flex-col bg-brand-bg overflow-hidden">
      <div className="page-with-back flex-1 overflow-y-auto">
        <div className="px-4 pt-6 pb-4 max-w-lg mx-auto w-full">
          <h1 className="text-xl font-semibold text-brand-text">
            Edit profile
          </h1>
        </div>

        <div className="flex flex-col gap-5 px-4 pt-6 pb-10 max-w-lg mx-auto w-full">
          {/* Avatar */}
          <Skeleton className="w-24 h-24 rounded-full" />

          {/* Display name */}
          <div className="flex flex-col gap-1.5">
            <Label width="w-24" delayIndex={1} />
            <Skeleton className={INPUT} delayIndex={1} />
          </div>

          {/* City */}
          <div className="flex flex-col gap-1.5">
            <Label width="w-28" delayIndex={2} />
            <Skeleton className={INPUT} delayIndex={2} />
            <Helper width="w-32" delayIndex={2} />
          </div>

          {/* Your activities: heading (text-base), helper, then the 3x4 chip
              grid (pt-1.5, chips py-3 + text-sm + border = 46px, gap-2) */}
          <div className="flex flex-col gap-1.5">
            <SkeletonLine line="h-6" bar="h-4 w-28" delayIndex={3} />
            <Helper width="w-64" delayIndex={3} />
            <div className="grid grid-cols-3 gap-2 pt-1.5">
              {Array.from({ length: 12 }, (_, i) => (
                <Skeleton
                  key={i}
                  className="h-[46px] rounded-xl"
                  delayIndex={i % 3}
                />
              ))}
            </div>
          </div>

          {/* Profile link */}
          <div className="flex flex-col gap-1.5">
            <Label width="w-20" delayIndex={4} />
            <Skeleton className={INPUT} delayIndex={4} />
            <Helper width="w-44" delayIndex={4} />
          </div>

          {/* Bio: 3-row textarea, 98px (86px at xl) */}
          <div className="flex flex-col gap-1.5">
            <Label width="w-8" delayIndex={5} />
            <Skeleton className="w-full h-[98px] xl:h-[86px] rounded-xl" delayIndex={5} />
          </div>

          {/* Instagram handle: text-sm label (20px) */}
          <div className="flex flex-col gap-1.5">
            <SkeletonLine line="h-5" bar="h-3.5 w-44" delayIndex={1} />
            <Skeleton className={INPUT} delayIndex={1} />
            <Helper width="w-56" delayIndex={1} />
          </div>

          <Divider />

          {/* Email notifications: label + wrapped helper beside the toggle */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1 min-w-0 flex-1">
              <Label width="w-36" />
              <Helper width="w-full" delayIndex={1} />
              <Helper width="w-full" delayIndex={1} />
              <Helper width="w-1/2" delayIndex={1} />
            </div>
            <div className="pt-0.5">
              <Skeleton className="w-10 h-6 rounded-full flex-none" delayIndex={2} />
            </div>
          </div>

          <Divider />

          {/* Save changes: py-3.5 + text-sm, 48px */}
          <Skeleton className="w-full h-12 rounded-xl" />

          <Divider />

          {/* Sign out: py-3.5 + text-sm + border, 50px, in a pt-2 mb-2 block */}
          <div className="flex flex-col gap-2 pt-2 mb-2">
            <Skeleton className="w-full h-[50px] rounded-xl" delayIndex={1} />
          </div>
        </div>
      </div>
    </div>
  );
}
