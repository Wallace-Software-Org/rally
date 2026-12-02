"use client";

import { useState } from "react";
import Link from "next/link";
import type { ProfilePage } from "@/types";
import ActivityPill from "@/components/ui/activity-pill";
import AvatarCircle from "@/components/ui/avatar";
import {
  InstagramIcon,
  EditIcon,
  LinkIcon,
  CheckIcon,
  MapPinIcon,
} from "@/components/ui/icons";
import { getSiteUrl } from "@/lib/utils/site-url";
import { COPY_FEEDBACK_MS } from "@/lib/brand";
import { upcomingOpenCount } from "@/lib/utils/hosting";
import HostingManager from "@/components/profile/hosting-manager";
import AttendingManager from "@/components/profile/attending-manager";

// ── Shared sub-components ─────────────────────────────────────────────────────

// Profile header action row: Instagram (when set, all viewers) and Edit profile
// (owner only). Side by side on mobile, stacked full width at xl. Renders
// nothing when neither applies.
function ActionRow({
  profile,
  showEditProfile,
}: {
  profile: ProfilePage;
  // Owner only, and only while the Finish your profile card is hidden: the
  // card's CTA already leads to the edit page, so two buttons would compete.
  showEditProfile: boolean;
}) {
  const hasInstagram = !!profile.instagram_handle;
  if (!hasInstagram && !showEditProfile) return null;

  // When Instagram is alone in the row (a visitor, or an owner whose Edit
  // profile is hidden behind the nudge), it keeps its own width rather than
  // stretching across the card: full width would make it the loudest thing on
  // the profile for the viewer least likely to want it. The padding lands it at
  // roughly the width it has when it splits the row with Edit profile. At xl
  // both buttons stack full width as before.
  const instagramWidth = showEditProfile
    ? "flex-1"
    : "flex-none px-6 xl:px-0";

  return (
    <div className="w-full flex gap-2 xl:flex-col">
      {hasInstagram && (
        <a
          href={`https://instagram.com/${profile.instagram_handle}`}
          target="_blank"
          rel="noopener noreferrer"
          className={`${instagramWidth} xl:w-full flex items-center justify-center gap-1.5 rounded-[10px] border border-brand-teal bg-transparent text-brand-teal text-sm font-semibold py-3 hover:bg-brand-teal/15 transition-colors duration-200`}
        >
          <InstagramIcon size={14} />
          Instagram
        </a>
      )}
      {showEditProfile && (
        <Link
          href="/profile/edit"
          className="btn-tier-2 text-sm flex-1 xl:w-full flex items-center justify-center gap-1.5"
        >
          <EditIcon size={14} />
          Edit profile
        </Link>
      )}
    </div>
  );
}

// Copies rallytime.xyz/feed/[username], so it sits with the name rather than in
// the action row. Shown to visitors too: sharing someone's feed is fair game,
// and it drops an owner-versus-visitor branch. Same copy-feedback pattern as
// everywhere else, on the shared COPY_FEEDBACK_MS timing.
function ShareFeedButton({ username }: { username: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard
      .writeText(`${getSiteUrl()}/feed/${username}`)
      .catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? "Feed link copied" : "Copy feed link"}
      // At xl the name is centered in the card, so the icon lifts out of the
      // flow and hangs off the name's right edge. In flow it would count
      // toward the row's width and pull the name off center.
      className={`flex-none flex items-center justify-center w-6 h-6 rounded-full transition-colors duration-200 xl:absolute xl:left-full xl:top-1/2 xl:ml-1 xl:-translate-y-1/2 ${
        copied ? "text-brand-teal" : "text-brand-muted hover:text-brand-text"
      }`}
    >
      {copied ? <CheckIcon size={13} /> : <LinkIcon size={13} />}
    </button>
  );
}

