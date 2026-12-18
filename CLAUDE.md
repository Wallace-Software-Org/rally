# Rally — Claude Code Instructions

## Project

Next.js 16 app for finding people to do active activities with.
Peer-to-peer: someone planning an activity who wants company, not an events platform.
Supabase (auth + postgres + realtime). Mapbox GL. Deployed on Vercel at rallytime.xyz.

## Stack

- Next.js 16.2.6 (App Router, TypeScript 5.9.3), React 19.2.4
- Tailwind v4 + Framer Motion
- Supabase (@supabase/ssr): auth + postgres + realtime
- Mapbox GL JS (via react-map-gl declarative Map/Marker)
- Vercel deploy, Node 20.19.2, macOS arm64 local
- proxy.ts (NOT middleware.ts, Next.js 16 convention)

## Environments

- Production: main branch → rallytime.xyz, prod Supabase project (ref ratzdsjmncygczrnclna)
- Staging: dev branch → stable Vercel preview, separate staging Supabase project (ref ukczrmsncvbakaolcbjk)
- Feature branches off dev, each gets an auto preview URL
- Vercel env scoping: Production vars = prod Supabase, Preview vars = staging Supabase
- NEXT_PUBLIC_SITE_URL set to https://rallytime.xyz on Production only; Preview falls back to VERCEL_URL via getSiteUrl()
- Never commit directly to main. Branch off dev.

## Branch + commit naming

- Feature branches off an up-to-date dev (git pull dev first): feature/kebab-name, fix/kebab-name, chore/kebab-name.
- Batch small related fixes into one short-lived branch per theme (e.g. fix/feed-filters) rather than one branch per tiny fix. Merge to dev within a day or two.
- No sprint or week branches. dev is the integration branch (staging), main is the release.
- Claude Code may commit and push its own feature branch after typecheck, lint, and vitest all pass. Commit prefixes feat:, fix:, chore: matching the branch type.
- Claude Code never pushes to dev or main, never merges, never opens a PR, never force-pushes. Wallace opens and merges PRs into dev, and merges dev into main.
- Never stage .claude/, .env files, or .handoff/.
- Delete branches after merge to dev.
- Run checks as separate commands, not chained cd one-liners (chains bypass permission allow rules).

## CI/CD

- GitHub Actions runs on push and PR to dev and main: typecheck, lint, vitest (no next build; Vercel builds previews)
- CI pins npm to v11 (matches local) and uses `npm install --no-save --no-audit --no-fund` instead of `npm ci`, because the lockfile is generated on macOS arm64 but CI runs linux x64, and platform-specific optional deps (@emnapi) break strict npm ci

## Brand

- Light and dark mode native. No white backgrounds anywhere. No gradients, no shadows. Minimal and spacious.
- Shadow exception: floating overlays (dropdown panels, menus, modals) may use the existing soft shadow so they lift off the page. Cards and buttons stay flat.
- Gradient exception: the mobile feed filter bar's scroll fade (about 24px, transparent to brand bg at the pills' right edge, beside the pinned view toggle) is a functional scroll affordance. It shows only while the pills overflow and are not scrolled to their end (useScrollMoreRight). No decorative gradients.
- Primary accent teal: #4A9B8E (canonical, also share card background). NOTE: an older #1D9E75 exists in stale notes; #4A9B8E is correct.
- Logo: green dot + Rally wordmark, font-weight 600
- Cards: beige surface bg, 0.5px borders, rounded
- Activity pills: fixed predefined list, all rendered teal (tag-teal) via the shared ActivityPill. "Other" is not selectable; it exists only as an internal fallback so any stored activity not in the list renders as the neutral gray "Other" pill (tag-neutral). No per-activity colors, no custom/dynamic tags.
- Buttons: see tier system below

## Design tokens (globals.css @theme)

- bg #E8DFD1
- card #D4C5B3
- surface #DFD3C0
- input #ECE5DA (form field fill, also dropdown panel bg)
- teal #4A9B8E (primary accent + share card bg)
- text #5A4A3A
- muted #7A6854
- border rgba(90,74,58,0.25)
- warm #6B5430
- warm-muted #E8DCC8 (text on teal, share card text)
- private #d7b6bb, private-text #4d252b, private-border #9b4a57

