// Intro for signed-out visitors at the top of the feed. The feed renders it only
// when userId is null, and userId comes from the server page's auth check, so
// signed-in users never see it flash. Mobile and desktop share one subline; the
// two instances live in the existing xl:hidden and hidden xl:flex trees, and
// variant only tags which tree each one sits in.
const SUBLINE = "See who's running or hiking near you. Join in, or post your own.";

export default function SignedOutIntro({
  variant,
  className = "",
}: {
  variant: "mobile" | "desktop";
  className?: string;
}) {
  return (
    <section
      aria-label="About Rally"
      data-testid={`signed-out-intro-${variant}`}
      className={`flex flex-col gap-1 ${className}`}
    >
      <h1 className="text-xl font-medium text-brand-text leading-snug">
        Hobbies are better with people.
      </h1>
      <p className="text-sm text-brand-muted">{SUBLINE}</p>
    </section>
  );
}
