// Sub-page back navigation lives in the shared top bar (AppNav), never floating
// or inline on a page. This decides, from the URL alone, whether a page gets
// the back control and where it goes when there is no in-app history to go
// back to (a shared link opened cold). Top-level pages return null: the feed,
// profiles, and personal feeds have no back control (login and onboarding
// render no AppNav at all).
export function backFallbackHref(
  pathname: string,
  search: string,
  ownUsername: string | null,
): string | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  const ownProfile = ownUsername ? `/profile/${ownUsername}` : "/";

  if (path === "/") return null;
  if (path === "/profile/edit") return ownProfile;
  if (/^\/profile\/[^/]+$/.test(path)) return null;
  if (/^\/feed\/[^/]+$/.test(path)) return null;
  if (path === "/login" || path === "/onboarding") return null;

  // Repeat from the profile (?from=profile) came from the host's profile.
  if (path === "/activity/new") {
    return new URLSearchParams(search).get("from") === "profile"
      ? ownProfile
      : "/";
  }
  const edit = path.match(/^\/activity\/([^/]+)\/edit$/);
  if (edit) return `/activity/${edit[1]}`;

  // Activity detail, duplicate, waiver, privacy, terms, and anything else.
  return "/";
}