## Constants (src/lib/brand.ts)

- BRAND_TEAL, MAP_LOADING_BG, SHARE_CARD (dims + palette, consumed by the satori OG route which cannot use CSS vars), MAP_SPRING, MAP_FLY_MS, COPY_FEEDBACK_MS (2000, all copy-reset timeouts), NOTICE_AUTO_DISMISS_MS (4000, page-level notices)
- ACTIVITY_FULL_ERROR and ACTIVITY_ENDED_ERROR live in src/lib/utils/activity-participants.ts ("use server" files can only export async functions)
- Never inline these values; import them.

## Utility classes (Tailwind v4 @utility, NOT @layer utilities — that silently drops in v4)

Buttons:

- btn-tier-1: primary, solid teal
- btn-tier-2: secondary, warm fill (also the canonical Edit color)
- btn-tier-3: tertiary, ghost
- btn-tier-danger: destructive, muted red
- btn-tier-private: private actions, warm-muted bg / warm text / warm border

Tags: tag-teal (all listed activity pills), tag-neutral (internal gray "Other" fallback for unlisted stored values), tag-warm, tag-private. The live state is never a tag (see Activity lifecycle)

Form: field-base (shared input shell: full width, rounded-xl, brand border, input bg, focus ring ring-[1.5px] ring-brand-teal), field-label, field-error

Other: scrollbar-brand (6px thin, brand-muted thumb, warm hover, transparent track, used on dropdown and tab scroll containers)

Disabled buttons: hover rules scoped &:hover:not(:disabled), and disabled sets cursor-not-allowed. Do not replay hover animation on disabled buttons.

## Shared UI primitives (src/components/ui/)

- Toggle (role="switch"), Stepper (min/max clamped), Avatar (size prop, 1.5px brand border)
- MetaIconSlot (src/components/ui/meta-icon-slot.tsx): the 16px icon column for header meta rows; with META_ROW_GAP (gap-2) it lines up the detail page's date / Happening now / location texts. Put any new meta row icon in it.
- Back navigation: sub-page back lives in the top bar via the shared nav (NavBackButton in AppNav, before the logo), never floating or inline on a page. Which pages get it and their no-history fallback come from backFallbackHref (src/lib/utils/back-nav.ts); router.back() when canGoBackInApp(), else the fallback.
- Icons in ui/icons/index.tsx; shared Chevron with open rotation
- Profile card parts (src/components/profile/activity-card-parts.tsx): CardShell, CollapsibleSection, AvatarStrip, PastRow (compact Past row, cancelled variant with struck title + Cancelled tag), meta helpers. Hosting and Attending managers compose these; never fork card markup.
- Use the shared spotsLeftText()/capacityLine() from activity-participants utils for spots labels ("Open" / "Full" / "1 spot left" / "N spots left"). Never build the string inline.

## Filter dropdowns (convention)

- All feed filter pills use the shared primitives: useDropdown, FilterPill, FilterPanel, FilterOption (src/components/activities/activity-filters.tsx). Never build a bespoke dropdown.
- Pills in order: Activities (multiselect, grouped Your activities / Other activities for logged-in users with sports; flat ungrouped list when logged out or sports empty), Time, Distance, Show (All / Hosting / Attending, single-select, logged-in only, rightmost).
- FilterPanel is portaled to document.body (so z-50 beats sticky page chrome even when the trigger sits inside a z-indexed wrapper, like the profile gear) and uses fixed positioning, edge-aware (flips anchor near the right viewport edge, or always right-aligned with align="end"), closes on outside scroll. useDropdown closes on outside click, scroll, resize, and Escape (focus returns to the trigger). useDropdown and FilterPanel are exported for reuse (the profile settings menu); never build a bespoke dropdown.
- Hosting = creator_id === userId. Attending = joined and not creator. Mutually exclusive by definition.
- Filters combine as AND.
- Distance pill: reads "Distance" when no coords exist, radius value when they do. Geolocation is requested ONLY by the Enable location button inside the panel, never on page load. Works for signed-out users (client state); profile coord writes stay auth-gated.

