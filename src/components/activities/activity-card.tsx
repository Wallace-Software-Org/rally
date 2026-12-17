"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import type {
  ActivityHostSummary,
  ActivityWithParticipants,
  JoinResult,
  Participant,
} from "@/types";
import { useRealtimeParticipants } from "@/hooks/use-realtime-participants";
import { useForcedFull } from "@/hooks/use-forced-full";
import {
  getParticipantsWithHostFirst,
  quickJoinLoginHref,
  spotsLeftText,
} from "@/lib/utils/activity-participants";
import { formatActivityDate } from "@/lib/utils/format-time";
import {
  effectiveEndsAt,
  getActivityPhase,
} from "@/lib/utils/activity-lifecycle";
import { useNow } from "@/hooks/use-now";
import LiveTimeLines from "@/components/activities/live-time-lines";

// The card's top-right time slot lines, shared by the normal and live states.
const TIME_LINE_CLS =
  "text-sm xl:text-xs font-medium text-brand-text leading-tight";
const DATE_LINE_CLS = "text-sm xl:text-xs text-brand-muted leading-tight";
import Avatar from "@/components/ui/avatar";
import { shouldBlurAvatarForViewer } from "@/lib/utils/avatar";
import ActivityPill from "@/components/ui/activity-pill";
import { MapPinIcon } from "@/components/ui/icons";
import JoinConfirmModal from "@/components/activities/join-confirm-modal";

type CardProps = {
  activity: ActivityWithParticipants;
  userId: string | null;
  isJoined: boolean;
  isJoining: boolean;
  // Returns the join outcome so the card can flip to Full on a capacity
  // rejection, mirroring the map popup, and so the join modal can react to a
  // waiverRequired answer.
  onJoin: () => Promise<JoinResult>;
};

function initialParticipants(
  activity: ActivityWithParticipants,
): Participant[] {
  if (!Array.isArray(activity.participants)) return [];

  return getParticipantsWithHostFirst({
    participants: activity.participants,
    creatorId: activity.creator_id,
    hostProfile: activity.host,
  });
}

function hasUserJoined(
  participants: Participant[],
  currentUserId: string | null,
) {
  return (
    currentUserId !== null &&
    participants.some((participant) => participant.user_id === currentUserId)
  );
}

function getAvatarParticipants(
  activity: ActivityWithParticipants,
  participants: Participant[],
) {
  return getParticipantsWithHostFirst({
    participants,
    creatorId: activity.creator_id,
    hostProfile: activity.host,
  })
    .filter((participant) => participant.profiles)
    .slice(0, 5);
}


// ── CardAction ────────────────────────────────────────────────────────────────
// Shared CTA pill used by both card variants. Priority order:
//   host → null  |  ended → Ended  |
//   logged-out → Join (starts sign in via Google, then opens the join modal)  |
//   joined → Going ✓  |  full → Full  |  → Join

function CardAction({
  activity,
  userId,
  isJoined,
  isJoining,
  onJoin,
  spotsLeft,
  router,
  showJoinAction = true,
  ended = false,
}: Omit<CardProps, "onJoin"> & {
  onJoin: () => void;
  spotsLeft: number | null;
  router: ReturnType<typeof useRouter>;
  showJoinAction?: boolean;
  // Past its end (see activity-lifecycle): joining is closed.
  ended?: boolean;
}) {
  const pill =
    "w-20 h-9 flex items-center justify-center rounded-full text-xs font-semibold";

  if (!showJoinAction && userId !== activity.creator_id) {
    return null;
  }

  if (userId === activity.creator_id) {
    // Host indicator lives in the top-left tag row (see CardTags).
    return null;
  }

  if (ended) {
    return <span className="text-sm text-brand-muted font-medium">Ended</span>;
  }

  if (userId === null) {
    return (
      <button
        onClick={(e) => {
          // Both preventDefault and stopPropagation needed: card root is a
          // tappable div/Link that would also fire without these.
          e.preventDefault();
          e.stopPropagation();
          router.push(quickJoinLoginHref(activity.id));
        }}
        className={`${pill} border border-brand-border text-brand-muted hover:border-brand-teal hover:text-brand-teal transition-colors duration-200`}
      >
        Join
      </button>
    );
  }

  if (isJoined) {
    return (
      <span
        className={`${pill} cursor-pointer border border-brand-teal text-brand-teal bg-transparent`}
      >
        Going ✓
      </span>
    );
  }

  if (spotsLeft !== null && spotsLeft <= 0) {
    return <span className="text-sm text-brand-muted font-medium">Full</span>;
  }

  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onJoin();
      }}
      disabled={isJoining}
      className={`${pill} cursor-pointer bg-brand-teal text-white hover:bg-brand-teal-hover active:bg-brand-teal-active transition-colors duration-200 disabled:opacity-50`}
    >
      {isJoining ? "…" : "Join"}
    </button>
  );
}