// The identity card: avatar, name, username, bio, tags, actions.
//
// Mobile runs left-justified and compact, because this card plus the stats,
// tags and tabs otherwise fills the first screen before a single activity. At
// xl the card is a roomy sidebar, so it keeps the centered treatment. This is
// the documented exception to the xl-only rule: alignment and stacking inside
// one component, one tree, no forked layout.
function IdentityCard({
  profile,
  showEditProfile,
}: {
  profile: ProfilePage;
  showEditProfile: boolean;
}) {
  return (
    <div className="flex flex-col gap-4 xl:items-center">
      {/* Avatar beside the name on mobile, above it at xl */}
      <div className="w-full flex items-center gap-3.5 xl:flex-col xl:gap-4">
        <AvatarCircle
          src={profile.avatar_url}
          name={profile.full_name}
          dimension={96}
          className="w-15 h-15 xl:w-22.5 xl:h-22.5 border-3 border-brand-border flex-none"
          initialsClassName="text-lg xl:text-2xl"
        />
        {/* The stack steps down line by line: name, then city at 15px, then
            the counts at 13px, so the hierarchy carries the reading order
            without any of the three competing. One even gap between them, so a
            missing city changes nothing but the line count. */}
        <div className="min-w-0 flex-1 flex flex-col xl:flex-none xl:items-center xl:text-center">
          {/* relative anchors the copy icon at xl, where it leaves the flow so
              the name alone is what gets centered. */}
          <div className="relative flex items-center gap-1 min-w-0">
            <p className="text-lg font-bold text-brand-text leading-tight truncate">
              {profile.full_name}
            </p>
            <ShareFeedButton username={profile.username} />
          </div>
          {profile.city && (
            <p className="mt-1 flex items-center gap-1 text-[15px] text-brand-warm min-w-0">
              <MapPinIcon size={11} />
              <span className="truncate">{profile.city}</span>
            </p>
          )}
          {/* Two beige tiles inside a beige card never read as separate
              surfaces, so mobile states the counts in a line. xl keeps the
              stats card in the sidebar below. */}
          <p className="xl:hidden mt-1 text-[13px] text-brand-muted">
            {profile.attended_count} attended · {profile.hosted_count} hosted
          </p>
        </div>
      </div>

      {profile.bio && (
        <p className="text-sm text-brand-text leading-relaxed xl:text-center">
          {profile.bio}
        </p>
      )}

      {/* Tags read above the actions on mobile and below them at xl, which is
          where the sidebar has always carried them. Order only, same markup. */}
      {profile.sports.length > 0 && (
        // One wrapping row for every breakpoint: equal gap between pills and
        // between rows, no scroll, no truncation. Alignment follows the
        // identity card (left on mobile, centered at xl).
        <div
          data-testid="profile-activity-pills"
          className="w-full xl:order-1 flex flex-wrap gap-2 xl:justify-center"
        >
          {profile.sports.map((sport) => (
            <ActivityPill key={sport} sport={sport} />
          ))}
        </div>
      )}

      <ActionRow profile={profile} showEditProfile={showEditProfile} />
    </div>
  );
}

function TabBar({
  tab,
  profile,
  onTabChange,
}: {
  tab: "going" | "hosting";
  profile: ProfilePage;
  onTabChange: (t: "going" | "hosting") => void;
}) {
  const TAB_LABELS = { going: "Attending", hosting: "Hosting" } as const;
  return (
    <>
      {(["hosting", "going"] as const).map((t) => {
        const count =
          t === "hosting"
            ? upcomingOpenCount(profile.hosting)
            : upcomingOpenCount(profile.going);
        const isActive = tab === t;
        return (
          <button
            key={t}
            onClick={() => onTabChange(t)}
            className={`flex-1 py-3 text-sm border-b-2 -mb-px transition-colors duration-200 ${
              isActive
                ? "border-brand-teal text-brand-text font-semibold"
                : "border-transparent text-brand-muted font-semibold hover:text-brand-text"
            }`}
          >
            {TAB_LABELS[t]}{" "}
            <span className={isActive ? "" : "text-brand-muted"}>
              ({count})
            </span>
          </button>
        );
      })}
    </>
  );
}

// ── Completeness nudge ────────────────────────────────────────────────────────

// Owner-only. Tracks two items, a photo and at least one activity; Instagram
// has its own nudge on join. Hidden when both are set (see showNudge), and the
// copy and CTA name only what is missing.
const NUDGE_COPY = {
  photo: {
    body: "Add a photo so people know who's showing up.",
    cta: "Add a photo",
  },
  activities: {
    body: "Pick the activities you're into so they show first in your feed.",
    cta: "Pick activities",
  },
  both: {
    body: "Add a photo and the activities you're into so people know who's showing up.",
    cta: "Complete your profile",
  },
} as const;

function NudgeCard({
  missingPhoto,
  missingActivities,
}: {
  missingPhoto: boolean;
  missingActivities: boolean;
}) {
  const copy =
    NUDGE_COPY[
      missingPhoto && missingActivities
        ? "both"
        : missingPhoto
          ? "photo"
          : "activities"
    ];
  return (
    <div className="w-full rounded-xl p-4 flex flex-col gap-3 bg-brand-surface border-[0.5px] border-brand-border">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold text-brand-text">
          Finish your profile
        </p>
        <p className="text-sm text-brand-muted">{copy.body}</p>
      </div>
      <Link
        href="/profile/edit"
        className="btn-tier-1 flex items-center justify-center"
      >
        {copy.cta}
      </Link>
    </div>
  );
}

