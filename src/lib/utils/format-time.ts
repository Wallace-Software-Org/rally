// Every in-app activity date and time renders in America/Phoenix (activity-
// local), on the server and in the browser alike. Rendering in the viewer's
// zone made the server (UTC) and the browser disagree, which is React error
// #418 (hydration mismatch). The OG share card and emails use the same zone.
// Multi-market support (a time zone per activity) is backlogged.
//
// "Today" depends on the current time, so every helper that can print it takes
// `now` explicitly: pass the request time on the server and useNow() on the
// client, so the first client render matches the server render.
export const ACTIVITY_TIME_ZONE = "America/Phoenix";

const clockFmt = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: ACTIVITY_TIME_ZONE,
});

const weekdayShortFmt = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: ACTIVITY_TIME_ZONE,
});

const monthDayFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: ACTIVITY_TIME_ZONE,
});

const monthDayYearFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: ACTIVITY_TIME_ZONE,
});

const longDateFmt = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: ACTIVITY_TIME_ZONE,
});

// en-CA formats as YYYY-MM-DD, a sortable calendar-day key.
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: ACTIVITY_TIME_ZONE,
});

// "Jan 18" for a YYYY-MM-DD day key (a calendar date, not an instant). Noon
// UTC of that date is 5 AM in Phoenix, the same date, so the shared Phoenix
// formatter never shifts the day whatever the viewer's zone.
export function formatDayKey(key: string): string {
  return monthDayFmt.format(new Date(`${key}T12:00:00Z`));
}

// The Phoenix calendar day of an instant, as YYYY-MM-DD.
export function activityDayKey(instant: string | number | Date): string {
  return dayKeyFmt.format(new Date(instant));
}

function isSameActivityDay(a: string | number | Date, b: number): boolean {
  return activityDayKey(a) === activityDayKey(b);
}

// "6:30 AM". Newer ICU builds put a narrow no-break space (U+202F) before
// AM/PM and older ones a plain space, so Node and a browser can disagree on the
// same instant: another hydration mismatch. Normalize to a plain space.
export function formatClock(instant: string | number | Date): string {
  return clockFmt.format(new Date(instant)).replace(/\s/g, " ");
}

// Compact "Today · 7:00am" / "Sat · 7:00am" (map popup, calendar rows).
export function formatActivityTime(startsAt: string, now: number): string {
  const t = formatClock(startsAt).toLowerCase().replace(" ", "");
  const day = isSameActivityDay(startsAt, now)
    ? "Today"
    : weekdayShortFmt.format(new Date(startsAt));
  return `${day} · ${t}`;
}

// Feed card: { time: "6:30 AM", date: "Today" | "Sat · May 24" }.
export function formatActivityDate(
  startsAt: string,
  now: number,
): { time: string; date: string } {
  const d = new Date(startsAt);
  const date = isSameActivityDay(startsAt, now)
    ? "Today"
    : `${weekdayShortFmt.format(d)} · ${monthDayFmt.format(d)}`;
  return { time: formatClock(startsAt), date };
}

// Profile cards: { date: "May 24, 2026", time: "6:30 AM" }. No "Today".
export function formatCardMeta(startsAt: string): { date: string; time: string } {
  return {
    date: monthDayYearFmt.format(new Date(startsAt)),
    time: formatClock(startsAt),
  };
}

// Detail page: "Saturday, May 24 · 6:30 AM". No "Today".
export function formatDetailDate(startsAt: string): string {
  return `${longDateFmt.format(new Date(startsAt))} · ${formatClock(startsAt)}`;
}

// "until 7:30 AM", the time line while an activity is live.
export function formatUntil(endsAt: string): string {
  return `until ${formatClock(endsAt)}`;
}
