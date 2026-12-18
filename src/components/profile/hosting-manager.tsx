"use client";

import { type ReactNode, useState } from "react";
import Link from "next/link";
import { AnimatePresence } from "framer-motion";
import type { HostedActivity, HostParticipantProfile } from "@/types";
import ActivityPill from "@/components/ui/activity-pill";
import { EmptyState } from "@/components/ui/empty-state";
import ShareStoryModal from "@/components/ui/share-story-modal";
import {
  EditIcon,
  LinkIcon,
  CheckIcon,
  RefreshIcon,
  ShareIcon,
} from "@/components/ui/icons";
import {
  AvatarStrip,
  CardShell,
  PastRow,
  ActivitySection,
  CardMeta,
} from "@/components/profile/activity-card-parts";
import { formatCardMeta } from "@/lib/utils/format-time";
import { useNow } from "@/hooks/use-now";
import { getActivityPhase } from "@/lib/utils/activity-lifecycle";
import { getSiteUrl } from "@/lib/utils/site-url";
import { isIOSDevice } from "@/lib/utils/platform";
import { COPY_FEEDBACK_MS } from "@/lib/brand";
import { repeatActivity } from "@/lib/actions/activities";
import { useRealtimeParticipants } from "@/hooks/use-realtime-participants";
import {
  splitActivitiesByTime,
  isCancelled,
  joinedCount,
  hostParticipantLine,
} from "@/lib/utils/hosting";
import { wereGoingText } from "@/lib/utils/activity-participants";

// Only what the card renders: the avatar strip reads full_name and avatar_url.
// instagram_handle went with the group chat button.
const PARTICIPANT_COLUMNS = "full_name, avatar_url, username";

// Card action button. md and up: icon + full label inline, as before. Below
// md the row is a 4-column grid (see actionRow) and each button stacks its icon
// over a short label (Edit, Link, Share, Repeat) so all four fit one row at
// 375px. The max-md: classes only touch density inside the card; they come
// after the btn-tier utilities in the CSS, so they win below md and leave md+
// exactly as the tier defines it. The full label is the accessible name at
// every width.
function ActionButton({
  label,
  shortLabel,
  icon,
  tier = "btn-tier-3",
  href,
  onClick,
  style,
  disabled,
}: {
  label: string;
  shortLabel: string;
  icon: ReactNode;
  tier?: string;
  href?: string;
  onClick?: () => void;
  style?: React.CSSProperties;
  disabled?: boolean;
}) {
  const cls = `${tier} text-sm flex items-center justify-center gap-1.5 max-md:flex-col max-md:gap-1 max-md:min-h-11 max-md:px-1 max-md:py-1.5 max-md:text-xs`;
  const inner = (
    <>
      {icon}
      <span className="md:hidden">{shortLabel}</span>
      <span className="hidden md:inline">{label}</span>
    </>
  );
  return href ? (
    <Link href={href} className={cls} style={style} aria-label={label}>
      {inner}
    </Link>
  ) : (
    <button
      onClick={onClick}
      className={cls}
      style={style}
      disabled={disabled}
      aria-label={label}
    >
      {inner}
    </button>
  );
}

// Repeat opens the create form prefilled (see repeatActivity), marked as coming
// from the profile so Back returns here and the posted banner links back.
function useRepeat(activityId: string) {
  const [repeating, setRepeating] = useState(false);
  async function repeat() {
    setRepeating(true);
    // Redirects to the form on success; only returns here on error.
    await repeatActivity(activityId, { from: "profile" });
    setRepeating(false);
  }
  return [repeating, repeat] as const;
}

// ── Upcoming (open) management card ────────────────────────────────────────────

