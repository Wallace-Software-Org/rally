"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import SiteFooter from "@/components/nav/site-footer";
import SignedOutIntro from "@/components/activities/signed-out-intro";
import { toKnownSport } from "@/lib/utils/sport-config";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ActivityWithParticipants, JoinResult } from "@/types";
import { joinActivity, leaveActivity } from "@/lib/actions/activities";
import {
  ACTIVITY_ENDED_ERROR,
  ACTIVITY_FULL_ERROR,
} from "@/lib/utils/activity-participants";
import { getActivityPhase } from "@/lib/utils/activity-lifecycle";
import { useScrollMoreRight } from "@/hooks/use-scroll-more-right";
import { useNow } from "@/hooks/use-now";
import { activityDayKey } from "@/lib/utils/format-time";
import { updateUserLocation } from "@/lib/actions/profiles";
import MapPreviewCard from "@/components/map/map-preview-card";
import EndedJoinNotice from "@/components/activities/ended-join-notice";
import {
  DatePickerPill,
  DistancePickerPill,
  ActivitiesPicker,
  ShowPicker,
  ViewToggle,
  type ShowFilter,
  type FeedView,
} from "@/components/activities/activity-filters";
import { ActivityCardDesktop } from "@/components/activities/activity-card";
import { EmptyState } from "@/components/ui/empty-state";
import CalendarView, {
  CalendarDesktop,
} from "@/components/activities/calendar-view";
import LocationFilterBar from "@/components/activities/location-filter-bar";
import {
  type ActivityGroup,
  isAtCoordKey,
} from "@/lib/utils/map-groups";
import { useLocation } from "@/hooks/use-location";
import { type DateFilter, matchesDateFilter } from "@/lib/utils/date-filters";
import {
  type YearMonth,
  currentYearMonth,
  localDayKey,
  keyToDate,
} from "@/lib/utils/calendar";
import {
  parseFeedParams,
  serializeFeedParams,
} from "@/lib/utils/feed-url-params";
import {
  type DistanceFilter,
  DEFAULT_DISTANCE_FILTER,
  calculateDistance,
} from "@/lib/utils/distance";

const MapPanel = dynamic(() => import("@/components/map/map-panel"), {
  ssr: false,
});