// ── ProfileView ───────────────────────────────────────────────────────────────

export default function ProfileView({
  profile,
  currentUserId,
}: {
  profile: ProfilePage;
  currentUserId: string | null;
}) {
  const isOwner = currentUserId === profile.id;
  const missingPhoto = !profile.avatar_url;
  const missingActivities = profile.sports.length === 0;
  const showNudge = isOwner && (missingPhoto || missingActivities);
  // Edit profile and the nudge never show together; visitors see neither.
  const showEditProfile = isOwner && !showNudge;
  const nudge = showNudge && (
    <NudgeCard
      missingPhoto={missingPhoto}
      missingActivities={missingActivities}
    />
  );

  // Attending is owner-only: a visitor has no business seeing which activities
  // someone has joined, with times and places. That leaves visitors one tab, so
  // the bar drops out and Hosting is simply the body of the profile. Hosting is
  // the default for the owner too, so there is nothing else to land on.
  const [tab, setTab] = useState<"going" | "hosting">("hosting");
  const activeTab = isOwner ? tab : "hosting";

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-brand-bg">
      {/* ── MOBILE LAYOUT (< lg) ────────────────────────────────────── */}
      <div className="xl:hidden flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-140 mx-auto">
            {/* Hero — the identity card carries the stats and tags inline */}
            <div className="px-6 pt-6 pb-7 flex flex-col gap-5">
              <IdentityCard
                profile={profile}
                showEditProfile={showEditProfile}
              />

              {nudge}
            </div>

            {/* Tab bar — owner only; a visitor sees Hosting as the whole body */}
            {isOwner && (
              <div className="sticky top-0 bg-brand-bg z-10 flex border-b border-brand-border">
                <TabBar tab={tab} profile={profile} onTabChange={setTab} />
              </div>
            )}

            {/* Activity cards */}
            <div className="bg-brand-bg px-4 py-4">
              {activeTab === "hosting" ? (
                <HostingManager
                  activities={profile.hosting}
                  isOwner={isOwner}
                  hostId={profile.id}
                />
              ) : (
                <AttendingManager
                  activities={profile.going}
                  isOwner={isOwner}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── DESKTOP LAYOUT (lg+) ────────────────────────────────────── */}
      <div className="hidden xl:flex flex-1 min-h-0 overflow-hidden">
        <div className="flex-1 max-w-6xl xl:max-w-7xl mx-auto flex flex-cols min-h-0 pt-6 xl:pt-12 gap-6">
          {/* Sidebar */}
          <div className="flex flex-col overflow-y-auto px-5 py-6 gap-4 xl:w-96">
            {/* Identity card */}
            <div className="w-full bg-brand-surface border border-brand-border rounded-xl p-5">
              <IdentityCard
                profile={profile}
                showEditProfile={showEditProfile}
              />
            </div>

            {nudge}

            {/* Stats card */}
            <div className="w-full bg-brand-surface border border-brand-border rounded-xl overflow-hidden">
              <div className="grid grid-cols-2 divide-x divide-brand-border text-center">
                <div className="py-4 flex flex-col gap-0.5">
                  <span className="text-2xl font-bold text-brand-text leading-none">
                    {profile.attended_count}
                  </span>
                  <span className="text-sm text-brand-muted">Attended</span>
                </div>
                <div className="py-4 flex flex-col gap-0.5">
                  <span className="text-2xl font-bold text-brand-text leading-none">
                    {profile.hosted_count}
                  </span>
                  <span className="text-sm text-brand-muted">Hosted</span>
                </div>
              </div>
            </div>
          </div>

          {/* Main */}
          <div className="flex flex-col min-h-0 overflow-hidden px-6 xl:w-2xl 2xl:w-3xl">
            {/* Tab bar — owner only; a visitor sees Hosting as the whole body */}
            {isOwner && (
              <div className="flex-none flex border-b border-brand-border bg-brand-bg">
                <TabBar tab={tab} profile={profile} onTabChange={setTab} />
              </div>
            )}

            {/* Activity cards */}
            <div className="flex-1 overflow-y-auto scrollbar-brand px-6 py-4">
              {activeTab === "hosting" ? (
                <HostingManager
                  activities={profile.hosting}
                  isOwner={isOwner}
                  hostId={profile.id}
                />
              ) : (
                <AttendingManager
                  activities={profile.going}
                  isOwner={isOwner}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
