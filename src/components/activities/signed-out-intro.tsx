// Intro for signed-out visitors at the top of the feed. The feed renders it only
// when userId is null, and userId comes from the server page's auth check, so
// signed-in users never see it flash. Mobile gets the shorter subline; the two
// instances live in the existing xl:hidden and hidden xl:flex trees.
const SUBLINES = {
  mobile: "See who's already going near you. Join in, or post your own.",
  desktop:
    "See who's already running or hiking near you. Join in, or post your own.",
} as const;

export default function SignedOutIntro({
  variant,
  className = "",
}: {
  variant: keyof typeof SUBLINES;
  className?: string;
}) {
  return (
    <section
      aria-label="About Rally"
      data-testid={`signed-out-intro-${variant}`}
      className={`flex flex-col gap-1 ${className}`}
    >
      <h1 className="text-xl font-medium text-brand-text leading-snug">
        Don&apos;t do your hobbies alone.
      </h1>
      <p className="text-sm text-brand-muted">{SUBLINES[variant]}</p>
    </section>
  );
}
