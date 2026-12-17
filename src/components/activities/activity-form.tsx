"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { cancelActivity } from "@/lib/actions/activities";
import {
  getSportLabel,
  isOtherSport,
  SPORTS_LIST,
  toKnownSport,
} from "@/lib/utils/sport-config";
import { LEGAL_CONTACT_EMAIL } from "@/lib/legal";
import DatePicker from "@/components/ui/date-picker";
import TimePicker from "@/components/ui/time-picker";
import {
  autoEndTime,
  endTimeError,
  timeToMinutes,
} from "@/lib/utils/activity-validation";
import {
  DEFAULT_ACTIVITY_DURATION_MS,
  activityDurationMs,
  effectiveEndsAt,
} from "@/lib/utils/activity-lifecycle";
import Select from "@/components/ui/select";
import Toggle from "@/components/ui/toggle";
import Stepper from "@/components/ui/stepper";
import HostWaiverModal from "@/components/activities/host-waiver-modal";

const SearchBox = dynamic(
  () => import("@mapbox/search-js-react").then((m) => m.SearchBox),
  { ssr: false },
);

const SEARCH_BOX_THEME = {
  variables: {
    fontFamily: "inherit",
    unit: "14px",
    borderRadius: "0.75rem",
    border: "1px solid rgba(90, 74, 58, 0.25)",
    colorBackground: "#ece5da",
    // Highlighted suggestion row. Matches bg-brand-muted/15 (#7A6854 at 15%) so the
    // location dropdown's hover state matches the time/sport dropdowns instead of the
    // default near-white.
    colorBackgroundHover: "rgba(122, 104, 84, 0.15)",
    colorText: "#5A4A3A",
    colorPrimary: "#4A9B8E",
    colorSecondary: "#7A6854",
    boxShadow: "none",
    padding: "0.75em 1em",
  },
  // Match the other inputs (text-base xl:text-sm): 16px on mobile to avoid iOS
  // auto-zoom, 14px on desktop (xl, 1280px+).
  cssText:
    "input { font-size: 16px; } @media (min-width: 1280px) { input { font-size: 14px; } }",
} as const;

const SKILL_LEVELS = [
  "All levels",
  "Beginner",
  "Intermediate",
  "Advanced",
] as const;

const SPORT_ITEMS = SPORTS_LIST.filter((s) => s !== "All");

const inputCls =
  "field-base px-4 py-3 text-base xl:text-sm text-brand-text";

const primaryBtn =
  "w-full rounded-xl bg-brand-teal text-white text-sm font-semibold py-3.5 hover:enabled:bg-brand-teal-hover active:bg-brand-teal-active transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";

export type ActivityFormMode = "edit" | "duplicate" | "new";

export type ActivityFormInitialData = Partial<{
  id: string;
  title: string;
  sport: string;
  description: string | null;
  starts_at: string | null;
  ends_at: string | null;
  visibility: "public" | "private";
  max_participants: number | null;
  skill_level: string | null;
  external_link: string | null;
  location_name: string;
  lat: number | null;
  lng: number | null;
  status: string;
}>;

export type ActivityFormSubmitData = {
  title: string;
  sport: string;
  description: string;
  starts_at: string;
  ends_at: string | null;
  visibility: "public" | "private";
  max_participants: number | null;
  skill_level: string;
  external_link: string | null;
  location_name: string;
  lat: number | null;
  lng: number | null;
};

type ActivityFormProps = {
  initialData?: ActivityFormInitialData;
  mode: ActivityFormMode;
  // Whether the poster has accepted the host waiver at the current version, as
  // the server page saw it. Only new and duplicate (which includes repeat) post
  // through this form and can open the host modal; edit never does.
  hostWaiverAccepted?: boolean;
  // waiverRequired means the server refused because the host waiver is not
  // accepted at the current version, so the host modal must open.
  onSubmit: (
    data: ActivityFormSubmitData,
  ) => Promise<{ error: string | null; waiverRequired?: boolean } | void>;
};

