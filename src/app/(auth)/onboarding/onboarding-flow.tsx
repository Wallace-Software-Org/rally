"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SPORTS_LIST, getSportLabel } from "@/lib/utils/sport-config";
import { createProfile } from "./actions";
import { Logo } from "@/components/ui/logo";
import InstagramHandleInput from "@/components/profile/instagram-handle-input";

const ACTIVITY_ITEMS = SPORTS_LIST.filter((s) => s !== "All");

const inputCls =
  "field-base px-4 py-3 text-base xl:text-sm text-brand-text transition";

export default function OnboardingFlow({
  defaultName,
  redirectTo,
}: {
  defaultName: string;
  redirectTo: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [name, setName] = useState(defaultName);
  const [activities, setActivities] = useState<string[]>([]);
  const [bio, setBio] = useState("");
  const [instagram, setInstagram] = useState("");

  function toggleActivity(a: string) {
    setActivities((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a],
    );
  }

  async function handleFinish() {
    setSubmitting(true);
    setSubmitError(null);
    const result = await createProfile({
      full_name: name,
      sports: activities.map((a) => a.toLowerCase()),
      bio,
      instagram_handle: instagram,
    });
    if (result.error) {
      setSubmitError(result.error);
      setSubmitting(false);
      return;
    }
    router.push(redirectTo);
  }

  // The username is generated server-side from this name on finish (and
  // stays editable in Edit profile), so the name is all step 1 needs.
  const step1Valid = name.trim().length > 0;
  const step2Valid = activities.length > 0;

  return (
    <div className="h-dvh flex flex-col bg-brand-bg overflow-hidden">
      {/* Nav header — matches app-nav structure */}
      <header className="flex-none bg-brand-bg">
        <div className="max-w-5xl xl:max-w-none mx-auto px-4 xl:px-6 h-14 flex items-center">
          <div className="flex items-center gap-2 flex-none">
            <Logo size={20} />
            <span className="text-base font-semibold tracking-tight text-brand-text">
              Rally
            </span>
          </div>
        </div>
      </header>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-sm mx-auto px-6 pt-8 pb-12 mt-[10vh]">
          {/* Back navigation */}
          <div className="h-6 mb-4">
            {step > 1 && (
              <button
                onClick={() => setStep((s) => s - 1)}
                className="flex items-center gap-1.5 text-sm text-brand-muted hover:text-brand-text transition-colors duration-200"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M10 3L5 8L10 13"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                Back
              </button>
            )}
          </div>

          {/* Progress */}
          <div className="flex items-center gap-1.5 mb-4">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`h-1 rounded-full transition-all duration-300 ${
                  s === step
                    ? "w-8 bg-brand-teal"
                    : s < step
                      ? "w-4 bg-brand-teal/50"
                      : "w-4 bg-brand-border"
                }`}
              />
            ))}
          </div>

          {/* Step 1: display name */}
          {step === 1 && (
            <div className="flex flex-col gap-6">
              <div>
                <h1 className="text-2xl font-bold text-brand-text">
                  What should we call you?
                </h1>
                <p className="mt-1 text-sm text-brand-muted">
                  You can update this any time.
                </p>
              </div>

              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="field-label" htmlFor="display-name">
                    Display name
                  </label>
                  <input
                    id="display-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jane Smith"
                    className={inputCls}
                  />
                </div>
              </div>

              <button
                onClick={() => setStep(2)}
                disabled={!step1Valid}
                className="w-full rounded-xl bg-brand-teal px-5 py-3.5 text-sm font-semibold text-white hover:bg-brand-teal-hover active:bg-brand-teal-active transition-colors duration-200 disabled:opacity-40"
              >
                Continue
              </button>
            </div>
          )}

          {/* Step 2 — Activities picker */}
          {step === 2 && (
            <div className="flex flex-col gap-6">
              <div>
                <h1 className="text-2xl font-bold text-brand-text">
                  What are you into?
                </h1>
                <p className="mt-1 text-sm text-brand-muted">
                  Pick at least one. These show first in your feed.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {ACTIVITY_ITEMS.map((a) => {
                  const active = activities.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => toggleActivity(a)}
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

              <button
                onClick={() => setStep(3)}
                disabled={!step2Valid}
                className="w-full rounded-xl bg-brand-teal px-5 py-3.5 text-sm font-semibold text-white hover:bg-brand-teal-hover active:bg-brand-teal-active transition-colors duration-200 disabled:opacity-40"
              >
                Continue
              </button>
            </div>
          )}

          {/* Step 3 — Bio and Instagram */}
          {step === 3 && (
            <div className="flex flex-col gap-6">
              <div>
                <h1 className="text-2xl font-bold text-brand-text">
                  A bit about you
                </h1>
                <p className="mt-1 text-sm text-brand-muted">
                  People check profiles before joining activities. A quick intro
                  helps.
                </p>
              </div>

              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="field-label">
                    Bio{" "}
                    <span className="text-brand-muted font-normal">
                      (optional)
                    </span>
                  </label>
                  <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={3}
                    placeholder="Your level, what you're training for, or just who you are."
                    className={`${inputCls} resize-none`}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="field-label" htmlFor="instagram-handle">
                    Instagram handle{" "}
                    <span className="text-brand-muted font-normal">
                      (optional)
                    </span>
                  </label>
                  {/* Same field as Edit profile: fixed "@" prefix, @ and
                      spaces stripped. Onboarding's own field-base look; the
                      component sets the left padding. */}
                  <InstagramHandleInput
                    id="instagram-handle"
                    value={instagram}
                    onChange={setInstagram}
                    className="field-base pr-4 py-3 text-base xl:text-sm text-brand-text transition"
                  />
                  <p className="text-xs text-brand-muted">
                    Hosts use it to add you to the group chat.
                  </p>
                </div>
              </div>

              {submitError && (
                <p className="field-error">{submitError}</p>
              )}

              <button
                onClick={handleFinish}
                disabled={submitting}
                className="w-full rounded-xl bg-brand-teal px-5 py-3.5 text-sm font-semibold text-white hover:bg-brand-teal-hover active:bg-brand-teal-active transition-colors duration-200 disabled:opacity-40"
              >
                {submitting
                  ? "Setting up your profile..."
                  : "Start using Rally"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
