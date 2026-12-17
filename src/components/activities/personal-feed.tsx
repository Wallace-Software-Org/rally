"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { ActivityWithParticipants, JoinResult } from "@/types";
import { joinActivity, leaveActivity } from "@/lib/actions/activities";
import {
  ACTIVITY_ENDED_ERROR,
  ACTIVITY_FULL_ERROR,
} from "@/lib/utils/activity-participants";
import { getActivityPhase } from "@/lib/utils/activity-lifecycle";
import { useNow } from "@/hooks/use-now";
import MapPreviewCard from "@/components/map/map-preview-card";
import EndedJoinNotice from "@/components/activities/ended-join-notice";
import { ActivityCardDesktop } from "@/components/activities/activity-card";
import HostStrip, { type HostSummary } from "@/components/activities/host-strip";
import LocationFilterBar from "@/components/activities/location-filter-bar";
import { type ActivityGroup, isAtCoordKey } from "@/lib/utils/map-groups";

const MapPanel = dynamic(() => import("@/components/map/map-panel"), {
  ssr: false,
});

// The main feed scoped to a single host: same layout trees and cards, no
// filters, no radius logic. The filter pill bar is replaced by the HostStrip.
export default function PersonalFeed({
  activities,
  userId,
  participantWaiverAccepted,
  hostId,
  host,
}: {
  activities: ActivityWithParticipants[];
  userId: string | null;
  // Whether the viewer has accepted the participant waiver at the current
  // version. Threaded to every join surface so each opens the right modal.
  participantWaiverAccepted: boolean;
  hostId: string;
  host: HostSummary;
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Coordinate key of the place whose grouped pin was tapped, or null. A host's
  // repeat series shares a venue, so this is the common case here.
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

  // Ended activities drop off on the client too, without a reload: the server
  // query already excludes them, and useNow() ticks so one that ends while
  // the page is open disappears on the next tick.
  const clock = useNow();
  const current = useMemo(
    () => activities.filter((a) => getActivityPhase(a, clock) !== "ended"),
    [activities, clock],
  );

  const visible = useMemo(() => {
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

  const emptyMessage = `${host.full_name} has no upcoming activities`;

  const selectedActivity = visible.find((a) => a.id === selectedId) ?? null;

  // Panel filter set by tapping a grouped pin, derived so it tracks the live
  // list and clears itself if the place empties out.
  const locationActivities = locationKey
    ? visible.filter((a) => isAtCoordKey(a, locationKey))
    : [];
  const activeLocation =
    locationKey && locationActivities.length > 0
      ? {
          key: locationKey,
          name: locationActivities[0].location_name,
          activities: locationActivities,
        }
      : null;
  const listActivities = activeLocation ? activeLocation.activities : visible;

  function selectLocation(group: ActivityGroup) {
    // No single activity to preview, so the panel does the showing.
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

  const locationBar = activeLocation ? (
    <LocationFilterBar
      name={activeLocation.name}
      count={activeLocation.activities.length}
      onClear={() => setLocationKey(null)}
    />
  ) : null;

  useEffect(() => {
    if (!selectedId) return;
    const el = cardRefs.current.get(selectedId);
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selectedId]);

  // Optimistic join/leave, mirroring the main feed: local state flips instantly,
  // the server action reconciles, and a capacity rejection surfaces as `full`.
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

  // A section-level empty line, not a page-level empty state: it sits under the
  // host strip in an otherwise-populated page, so it aligns to the same content
  // edge as the strip above and takes the vertical offset the first activity
  // card would have. Deliberately not the shared EmptyState, which is the
  // centred, generously-padded treatment for a whole empty screen; this matches
  // the "Nothing coming up." line in the profile hosting/attending sections.
  //
  // The two layout trees differ in where that offset comes from: below xl the
  // parent is px-4 with no vertical padding (the card grid supplies its own
  // py-4), while at xl the parent's px-6 py-4 already covers both branches.
  const emptyPanel = (
    <p className="py-4 xl:py-0 text-sm text-brand-muted">{emptyMessage}</p>
  );

  return (
    <div className="relative flex-1 min-h-0 flex flex-col bg-brand-bg overflow-hidden">
      {endedNotice > 0 && (
        <EndedJoinNotice key={endedNotice} onDismiss={dismissEndedNotice} />
      )}
      {/* ── Map strip — mobile, md, lg: fixed above host strip, hidden at xl ── */}
      <div className="xl:hidden flex-none">
        <MapPanel
          activities={visible}
          userId={userId}
          variant="strip"
          selectedId={selectedId}
          fitToPins
          onDotClick={selectActivityFromPin}
          onGroupClick={selectLocation}
          activeGroupKey={activeLocation?.key ?? null}
        />
      </div>

      {/* ── Host strip — replaces the filter bar (mobile + md, < xl) ── */}
      <div className="xl:hidden flex-none relative z-10 border-b border-brand-border px-4 py-3">
        <HostStrip host={host} />
      </div>

      {/* ── Content area ────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-hidden flex">
        {/* Mobile + md + lg (< xl): single scrollable card grid */}
        <div className="xl:hidden flex-1 overflow-y-auto">
          <div className="max-w-5xl mx-auto px-4">
            {locationBar && <div className="pt-4">{locationBar}</div>}

            {listActivities.length === 0 ? (
              emptyPanel
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 py-4">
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
                        setSelectedId((prev) => (prev === a.id ? null : a.id))
                      }
                      onJoin={() => handleJoin(a.id)}
                      participantWaiverAccepted={participantWaiverAccepted}
                      showHostedBy={a.creator_id !== hostId}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* xl (1280px+): fixed 720px left panel + map fills remaining space */}
        <div className="hidden xl:flex flex-1 overflow-hidden">
          {/* Left panel — 720px fixed, scrolls independently */}
          <div className="w-180 flex-none flex flex-col border-r border-brand-border">
            {/* Host strip — full width of left panel, in the filter bar slot */}
            <div className="flex-none relative z-10 border-b border-brand-border px-6 py-3">
              <HostStrip host={host} />
            </div>

            {/* Scrollable card area */}
            <div className="flex-1 overflow-y-auto">
              <div className="px-6 py-4">
                {locationBar && <div className="mb-3">{locationBar}</div>}

                {listActivities.length === 0 ? (
                  emptyPanel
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
                          setSelectedId((prev) => (prev === a.id ? null : a.id))
                        }
                        onJoin={() => handleJoin(a.id)}
                        participantWaiverAccepted={participantWaiverAccepted}
                        showHostedBy={a.creator_id !== hostId}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Map panel — fills remaining space, always visible at xl */}
          <div className="flex-1 overflow-hidden flex flex-col">
            <MapPanel
              activities={visible}
              userId={userId}
              variant="full"
              selectedId={selectedId}
              fitToPins
              onDotClick={selectActivityFromPin}
              onGroupClick={selectLocation}
              activeGroupKey={activeLocation?.key ?? null}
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
        </div>
      </div>
    </div>
  );
}