## Participants + capacity (conventions)

- joinActivity calls the join_activity() Postgres function (SECURITY DEFINER, row lock) which atomically checks status + capacity, then inserts. Never insert into participants directly for joins.
- Full rejections return ACTIVITY_FULL_ERROR. Every join surface (feed card, map popup, detail page) consumes the { ok, full } result: flip to Full via useForcedFull and call router.refresh() so all clients re-seed and converge.
- useForcedFull (src/hooks/use-forced-full.ts): bridge, not latch. Render-time clear once the live count reaches max; a later leave then reopens naturally. Use it for any new join surface.
- useRealtimeParticipants: syncs on seed user_id membership, dedupes by user_id, realtime INSERT replaces the optimistic entry. Dedupe with the shared dedupeByUserId anywhere a participant list renders.
- joinActivity and leaveActivity call revalidatePath on success (detail, feed, profile, personal feed), and clients call router.refresh() after a successful join or leave. Required: browser back/forward reuses cached pages regardless of staleTimes, so without it back navigation replays the pre-join page.
- Joined state on a surface derives from the live participant list (current user id present), never from a useState copy of the server seed taken at mount. Otherwise a fresh seed after mount updates Who's going but not the CTA.
- The join modal never opens for someone already going: the page's autoOpenJoin excludes participants and the host, and the view only renders the modal while the live list does not include the viewer.

## Waivers (conventions)

- waiver_acceptances is append-only and server-trusted: authenticated users can only select their own rows; no client role can insert, update, or delete. Inserts happen only through the admin client (insertWaiverAcceptance in src/lib/queries/waivers.ts, never in a "use server" file since it takes a whole row including user_id), called from acceptWaiver after requireUser(). user_id comes from the session and the stored text and version come from src/lib/waivers.ts, never from input.
- Waiver text and versions live in src/lib/waivers.ts (participant and host, both v1). Accepted means a row exists with version >= current, so bumping a version there forces every user to re-accept on their next join or post. Edit the text and the version together.
- joinActivity (participant waiver) and createActivity (host waiver) enforce this server-side and return waiverRequired when it is missing. Never rely on the UI check alone.
- The host auto-join inside createActivity is exempt from the participant waiver; the host waiver covers the host. Edit never asks for the host waiver.
- Every join surface (feed card, map popup, detail page) opens the shared JoinConfirmModal (src/components/activities/): first-time waiver or the short confirmation, chosen by the participantWaiverAccepted prop the server page passes down. Never fork it per surface and never call joinActivity from a Join button directly. A waiverRequired answer flips the modal to first-time. useParticipantWaiver shares an in-session acceptance across surfaces.
- The create form opens HostWaiverModal on submit (new, duplicate, repeat) when hostWaiverAccepted is false.
- Quick join (?join=true after OAuth) never joins silently: the detail page passes autoOpenJoin and the modal opens; the join happens only on confirm.
- /waiver is a public page rendering both waivers from src/lib/waivers.ts (listed in proxy.ts PUBLIC_PATHS).

## Breakpoints

- xl: is the ONLY structural layout breakpoint. Never md: or lg: for layout switching.
- lg: allowed only for card grid column density.
- md: allowed only for content density within a component (button labels vs icon-only, clamped description visibility), never structure.
- Desktop layout must never change when making mobile-only adjustments.
- Documented exception: the profile identity card (IdentityCard in profile-view.tsx) branches on xl: for alignment and stacking inside one component (mobile left-justified and compact, xl centered). It is one tree with xl: utilities, not a forked layout, so it does not violate the rule above. Do not copy the pattern into a second component without the same justification: mobile screen budget, one shared tree.

## Next.js 16 + React 19 conventions

