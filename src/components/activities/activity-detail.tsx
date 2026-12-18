"use client";

import { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";

const ActivityMiniMap = dynamic(
  () => import("@/components/map/activity-mini-map"),
  { ssr: false },
);
import type { ActivityDetail, JoinResult } from "@/types";
import { joinActivity, leaveActivity } from "@/lib/actions/activities";
import { useRealtimeParticipants } from "@/hooks/use-realtime-participants";
import { useForcedFull } from "@/hooks/use-forced-full";
import { useFlashParam } from "@/hooks/use-flash-param";
import { AnimatePresence, motion } from "framer-motion";
import Banner from "@/components/ui/banner";
import ActivityPill from "@/components/ui/activity-pill";
import MetaPill from "@/components/ui/meta-pill";
import ShareStoryModal from "@/components/ui/share-story-modal";
import GroupChatModal from "@/components/activities/group-chat-modal";
import JoinConfirmModal from "@/components/activities/join-confirm-modal";
import BackButton from "@/components/ui/back-button";
import Avatar from "@/components/ui/avatar";
import { EditIcon, MapPinIcon } from "@/components/ui/icons";
import {
  ACTIVITY_ENDED_ERROR,
  ACTIVITY_FULL_ERROR,
  getParticipantsWithHostFirst,
  quickJoinLoginHref,
  spotsLeftText,
} from "@/lib/utils/activity-participants";
import { shouldBlurAvatarForViewer } from "@/lib/utils/avatar";
import { isIOSDevice } from "@/lib/utils/platform";
import { COPY_FEEDBACK_MS } from "@/lib/brand";
import { formatDetailDate } from "@/lib/utils/format-time";
import {
  effectiveEndsAt,
  getActivityPhase,
} from "@/lib/utils/activity-lifecycle";
import { useNow } from "@/hooks/use-now";
import { LiveLine } from "@/components/activities/live-time-lines";
import MetaIconSlot, { META_ROW_GAP } from "@/components/ui/meta-icon-slot";
import EndedNotice from "@/components/activities/ended-notice";

function Divider() {
  return <div className="h-px bg-brand-border" />;
}


function ExternalLinkIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M13 5h6m0 0v6m0-6-9 9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

// `action` puts a control on the header row, right aligned against the label.
// Without one the row renders exactly as the plain label always did.
function SectionLabel({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
        {children}
      </p>
      {action}
    </div>
  );
}

function LocationButton({
  locationName,
  lat,
  lng,
  iconSlot = false,
}: {
  locationName: string;
  lat: number | null;
  lng: number | null;
  // Header meta row: put the pin in the shared MetaIconSlot so its text lines
  // up with the date and Happening now rows. The mobile Location section
  // keeps the bare pin.
  iconSlot?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onOutside(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  async function copyAddress() {
    await navigator.clipboard.writeText(locationName);
    setCopied(true);
    setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
  }

  const appleUrl =
    lat != null && lng != null
      ? `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(locationName)}`
      : `https://maps.apple.com/?q=${encodeURIComponent(locationName)}`;
  const googleUrl =
    lat != null && lng != null
      ? `https://maps.google.com/?q=${lat},${lng}`
      : `https://maps.google.com/?q=${encodeURIComponent(locationName)}`;

  return (
    <div ref={ref} className="relative">
      <div className="flex items-center gap-2 flex-wrap text-sm">
        <button
          onClick={() => setOpen((p) => !p)}
          className={`flex items-center ${META_ROW_GAP} text-brand-muted hover:text-brand-teal transition-colors duration-200 group`}
        >
          {iconSlot ? (
            <MetaIconSlot>
              <MapPinIcon
                size={12}
                className="text-brand-teal/70 group-hover:text-brand-teal transition-colors duration-200"
              />
            </MetaIconSlot>
          ) : (
            <MapPinIcon
              size={12}
              className="text-brand-teal/70 group-hover:text-brand-teal transition-colors duration-200"
            />
          )}
          <span className="group-hover:underline">{locationName}</span>
        </button>
        <span className="text-brand-muted/50 select-none">·</span>
        <button
          onClick={() => setOpen((p) => !p)}
          className="link-action cursor-pointer"
        >
          Get directions
        </button>
      </div>

      {/* Mobile: overlay */}
      <AnimatePresence>
        {open && (
          <motion.div
            className="md:hidden fixed inset-0 bg-black/30 z-40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={() => setOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Mobile: bottom sheet */}
      <AnimatePresence>
        {open && (
          <motion.div
            className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-brand-bg rounded-t-2xl p-4 flex flex-col gap-2"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            <div className="w-9 h-1 bg-brand-border rounded-full mx-auto mb-1" />
            <button
              onClick={copyAddress}
              className="w-full flex items-center justify-center rounded-xl bg-brand-surface border border-brand-border py-3.5 text-sm font-medium text-brand-text hover:bg-brand-surface-deep transition-colors duration-200"
            >
              {copied ? "Copied" : "Copy address"}
            </button>
            <a
              href={appleUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="w-full flex items-center justify-center rounded-xl bg-brand-surface border border-brand-border py-3.5 text-sm font-medium text-brand-text hover:bg-brand-surface-deep transition-colors duration-200"
            >
              Open in Apple Maps
            </a>
            <a
              href={googleUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="w-full flex items-center justify-center rounded-xl bg-brand-surface border border-brand-border py-3.5 text-sm font-medium text-brand-text hover:bg-brand-surface-deep transition-colors duration-200"
            >
              Open in Google Maps
            </a>
            <button
              onClick={() => setOpen(false)}
              className="w-full flex items-center justify-center py-3 text-sm text-brand-muted"
            >
              Cancel
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop: popover */}
      {open && (
        <div className="hidden md:block absolute top-full mt-1.5 left-0 z-50 w-max min-w-48 bg-brand-bg border border-brand-border rounded-xl shadow-lg py-1 overflow-hidden">
          <button
            onClick={copyAddress}
            className="w-full flex items-center px-4 py-2.5 text-sm text-brand-text hover:bg-brand-surface transition-colors duration-200 text-left"
          >
            {copied ? "Copied" : "Copy address"}
          </button>
          <a
            href={appleUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex items-center px-4 py-2.5 text-sm text-brand-text hover:bg-brand-surface transition-colors duration-200"
          >
            Open in Apple Maps
          </a>
          <a
            href={googleUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex items-center px-4 py-2.5 text-sm text-brand-text hover:bg-brand-surface transition-colors duration-200"
          >
            Open in Google Maps
          </a>
        </div>
      )}
    </div>
  );
}

const POSTED_COMPANION_PARAMS = ["from"] as const;

export default function ActivityDetailView({
  activity,
  userId,
  participantWaiverAccepted,
  showPostedBanner: initialShowPostedBanner = false,
  postedFromProfile = false,
  autoOpenJoin = false,
  needsProfileSetup = false,
  viewerProfile = null,
}: {
  activity: ActivityDetail;
  userId: string | null;
  // Whether the viewer has accepted the participant waiver at the current
  // version, as the server page saw it. Decides which join modal opens.
  participantWaiverAccepted: boolean;
  showPostedBanner?: boolean;
  // Posted via Repeat from the profile (?from=profile): the posted banner links
  // back to the host's profile so they can keep repeating.
  postedFromProfile?: boolean;
  // Landed here from the logged-out quick-join OAuth flow (?join=true): open the
  // join modal instead of joining silently.
  autoOpenJoin?: boolean;
  // The viewer's profile still needs setup; after a quick-join the "You're in"
  // banner nudges them to finish it.
  needsProfileSetup?: boolean;
  viewerProfile?: {
    id: string;
    full_name: string | null;
    username: string | null;
    avatar_url: string | null;
    instagram_handle: string | null;
  } | null;
}) {
  const initiallyJoined = activity.participants.some(
    (p) => p.user_id === userId,
  );
  const router = useRouter();
  // Live participant list drives the "Who's going" avatars, the count, AND the
  // CTA's joined state (below), so the two can never disagree. It re-seeds from
  // the server whenever the seed's membership changes (a router.refresh, or a
  // page restored from the client cache and then refreshed), which is exactly
  // when a useState copy of "joined" taken at mount would go stale.
  // Remote joins/leaves stream in via realtime; the acting user's own join or
  // leave is applied optimistically through the returned mutators (deduped by
  // user_id so the realtime echo of their own change does not double-add).
  const {
    participants,
    participantCount,
    addParticipant,
    removeParticipantByUserId,
  } = useRealtimeParticipants({
    activityId: activity.id,
    initialParticipants: activity.participants,
    profileColumns: "full_name, avatar_url, instagram_handle, username",
  });
  const isJoined =
    userId !== null && participants.some((p) => p.user_id === userId);
  const [joining, setJoining] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [leaveConfirm, setLeaveConfirm] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showGroupChatModal, setShowGroupChatModal] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  // Full override after a capacity rejection; the router.refresh re-seed
  // follows. Bridge, not a latch (see useForcedFull): it releases once the live
  // count confirms fullness, so a later leave reopens the spot.
  const [forcedFull, setForcedFull] = useForcedFull(
    participantCount,
    activity.max_participants,
  );
  const [showPostedBanner, dismissPostedBanner] = useFlashParam(
    "posted",
    initialShowPostedBanner,
    POSTED_COMPANION_PARAMS,
  );
  const profileHref =
    postedFromProfile && userId === activity.creator_id && activity.host.username
      ? `/profile/${activity.host.username}`
      : null;
  const [showJustJoinedBanner, setShowJustJoinedBanner] = useState(false);
  // Lifecycle (see activity-lifecycle). useNow() matches the server's request
  // time on the first render, then ticks, so the page flips to live or ended
  // while open. forcedEnded bridges an 'ended' answer from the server until
  // the refresh re-seeds.
  const now = useNow();
  const phase = getActivityPhase(activity, now);
  const [forcedEnded, setForcedEnded] = useState(false);
  const ended = forcedEnded || phase === "ended";
  const live = !ended && phase === "live";
  const endsAt = effectiveEndsAt(activity);
  // Quick-join lands here with ?join=true: open the join modal right away, but
  // only when there is actually something to join (never once it has ended).
  const [showJoinModal, setShowJoinModal] = useState(
    () =>
      autoOpenJoin &&
      userId !== null &&
      userId !== activity.creator_id &&
      !initiallyJoined &&
      activity.status !== "cancelled" &&
      phase !== "ended" &&
      (activity.max_participants === null ||
        activity.participants.length < activity.max_participants),
  );

  useEffect(() => {
    if (!leaveConfirm) return;
    function onOutside(e: MouseEvent) {
      if (!(e.target as Element).closest?.("[data-leave-btn]")) {
        setLeaveConfirm(false);
      }
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [leaveConfirm]);

  // Strip ?join=true once it has been acted on, so a refresh or a shared copy of
  // the URL does not reopen the modal.
  useEffect(() => {
    if (!autoOpenJoin) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("join");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }, [autoOpenJoin]);

  const isHost = userId === activity.creator_id;
  const viewerCanSeeProfiles = isHost || isJoined;
  const spotsLeft =
    activity.max_participants === null
      ? null
      : Math.max(0, activity.max_participants - participantCount);
  const hostParticipantProfile = {
    full_name: activity.host.full_name,
    avatar_url: activity.host.avatar_url,
    instagram_handle: activity.host.instagram_handle,
    username: activity.host.username,
  };
  const goingParticipants = getParticipantsWithHostFirst({
    participants,
    creatorId: activity.creator_id,
    hostProfile: hostParticipantProfile,
    createHostParticipant: (profile) => ({
      id: `host-${activity.creator_id}`,
      user_id: activity.creator_id,
      profiles: profile,
    }),
  });
  // Group-chat roster: everyone going, host included, host first. The host is
  // part of the chat, so they count toward the total and their own handle goes
  // in the copied list. A host with no handle still counts in the denominator;
  // the modal only copies handles that exist.
  const groupChatRoster = goingParticipants.map((p) => ({
    id: p.id,
    full_name: p.profiles?.full_name ?? "",
    username: p.profiles?.username ?? null,
    avatar_url: p.profiles?.avatar_url ?? null,
    instagram_handle: p.profiles?.instagram_handle ?? null,
  }));
  // The button is pointless with no one to invite, so it only appears once a
  // joiner other than the host has a handle set.
  const canInviteToGroupChat =
    isHost &&
    participants.some(
      (p) =>
        p.user_id !== activity.creator_id &&
        Boolean(p.profiles?.instagram_handle?.trim()),
    );
  const isFull = forcedFull || (spotsLeft !== null && spotsLeft <= 0);
  const displayCount =
    isFull && activity.max_participants !== null
      ? activity.max_participants
      : participantCount;
  const skillDisplay = activity.skill_level
    ? activity.skill_level.charAt(0).toUpperCase() +
      activity.skill_level.slice(1)
    : "All levels";
  // The join itself, run by the join modal on confirm. Full handling is exactly
  // what it was before the modal existed.
  async function handleJoin(): Promise<JoinResult> {
    if (!userId || joining) return { ok: false, full: false };
    // Joined elsewhere while the modal was open (realtime): nothing left to do.
    if (isJoined) return { ok: true, full: false };
    setJoining(true);
    const { error, waiverRequired } = await joinActivity(activity.id);
    const full = error === ACTIVITY_FULL_ERROR;
    const endedNow = error === ACTIVITY_ENDED_ERROR;
    if (endedNow) {
      // It ended while the page was open: show the ended line (the modal
      // closes on this answer) and re-seed from the server.
      setForcedEnded(true);
      router.refresh();
    }
    if (full) {
      // Lost a simultaneous join: reflect Full at once, then re-seed from the
      // server snapshot (which includes the winner's row).
      setForcedFull(true);
      router.refresh();
    }
    if (!error) {
      // Quick-join users arrive with a bare profile; nudge them to finish it.
      if (autoOpenJoin && needsProfileSetup) setShowJustJoinedBanner(true);
      // Optimistically add the viewer to "Who's going" so their avatar appears
      // immediately. Prefer their original participant entry if they left this
      // session; otherwise build one from viewerProfile. addParticipant dedupes
      // by user_id, so the realtime echo of this insert will not double-add.
      const original = activity.participants.find((p) => p.user_id === userId);
      if (original) {
        addParticipant(original);
      } else {
        // The CTA derives from this list, so the viewer must always be added
        // here, profile or not; the refresh below fills in the canonical row.
        addParticipant({
          id: `viewer-${userId}`,
          user_id: userId,
          profiles: viewerProfile
            ? {
                full_name: viewerProfile.full_name ?? "",
                avatar_url: viewerProfile.avatar_url,
                instagram_handle: null,
                username: viewerProfile.username,
              }
            : null,
        });
      }
      // Re-seed from the server so this page, and the cache entry a back
      // navigation would reuse, reflect the join.
      router.refresh();
    }
    setJoining(false);
    return { ok: !error, full, ended: endedNow, waiverRequired, error };
  }

  async function handleLeave() {
    if (!userId || leaving || !isJoined) return;
    setLeaving(true);
    const { error } = await leaveActivity(activity.id);
    if (!error) {
      removeParticipantByUserId(userId);
      router.refresh();
    } else if (error === ACTIVITY_ENDED_ERROR) {
      // Leaving closes with the end too: switch to the ended line.
      setForcedEnded(true);
      router.refresh();
    }
    setLeaving(false);
    setLeaveConfirm(false);
  }

  async function handleCopyLink() {
    await navigator.clipboard.writeText(window.location.href);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), COPY_FEEDBACK_MS);
  }

  async function handleShare() {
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
    await navigator.clipboard.writeText(window.location.href).catch(() => {});
    setShowShareModal(true);
  }

  // ── CTA — rendered in bottom bar (mobile), inline (md/lg), right panel (xl).
  // Viewer-side only: the host's primary action is Share to Story, and Edit is
  // a ghost button on the tag row, so neither call site renders this for a host.
  // Ended: a plain line replaces Join/Leave for every viewer (not a disabled
  // button). Who's going, the details, and the host's tools stay.
  const ctaButton = ended ? (
    <div className="w-full max-w-156">
      <EndedNotice />
    </div>
  ) : isJoined ? (
    <button
      data-leave-btn
      onClick={() => (leaveConfirm ? handleLeave() : setLeaveConfirm(true))}
      className={`cursor-pointer w-full max-w-156 flex items-center justify-center rounded-xl text-sm font-semibold py-3.5 transition-colors duration-200 border ${
        leaveConfirm
          ? "border-brand-danger text-brand-danger bg-transparent hover:bg-brand-danger/5"
          : "border-brand-teal text-brand-teal bg-transparent hover:bg-brand-teal/5"
      }`}
    >
      {leaving ? "Leaving…" : leaveConfirm ? "Leave activity?" : "Going ✓"}
    </button>
  ) : userId === null ? (
    <div className="flex flex-col items-center gap-1.5 w-full max-w-156">
      <Link
        href={quickJoinLoginHref(activity.id)}
        className="w-full flex items-center justify-center rounded-xl bg-brand-teal text-white text-sm font-semibold py-3.5 hover:bg-brand-teal-hover active:bg-brand-teal-active transition-colors duration-200"
      >
        Join activity
      </Link>
      <p className="text-xs text-center text-brand-muted">
        You will log in with Google.
      </p>
    </div>
  ) : isFull ? (
    <button
      disabled
      className="w-full max-w-156 flex items-center justify-center rounded-xl bg-brand-teal text-white text-sm font-semibold py-3.5 transition-colors duration-200 disabled:opacity-60"
    >
      Full
    </button>
  ) : (
    <button
      onClick={() => setShowJoinModal(true)}
      disabled={joining}
      className="btn-tier-1 cursor-pointer w-full max-w-156 flex items-center justify-center active:bg-brand-teal-active disabled:opacity-60"
    >
      {joining ? "Joining…" : "Join activity"}
    </button>
  );

  // Share to Story and Copy invite link exist to bring people along, a dead
  // end once the activity has ended, so both go for every viewer then (host
  // included). Edit stays.
  const shareBtn = (tier: string) =>
    userId && !ended ? (
      <button
        onClick={handleShare}
        className={`${tier} cursor-pointer w-full max-w-156 flex items-center justify-center gap-1.5 transition-colors duration-200`}
      >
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
        Share to Story
      </button>
    ) : null;

  // Teal text action on the Who's going header row, not in the action rail:
  // setting up the chat is a one-time job, not a primary action. Sized to the
  // label it sits beside.
  const groupChatBtn = canInviteToGroupChat ? (
    <button
      onClick={() => setShowGroupChatModal(true)}
      className="link-action inline-flex items-center gap-1.5 flex-none cursor-pointer text-xs whitespace-nowrap"
    >
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M8.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 19v-1a4 4 0 0 1 4-4h3a4 4 0 0 1 4 4v1M16.5 9.5a2.5 2.5 0 1 0 0-5M17 14h.5a4 4 0 0 1 4 4v.5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Group chat
    </button>
  ) : null;

  // Host-only, shown on all activities (public and private) so any host can
  // grab a shareable link. Uses a neutral tier to match the sibling actions.
  const copyLinkBtn = (tier: string) =>
    isHost && !ended ? (
      <button
        onClick={handleCopyLink}
        className={`${tier} cursor-pointer w-full max-w-156 flex items-center justify-center gap-2 transition-colors duration-200`}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="9"
            y="9"
            width="11"
            height="11"
            rx="2"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {linkCopied ? "Copied!" : "Copy invite link"}
      </button>
    ) : null;

  // Nudge joined participants who have no Instagram handle to add one, so hosts
  // can pull them into a group chat. Hidden once a handle exists.
  const viewerHasInstagram = Boolean(viewerProfile?.instagram_handle?.trim());
  const showInstagramNudge = isJoined && !!viewerProfile && !viewerHasInstagram;
  const instagramNudge = showInstagramNudge ? (
    <div className="w-full max-w-156 rounded-xl border-[0.5px] border-brand-teal bg-brand-teal/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-brand-teal">
      <span className="font-medium">
        Add your Instagram so hosts can invite you to a group chat.
      </span>
      <Link
        href="/profile/edit"
        className="rounded-lg border border-brand-teal px-3 py-1.5 text-xs font-semibold text-brand-teal hover:bg-brand-teal/10 transition-colors duration-200 whitespace-nowrap"
      >
        Add Instagram
      </Link>
    </div>
  ) : null;

  const registerBtn = (tier: string) =>
    userId && activity.external_link && !ended ? (
      <a
        href={activity.external_link}
        target="_blank"
        rel="noopener noreferrer"
        className={`${tier} w-full max-w-156 flex items-center justify-center gap-1.5 transition-colors duration-200`}
      >
        <ExternalLinkIcon />
        Register here
      </a>
    ) : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-brand-bg">
      {/* ── Scrollable content ───────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-3">
        {showPostedBanner && (
          <div className="px-4 pt-4 max-w-2xl mx-auto w-full">
            <Banner
              onDismiss={dismissPostedBanner}
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-col gap-0.5">
                <span>Your activity is live.</span>
                {activity.visibility === "private" && (
                  <span className="text-xs font-normal">
                    This activity is private. Use copy invite link to share it.
                  </span>
                )}
              </div>
              {userId && (
                <div className="flex items-center justify-end gap-2 flex-none">
                  {profileHref && (
                    <Link
                      href={profileHref}
                      className="rounded-lg border border-brand-teal px-3 py-1.5 text-xs font-semibold text-brand-teal hover:bg-brand-teal/10 transition-colors duration-200 whitespace-nowrap"
                    >
                      Back to your activities
                    </Link>
                  )}
                  <button
                    onClick={handleShare}
                    className="rounded-lg border border-brand-teal px-3 py-1.5 text-xs font-semibold text-brand-teal hover:bg-brand-teal/10 transition-colors duration-200 whitespace-nowrap"
                  >
                    Share to Story
                  </button>
                </div>
              )}
            </Banner>
          </div>
        )}
        {showJustJoinedBanner && (
          <div className="px-4 pt-4 xl:px-8 xl:max-w-5xl xl:mx-auto w-full">
            <div className="relative rounded-xl border border-brand-teal bg-brand-teal/10 px-4 py-3 pr-12 text-sm text-brand-teal">
              You&apos;re in.{" "}
              <Link href="/onboarding" className="underline">
                Finish setting up your profile
              </Link>{" "}
              when you&apos;re ready.
              <button
                onClick={() => setShowJustJoinedBanner(false)}
                aria-label="Dismiss"
                className="absolute top-1/2 -translate-y-1/2 right-3 w-8 h-8 flex items-center justify-center rounded-full text-brand-teal hover:bg-brand-teal/10 transition-colors duration-200"
              >
                ×
              </button>
            </div>
          </div>
        )}
        {/* xl: max-width wrapper with flex row; md/lg: centered single column */}
        <div className="xl:max-w-5xl xl:mx-auto xl:px-8 xl:flex xl:items-start xl:gap-10 xl:pt-8">
          {/* ── Main content column ─────────────────────────────────────────── */}
          <div className="flex-1 max-w-2xl mx-auto px-4 md:px-6 xl:max-w-none xl:mx-0 xl:px-0 py-6 flex flex-col gap-6">
            {/* 1. Header */}
            <div className="flex flex-col gap-3">
              {/* Below xl the back button shares the activity pill's row
                  (inline, not floating), so no empty band sits above the
                  header. At xl it is hidden and the row is just the pill. */}
              <div className="flex items-center gap-2.5">
                <BackButton variant="inline" />
                <ActivityPill sport={activity.sport} />
              </div>
              {/* Title and its meta rows are one group: tight 6px gaps inside,
                  12px (the outer gap-3) from the pill row above. */}
              <div data-header-title-group className="flex flex-col gap-1.5">
                {/* Edit reads as a text action beside the title it edits, sitting
                    on the title's first baseline. Same row at every width. */}
                <div className="flex items-baseline gap-2.5">
                  <h1 className="text-2xl font-medium text-brand-text leading-snug">
                    {activity.title}
                  </h1>
                  {isHost && (
                    <Link
                      href={`/activity/${activity.id}/edit`}
                      className="link-action inline-flex items-center gap-1 flex-none text-sm"
                    >
                      <EditIcon size={13} />
                      Edit
                    </Link>
                  )}
                </div>
                {/* Live: the dot takes the calendar icon's slot, and the row reads
                    "Happening now · until {end}", like the location row (icon +
                    text). No pill. */}
                {live && endsAt ? (
                  <p className="flex text-sm">
                    <LiveLine endsAt={endsAt} iconSlot />
                  </p>
                ) : (
                  <p
                    className={`flex items-center ${META_ROW_GAP} text-sm text-brand-muted`}
                  >
                    <MetaIconSlot>
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 14 14"
                        fill="none"
                        aria-hidden="true"
                        className="flex-none"
                      >
                        <rect
                          x="1"
                          y="2"
                          width="12"
                          height="11"
                          rx="1.5"
                          stroke="currentColor"
                          strokeWidth="1.2"
                        />
                        <path
                          d="M1 5h12M5 1v2M9 1v2"
                          stroke="currentColor"
                          strokeWidth="1.2"
                          strokeLinecap="round"
                        />
                      </svg>
                    </MetaIconSlot>
                    {activity.starts_at
                      ? formatDetailDate(activity.starts_at)
                      : "Date and time not set"}
                  </p>
                )}
                {/* Location row — xl only (map stays in right panel) */}
                {activity.location_name && (
                  <div className="hidden xl:flex">
                    <LocationButton
                      locationName={activity.location_name}
                      lat={activity.lat}
                      lng={activity.lng}
                      iconSlot
                    />
                  </div>
                )}
              </div>
            </div>

            <Divider />

            {/* 2. Hosted by */}
            <div>
              <SectionLabel>Hosted by</SectionLabel>
              <div className="flex items-center gap-3">
                {activity.host.username ? (
                  <Link href={`/profile/${activity.host.username}`}>
                    <Avatar
                      src={activity.host.avatar_url}
                      name={activity.host.full_name}
                      dimension={40}
                      className="w-10 h-10 flex-none"
                      initialsClassName="text-sm"
                    />
                  </Link>
                ) : (
                  <Avatar
                    src={activity.host.avatar_url}
                    name={activity.host.full_name}
                    dimension={40}
                    className="w-10 h-10 flex-none"
                    initialsClassName="text-sm"
                  />
                )}
                <div className="flex flex-col gap-1 min-w-0">
                  <p className="text-sm font-semibold text-brand-text leading-none">
                    {activity.host.full_name}
                  </p>
                  {activity.host.instagram_handle && (
                    <p className="text-xs text-brand-muted">
                      @{activity.host.instagram_handle}
                    </p>
                  )}
                  <MetaPill>{activity.hosted_count} activities hosted</MetaPill>
                </div>
              </div>
            </div>

            <Divider />

            {/* 3. About + meta pills */}
            <div>
              <SectionLabel>About</SectionLabel>
              <p className="text-base xl:text-sm leading-relaxed text-brand-text">
                {activity.description}
              </p>
              <div className="flex flex-wrap gap-2 mt-3">
                <MetaPill>{skillDisplay}</MetaPill>
                <MetaPill>
                  {spotsLeftText(activity.max_participants, displayCount)}
                </MetaPill>
                {activity.visibility === "private" && (
                  <MetaPill>Private</MetaPill>
                )}
              </div>
            </div>

            {/* 4. Location — mobile + md/lg only; owns its top divider so xl stays clean */}
            <div className="xl:hidden flex flex-col gap-3">
              <div className="h-px bg-brand-border" />
              <SectionLabel>Location</SectionLabel>
              {activity.location_name && (
                <LocationButton
                  locationName={activity.location_name}
                  lat={activity.lat}
                  lng={activity.lng}
                />
              )}
              {typeof activity.lat === "number" &&
              typeof activity.lng === "number" ? (
                <div className="rounded-xl overflow-hidden h-44">
                  <ActivityMiniMap lat={activity.lat} lng={activity.lng} />
                </div>
              ) : (
                <div className="rounded-xl h-44 bg-brand-map-bg flex items-center justify-center">
                  <span className="text-sm text-brand-muted">
                    Location not available
                  </span>
                </div>
              )}
            </div>

            <Divider />

            {/* 5. Who's going */}
            <div>
              <SectionLabel action={groupChatBtn}>Who&apos;s going</SectionLabel>
              {goingParticipants.length === 0 ? (
                <p className="text-sm text-brand-muted">
                  No one yet — be the first
                </p>
              ) : (
                <>
                  {/* Mobile: horizontal scroll row */}
                  <div className="md:hidden relative">
                    <div
                      className="flex gap-2 overflow-x-auto pb-1"
                      style={{ scrollbarWidth: "none" }}
                    >
                      {goingParticipants.map((p) => {
                        const name = p.profiles?.full_name ?? "?";
                        const firstName = name.split(" ")[0] ?? name;
                        const shouldBlurAvatar = shouldBlurAvatarForViewer(
                          userId,
                          p.user_id === activity.creator_id,
                        );
                        const avatarEl = (
                          <Avatar
                            src={p.profiles?.avatar_url ?? null}
                            name={name}
                            dimension={44}
                            blur={shouldBlurAvatar}
                            className="w-11 h-11"
                            initialsClassName="text-xs"
                          />
                        );
                        return (
                          <div
                            key={p.id}
                            className="flex flex-col items-center gap-1.5 flex-none w-13"
                          >
                            {viewerCanSeeProfiles && p.profiles?.username ? (
                              <Link href={`/profile/${p.profiles.username}`}>
                                {avatarEl}
                              </Link>
                            ) : (
                              avatarEl
                            )}
                            {userId && (
                              <span className="text-sm xl:text-xs text-brand-text truncate w-full text-center leading-tight">
                                {firstName}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="absolute right-0 top-0 bottom-0 w-8 bg-linear-to-r from-transparent to-brand-bg pointer-events-none" />
                  </div>

                  {/* md+: horizontal scroll row */}
                  <div className="hidden md:block relative">
                    <div
                      className="flex gap-2 overflow-x-auto pb-1"
                      style={{ scrollbarWidth: "none" }}
                    >
                      {goingParticipants.map((p) => {
                        const name = p.profiles?.full_name ?? "?";
                        const firstName = name.split(" ")[0] ?? name;
                        const shouldBlurAvatar = shouldBlurAvatarForViewer(
                          userId,
                          p.user_id === activity.creator_id,
                        );
                        const avatarEl = (
                          <Avatar
                            src={p.profiles?.avatar_url ?? null}
                            name={name}
                            dimension={40}
                            blur={shouldBlurAvatar}
                            className="w-10 h-10"
                            initialsClassName="text-xs"
                          />
                        );
                        return (
                          <div
                            key={p.id}
                            className="flex flex-col items-center gap-1 flex-none w-13"
                          >
                            {viewerCanSeeProfiles && p.profiles?.username ? (
                              <Link href={`/profile/${p.profiles.username}`}>
                                {avatarEl}
                              </Link>
                            ) : (
                              avatarEl
                            )}
                            {userId && (
                              <span className="text-sm xl:text-xs text-brand-text truncate w-full text-center leading-tight">
                                {firstName}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="absolute right-0 top-0 bottom-0 w-8 bg-linear-to-r from-transparent to-brand-bg pointer-events-none" />
                  </div>
                </>
              )}
            </div>

            {/* 6. Secondary actions — mobile/tablet only; xl keeps them in the
                right panel. The host's Share to Story moves to the sticky bar,
                so Copy invite link takes the slot Share holds for a viewer. */}
            {userId && (
              <div className="xl:hidden flex flex-col items-center gap-3">
                {instagramNudge}
                {registerBtn("btn-tier-2")}
                {isHost ? copyLinkBtn("btn-tier-2") : shareBtn("btn-tier-2")}
              </div>
            )}
          </div>

          {/* ── Right sticky panel — xl only ────────────────────────────────── */}
          <div className="hidden xl:flex flex-col gap-4 w-72 flex-none sticky top-8 py-6">
            {typeof activity.lat === "number" &&
            typeof activity.lng === "number" ? (
              <div className="rounded-xl overflow-hidden h-52">
                <ActivityMiniMap lat={activity.lat} lng={activity.lng} />
              </div>
            ) : (
              <div className="rounded-xl h-52 bg-brand-map-bg flex items-center justify-center">
                <span className="text-sm text-brand-muted">
                  Location not available
                </span>
              </div>
            )}
            <div className="flex flex-col gap-3">
              {isHost ? (
                <>
                  {shareBtn("btn-tier-1")}
                  {copyLinkBtn("btn-tier-2")}
                </>
              ) : (
                ctaButton
              )}
              {registerBtn("btn-tier-2")}
              {!isHost && shareBtn("btn-tier-2")}
              {instagramNudge}
            </div>
          </div>
        </div>
      </div>

      {/* ── Bottom CTA bar — mobile/tablet only. The host has nothing to join,
          so their primary action here is Share to Story. ─────────────────────── */}
      {/* An ended activity leaves the host nothing for this bar (Share to
          Story is gone), so the bar goes with it. */}
      {!(isHost && ended) && (
        <div className="xl:hidden flex-none border-t border-brand-border bg-brand-bg p-3 flex flex-col items-center gap-2">
          {isHost ? shareBtn("btn-tier-1") : ctaButton}
        </div>
      )}

      <AnimatePresence>
        {showShareModal && (
          <ShareStoryModal onClose={() => setShowShareModal(false)} />
        )}
      </AnimatePresence>

      {/* Never offered to someone already going (the live list is the source of
          truth), whether opened by the button, autoOpenJoin, or a stale ?join=true. */}
      <AnimatePresence>
        {showJoinModal && !isJoined && !isHost && !ended && (
          <JoinConfirmModal
            activity={activity}
            waiverAccepted={participantWaiverAccepted}
            onJoin={handleJoin}
            onClose={() => setShowJoinModal(false)}
          />
        )}
      </AnimatePresence>

      {isHost && (
        <GroupChatModal
          participants={groupChatRoster}
          isOpen={showGroupChatModal}
          onClose={() => setShowGroupChatModal(false)}
        />
      )}
    </div>
  );
}