type TouchedField =
  | "title"
  | "location"
  | "externalLink"
  | "date"
  | "time"
  | "description"
  | "sport";

type TouchedFields = Record<TouchedField, boolean>;

const initialTouchedFields: TouchedFields = {
  title: false,
  location: false,
  externalLink: false,
  date: false,
  time: false,
  description: false,
  sport: false,
};

function parseDateParts(iso: string | null | undefined): {
  date: string;
  time: string;
} {
  if (!iso) return { date: "", time: "" };

  const d = new Date(iso);
  return {
    date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
  };
}

function localDateString(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function nextHalfHourTimeValue(date: Date = new Date()): string {
  const minutesSinceMidnight =
    date.getHours() * 60 +
    date.getMinutes() +
    (date.getSeconds() > 0 || date.getMilliseconds() > 0 ? 1 : 0);
  const roundedMinutes = Math.ceil(minutesSinceMidnight / 30) * 30;
  const hours = Math.floor(roundedMinutes / 60) % 24;
  const minutes = roundedMinutes % 60;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function normalizeExternalLink(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.toString();
    }
  } catch {
    // Invalid URLs are handled by returning null below.
  }

  return null;
}

function normalizeSkillLevel(value: string | null | undefined): string {
  if (SKILL_LEVELS.includes(value as (typeof SKILL_LEVELS)[number])) {
    return value as string;
  }

  const normalized = value?.toLowerCase();
  const matchingLevel = SKILL_LEVELS.find(
    (level) =>
      level.toLowerCase() === normalized ||
      (normalized === "all" && level === "All levels"),
  );

  if (matchingLevel) return matchingLevel;

  return "All levels";
}

