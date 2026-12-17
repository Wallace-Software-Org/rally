"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type {
  ActivityWithParticipants,
  JoinResult,
  ParticipantProfile,
} from "@/types";
import { formatActivityTime, formatUntil } from "@/lib/utils/format-time";
import {
  effectiveEndsAt,
  getActivityPhase,
} from "@/lib/utils/activity-lifecycle";
import { useNow } from "@/hooks/use-now";
import { LiveLine } from "@/components/activities/live-time-lines";
import EndedNotice from "@/components/activities/ended-notice";
import ActivityPill from "@/components/ui/activity-pill";
import { MapPinIcon } from "@/components/ui/icons";
import ShareStoryModal from "@/components/ui/share-story-modal";
import JoinConfirmModal from "@/components/activities/join-confirm-modal";
import { isIOSDevice } from "@/lib/utils/platform";
import {
  quickJoinLoginHref,
  spotsLeftText,
} from "@/lib/utils/activity-participants";
import { getSiteUrl } from "@/lib/utils/site-url";
import { useRealtimeParticipants } from "@/hooks/use-realtime-participants";
import { useForcedFull } from "@/hooks/use-forced-full";

type MapPreviewCardProps = {
  activity: ActivityWithParticipants;
  userId: string | null;
  // Whether the viewer has accepted the participant waiver at the current
  // version, as the server page saw it. Decides which join modal opens.
  participantWaiverAccepted: boolean;
  onJoin: () => Promise<JoinResult>;
  onLeave: () => Promise<boolean>;
  onDismiss: () => void;
};

