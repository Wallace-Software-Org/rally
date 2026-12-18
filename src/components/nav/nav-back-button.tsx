"use client";

import { usePathname, useRouter } from "next/navigation";
import { backFallbackHref } from "@/lib/utils/back-nav";
import { canGoBackInApp } from "@/hooks/use-in-app-history";

// The top bar's back control on sub-pages (see backFallbackHref). Renders
// nothing on top-level pages. router.back() when there is in-app history;
// otherwise the page's fallback (edit activity -> the activity, Repeat from
// the profile -> the profile, edit profile -> your profile, else the feed).
// A small chevron with a 44px tap target, ghost hover like btn-tier-3.
export default function NavBackButton({
  ownUsername,
}: {
  ownUsername: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();

  // Visibility depends only on the path, so server and client agree. The query
  // (?from=profile) is read at click time.
  if (backFallbackHref(pathname, "", ownUsername) === null) return null;

  function handleBack() {
    if (canGoBackInApp()) {
      router.back();
      return;
    }
    const fallback =
      backFallbackHref(pathname, window.location.search, ownUsername) ?? "/";
    router.push(fallback);
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label="Back"
      className="-ml-3 -mr-1.5 w-11 h-11 flex-none rounded-full flex items-center justify-center text-brand-text transition-colors duration-200 hover:bg-brand-warm/5 focus-visible:outline-2 focus-visible:outline-brand-teal focus-visible:outline-offset-2"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M11 14L6 9l5-5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