- Server components by default. "use client" only when strictly necessary (event handlers, hooks, browser APIs). Isolate "use client" to the small interactive inner component, not whole pages.
- Server actions for all mutations, in src/lib/actions/
- Every action starts with requireUser() (src/lib/actions/require-user.ts) returning { supabase, user, error }. Never hand-roll the auth check.
- Server-side validation mirrors form rules (activity-validation.ts: lengths, max_participants 2-20, future starts_at on create, lat/lng ranges, sport against list; profile: sports against list, length caps; avatar: MIME allowlist + 2MB, extension from the MIME type, a new timestamped path per upload (avatarPath) so the URL changes and no cache serves the old photo; old files are not removed because the avatars bucket has no DELETE policy; location: clamped coords). Never trust client validation alone.
- Data fetching in server components via async/await, never useEffect
- Supabase server client (src/lib/supabase/server.ts) in server components/actions; browser client only in client components
- Use next/navigation, never next/router
- Post-create/redirect nav: use redirect(url, RedirectType.replace) to keep the submitted form out of history
- URL building: use getSiteUrl() from src/lib/utils/ for absolute URLs (share card, OG). OAuth redirectTo intentionally uses window.location.origin directly, leave it.
- Mapbox markers: gate <Marker> on mapLoaded driven by both onLoad and onStyleData using mapRef.current.isStyleLoaded(), not onLoad alone, or HMR crashes with an appendChild error.

## File structure (check before creating; never make new folders unless asked)

- Reusable UI primitives → src/components/ui/
- Activity components → src/components/activities/
- Map components → src/components/map/
- Nav components → src/components/nav/
- Profile components → src/components/profile/
- Server actions → src/lib/actions/
- Supabase queries → src/lib/queries/
- Utility functions → src/lib/utils/
- React hooks → src/hooks/
- TypeScript types → src/types/index.ts
- Never inline utility logic if a util file already exists

## Schema (4 tables)

profiles: id (FK auth.users), username (unique, NOT NULL), full_name, avatar_url, bio, lat, lng, city, sports text[], instagram_handle, created_at
activities: id, creator_id (FK profiles, NOT NULL), title, sport, description, lat, lng, location_name (NOT NULL), starts_at, ends_at (nullable, defaults starts_at + 1hr server-side), max_participants, skill_level, status ('open'/'cancelled', NOT NULL default 'open', check constraint), community_tag, external_link, visibility ('public'/'private', NOT NULL default public, check constraint), created_at
participants: id, activity_id (FK activities, NOT NULL), user_id (FK profiles, NOT NULL), status, joined_at, unique (activity_id, user_id)
waiver_acceptances: id, user_id (FK profiles, on delete cascade), waiver_type ('participant'/'host', check constraint), version, initials, waiver_text, ip_address, user_agent, accepted_at, unique (user_id, waiver_type, version). Select-own RLS only; insert is service_role only (see Waivers).

FKs: profiles.id → auth.users; activities.creator_id → profiles; participants.activity_id → activities; participants.user_id → profiles; waiver_acceptances.user_id → profiles.
RLS policies exist on all tables. Storage: avatars bucket (public), own-folder policies (INSERT/UPDATE/SELECT on {uid}/ path).
participants has REPLICA IDENTITY FULL (required so realtime DELETE events carry activity_id). Applied on prod and staging.
join_activity(uuid) function: SECURITY DEFINER, locks the activity row, checks status, then the end (coalesce(ends_at, starts_at + 1h) <= now() returns 'ended'), then capacity, inserts with ON CONFLICT DO NOTHING. The 'ended' check is migration 20261217120000_join_activity_ended; get_activity_for_viewer() returns ends_at from 20261217120100_activity_for_viewer_ends_at (both to be applied by hand before the lifecycle code deploys).

### Generated types

- src/types/supabase.ts is generated from the prod schema. Never hand-edit it. Regenerate after any schema change:
  `npx supabase gen types typescript --project-id ratzdsjmncygczrnclna > src/types/supabase.ts`