// ── CardTags ──────────────────────────────────────────────────────────────────
// Top-left tag row: Sport tag, then Hosting (host only), then Private (private
// activities, shown only to the creator or a participant who can already see it).

function CardTags({
  activity,
  userId,
  isParticipant,
}: {
  activity: ActivityWithParticipants;
  userId: string | null;
  isParticipant: boolean;
}) {
  const isHost = userId !== null && activity.creator_id === userId;
  const showPrivate =
    activity.visibility === "private" && (isHost || isParticipant);

  return (
    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
      <ActivityPill sport={activity.sport} />
      {isHost && (
        <span className="tag-warm w-min rounded-full px-2.5 py-0.5 text-xs font-medium">
          Hosting
        </span>
      )}
      {showPrivate && (
        <span className="tag-private w-min rounded-full px-2.5 py-0.5 text-xs font-medium">
          Private
        </span>
      )}
    </div>
  );
}

// "Hosted by [creator]" meta line for personal-feed cards the profile is
// attending rather than hosting, mirroring the profile Attending card. Links to
// the creator's profile only on the div-rooted card (showDetails); the grid card
// is itself an anchor, so a nested link there would be invalid markup.
function HostedByLine({
  host,
  linkable,
}: {
  host: ActivityHostSummary | null;
  linkable: boolean;
}) {
  if (!host) return null;
  const inner = (
    <>
      <Avatar
        src={host.avatar_url}
        name={host.full_name}
        dimension={20}
        className="w-5 h-5 flex-none"
        initialsClassName="text-[9px]"
      />
      <span className="truncate">Hosted by {host.full_name}</span>
    </>
  );

  return linkable && host.username ? (
    <Link
      href={`/profile/${host.username}`}
      onClick={(e) => e.stopPropagation()}
      className="mt-0.5 flex items-center gap-1.5 text-xs text-brand-muted hover:text-brand-text transition-colors duration-200 w-fit"
    >
      {inner}
    </Link>
  ) : (
    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-brand-muted w-fit">
      {inner}
    </span>
  );
}

// ── ActivityCardDesktop ───────────────────────────────────────────────────────
// Used at all breakpoints in the feed grid.
// showDetails=true  (xl left panel): clicking fires onSelect → opens map popup
// showDetails=false (< xl grid):     clicking navigates to the detail page

type DesktopCardProps = CardProps & {
  // Whether the viewer has accepted the participant waiver at the current
  // version, as the server page saw it. Decides which join modal opens.
  participantWaiverAccepted: boolean;
  isActive: boolean;
  showDetails: boolean;
  onSelect: () => void;
  // Personal feed: show a "Hosted by [creator]" line for activities the page's
  // profile is attending rather than hosting.
  showHostedBy?: boolean;
};