function UpcomingCard({
  activity,
  hostId,
  isOwner,
}: {
  activity: HostedActivity;
  hostId: string;
  isOwner: boolean;
}) {
  const { participants, participantCount } =
    useRealtimeParticipants<HostParticipantProfile>({
      activityId: activity.id,
      initialParticipants: activity.participants,
      profileColumns: PARTICIPANT_COLUMNS,
    });

  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [repeating, handleRepeat] = useRepeat(activity.id);
  const live = getActivityPhase(activity, useNow()) === "live";

  const others = joinedCount(participants, hostId);
  const isPrivate = activity.visibility === "private";
  const line = hostParticipantLine(
    participantCount,
    activity.max_participants,
    others,
  );

  async function handleCopy() {
    await navigator.clipboard
      .writeText(`${getSiteUrl()}/activity/${activity.id}`)
      .catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
  }

  // Mirrors the share flow elsewhere: generate the card image and copy the
  // link, then open the shared ShareStoryModal.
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

  const isPrivateCopy = isPrivate;
  const copyLabel = copied
    ? "Copied"
    : isPrivateCopy
      ? "Copy invite link"
      : "Copy link";
  const copyTier = isPrivateCopy ? "btn-tier-2" : "btn-tier-3";
  const copyStyle = isPrivateCopy
    ? { borderColor: "var(--color-brand-private-border)" }
    : undefined;

  const actionRow = (
    <div className="grid grid-cols-4 gap-2 md:flex md:items-center md:flex-wrap">
      <ActionButton
        tier="btn-tier-2"
        href={`/activity/${activity.id}/edit`}
        label="Edit"
        shortLabel="Edit"
        icon={<EditIcon size={16} />}
      />
      <ActionButton
        tier={copyTier}
        onClick={handleCopy}
        style={copyStyle}
        label={copyLabel}
        shortLabel={copied ? "Copied" : "Link"}
        icon={copied ? <CheckIcon size={16} /> : <LinkIcon size={16} />}
      />
      <ActionButton
        onClick={handleShare}
        label="Share to Story"
        shortLabel="Share"
        icon={<ShareIcon size={16} />}
      />
      {/* Repeat while upcoming or live queues the same slot a week later. */}
      <ActionButton
        onClick={handleRepeat}
        disabled={repeating}
        label={repeating ? "Repeating..." : "Repeat"}
        shortLabel="Repeat"
        icon={<RefreshIcon size={16} />}
      />
    </div>
  );

  return (
    <CardShell className="gap-3">
      {/* Row 1: identity + capacity */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <ActivityPill sport={activity.sport} />
            {isPrivate && (
              <span className="tag-private text-[11px] font-semibold px-2 py-0.5 rounded-full">
                Private
              </span>
            )}
          </div>
          <Link
            href={`/activity/${activity.id}`}
            className="text-base font-semibold text-brand-text leading-snug line-clamp-2 hover:underline"
          >
            {activity.title}
          </Link>
        </div>
        <div className="flex flex-col items-end gap-1 flex-none">
          <AvatarStrip participants={participants} />
          <span
            className={`text-xs font-medium ${
              line.tone === "teal" ? "text-brand-teal" : "text-brand-muted"
            }`}
          >
            {line.text}
          </span>
        </div>
      </div>

      {/* Row 2: meta + (desktop) description */}
      <div className="flex flex-col gap-1">
        <CardMeta activity={activity} live={live} />
        {activity.description && (
          <p className="hidden md:block text-xs text-brand-muted line-clamp-1">
            {activity.description}
          </p>
        )}
      </div>

      {/* Action row (owner only) */}
      {isOwner && (
        <div className="border-t border-brand-border/70 pt-3">{actionRow}</div>
      )}

      <AnimatePresence>
        {showShareModal && (
          <ShareStoryModal onClose={() => setShowShareModal(false)} />
        )}
      </AnimatePresence>
    </CardShell>
  );
}

// ── Past card (compact) ───────────────────────────────────────────────────────

function PastCard({
  activity,
  hostId,
  isOwner,
}: {
  activity: HostedActivity;
  hostId: string;
  isOwner: boolean;
}) {
  const [repeating, handleRepeat] = useRepeat(activity.id);
  const others = joinedCount(activity.participants, hostId);
  const cancelled = isCancelled(activity);
  const { date } = formatCardMeta(activity.starts_at);
  const meta = [
    date,
    activity.location_name || null,
    cancelled ? wereGoingText(others) : `${others} joined`,
  ]
    .filter(Boolean)
    .join(" · ");

  // Repeat stays on cancelled rows: rebooking after a cancellation is real.
  return (
    <PastRow
      title={activity.title}
      meta={meta}
      cancelled={cancelled}
      action={
        isOwner && (
          <button
            onClick={handleRepeat}
            disabled={repeating}
            className="btn-tier-3 text-sm flex items-center gap-1.5 flex-none"
          >
            <RefreshIcon size={14} />
            {repeating ? "Repeating..." : "Repeat"}
          </button>
        )
      }
    />
  );
}

// ── Hosting manager ───────────────────────────────────────────────────────────

export default function HostingManager({
  activities,
  isOwner,
  hostId,
}: {
  activities: HostedActivity[];
  isOwner: boolean;
  hostId: string;
}) {
  const [pastOpen, setPastOpen] = useState(false);

  // Non-owners never see cancelled activities on someone else's profile.
  const visible = isOwner
    ? activities
    : activities.filter((a) => !isCancelled(a));
  const now = useNow();
  const { upcoming, past } = splitActivitiesByTime(visible, now);

  if (upcoming.length === 0 && past.length === 0) {
    return isOwner ? (
      <EmptyState
        heading="Nothing hosted yet"
        action={
          <Link href="/activity/new" className="link-action text-sm">
            Post your first one
          </Link>
        }
      />
    ) : (
      <EmptyState heading="Nothing hosted yet" />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <ActivitySection title="Upcoming" count={upcoming.length}>
        {upcoming.length === 0 ? (
          <p className="text-sm text-brand-muted">Nothing coming up.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {upcoming.map((a) => (
              <UpcomingCard
                key={a.id}
                activity={a}
                hostId={hostId}
                isOwner={isOwner}
              />
            ))}
          </div>
        )}
      </ActivitySection>

      {past.length > 0 && (
        <ActivitySection
          title="Past"
          count={past.length}
          collapsible
          open={pastOpen}
          onToggle={() => setPastOpen((p) => !p)}
        >
          <div className="flex flex-col gap-2">
            {past.map((a) => (
              <PastCard
                key={a.id}
                activity={a}
                hostId={hostId}
                isOwner={isOwner}
              />
            ))}
          </div>
        </ActivitySection>
      )}
    </div>
  );
}