export default function ActivityForm({
  initialData = {},
  mode,
  hostWaiverAccepted: initialHostWaiverAccepted = false,
  onSubmit,
}: ActivityFormProps) {
  const router = useRouter();
  const parsedStartsAt = parseDateParts(initialData.starts_at);
  const startsAtParts =
    mode === "duplicate"
      ? { date: "", time: parsedStartsAt.time }
      : parsedStartsAt;
  // Duration in minutes, the thing End time preserves: a new activity starts
  // at 1 hour; edit, duplicate and repeat carry the source's (null ends_at
  // counts as 1 hour, see activity-lifecycle).
  const initialDurationMin = initialData.starts_at
    ? Math.round(
        activityDurationMs({
          starts_at: initialData.starts_at,
          ends_at: initialData.ends_at ?? null,
        }) / 60_000,
      )
    : DEFAULT_ACTIVITY_DURATION_MS / 60_000;

  const [title, setTitle] = useState(initialData.title ?? "");
  // A prefilled activity no longer in the list (edit, duplicate, repeat of an
  // old row) starts unselected: "Other" is not an option, so the host picks a
  // current activity before saving.
  const initialSportKey = initialData.sport?.trim()
    ? toKnownSport(initialData.sport)
    : "";
  const [selectedSport, setSelectedSport] = useState(
    isOtherSport(initialSportKey) ? "" : initialSportKey,
  );
  const [description, setDescription] = useState(initialData.description ?? "");
  const [date, setDate] = useState(startsAtParts.date);
  const [time, setTime] = useState(startsAtParts.time);
  const [locationName, setLocationName] = useState(
    initialData.location_name ?? "",
  );
  const [externalLink, setExternalLink] = useState(
    initialData.external_link ?? "",
  );
  const [lat, setLat] = useState<number | null>(initialData.lat ?? null);
  const [lng, setLng] = useState<number | null>(initialData.lng ?? null);
  const [skillLevel, setSkillLevel] = useState(
    normalizeSkillLevel(initialData.skill_level),
  );
  const [limitSpots, setLimitSpots] = useState(
    initialData.max_participants !== undefined &&
      initialData.max_participants !== null,
  );
  const [stepperValue, setStepperValue] = useState(
    initialData.max_participants ?? 4,
  );
  const [durationMin, setDurationMin] = useState(initialDurationMin);
  const [endTime, setEndTime] = useState(
    startsAtParts.time ? autoEndTime(startsAtParts.time, initialDurationMin) : "",
  );
  const [visibility, setVisibility] = useState<"public" | "private">(
    initialData.visibility ?? "public",
  );
  const [submitting, setSubmitting] = useState(false);
  const [touched, setTouched] = useState<TouchedFields>(initialTouchedFields);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hostWaiverAccepted, setHostWaiverAccepted] = useState(
    initialHostWaiverAccepted,
  );
  const [showHostWaiver, setShowHostWaiver] = useState(false);
  const [externalLinkOpen, setExternalLinkOpen] = useState(
    Boolean(initialData.external_link),
  );
  const [validationNow, setValidationNow] = useState(() => new Date());
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [duplicateConfirm, setDuplicateConfirm] = useState(false);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const duplicateButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (mode !== "edit") return;
    if ((!cancelConfirm && !duplicateConfirm) || cancelling) return;

    function handleOutsideClick(e: MouseEvent) {
      const target = e.target as Node;
      if (cancelConfirm && cancelButtonRef.current?.contains(target)) return;
      if (duplicateConfirm && duplicateButtonRef.current?.contains(target))
        return;

      setCancelConfirm(false);
      setDuplicateConfirm(false);
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [cancelConfirm, cancelling, duplicateConfirm, mode]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setValidationNow(new Date());
    }, 60_000);

    return () => window.clearInterval(interval);
  }, []);

  function startsAtIso(): string {
    if (!date || !time) return "";
    return new Date(`${date}T${time}:00`).toISOString();
  }

  // End time is on the start's date; an end at or before the start is an
  // error, never "the next day".
  function endsAtIso(): string | null {
    if (!endTime || !date) return null;
    return new Date(`${date}T${endTime}:00`).toISOString();
  }

  // Moving the start moves the end with it, keeping the current duration (a
  // user-set 2 hours stays 2 hours), capped at 11:59 PM on a late start. The
  // duration itself is kept, so moving the start back earlier restores it.
  function changeStartTime(value: string) {
    setTime(value);
    setEndTime(autoEndTime(value, durationMin));
  }

  function changeEndTime(value: string) {
    setEndTime(value);
    if (time) setDurationMin(timeToMinutes(value) - timeToMinutes(time));
  }

  function markTouched(field: TouchedField) {
    setTouched((prev) => {
      if (prev[field]) return prev;
      return { ...prev, [field]: true };
    });
  }

  function handleDuplicateActivity() {
    if (!duplicateConfirm) {
      setCancelConfirm(false);
      setDuplicateConfirm(true);
      return;
    }

    const params = new URLSearchParams();
    params.set("title", title.trim());
    params.set("sport", sportValue);
    params.set("location", locationName.trim());
    params.set("description", description.trim());
    params.set("skill_level", skillLevel);
    if (initialData.starts_at) params.set("starts_at", initialData.starts_at);
    // Carries the duration: the duplicate form reads start and end and keeps
    // the gap between them.
    const sourceEndsAt = initialData.starts_at
      ? effectiveEndsAt({
          starts_at: initialData.starts_at,
          ends_at: initialData.ends_at ?? null,
        })
      : null;
    if (sourceEndsAt) params.set("ends_at", sourceEndsAt);
    if (typeof lat === "number") params.set("lat", String(lat));
    if (typeof lng === "number") params.set("lng", String(lng));
    if (limitSpots) params.set("max_participants", String(stepperValue));
    if (externalLink.trim()) params.set("external_link", externalLink.trim());

    router.push(`/activity/duplicate?${params.toString()}`);
  }

  async function handleCancelActivity() {
    if (!initialData.id) return;

    setCancelling(true);
    const { error } = await cancelActivity(initialData.id);
    if (!error) router.push("/");
    setCancelling(false);
  }

  // Submit button. Posting (new, duplicate, repeat) needs the host waiver first;
  // edit never does. Everything else about submitting is unchanged.
  function handleSubmit() {
    if (!canSubmit || !startsAtIso() || submitting) return;
    if (mode !== "edit" && !hostWaiverAccepted) {
      setShowHostWaiver(true);
      return;
    }
    void submitForm();
  }

  async function submitForm() {
    const starts = startsAtIso();
    if (!canSubmit || !starts || submitting) return;

    setSubmitError(null);
    setSubmitting(true);
    const result = await onSubmit({
      title: title.trim(),
      sport: sportValue,
      description: description.trim(),
      starts_at: starts,
      ends_at: endsAtIso(),
      visibility,
      max_participants: limitSpots ? stepperValue : null,
      skill_level: skillLevel,
      external_link: externalLinkValue,
      location_name: locationName.trim(),
      lat,
      lng,
    });
    setSubmitting(false);

    if (result?.waiverRequired) {
      // The server does not see an acceptance at the current version (a bump
      // landed, or the page's answer was stale): ask again.
      setHostWaiverAccepted(false);
      setShowHostWaiver(true);
      return;
    }

    if (result?.error) {
      setSubmitError(result.error);
    }
  }

  // The host modal recorded the acceptance: close it and post as usual.
  function handleHostWaiverAccepted() {
    setHostWaiverAccepted(true);
    setShowHostWaiver(false);
    void submitForm();
  }

  const externalLinkValue = normalizeExternalLink(externalLink);
  const externalLinkValid = !externalLink.trim() || externalLinkValue !== null;
  const titleValid = title.trim().length > 0;
  const descriptionValid = description.trim().length >= 20;
  const sportValue = selectedSport;
  const sportValid = Boolean(selectedSport);
  const todayDate = localDateString(validationNow);
  const dateValid = date.trim().length > 0 && date >= todayDate;
  const timeSelected = time.trim().length > 0;
  const selectedDateIsToday = date === todayDate;
  const selectedStartTime =
    date && timeSelected ? new Date(`${date}T${time}:00`) : null;
  const timeAtLeastThirtyMinutesFromNow =
    !selectedDateIsToday ||
    !selectedStartTime ||
    selectedStartTime.getTime() >= validationNow.getTime() + 30 * 60 * 1000;
  const timeValid = timeSelected && timeAtLeastThirtyMinutesFromNow;
  const endError = timeSelected ? endTimeError(time, endTime) : null;
  const endValid = endError === null;
  const defaultOpenTime = date ? nextHalfHourTimeValue(validationNow) : "08:00";
  const locationHasSelectedResult =
    locationName.trim().length > 0 &&
    lat !== null &&
    lng !== null;
  const locationValid = locationHasSelectedResult;
  const currentStartsAt = startsAtIso();
  const canSubmit =
    titleValid &&
    sportValid &&
    locationValid &&
    descriptionValid &&
    dateValid &&
    timeValid &&
    endValid &&
    !!currentStartsAt;
  const submitDisabled = submitting || !canSubmit;
  const showTitleError = touched.title && !titleValid;
  const showLocationError = touched.location && !locationValid;
  const showExternalLinkError = touched.externalLink && !externalLinkValid;
  const showDateError = touched.date && !dateValid;
  const showTimeRequiredError = touched.time && !timeSelected;
  const showTimeLeadTimeError =
    touched.time && timeSelected && !timeAtLeastThirtyMinutesFromNow;
  // The end follows the start, so only flag it once there is a start to
  // compare against.
  const showEndError = timeSelected && !endValid;
  const showDescriptionError = touched.description && !descriptionValid;
  const showSportError = touched.sport && !sportValid;
  const pageTitle = mode === "edit" ? "Edit activity" : "New activity";
  const submitLabel =
    mode === "edit"
      ? submitting
        ? "Saving..."
        : !currentStartsAt
          ? "Set a date to save"
          : "Save changes"
      : submitting
        ? "Posting..."
        : "Post activity";
  // Highlight only the picker's trigger (the single .field-base element), not
  // every descendant button. [&_button] leaked the ring onto the DatePicker's
  // internal month-nav and day-cell buttons, drawing a teal circle on every day.
  const highlightedDateCls =
    mode === "duplicate" && !date
      ? "[&_.field-base]:border-brand-teal [&_.field-base]:ring-[1.5px] [&_.field-base]:ring-brand-teal"
      : "";
  const highlightedTimeCls =
    mode === "duplicate" && !time
      ? "[&_.field-base]:border-brand-teal [&_.field-base]:ring-[1.5px] [&_.field-base]:ring-brand-teal"
      : "";

  return (
    <div className="page-with-back xl:pt-0 flex-1 overflow-y-auto flex flex-col bg-brand-bg">
      <div className="px-4 pt-6 pb-4 max-w-lg xl:max-w-5xl mx-auto w-full">
        <h1 className="text-xl font-semibold text-brand-text">{pageTitle}</h1>
      </div>

      {mode === "duplicate" && (
        <div className="px-4 max-w-lg xl:max-w-5xl mx-auto w-full">
          <div className="rounded-xl border border-brand-teal bg-brand-teal/10 px-4 py-3 text-sm font-medium text-brand-teal">
            Set a date to post this activity
          </div>
        </div>
      )}

      <div className="px-4 py-2 pb-12 xl:py-8 flex flex-col xl:flex-row xl:items-stretch gap-8 xl:gap-0 max-w-lg xl:max-w-5xl mx-auto w-full">
        <div className="flex flex-col gap-5 xl:flex-1 xl:pr-10 min-w-0">
          <div className="flex flex-col gap-1.5">
            <label className="field-label">
              Activity title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => markTouched("title")}
              placeholder="e.g. Morning pickleball at Balboa Park"
              className={inputCls}
            />
            {showTitleError && (
              <p className="field-error">Activity title is required</p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="field-label">Activity</label>
            <Select
              value={selectedSport ? getSportLabel(selectedSport) : ""}
              onChange={(label) => {
                markTouched("sport");
                setSelectedSport(label.toLowerCase());
              }}
              options={SPORT_ITEMS}
              placeholder="Select an activity"
              listClassName="max-h-[240px] overflow-y-auto"
            />
            {showSportError && (
              <p className="field-error">Select an activity to continue</p>
            )}
            <p className="text-xs text-brand-muted">
              Missing an activity? Tell us at{" "}
              <a
                href={`mailto:${LEGAL_CONTACT_EMAIL}`}
                className="underline underline-offset-2 hover:text-brand-text transition-colors duration-200"
              >
                {LEGAL_CONTACT_EMAIL}
              </a>
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="field-label">
              Location
            </label>
            <div className="w-full">
              <SearchBox
                accessToken={process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? ""}
                value={locationName}
                onChange={(value) => {
                  setLocationName(value);
                  setLat(null);
                  setLng(null);
                }}
                onBlur={() => markTouched("location")}
                onRetrieve={(result) => {
                  const feat = result.features[0];
                  if (!feat) return;
                  const [lngVal, latVal] = feat.geometry.coordinates;
                  setLocationName(feat.properties.name);
                  setLat(latVal);
                  setLng(lngVal);
                }}
                onClear={() => {
                  setLocationName("");
                  setLat(null);
                  setLng(null);
                }}
                options={{ language: "en", country: "US" }}
                placeholder="e.g. Balboa Park Tennis Courts"
                theme={SEARCH_BOX_THEME}
              />
            </div>
            {showLocationError && (
              <p className="field-error">
                Select a location from the suggestions
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="field-label">Date</label>
            <div className={highlightedDateCls}>
              <div
                onBlur={(e) => {
                  if (e.currentTarget.contains(e.relatedTarget as Node | null))
                    return;
                  markTouched("date");
                }}
              >
                <DatePicker
                  value={date}
                  onChange={(value) => {
                    markTouched("date");
                    setValidationNow(new Date());
                    setDate(value);
                  }}
                  minDate={todayDate}
                  placeholder="Select a date"
                />
              </div>
            </div>
            {showDateError && (
              <p className="field-error">Select a date</p>
            )}
          </div>

          {/* Start and End time side by side at every width: a time trigger
              fits comfortably in half of the narrowest form column. End time
              is always shown, prefilled to start + 1 hour, and follows the
              start keeping the current duration. */}
          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1.5 min-w-0">
                <label className="field-label">Start time</label>
                <div className={highlightedTimeCls}>
                  <div
                    onBlur={(e) => {
                      if (
                        e.currentTarget.contains(e.relatedTarget as Node | null)
                      )
                        return;
                      markTouched("time");
                    }}
                  >
                    <TimePicker
                      value={time}
                      onChange={(value) => {
                        markTouched("time");
                        setValidationNow(new Date());
                        changeStartTime(value);
                      }}
                      defaultOpenValue={defaultOpenTime}
                      placeholder="Select a time"
                    />
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-1.5 min-w-0">
                <label className="field-label">End time</label>
                <TimePicker
                  value={endTime}
                  onChange={changeEndTime}
                  defaultOpenValue={endTime || time || defaultOpenTime}
                  placeholder="End time"
                />
              </div>
            </div>
            {showTimeRequiredError && (
              <p className="field-error">Select a time</p>
            )}
            {showTimeLeadTimeError && (
              <p className="field-error">
                Choose a time at least 30 minutes from now
              </p>
            )}
            {showEndError && <p className="field-error">{endError}</p>}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="field-label">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() => markTouched("description")}
              placeholder="Tell people what to expect: pace, gear, meetup spot, anything useful."
              rows={4}
              className={`${inputCls} resize-none`}
            />
            {showDescriptionError && (
              <p className="field-error">
                Tell people what to expect (20 characters minimum)
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-5 xl:w-80 xl:border-l-[0.5px] xl:border-brand-border xl:pl-10 xl:self-stretch">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
            Optional
          </p>

          <div className="flex flex-col gap-1.5">
            <label className="field-label">
              Skill level
            </label>
            <Select
              value={skillLevel}
              onChange={setSkillLevel}
              options={SKILL_LEVELS}
            />
          </div>

          <div className="border border-brand-border bg-brand-input rounded-xl">
            <div className="flex items-center justify-between px-4 py-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm text-brand-text">Limit spots</span>
                <span className="text-xs text-brand-muted">
                  {limitSpots
                    ? `Max ${stepperValue} participants`
                    : "Off, open to all"}
                </span>
              </div>
              <Toggle
                checked={limitSpots}
                onChange={() => setLimitSpots((p) => !p)}
              />
            </div>

            {limitSpots && (
              <>
                <div className="border-t border-brand-border/60" />
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-sm text-brand-text">
                    Number of spots
                  </span>
                  <Stepper
                    value={stepperValue}
                    onChange={setStepperValue}
                    min={2}
                    max={20}
                  />
                </div>
              </>
            )}
          </div>

          <div className="border border-brand-border bg-brand-input rounded-xl">
            <div className="flex items-center justify-between px-4 py-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm text-brand-text">
                  {visibility === "public" ? "Public activity" : "Private activity"}
                </span>
                <span className="text-xs text-brand-muted">
                  {visibility === "public"
                    ? "Anyone can find and join"
                    : "Only joinable via link"}
                </span>
              </div>
              {/* On means public. New activities start public (and so on);
                  repeat and edit carry the source activity's visibility. */}
              <Toggle
                checked={visibility === "public"}
                label="Public activity"
                onChange={() =>
                  setVisibility((v) => (v === "public" ? "private" : "public"))
                }
              />
            </div>
          </div>

          <div className="border border-brand-border bg-brand-input rounded-xl">
            <div className="flex items-center justify-between px-4 py-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm text-brand-text">
                  External registration link
                </span>
                <span className="text-xs text-brand-muted">
                  Redirect joiners to register elsewhere
                </span>
              </div>
              <Toggle
                checked={externalLinkOpen}
                onChange={() => setExternalLinkOpen((p) => !p)}
              />
            </div>
            {externalLinkOpen && (
              <>
                <div className="border-t border-brand-border/60" />
                <div className="px-4 py-3 flex flex-col gap-1.5">
                  <input
                    type="url"
                    value={externalLink}
                    onChange={(e) => setExternalLink(e.target.value)}
                    onBlur={() => markTouched("externalLink")}
                    placeholder="https://..."
                    className={inputCls}
                  />
                  {showExternalLinkError && (
                    <p className="field-error">
                      Enter a valid http or https URL.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="flex flex-col gap-2 xl:mt-auto">
            <button
              onClick={handleSubmit}
              disabled={submitDisabled}
              className={`${primaryBtn} xl:w-auto xl:px-8`}
            >
              {submitLabel}
            </button>

            {submitError && (
              <p className="text-xs text-brand-danger text-center">
                {submitError}
              </p>
            )}
          </div>

          {mode === "edit" && (
            <div className="border-t border-brand-border pt-6 mt-2 flex flex-col gap-3 transition-all duration-1000">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
                Danger zone
              </p>

              {cancelConfirm && (
                <p className="text-sm text-brand-muted text-center leading-relaxed">
                  People who joined will see it as cancelled. This can&apos;t be
                  undone.
                </p>
              )}

              {!duplicateConfirm && (
                <button
                  ref={cancelButtonRef}
                  onClick={() => {
                    if (cancelConfirm) {
                      handleCancelActivity();
                      return;
                    }

                    setDuplicateConfirm(false);
                    setCancelConfirm(true);
                  }}
                  disabled={cancelling}
                  className={
                    cancelConfirm
                      ? "w-full xl:w-auto xl:px-6 rounded-xl border text-sm font-medium py-3 transition-colors duration-200 disabled:opacity-40 border-brand-danger-dark bg-brand-danger-dark text-white hover:opacity-90"
                      : "btn-tier-danger w-full xl:w-auto xl:px-6 flex items-center justify-center disabled:opacity-40"
                  }
                >
                  {cancelling
                    ? "Cancelling..."
                    : cancelConfirm
                      ? "Yes, cancel activity"
                      : "Cancel activity"}
                </button>
              )}
              <AnimatePresence initial={false} mode="popLayout">
                {cancelConfirm && !cancelling && (
                  <motion.button
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 16 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => setCancelConfirm(false)}
                    className="w-full flex items-center justify-center text-sm text-brand-muted py-1 hover:text-brand-text transition-colors duration-200"
                  >
                    Never mind
                  </motion.button>
                )}
              </AnimatePresence>

              {!cancelConfirm && (
                <button
                  ref={duplicateButtonRef}
                  onClick={handleDuplicateActivity}
                  className={
                    duplicateConfirm
                      ? "w-full xl:w-auto xl:px-6 rounded-xl border text-sm font-medium py-3 transition-colors duration-200 disabled:opacity-40 border-brand-teal bg-brand-teal text-white hover:bg-brand-teal-hover active:bg-brand-teal-active"
                      : "btn-tier-2 w-full xl:w-auto xl:px-6 flex items-center justify-center disabled:opacity-40"
                  }
                >
                  {duplicateConfirm
                    ? "Confirm duplicate"
                    : "Duplicate activity"}
                </button>
              )}
              <AnimatePresence initial={false} mode="popLayout">
                {duplicateConfirm && (
                  <motion.button
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 16 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => setDuplicateConfirm(false)}
                    className="w-full flex items-center justify-center text-sm text-brand-muted py-1 hover:text-brand-text transition-colors duration-200"
                  >
                    Cancel
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {showHostWaiver && (
          <HostWaiverModal
            onAccepted={handleHostWaiverAccepted}
            onClose={() => setShowHostWaiver(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