export function ActivityCardDesktop({
  activity,
  userId,
  isActive,
  showDetails,
  isJoining,
  onSelect,
  onJoin,
  participantWaiverAccepted,
  showHostedBy = false,
}: DesktopCardProps) {
  const router = useRouter();
  const [showJoinModal, setShowJoinModal] = useState(false);
  const { participants: liveParticipants, participantCount } =
    useRealtimeParticipants({
      activityId: activity.id,
      initialParticipants: initialParticipants(activity),
      profileColumns: "full_name, avatar_url",
    });
  const isJoinedLive = hasUserJoined(liveParticipants, userId);

  const max = activity.max_participants;
  // Full override after a capacity rejection, so a simultaneous-join loser flips
  // to Full immediately even before the router.refresh re-seed lands. Bridge,
  // not a latch (see useForcedFull): it releases once the live count confirms
  // fullness, so a later leave reopens the card.
  const [forcedFull, setForcedFull] = useForcedFull(participantCount, max);
  // Lifecycle (see activity-lifecycle). useNow() matches the server on the
  // first render, then ticks, so the card flips to live without a reload.
  // forcedEnded bridges an 'ended' join answer until the refresh drops the card.
  const now = useNow();
  const phase = getActivityPhase(activity, now);
  const [forcedEnded, setForcedEnded] = useState(false);
  const ended = forcedEnded || phase === "ended";
  const live = !ended && phase === "live";
  const endsAt = effectiveEndsAt(activity);
  const isFull = max !== null && (forcedFull || participantCount >= max);
  const spotsLeft = max === null ? null : isFull ? 0 : max - participantCount;
  const displayCount = isFull && max !== null ? max : participantCount;

  // The join itself, run by the join modal on confirm. Full handling is exactly
  // what it was before the modal existed.
  async function handleJoin(): Promise<JoinResult> {
    const result = await onJoin();
    if (result.ended) {
      // The parent feed refreshes, which drops the card; until then it reads
      // Ended and the modal closes.
      setForcedEnded(true);
    }
    if (result.full) {
      setForcedFull(true);
      // Re-seed from the server snapshot (which includes the winner's row) so
      // the count self-corrects everywhere, not just this card.
      router.refresh();
    }
    return result;
  }

  const avatarParticipants = getAvatarParticipants(activity, liveParticipants);
  const { time, date } = formatActivityDate(activity.starts_at, now);

  const cardClass = `h-full rounded-xl px-4 py-5 flex flex-col gap-1 transition-colors duration-200 border ${
    isActive
      ? "border-brand-teal bg-brand-teal/10"
      : "border-brand-border bg-brand-bg hover:border-brand-border-hover card-hover-tint"
  }`;

  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <CardTags
          activity={activity}
          userId={userId}
          isParticipant={isJoinedLive}
        />
        {/* Time slot: time over date, or while live the same two lines as
            text ("Happening now" / "until {end}"), so every card's slot is the
            same height and titles line up across the grid. */}
        <div className="flex flex-col items-end shrink-0">
          {live && endsAt ? (
            <LiveTimeLines
              endsAt={endsAt}
              lineClassName={TIME_LINE_CLS}
              subLineClassName={DATE_LINE_CLS}
            />
          ) : (
            <>
              <span className={TIME_LINE_CLS}>{time}</span>
              <span className={DATE_LINE_CLS}>{date}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <p className="text-lg font-semibold text-brand-text leading-snug truncate">
          {activity.title}
        </p>

        <p className="text-sm xl:text-xs text-brand-muted flex items-center gap-1 min-w-0">
          <MapPinIcon />
          <span className="truncate">{activity.location_name}</span>
          {activity.skill_level && (
            <span className="text-brand-muted flex-none">
              · {activity.skill_level}
            </span>
          )}
        </p>

        {showHostedBy && (
          <HostedByLine host={activity.host} linkable={showDetails} />
        )}
      </div>
      {/* mt-auto pushes this row to the bottom when the grid stretches cards to equal height */}
      <div className="flex items-center gap-2 mt-auto pt-1">
        {avatarParticipants.length > 0 && (
          <div className="flex -space-x-1.5 flex-none">
            {avatarParticipants.map((participant) => {
              const profile = participant.profiles!;
              const shouldBlurAvatar = shouldBlurAvatarForViewer(
                userId,
                participant.user_id === activity.creator_id,
              );

              return (
                <Avatar
                  key={participant.id}
                  src={profile.avatar_url}
                  name={profile.full_name}
                  dimension={20}
                  blur={shouldBlurAvatar}
                  className="w-5 h-5 ring-[1.5px] ring-brand-bg"
                  initialsClassName="text-[8px]"
                />
              );
            })}
          </div>
        )}
        <span className="text-xs text-brand-muted flex-1">
          {spotsLeftText(activity.max_participants, displayCount)}
        </span>
        <CardAction
          activity={activity}
          userId={userId}
          isJoined={isJoinedLive}
          isJoining={isJoining}
          onJoin={() => setShowJoinModal(true)}
          spotsLeft={spotsLeft}
          router={router}
          showJoinAction={showDetails}
          ended={ended}
        />
      </div>
    </>
  );

  // A sibling of the card, not a child: the card root is a Link or a tappable
  // div, and clicks or Enter inside the modal must not reach its handlers.
  const joinModal = (
    <AnimatePresence>
      {showJoinModal && !isJoinedLive && !ended && (
        <JoinConfirmModal
          activity={activity}
          waiverAccepted={participantWaiverAccepted}
          onJoin={handleJoin}
          onClose={() => setShowJoinModal(false)}
        />
      )}
    </AnimatePresence>
  );

  if (showDetails) {
    return (
      <>
        <div
          role="button"
          tabIndex={0}
          onClick={onSelect}
          onKeyDown={(e) => e.key === "Enter" && onSelect()}
          className={`cursor-pointer ${cardClass}`}
        >
          {inner}
        </div>
        {joinModal}
      </>
    );
  }

  return (
    <>
      <Link
        href={`/activity/${activity.id}`}
        className={`cursor-pointer ${cardClass}`}
      >
        {inner}
      </Link>
      {joinModal}
    </>
  );
}
