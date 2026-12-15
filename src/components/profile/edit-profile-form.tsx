"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  uploadAvatar,
  updateProfile,
  checkUsername,
  signOut,
} from "@/lib/actions/profiles";
import { USERNAME_RE, usernameHint } from "@/lib/utils/username";
import { CITY_MAX } from "@/lib/utils/profile-validation";
import { resizeImageForUpload } from "@/lib/utils/image-resize";
import { SPORTS_LIST, getSportLabel } from "@/lib/utils/sport-config";
import ProfileLinkField from "@/components/profile/profile-link-field";
import Toggle from "@/components/ui/toggle";
import { CameraIcon, InstagramIcon } from "@/components/ui/icons";
import { COPY_FEEDBACK_MS } from "@/lib/brand";
import type { UsernameStatus } from "@/types";

const ACTIVITY_ITEMS = SPORTS_LIST.filter((s) => s !== "All");

type ProfileData = {
  username: string | null;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
  bio: string | null;
  instagram_handle: string | null;
  sports: string[] | null;
  notification_emails: boolean;
};

function initials(name: string | null): string {
  if (!name) return "?";
  return name
    .split(" ")
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

const inputCls =
  "field-base px-4 py-3 text-base xl:text-sm text-brand-text";

// Upper bound on one avatar upload (resize excluded) before the form gives up
// waiting and clears "Uploading...".
export const AVATAR_UPLOAD_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_ERROR = "avatar-upload-timeout";

function sameSet(a: string[], b: string[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  return setA.size === setB.size && [...setA].every((x) => setB.has(x));
}

export default function EditProfileForm({
  profile,
  profileUrlPrefix,
}: {
  profile: ProfileData;
  // Resolved on the server with getSiteUrl() and passed down, so the prefix is
  // identical in the server render and the client one. Calling getSiteUrl()
  // here instead would read VERCEL_URL on the server and
  // window.location.origin in the browser, which disagree on preview deploys.
  profileUrlPrefix: string;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialUsername = profile.username ?? "";

  const [fullName, setFullName] = useState(profile.full_name ?? "");
  const [username, setUsername] = useState(initialUsername);
  const [city, setCity] = useState(profile.city ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [instagramHandle, setInstagramHandle] = useState(
    (profile.instagram_handle ?? "").replace(/^@/, ""),
  );
  // Already canonical lowercase keys: getProfileById reads them through
  // profileSportKeys, matching this grid and toggleSport.
  const [sports, setSports] = useState<string[]>(profile.sports ?? []);
  const [notificationEmails, setNotificationEmails] = useState(
    profile.notification_emails,
  );

  function toggleSport(s: string) {
    const key = s.toLowerCase();
    setSports((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key],
    );
  }
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    profile.avatar_url,
  );

  // Tracks the last async check result, keyed to the username it was run against
  const [checkResult, setCheckResult] = useState<{
    username: string;
    status: "available" | "taken" | "error";
  } | null>(
    initialUsername ? { username: initialUsername, status: "available" } : null,
  );

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // idle / invalid / checking are derived; only the async result needs state.
  // If the value equals the initial username it's already "theirs" — skip the check.
  const usernameStatus: UsernameStatus = !username
    ? "idle"
    : !USERNAME_RE.test(username)
      ? "invalid"
      : username === initialUsername
        ? "available"
        : checkResult?.username === username
          ? checkResult.status
          : "checking";

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (
      !username ||
      !USERNAME_RE.test(username) ||
      username === initialUsername
    )
      return;

    debounceRef.current = setTimeout(async () => {
      try {
        const result = await checkUsername(username);
        setCheckResult({
          username,
          status: result.available ? "available" : "taken",
        });
      } catch {
        setCheckResult({ username, status: "error" });
      }
    }, 1000);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [username, initialUsername]);

  // The field now carries a permanent helper line, so suppress "Available." for
  // the username they already have: it is theirs, there is nothing to report,
  // and the check icon still says so. An edit to a free name still reports.
  const usernameInputHint =
    username === initialUsername ? null : usernameHint(usernameStatus, username);

  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // "Photo updated" confirmation in the avatar status slot, cleared after
  // COPY_FEEDBACK_MS, when another upload starts, or on unmount.
  const [photoSaved, setPhotoSaved] = useState(false);
  const photoSavedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (photoSavedTimerRef.current) clearTimeout(photoSavedTimerRef.current);
    },
    [],
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [signOutConfirm, setSignOutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    const { error } = await signOut();
    if (!error) {
      // Land on the feed in its logged-out state. refresh() clears the cached
      // server components so no stale signed-in UI carries over.
      router.push("/");
      router.refresh();
    } else {
      setSigningOut(false);
    }
  }

  // Phone photos arrive at several megabytes, over the server action body limit,
  // which rejects the request before any server-side check can answer. Resize in
  // the browser first, and clear the uploading state in every path so the button
  // can never sit on "Uploading..." forever.
  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    if (photoSavedTimerRef.current) clearTimeout(photoSavedTimerRef.current);
    setPhotoSaved(false);
    setUploadError(null);
    setUploading(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const resized = await resizeImageForUpload(file);
      // Backstop for an action call that never settles, so the spinner can't
      // hang. A normal upload finishes in a few seconds.
      const timedOut = new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(UPLOAD_TIMEOUT_ERROR)),
          AVATAR_UPLOAD_TIMEOUT_MS,
        );
      });
      const { url, error } = await Promise.race([
        uploadAvatar(resized),
        timedOut,
      ]);
      if (error) {
        setUploadError(error);
      } else if (url) {
        // Each upload has its own URL, so the preview shows the new photo.
        setPreviewUrl(url);
        setPhotoSaved(true);
        photoSavedTimerRef.current = setTimeout(
          () => setPhotoSaved(false),
          COPY_FEEDBACK_MS,
        );
      }
    } catch (err) {
      console.error(err);
      setUploadError(
        err instanceof Error && err.message === UPLOAD_TIMEOUT_ERROR
          ? "Upload is taking too long. Refresh to check whether your photo saved, or try again."
          : "Could not upload that image. Try another one.",
      );
    } finally {
      clearTimeout(timer);
      setUploading(false);
      input.value = "";
    }
  }

  // Save stays off until a field differs from what the form loaded with, so
  // reverting an edit turns it back off. The avatar saves on its own and is
  // not part of this.
  const isDirty =
    fullName.trim() !== (profile.full_name ?? "").trim() ||
    username.trim() !== initialUsername.trim() ||
    city.trim() !== (profile.city ?? "").trim() ||
    bio.trim() !== (profile.bio ?? "").trim() ||
    instagramHandle.trim() !==
      (profile.instagram_handle ?? "").replace(/^@/, "").trim() ||
    !sameSet(sports, profile.sports ?? []) ||
    notificationEmails !== profile.notification_emails;

  const canSave = isDirty && usernameStatus === "available";

  async function handleSave() {
    if (submitting || !canSave) return;
    setSubmitting(true);
    setSaveError(null);
    const { error } = await updateProfile({
      full_name: fullName,
      username,
      city,
      bio,
      instagram_handle: instagramHandle,
      sports,
      notification_emails: notificationEmails,
    });
    setSubmitting(false);
    if (error) {
      setSaveError(error);
    } else {
      // replace keeps the submitted form out of history; ?updated=1 shows the
      // owner a "Profile updated" banner, and the profile strips it on arrival.
      router.replace(
        username.trim() ? `/profile/${username.trim()}?updated=1` : "/",
      );
    }
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-brand-bg overflow-hidden">
      {/* Scrollable form area */}
      <div className="page-with-back  flex-1 overflow-y-auto">
        <div className="px-4 pt-6 pb-4 max-w-lg mx-auto w-full">
          <h1 className="text-xl font-semibold text-brand-text">
            Edit profile
          </h1>
        </div>

        {/* Form body */}
        <div className="flex flex-col gap-5 px-4 pt-6 pb-10 max-w-lg mx-auto w-full">
          {/* Avatar */}
          <div className="flex flex-col items-start gap-2">
            <div className="relative">
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                aria-label="Change photo"
                className="relative group w-24 h-24 rounded-full overflow-hidden bg-brand-avatar-bg flex items-center justify-center cursor-pointer disabled:opacity-60"
              >
                {previewUrl ? (
                  <Image
                    src={previewUrl}
                    alt=""
                    width={96}
                    height={96}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-semibold text-brand-avatar-text">
                    {initials(fullName)}
                  </span>
                )}
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <CameraIcon size={30} />
                </div>
              </button>
              {/* Camera badge — always visible for touch affordance */}
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                aria-label="Change photo"
                className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-brand-teal flex items-center justify-center border-2 border-brand-bg hover:bg-brand-teal-hover transition-colors duration-200 disabled:opacity-60"
              >
                <CameraIcon />
              </button>
            </div>
            {/* Always mounted and one line tall, so the form below never
                shifts when an upload starts or ends. leading-5 keeps the
                uploading text and the 14px error on the same line height. */}
            <p
              data-testid="avatar-status"
              aria-live="polite"
              className="min-h-5 text-xs leading-5"
            >
              {uploading ? (
                <span className="text-brand-muted">Uploading...</span>
              ) : uploadError ? (
                <span className="field-error">{uploadError}</span>
              ) : photoSaved ? (
                <span className="text-brand-muted">Photo updated</span>
              ) : null}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          {/* Display name */}
          <div className="flex flex-col gap-1.5">
            <label className="field-label">
              Display name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your name"
              className={inputCls}
            />
          </div>

          {/* City */}
          <div className="flex flex-col gap-1.5">
            <label className="field-label" htmlFor="city">
              City{" "}
              <span className="font-normal text-brand-muted">(optional)</span>
            </label>
            <input
              id="city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Where you're based"
              autoComplete="address-level2"
              maxLength={CITY_MAX}
              className={inputCls}
            />
            <p className="text-xs text-brand-muted">Shown on your profile</p>
          </div>

          {/* Your activities: always open; the grid's selected state is the
              only indicator. */}
          <div
            role="group"
            aria-labelledby="your-activities-heading"
            className="flex flex-col gap-1.5"
          >
            <h2
              id="your-activities-heading"
              className="text-base font-medium text-brand-text"
            >
              Your activities
            </h2>
            <p className="text-xs text-brand-muted">
              Pick what you&apos;re up for. These show first in your feed.
            </p>
            <div className="grid grid-cols-3 gap-2 pt-1.5">
              {ACTIVITY_ITEMS.map((a) => {
                const active = sports.includes(a.toLowerCase());
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleSport(a)}
                    aria-pressed={active}
                    className={`rounded-xl py-3 px-2 text-sm font-medium border transition-colors duration-200 text-center ${
                      active
                        ? "bg-brand-teal border-brand-teal text-white"
                        : "border-brand-border text-brand-muted hover:border-brand-teal hover:text-brand-teal bg-brand-bg"
                    }`}
                  >
                    {getSportLabel(a)}
                  </button>
                );
              })}
            </div>
          </div>

          <ProfileLinkField
            value={username}
            onChange={setUsername}
            status={usernameStatus}
            hint={usernameInputHint}
            prefix={profileUrlPrefix}
          />

          {/* Bio */}
          <div className="flex flex-col gap-1.5">
            <label className="field-label">Bio</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="A little about you"
              rows={3}
              className={`${inputCls} resize-none`}
            />
          </div>

          {/* Instagram handle */}
          <div className="flex flex-col gap-1.5">
            <label
              className="text-sm font-medium flex items-center gap-1.5"
              style={{ color: "var(--color-brand-teal)" }}
            >
              <InstagramIcon size={15} />
              Instagram handle{" "}
              <span className="text-brand-muted font-normal">(optional)</span>
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-brand-muted select-none">
                @
              </span>
              <input
                type="text"
                value={instagramHandle}
                onChange={(e) =>
                  setInstagramHandle(e.target.value.replace(/[@\s]/g, ""))
                }
                placeholder="yourhandle"
                className="autofill-brand autofill-ring w-full rounded-xl border border-brand-teal bg-brand-input pl-7 pr-4 py-3 text-base xl:text-sm text-brand-text placeholder:text-brand-muted focus:outline-none focus:ring-[1.5px] focus:ring-brand-teal"
              />
            </div>
            <p className="text-xs text-brand-muted">
              So people can find you after activities.
            </p>
          </div>

          <div className="mt-2 border-t-[0.5px] border-brand-border pt-2" />

          {/* Email notifications */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1 min-w-0">
              <span className="field-label">Email notifications</span>
              <p className="text-xs text-brand-muted">
                Get an email when someone joins or leaves your activity, or when
                an activity you joined is cancelled. Not marketing.
              </p>
            </div>
            <div className="pt-0.5">
              <Toggle
                checked={notificationEmails}
                onChange={() => setNotificationEmails((v) => !v)}
              />
            </div>
          </div>

          <div className="mt-2 border-t-[0.5px] border-brand-border pt-2" />

          {saveError && (
            <p className="text-xs text-brand-danger text-center">{saveError}</p>
          )}

          <button
            onClick={handleSave}
            disabled={submitting || !canSave}
            className="w-full rounded-xl bg-brand-teal text-white text-sm font-semibold py-3.5 enabled:hover:bg-brand-teal-hover enabled:active:bg-brand-teal-active transition-colors duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? "Saving..." : "Save changes"}
          </button>

          <div className="mt-2 border-t-[0.5px] border-brand-border pt-2" />

          {/* Sign out */}
          <div className="flex flex-col gap-2 pt-2 mb-2">
            <button
              onClick={() =>
                signOutConfirm ? handleSignOut() : setSignOutConfirm(true)
              }
              disabled={signingOut}
              className="w-full flex items-center justify-center rounded-xl text-sm font-semibold py-3.5 border border-brand-danger text-brand-danger hover:bg-brand-danger/10 transition-colors duration-200 disabled:opacity-40"
            >
              {signingOut
                ? "Signing out..."
                : signOutConfirm
                  ? "Confirm sign out?"
                  : "Sign out"}
            </button>
            <AnimatePresence initial={false}>
              {signOutConfirm && !signingOut && (
                <motion.button
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 16 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => setSignOutConfirm(false)}
                  className="w-full flex items-center justify-center text-sm text-brand-muted py-1 hover:text-brand-text transition-colors duration-200"
                >
                  Cancel
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