export default function ActivityFeed({
  activities,
  userId,
  participantWaiverAccepted,
  userActivities = [],
  profileLat = null,
  profileLng = null,
}: {
  activities: ActivityWithParticipants[];
  userId: string | null;
  // Whether the viewer has accepted the participant waiver at the current
  // version. Threaded to every join surface so each opens the right modal.
  participantWaiverAccepted: boolean;
  userActivities?: string[];
  profileLat?: number | null;
  profileLng?: number | null;
}) {
  const initialCoords =
    profileLat != null && profileLng != null
      ? { lat: profileLat, lng: profileLng }
      : null;
  const {
    coords,
    status: locationStatus,
    request: requestLocation,
  } = useLocation(initialCoords);

  // URL mirroring: seed view + Activities from the query string on first client
  // render (lazy, so params paint immediately with no default-state flash), then
  // state is the single source of truth. Only these two are mirrored back below.
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [urlSeed] = useState(() =>
    parseFeedParams(new URLSearchParams(searchParams?.toString() ?? "")),
  );

  const [sports, setSports] = useState<string[]>(urlSeed.sports);
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [distance, setDistance] = useState<DistanceFilter>(
    DEFAULT_DISTANCE_FILTER,
  );
  const [show, setShow] = useState<ShowFilter>("all");
  // Map (default) vs calendar. Client-only, not persisted. Shared here so the
  // mobile and desktop trees never diverge.
  // "Today" for the calendar: the Phoenix day of useNow(), as a local-midnight
  // Date the grid helpers read. useNow() returns the server's request time on
  // the first render, so the highlighted day matches the server HTML.
  const clock = useNow();
  const now = useMemo(() => keyToDate(activityDayKey(clock)), [clock]);
  const [view, setView] = useState<FeedView>(urlSeed.view);
  const [calendarMonth, setCalendarMonth] = useState<YearMonth>(() =>
    currentYearMonth(now),
  );
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  // Mobile filter bar: the pills scroll under the pinned view toggle.
  const pillScrollRef = useRef<HTMLDivElement | null>(null);
  const pillsMoreRight = useScrollMoreRight(pillScrollRef);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Coordinate key of the place whose grouped pin was tapped, or null. Only the
  // key is held: the activities are re-derived, so realtime and filter changes
  // flow through instead of freezing at tap time.
  const [locationKey, setLocationKey] = useState<string | null>(null);
  const [joined, setJoined] = useState<Set<string>>(
    () =>
      new Set(
        activities
          .filter((a) => a.participants.some((p) => p.user_id === userId))
          .map((a) => a.id),
      ),
  );
  const [joining, setJoining] = useState<Set<string>>(new Set());
  // "This activity just ended", after a join that came back ended. Feed
  // state, so it outlives the refresh that removes the card.
  // A counter, not a flag: each ended join restarts the notice's timer.
  const [endedNotice, setEndedNotice] = useState(0);
  const dismissEndedNotice = useCallback(() => setEndedNotice(0), []);

  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());

  // Mirror view + Activities to the URL as they change. Uses the History API
  // (not router.replace) so a filter toggle never re-requests the RSC payload
  // for this client-filtered page, and replaceState (not push) so filter churn
  // never pollutes back-button history. Non-default values only, so the bare URL
  // stays bare.
  useEffect(() => {
    const url = `${pathname}${serializeFeedParams({ view, sports })}`;
    window.history.replaceState(null, "", url);
  }, [pathname, view, sports]);

  // Persist browser-granted coords to the profile (logged-in only). status is
  // "granted" only after an explicit request(), never for the initial profile
  // coords, so this never echoes profile coords back. Fire and forget.
  useEffect(() => {
    if (!userId || locationStatus !== "granted" || !coords) return;
    void updateUserLocation(coords.lat, coords.lng);
  }, [userId, locationStatus, coords]);

  const hasCoords = coords != null;

  // Ended activities drop off on the client too, without a reload: the server
  // query already excludes them, and useNow() ticks so one that ends while
  // the page is open disappears on the next tick.
  const current = useMemo(
    () => activities.filter((a) => getActivityPhase(a, clock) !== "ended"),
    [activities, clock],
  );

  const activitiesWithLocalParticipation = useMemo(() => {
    if (!userId) return current;

    return current.map((activity) => {
      const hasUserParticipant = activity.participants.some(
        (participant) => participant.user_id === userId,
      );
      const shouldBeJoined = joined.has(activity.id);

      if (hasUserParticipant === shouldBeJoined) return activity;

      return {
        ...activity,
        participants: shouldBeJoined
          ? [
              ...activity.participants,
              {
                id: `local-${activity.id}-${userId}`,
                user_id: userId,
                profiles: null,
              },
            ]
          : activity.participants.filter(
              (participant) => participant.user_id !== userId,
            ),
      };
    });
  }, [current, joined, userId]);

  // Client-side distance filtering for now. Move server-side (bounding box /
  // PostGIS) once data scales beyond a single region.
  function withinDistance(a: ActivityWithParticipants): boolean {
    if (!coords || distance === "any") return true;
    // Never hide activities that are missing coordinates.
    if (a.lat == null || a.lng == null) return true;
    return calculateDistance(coords.lat, coords.lng, a.lat, a.lng) <= distance;
  }

  // Show scope (logged-in only). Hosting and Attending are mutually exclusive:
  // Attending explicitly excludes activities the user created.
  function matchesShow(a: ActivityWithParticipants): boolean {
    if (!userId || show === "all") return true;
    if (show === "hosting") return a.creator_id === userId;
    return joined.has(a.id) && a.creator_id !== userId;
  }

  // Activities and Distance and Show apply to both views. The Time pill (date
  // filter) applies to map/list only; the calendar grid is its own time filter,
  // so the calendar reads baseFiltered (no date filter).
  const baseFiltered = activitiesWithLocalParticipation.filter(
    (a) =>
      (sports.length === 0 ||
        // toKnownSport: an activity no longer in the list matches "Other".
        sports.some((s) => s.toLowerCase() === toKnownSport(a.sport))) &&
      withinDistance(a) &&
      matchesShow(a),
  );
  const visible = baseFiltered.filter((a) =>
    matchesDateFilter(a.starts_at, dateFilter),
  );

  // Every map on the page draws from this list, so a grouped pin's count always
  // matches the cards the panel shows for it. Calendar view feeds the map the
  // full set: its time filter is the grid, not the Time pill.
  const mapActivities = view === "calendar" ? baseFiltered : visible;

  // Panel filter set by tapping a grouped pin. Derived rather than stored, so
  // it tracks the current filters, and drops itself when the place no longer
  // has anything to show (a filter change, say) rather than stranding the bar.
  const locationActivities = locationKey
    ? mapActivities.filter((a) => isAtCoordKey(a, locationKey))
    : [];
  const activeLocation =
    locationKey && locationActivities.length > 0
      ? {
          key: locationKey,
          name: locationActivities[0].location_name,
          activities: locationActivities,
        }
      : null;

  function selectLocation(group: ActivityGroup) {
    // A grouped pin stands for several activities, so there is no one activity
    // to preview: close any open popup and let the panel do the showing.
    setSelectedId(null);
    setLocationKey(group.key);
  }

  // Picking a pin drops any location filter, so the popup can't preview an
  // activity the filtered panel isn't listing. Card clicks keep the filter:
  // those cards are the filter.
  function selectActivityFromPin(id: string) {
    setLocationKey(null);
    setSelectedId((prev) => (prev === id ? null : id));
  }

  // The toggle swaps the panel out from under the bar, and the mobile calendar
  // has no map to set a location filter from, so drop it on the way across.
  function changeView(next: FeedView) {
    setLocationKey(null);
    setView(next);
  }

  // Calendar view: the day the desktop grid highlights and lists activities for.
  // Defaults to today until the user picks one; the shared selectedDay stays
  // null so the mobile calendar (which starts with no selection) is unaffected.
  const calendarDay = selectedDay ?? localDayKey(now);

  // Desktop day selection also snaps the grid to that day's month, so choosing a
  // day from another month (the empty-day "next up" link) brings the grid along.
  // Mobile keeps plain setSelectedDay (its days are always in the displayed
  // month, and the mobile calendar has no map).
  //
  // Moving to a different day drops the map selection, so the popup can never
  // show an activity from a day the panel isn't listing. Re-picking the day
  // already selected is a no-op, which leaves a pin click on that day standing.
  // Picking any day also leaves a location filter: the day is what the user
  // asked for now, and the bar is the other way back.
  function selectCalendarDay(key: string) {
    if (key !== calendarDay) setSelectedId(null);
    setLocationKey(null);
    setSelectedDay(key);
    setCalendarMonth(currentYearMonth(keyToDate(key)));
  }

  // Resets every filter pill to its unfiltered state (Distance to Any distance,
  // not the 100 mi first-load default). Used by the "Clear filters" action in
  // the filters-exclude-everything empty state.
  function clearFilters() {
    setSports([]);
    setDateFilter("all");
    setDistance("any");
    setShow("all");
  }

  // Search baseFiltered (superset of visible) so the map popup resolves in
  // calendar view too, where the Time pill is off and cards come from baseFiltered.
  const selectedActivity =
    baseFiltered.find((a) => a.id === selectedId) ?? null;

  useEffect(() => {
    if (!selectedId) return;
    const el = cardRefs.current.get(selectedId);
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selectedId]);

  // Optimistic updates: local state is mutated immediately so the UI responds
  // instantly, then a successful join or leave refreshes the route so the server
  // snapshot (and the router cache entry a back navigation would reuse) catches
  // up. The refresh re-seeds props only; the local joined/joining sets persist.
  async function handleJoin(activityId: string): Promise<JoinResult> {
    if (!userId || joined.has(activityId) || joining.has(activityId)) {
      return { ok: false, full: false };
    }

    setJoining((prev) => new Set(prev).add(activityId));
    setJoined((prev) => new Set(prev).add(activityId));

    const { error, waiverRequired } = await joinActivity(activityId);

    if (error) {
      setJoined((prev) => {
        const next = new Set(prev);
        next.delete(activityId);
        return next;
      });
    } else {
      router.refresh();
    }

    setJoining((prev) => {
      const next = new Set(prev);
      next.delete(activityId);
      return next;
    });

    const ended = error === ACTIVITY_ENDED_ERROR;
    // Ended: the refresh re-seeds the feed from the not-ended query, which
    // drops the card, so the page-level notice (not the card) says why.
    if (ended) {
      setEndedNotice((n) => n + 1);
      router.refresh();
    }

    return {
      ok: !error,
      full: error === ACTIVITY_FULL_ERROR,
      ended,
      waiverRequired,
      error,
    };
  }

  async function handleLeave(activityId: string): Promise<boolean> {
    if (!userId) return false;

    setJoined((prev) => {
      const next = new Set(prev);
      next.delete(activityId);
      return next;
    });

    const { error } = await leaveActivity(activityId);

    if (error) {
      setJoined((prev) => new Set(prev).add(activityId));
    } else {
      router.refresh();
    }

    return !error;
  }

  // Shared across the mobile and desktop filter bars. The Time pill drops out in
  // calendar view (the grid is the time filter).
  const filterPills = (
    <>
      <ActivitiesPicker
        selected={sports}
        onChange={setSports}
        userActivities={userActivities}
      />
      {view === "map" && (
        <DatePickerPill value={dateFilter} onChange={setDateFilter} />
      )}
      <DistancePickerPill
        value={distance}
        onChange={setDistance}
        hasCoords={hasCoords}
        status={locationStatus}
        isLoggedIn={userId != null}
        onRequestLocation={requestLocation}
      />
      {userId && <ShowPicker value={show} onChange={setShow} />}
    </>
  );

  // Location filter, shared by every panel: the same bar and the same cards on
  // mobile and desktop, differing only in the width they sit in.
  const locationBar = activeLocation ? (
    <LocationFilterBar
      name={activeLocation.name}
      count={activeLocation.activities.length}
      onClear={() => setLocationKey(null)}
    />
  ) : null;
  const listActivities = activeLocation ? activeLocation.activities : visible;

  // Two distinct empty cases, not one: nothing posted (activities, the
  // unfiltered set the server sent, is itself empty) vs filters excluding an
  // otherwise non-empty feed. The second can only happen once some filter
  // departs from its default, since every filter passes everything through
  // at its default value, so no separate "filters active" check is needed
  // beyond activities being non-empty while the filtered list is.
  const feedEmptyState =
    listActivities.length > 0
      ? null
      : current.length === 0
        ? userId
          ? {
              heading: "Nothing posted yet",
              body: "Post what you are doing this week and see who comes along.",
              action: (
                <Link href="/activity/new" className="link-action text-sm">
                  Post activity
                </Link>
              ),
            }
          : {
              heading: "Nothing posted yet",
              body: "Be the first. Post a run, hike, or anything you're up for.",
              // Same destination as the header's Sign up button.
              action: (
                <Link href="/login" className="link-action text-sm">
                  Post an activity
                </Link>
              ),
            }
        : {
            heading: "No activities match your filters",
            body: "Try widening the distance or picking a later date.",
            action: (
              <button
                onClick={clearFilters}
                className="link-action text-sm cursor-pointer"
              >
                Clear filters
              </button>
            ),
          };

  // Mobile calendar (stack). Desktop uses CalendarDesktop below.
  const mobileCalendar = (
    <CalendarView
      activities={baseFiltered}
      now={now}
      month={calendarMonth}
      onMonthChange={setCalendarMonth}
      selectedKey={selectedDay}
      onSelectDay={setSelectedDay}
    />
  );

  return (
    <div className="relative flex-1 min-h-0 flex flex-col bg-brand-bg overflow-hidden">
      {endedNotice > 0 && (
        <EndedJoinNotice key={endedNotice} onDismiss={dismissEndedNotice} />
      )}
      {/* ── Map strip — mobile/md/lg map view only; hidden at xl and in calendar ── */}
      {view === "map" && (
        <div className="xl:hidden flex-none">
          <MapPanel
            activities={mapActivities}
            userId={userId}
            variant="strip"
            selectedId={selectedId}
            onDotClick={selectActivityFromPin}
            onGroupClick={selectLocation}
            activeGroupKey={activeLocation?.key ?? null}
          />
        </div>
      )}

      {/* ── Signed-out intro — mobile: under the map strip, above the pills ── */}
      {!userId && (
        <SignedOutIntro
          variant="mobile"
          className="xl:hidden flex-none px-4 pt-4 pb-1"
        />
      )}

      {/* ── Filter bar — mobile + md (< xl): the pills scroll horizontally
          (hidden scrollbar, never wraps) and the view toggle stays pinned on
          the right. Only while the pills overflow and are not scrolled to
          their end: a short fade at the pills' right edge and a divider on
          the toggle's left (both always laid out, so nothing shifts). ── */}
      <div className="xl:hidden flex-none relative z-10 border-b border-brand-border flex items-stretch">
        <div className="relative flex-1 min-w-0">
          <div
            ref={pillScrollRef}
            className="flex flex-nowrap items-center gap-2.5 pl-4 py-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {filterPills}
          </div>
          {/* Scroll affordance: the documented exception to no-gradients. */}
          <div
            aria-hidden="true"
            data-pill-fade
            className={`pointer-events-none absolute inset-y-0 right-0 w-6 bg-linear-to-r from-transparent to-brand-bg transition-opacity duration-200 ${
              pillsMoreRight ? "opacity-100" : "opacity-0"
            }`}
          />
        </div>
        <div
          data-view-toggle-slot
          className={`flex-none flex items-center pl-3.5 pr-4 border-l-[0.5px] transition-colors duration-200 ${
            pillsMoreRight ? "border-brand-border" : "border-transparent"
          }`}
        >
          <ViewToggle value={view} onChange={changeView} />
        </div>
      </div>

      {/* ── Content area ────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-hidden flex">
        {/* Mobile + md + lg (< xl): calendar (fixed grid + scrolling agenda) or
            card grid (scrolling list) */}
        {view === "calendar" ? (
          <div className="xl:hidden flex-1 min-w-0 min-h-0 flex flex-col">
            {mobileCalendar}
          </div>
        ) : (
          <div className="xl:hidden flex-1 overflow-y-auto">
            {/* min-h-full column: a short list pushes the footer to the
                bottom of the scroll area, a long one leaves it after the
                last card. The list has no bottom padding, so the footer's own
                py-3 sets equal space above and below the links. The Post bar
                is a flex sibling below this scroll area (not an overlay), so
                it never covers the footer and needs no extra clearance. */}
            <div className="min-h-full flex flex-col">
              <div className="w-full max-w-5xl mx-auto px-4">
                {locationBar && <div className="pt-4">{locationBar}</div>}

                {feedEmptyState ? (
                  <EmptyState
                    heading={feedEmptyState.heading}
                    body={feedEmptyState.body}
                    action={feedEmptyState.action}
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-4">
                    {listActivities.map((a) => (
                      <div
                        key={a.id}
                        className="h-full"
                        ref={(el) => {
                          if (el) cardRefs.current.set(a.id, el);
                          else cardRefs.current.delete(a.id);
                        }}
                      >
                        <ActivityCardDesktop
                          activity={a}
                          userId={userId}
                          isActive={selectedId === a.id}
                          showDetails={false}
                          isJoined={joined.has(a.id)}
                          isJoining={joining.has(a.id)}
                          onSelect={() =>
                            setSelectedId((prev) =>
                              prev === a.id ? null : a.id,
                            )
                          }
                          onJoin={() => handleJoin(a.id)}
                          participantWaiverAccepted={participantWaiverAccepted}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <SiteFooter className="mt-auto" />
            </div>
          </div>
        )}

        {/* xl (1280px+): map view = 720px panel + map; calendar view = its own
            full-width layout (grid + agenda), no map */}
        <div className="hidden xl:flex flex-1 overflow-hidden">
          {view === "map" ? (
            <>
              {/* Left panel — 720px fixed, scrolls independently */}
              <div className="w-180 flex-none flex flex-col border-r border-brand-border">
                {!userId && (
                  <SignedOutIntro
                    variant="desktop"
                    className="flex-none px-6 pt-6 pb-1"
                  />
                )}
                {/* Filter bar — full width of left panel */}
                <div className="flex-none relative z-10 border-b border-brand-border px-6 flex flex-wrap items-center gap-2 py-3">
                  {filterPills}
                  <div className="ml-auto">
                    <ViewToggle value={view} onChange={changeView} />
                  </div>
                </div>

                {/* Scrollable card area */}
                <div className="flex-1 overflow-y-auto">
                  <div className="min-h-full flex flex-col">
                    <div className="px-6 pt-4">
                      {locationBar && <div className="mb-3">{locationBar}</div>}

                      {feedEmptyState ? (
                        <EmptyState
                          heading={feedEmptyState.heading}
                          body={feedEmptyState.body}
                          action={feedEmptyState.action}
                        />
                      ) : (
                        <div className="grid grid-cols-2 gap-3">
                          {listActivities.map((a) => (
                            <ActivityCardDesktop
                              key={a.id}
                              activity={a}
                              userId={userId}
                              isActive={selectedId === a.id}
                              showDetails={true}
                              isJoined={joined.has(a.id)}
                              isJoining={joining.has(a.id)}
                              onSelect={() =>
                                setSelectedId((prev) =>
                                  prev === a.id ? null : a.id,
                                )
                              }
                              onJoin={() => handleJoin(a.id)}
                              participantWaiverAccepted={
                                participantWaiverAccepted
                              }
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    <SiteFooter className="mt-auto" />
                  </div>
                </div>
              </div>

              {/* Map panel — fills remaining space, always visible at xl */}
              <div className="flex-1 overflow-hidden flex flex-col">
                <MapPanel
                  activities={mapActivities}
                  userId={userId}
                  variant="full"
                  selectedId={selectedId}
                  onDotClick={selectActivityFromPin}
                  onGroupClick={selectLocation}
                  activeGroupKey={activeLocation?.key ?? null}
                  userLat={coords?.lat ?? null}
                  userLng={coords?.lng ?? null}
                >
                  {selectedActivity && (
                    <MapPreviewCard
                      key={selectedActivity.id}
                      activity={selectedActivity}
                      userId={userId}
                      onJoin={() => handleJoin(selectedActivity.id)}
                      participantWaiverAccepted={participantWaiverAccepted}
                      onLeave={() => handleLeave(selectedActivity.id)}
                      onDismiss={() => setSelectedId(null)}
                    />
                  )}
                </MapPanel>
              </div>
            </>
          ) : (
            <>
              {/* Left panel — same 720px width as list view: filter bar, then
                  the month grid pinned over the selected day's activities */}
              <div className="w-180 flex-none flex flex-col border-r border-brand-border">
                {!userId && (
                  <SignedOutIntro
                    variant="desktop"
                    className="flex-none px-6 pt-6 pb-1"
                  />
                )}
                <div className="flex-none relative z-10 border-b border-brand-border px-6 flex flex-wrap items-center gap-2 py-3">
                  {filterPills}
                  <div className="ml-auto">
                    <ViewToggle value={view} onChange={changeView} />
                  </div>
                </div>
                <CalendarDesktop
                  activities={baseFiltered}
                  now={now}
                  month={calendarMonth}
                  onMonthChange={setCalendarMonth}
                  selectedKey={calendarDay}
                  onSelectDay={selectCalendarDay}
                  userId={userId}
                  joined={joined}
                  joining={joining}
                  selectedId={selectedId}
                  onSelectActivity={(id) =>
                    setSelectedId((prev) => (prev === id ? null : id))
                  }
                  onJoin={handleJoin}
                  participantWaiverAccepted={participantWaiverAccepted}
                  locationBar={locationBar}
                  locationActivities={activeLocation?.activities ?? null}
                />
              </div>

              {/* Map — identical to list view: same pins, same selection
                  (click a pin or a card to fly + pop up) */}
              <div className="flex-1 overflow-hidden flex flex-col">
                <MapPanel
                  activities={mapActivities}
                  userId={userId}
                  variant="full"
                  selectedId={selectedId}
                  onDotClick={selectActivityFromPin}
                  onGroupClick={selectLocation}
                  activeGroupKey={activeLocation?.key ?? null}
                  userLat={coords?.lat ?? null}
                  userLng={coords?.lng ?? null}
                >
                  {selectedActivity && (
                    <MapPreviewCard
                      key={selectedActivity.id}
                      activity={selectedActivity}
                      userId={userId}
                      onJoin={() => handleJoin(selectedActivity.id)}
                      participantWaiverAccepted={participantWaiverAccepted}
                      onLeave={() => handleLeave(selectedActivity.id)}
                      onDismiss={() => setSelectedId(null)}
                    />
                  )}
                </MapPanel>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Post activity button — mobile (full width) and md/lg (max-w-xs centered) ── */}
      {userId && (
        <div className="xl:hidden flex-none border-t border-brand-border p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <Link
            href="/activity/new"
            className="w-full md:max-w-xs md:mx-auto flex items-center justify-center gap-2 rounded-xl bg-brand-teal text-white text-sm font-semibold py-3.5 hover:bg-brand-teal-hover active:bg-brand-teal-active transition-colors duration-200"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M7 1.5V12.5M1.5 7H12.5"
                stroke="white"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            Post an activity
          </Link>
        </div>
      )}
    </div>
  );
}