export default function MapPreviewCard({
  activity,
  userId,
  participantWaiverAccepted,
  onJoin,
  onLeave,
  onDismiss,
}: MapPreviewCardProps) {
  const router = useRouter();
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  // Live participant data, same as the feed cards, so the count and join state
  // stay current instead of reading the page-load snapshot.
  const { participants, participantCount } =
    useRealtimeParticipants<ParticipantProfile>({
      activityId: activity.id,
      initialParticipants: activity.participants,
      profileColumns: "full_name, avatar_url",
    });

  const isHost = userId === activity.creator_id;
  const isJoined =
    userId !== null &&
    participants.some((participant) => participant.user_id === userId);

  const max = activity.max_participants;
  // Full override after a capacity rejection, so the popup shows Full at once
  // even before its late-mounted subscription (or the router.refresh re-seed)
  // delivers the filling insert. Bridge, not a latch (see useForcedFull): a
  // popup held open across the sequence must self-heal once the live count
  // confirms fullness, so a later leave reopens the spot without a reselect.
  const [forcedFull, setForcedFull] = useForcedFull(participantCount, max);
  const isFull = max !== null && (forcedFull || participantCount >= max);

  // Lifecycle (see activity-lifecycle). forcedEnded bridges an 'ended' join
  // answer until the refresh drops the activity from the feed.
  const now = useNow();
  const phase = getActivityPhase(activity, now);
  const [forcedEnded, setForcedEnded] = useState(false);
  const ended = forcedEnded || phase === "ended";
  const live = !ended && phase === "live";
  const endsAt = effectiveEndsAt(activity);

  useEffect(() => {
    if (!confirming) return;
    function onOutside(e: MouseEvent) {
      if (!btnRef.current?.contains(e.target as Node)) setConfirming(false);
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [confirming]);

  // The join itself, run by the join modal on confirm. Full handling is exactly
  // what it was before the modal existed.
  async function handleJoin(): Promise<JoinResult> {
    if (!userId || isJoining) return { ok: false, full: false };
    // Joined elsewhere while the modal was open (realtime): nothing left to do.
    if (isJoined) return { ok: true, full: false };
    setIsJoining(true);
    const result = await onJoin();
    if (result.ended) {
      // The modal closes and the popup shows the ended line; the feed's
      // refresh then drops the activity.
      setForcedEnded(true);
    }
    if (result.full) {
      // Show Full at once, then re-seed from the server snapshot (which holds
      // the winner's row) so the feed card behind this popup heals too — the
      // popup, unlike the feed card, is where the loser tapped Join.
      setForcedFull(true);
      router.refresh();
    }
    setIsJoining(false);
    return result;
  }

  async function handleLeave() {
    if (!userId || isLeaving || !isJoined) return;
    setIsLeaving(true);
    const didLeave = await onLeave();
    if (didLeave) {
      setConfirming(false);
    }
    setIsLeaving(false);
  }

  async function handleShare() {
    const activityUrl = `${getSiteUrl()}/activity/${activity.id}`;
    const cardUrl = `/api/activity/${activity.id}/card`;

    if (isIOSDevice()) {
      window.open(cardUrl, "_blank");
    } else {
      try {
        const res = await fetch(cardUrl);
        if (res.ok) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `rally-${activity.id}.png`;
          a.click();
          URL.revokeObjectURL(url);
        }
      } catch {
        // best-effort; still show modal
      }
    }

    await navigator.clipboard.writeText(activityUrl).catch(() => {});
    setShowShareModal(true);
  }

  // Show "Full" in the spots line when full, even if the live count is a hair
  // behind a rejected join (forcedFull), by feeding the helper a maxed count.
  const displayCount = isFull && max !== null ? max : participantCount;

  const primaryAction = isHost ? (
    <Link
      href={`/activity/${activity.id}`}
      className="btn-tier-1 w-full flex items-center justify-center active:bg-brand-teal-active"
    >
      Manage
    </Link>
  ) : ended ? (
    <EndedNotice />
  ) : userId === null ? (
    <div className="flex w-full flex-col items-center gap-1.5">
      <Link
        href={quickJoinLoginHref(activity.id)}
        className="w-full flex items-center justify-center rounded-xl border border-transparent bg-brand-teal text-white text-sm font-semibold py-3 hover:bg-brand-teal-hover active:bg-brand-teal-active transition-colors duration-200"
      >
        Join activity
      </Link>
      <p className="text-[11px] text-center text-brand-muted">
        You will log in with Google.
      </p>
    </div>
  ) : isLeaving ? (
    <button
      disabled
      className="w-full flex items-center justify-center rounded-xl text-sm font-semibold py-3 transition-colors duration-200 disabled:opacity-50 border border-brand-teal text-brand-teal bg-transparent"
    >
      Leaving…
    </button>
  ) : isJoining ? (
    <button
      disabled
      className="btn-tier-1 w-full flex items-center justify-center active:bg-brand-teal-active disabled:opacity-50"
    >
      Joining…
    </button>
  ) : isJoined ? (
    <button
      ref={btnRef}
      onClick={() => (confirming ? handleLeave() : setConfirming(true))}
      disabled={isLeaving}
      className={`cursor-pointer w-full flex items-center justify-center rounded-xl text-sm font-semibold py-3 transition-colors duration-200 disabled:opacity-50 border ${
        confirming
          ? "border-brand-danger text-brand-danger bg-transparent hover:bg-brand-danger/5"
          : "border-brand-teal text-brand-teal bg-transparent hover:bg-brand-teal/5"
      }`}
    >
      {isLeaving ? "Leaving…" : confirming ? "Leave activity?" : "Going ✓"}
    </button>
  ) : !isFull ? (
    <button
      onClick={() => setShowJoinModal(true)}
      disabled={isJoining}
      className="btn-tier-1 cursor-pointer w-full flex items-center justify-center active:bg-brand-teal-active disabled:opacity-50"
    >
      {isJoining ? "Joining…" : "Join activity"}
    </button>
  ) : (
    <button
      disabled
      className="w-full flex items-center justify-center rounded-xl border border-transparent bg-brand-teal text-white text-sm font-semibold py-3 transition-colors duration-200 disabled:opacity-60"
    >
      Full
    </button>
  );

  const ghostButtonClass =
    "btn-tier-2 w-full flex items-center justify-center gap-1.5";

  return (
    <>
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[320px] rounded-2xl bg-brand-bg shadow-xl border border-brand-border p-4 flex flex-col gap-3 z-10">
        {/* Dismiss */}
        <button
          onClick={onDismiss}
          className="absolute top-3 right-3 w-6 h-6 flex items-center justify-center rounded-full bg-brand-avatar-bg text-brand-muted hover:bg-brand-border transition-colors duration-200"
          aria-label="Close"
        >
          <svg
            width="10"
            height="10"
            viewBox="0 0 10 10"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>

        {/* Activity pill + time */}
        {/* Live: the shared live text (dot + "Happening now") takes the
            time's place on the same line, and "until {end}" leads the spots
            line below. "Happening now · until {end}" on this line would not
            fit beside a long activity name in the 320px popup. */}
        <div className="flex items-center gap-2 pr-8">
          <ActivityPill sport={activity.sport} />
          {live ? (
            <LiveLine className="text-xs" />
          ) : (
            <span className="text-xs text-brand-muted">
              {formatActivityTime(activity.starts_at, now)}
            </span>
          )}
        </div>

        {/* Title */}
        <p className="text-base xl:text-sm font-semibold text-brand-text leading-snug">
          {activity.title}
        </p>

        {/* Location + skill + spots */}
        <div className="flex flex-col gap-1">
          <p className="text-sm xl:text-xs text-brand-muted flex items-center gap-1">
            <MapPinIcon />
            <span>
              {activity.location_name}
              {activity.skill_level && ` · ${activity.skill_level}`}
            </span>
          </p>
          <p className="text-xs text-brand-muted">
            {live && endsAt && `${formatUntil(endsAt)} · `}
            {spotsLeftText(activity.max_participants, displayCount)}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          {primaryAction}
          {!isHost && (
            <Link
              href={`/activity/${activity.id}`}
              className="btn-tier-2 w-full flex items-center justify-center"
            >
              View details
            </Link>
          )}
          {userId !== null && (
            <button
              onClick={handleShare}
              className={`cursor-pointer ${ghostButtonClass}`}
            >
              <ShareIcon />
              Share to Story
            </button>
          )}
        </div>
      </div>
      <AnimatePresence>
        {showShareModal && (
          <ShareStoryModal onClose={() => setShowShareModal(false)} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showJoinModal && !isJoined && !ended && (
          <JoinConfirmModal
            activity={activity}
            waiverAccepted={participantWaiverAccepted}
            onJoin={handleJoin}
            onClose={() => setShowJoinModal(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function ShareIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 3v12M7 8l5-5 5 5M20 17v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

