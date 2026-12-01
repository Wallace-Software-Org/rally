import Link from "next/link";

// Minimal legal footer. Rendered in normal flow at the end of a page's scroll
// container (feed list column, waiver, legal pages), never fixed, sticky, or in
// the layout, so it stays off modals, forms, profile, and activity detail.
// Centered at every breakpoint. Mobile keeps py-6 of room above the Post bar;
// xl tightens to py-3 so it sits close to the bottom of the column.
export default function SiteFooter({ className = "" }: { className?: string }) {
  return (
    <footer
      className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1 py-3 text-xs text-brand-muted ${className}`}
    >
      <Link
        href="/privacy"
        className="hover:text-brand-text transition-colors duration-200"
      >
        Privacy
      </Link>
      <Link
        href="/terms"
        className="hover:text-brand-text transition-colors duration-200"
      >
        Terms
      </Link>
      <span>© Saguaro Crossing LLC</span>
    </footer>
  );
}