- Both Supabase clients (src/lib/supabase/{server,client}.ts) are typed with the generated `Database`, so query results flow typed end to end.
- src/types/index.ts stays the app-level domain type home; generated DB types are a separate concern. Domain types may derive from generated ones, but do not merge them.
- visibility and status are text + check constraints, not Postgres enums (enums are painful to alter). Generated types therefore surface them as plain string; toVisibility() (src/lib/utils/visibility.ts) bridges the DB string to the domain Visibility union at the query boundary. status maps straight through (domain type is string).
- full_name is genuinely nullable (updateProfile writes null for an empty name); the profile-name domain types keep it string | null and render sites handle null (getInitials returns "?"). Do not narrow it away.

## Key decisions

- creator_id not host_id. Hosts auto-join their own activities as participants.
- No communities table; community emerges via tags + location
- Auth: Google OAuth via Supabase; publishable key (sb*publishable*...) not legacy anon
- Sign-out redirects to the feed (/), not the sign-in page
- Feed distance: browser geolocation on user interaction only; on grant coords are written to profiles.lat/lng (logged-in); falls back to stored profile coords; Distance pill stays visible and interactive in every state. Default 100 mi. Radius filtering is client-side for now (server-side is backlogged for scale).
- Private activities are unlisted, not truly private: any authenticated user with the invite link can view and join; excluded from the public feed. Logged-out visitors see a login prompt.
- profiles.sports text[] is source of truth for activity preferences
- Activities list hardcoded in src/lib/utils/sport-config.ts (SPORTS_LIST, no per-activity colors), in this order: Running, Hiking, Walking, Pickleball, Tennis, Padel, Yoga, Pilates, Climbing, Cycling, Golf, Paddleboard (deliberately grouped in threes so the 3-column pickers in Edit profile and onboarding read as four related rows; keep those grids at 3 columns). No "Other" option anywhere (create/edit form, onboarding, Edit profile, feed Activities filter); validation (isValidSport) rejects anything not in the list, "other" included, on every save path. Removed values (Boxing, Gym, Swimming, Soccer, Basketball, Camping, and old "other" rows; Yoga and Pilates were removed once and are listed again) fall back to the internal Other via toKnownSport: gray pill, "Other" in the detail title, "Let's go!" on the share card. Edit/duplicate/repeat of such a row starts with no activity selected. Canonical activity keys are lowercase, matching activities.sport: every save path (onboarding createProfile, updateProfile, activity create/edit) normalizes to lowercase (normalizeSportKeys) before validation, and profiles.sports is read through one helper, profileSportKeys (lowercase, deduped, unlisted entries dropped), wherever it is shown or compared to activity values (profile queries, Edit profile, feed "Your activities" grouping). Unlisted entries therefore drop on the next profile save. Migration 20261202120000_lowercase_profile_sports lowercases stored rows (applied to staging only). The create/edit form shows "Missing an activity? Tell us at" LEGAL_CONTACT_EMAIL under the picker. Supabase lookup migration planned when stable
- Repeat opens the create form PREFILLED from the source activity (title exact, all fields), dated by repeatStartsAt() (src/lib/utils/next-occurrence.ts): exactly 7 days after the source's start when the source has not ended (upcoming or live, so repeats chain a week at a time), else the next future occurrence from now via nextWeeklyOccurrence() (ended or cancelled). It never inserts directly. Hosts can Repeat from Upcoming (including live) and Past cards. Repeat from the profile pushes the form (Back returns to the profile) with ?from=profile; the post replaces the form entry and lands with ?posted=true&from=profile, whose banner links "Back to your activities"; both flags are stripped. DST-naive (fine for Phoenix, revisit for multi-market).
- Cancel is a status change to 'cancelled', never a delete. Lives in the edit page danger zone, not on cards. Cancelled activities are excluded from the feed and from joining; cards show struck title + Cancelled tag + "N people had joined".
- Profile: Hosting tab is first and DEFAULT for all viewers (owner and visitor). Hosting tab = management hub (Upcoming/Past sections, past collapsed, richer cards with Edit / Copy link / Group chat / Share to Story). Attending mirrors it read-only (host line, quiet Leave with confirm). Non-owners see a read-only list with cancelled hidden. Tab counts = upcoming non-cancelled only.
- Profile header: identity stack is avatar, name, city, bio, then a full-width Instagram button (teal border, all viewers with handle set). Owner only: a gear (aria-label "Profile settings") in the identity card's top right (name row on mobile with reserved right padding, card corner at xl) opens ProfileSettingsMenu on the shared useDropdown + FilterPanel (align="end"): Edit profile (/profile/edit) and Sign out (danger color, signOut action, lands on the feed). No Edit profile button in the header. Sign out lives only in the gear menu. Visitors never see the gear. The "Finish your profile" card shows independently of the gear.
- Timezones: starts_at is a UTC instant. In-app activity dates and times render in America/Phoenix (activity-local), on the server and in the browser, through the one formatter in src/lib/utils/format-time.ts (ACTIVITY_TIME_ZONE). This matches the OG share card and emails and avoids hydration mismatches (React #418), which viewer-local rendering caused (server UTC vs browser zone). The feed calendar buckets activities by their Phoenix day too. The create/edit form still reads and writes times in the viewer's zone (identical for Phoenix users). Multi-market tz per activity remains backlogged.
- Activity lifecycle: ends_at is the single rule (null = starts_at + 1 hour). getActivityPhase() in src/lib/utils/activity-lifecycle.ts returns upcoming / live (starts_at <= now < end) / ended; every phase check goes through it, never an inline time comparison. Feed, map, and personal feed show an activity until its end (queries filter with notEndedFilter(), and the client drops ended cards on the next tick); profile Upcoming = not ended (includes live), Past = ended, tab counts follow. Between start and end the activity reads as live; joining stays open. One live style everywhere, never a pill: a small teal dot (LiveDot), "Happening now" in brand text (medium), and "until {end}" in muted text, from src/components/activities/live-time-lines.tsx. Feed cards use the two-line LiveTimeLines in the time slot with the slot's own time/date line classes, so slot height and title alignment match non-live cards. The one-line LiveLine is used by the detail page date row (dot in the calendar icon's 14px slot, iconSlot), the join modal's short confirmation (in place of the date and time), profile cards (leading the meta line), and the map popup header (dot + "Happening now"; "until {end}" leads its spots line since the full line would not fit beside a long activity name). Solid teal stays reserved for primary actions. Joining is blocked after the end in join_activity() ('ended', mapped to ACTIVITY_ENDED_ERROR), leaveActivity refuses after the end, every join surface handles an ended answer (modal closes, ended state, router.refresh()); on the feed and personal feed a page-level Banner, "This activity just ended" (EndedJoinNotice, auto-dismisses after NOTICE_AUTO_DISMISS_MS in brand.ts, dismissible), lives in the feed's own state above the list so it survives the refresh that removes the card; the detail page shows "This activity has ended" (EndedNotice) in place of Join/Leave and drops Share to Story and Copy invite link for every viewer, host included (inviting is a dead end after the end; Edit stays, and the host's mobile bottom bar goes since it held only Share), and ?join=true never opens the modal for an ended activity. The End time field is always visible beside Start time, prefilled to start + 1 hour, keeps the current duration when the start moves (duplicate and repeat carry the source duration), must be after the start on the same date (never "next day"), max 24 hours (server). An end the form fills in itself (prefill, or following a moved start) is capped at 11:59 PM on the start's date instead of wrapping past midnight, so "End time must be after start time." only appears for an end the user picks (or an 11:59 PM start, which has no valid end). "now" comes from the server once per request (requestNow(), passed to the queries and NowProvider); client components read useNow(), which returns that value on the first render (hydration-safe) and then follows the browser clock every 60s.
- external_link: when set, Join becomes Register (opens external), Rally members shown separately
- Service-role access goes through one server-only admin client, getAdminClient() in src/lib/supabase/admin.ts (SUPABASE_SECRET_KEY, service_role, bypasses RLS; server-only import + runtime window guard). Use it only for reads and writes that deliberately need to bypass RLS, behind narrow purpose-built functions; never hand the client out or use it for a query the publishable-key clients in src/lib/supabase/ can do. Current uses: (1) email notifications' recipient lookup, getNotificationRecipient in src/lib/email/client.ts, which calls get_notification_recipient to read auth.users for the address. That function is granted to service_role only, never authenticated: user ids are already visible via participant lists, so an authenticated grant would be a working email-enumeration path. (2) waiver acceptance inserts (see Waivers).
- Error monitoring: Sentry (@sentry/nextjs) set up via the wizard (configs in sentry.server.config.ts, sentry.edge.config.ts, src/instrumentation-client.ts). Errors only: no tracing, Session Replay, or logs. PII reduced (wizard dataCollection defaults) and a shared beforeSend (scrubEvent in src/lib/utils/sentry-scrub.ts) strips query strings and fragments from request, Referer, and breadcrumb URLs, drops cookies, and keeps only user.id. Browser events go through the tunnel at /monitoring, which is in proxy.ts PUBLIC_PATHS. Enabled only when NEXT_PUBLIC_SENTRY_ENV is production or preview (set in next.config.ts env from VERCEL_ENV at build time; this Vercel project does not expose NEXT_PUBLIC_VERCEL_ENV), so local dev and CI send nothing. Segment error.tsx files and global-error.tsx call Sentry.captureException.

## Working style

- Concise responses. Explain rationale for UX decisions so Wallace makes the final call. Iterate on visual mockups before committing to a Claude Code prompt.
- Codex for isolated single-file tasks; Claude Code for multi-file
- Copy rules: no em dashes, no double dashes, no AI-sounding language, "activities" not "sports"
- If a Tailwind class is applied correctly but not rendering, check @layer utilities vs @utility (v4)

## Shipped (not a roadmap, current reality)

Two-week MVP complete: profile page, feed + map, activity detail (public/private, logged-in/out), quick-join OAuth flow, share card via @vercel/og, ShareStoryModal, edit activity, realtime spots + avatars, form validation, custom→fixed sport tags, private activity gating.
Post-MVP shipped: mobile polish sprint, CI/CD + staging, site-url centralization, field utilities, scrollbar + dropdown styling, disabled button hover fix, activity-create back-button fix, mini-map HMR fix, Instagram group-chat modal (host-only), Instagram handle nudge on join, host IG copy, realtime avatar sync on detail page, private activities as unlisted, distance filter with geolocation + profile fallback (auth-decoupled, in-panel trigger), share card date format, filter bar dropdown redesign (shared FilterPill primitives, edge-aware panels, mobile touch sizing), hosting filter (Show pill), spots pluralization helper, sign-out to feed, profile Hosting management hub, Attending hub (read-only mirror), repeat as prefilled create form with next-occurrence date, cancel as status change in edit danger zone, copy-link feedback state, labeled card actions from md:, profile header action row rework, avatar borders, Expand map button (brand styling, bottom center mobile), Hosting default tab for all viewers, code audit cleanup (dead code, tokens, Toggle/Stepper/Avatar/CardShell, field-base, brand.ts), P0 security pass (requireUser, join_activity capacity RPC, server-side validation everywhere), realtime participant dedup + membership-keyed sync, full-rejection convergence across all join surfaces (useForcedFull + refresh re-seed).

## Backlog

- Unify mobile/desktop layout trees (both mount today; doubles renders and realtime channels; single-subscription-per-activity realtime lift rides with it) — biggest perf item
- Pagination on feed and hosting/attending queries + shared select fragment (before growth)
- loading.tsx / error.tsx for feed, profile, detail segments
- Modal focus traps + dropdown keyboard nav (Escape, arrows, listbox roles)
- Muted-text contrast audit (brand-muted on bg is ~3.5:1, below AA for small text)
- Multi-market timezone support: tz column per activity, single format helper, tz-aware repeat math, date-filter bucketing decision
- Move radius filtering server-side for scale
- Visitor Attending-tab privacy decision (hide, or mutual-only) before launch
- Email notifications via Resend (cancel notifications first), personal feed at rallytime.xyz/feed/[username], calendar view toggle, map view snap heights (data-dependent), wipe prod test data before launch
