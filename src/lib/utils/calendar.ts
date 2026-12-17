import type { ActivityWithParticipants } from "@/types";
import { activityDayKey } from "@/lib/utils/format-time";

// Calendar helpers for the feed's month view. Grid cells are plain calendar
// dates (local-midnight Dates built from year/month/day), identical on the
// server and in the browser. An activity lands on its Phoenix (activity-local)
// calendar day, via activityDayKey, the same zone its time renders in, so the
// server render and the browser agree on which cell holds it (no hydration
// mismatch). Multi-market time zones are backlogged.

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const WEEKDAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type YearMonth = { year: number; month: number }; // month: 0-11

export type DayCell = {
  date: Date; // local midnight of this cell
  key: string; // YYYY-MM-DD, viewer-local
  inMonth: boolean; // belongs to the displayed month
};

export type DayGroup = {
  key: string;
  date: Date;
  activities: ActivityWithParticipants[];
};

// Viewer-local YYYY-MM-DD. Zero-padded so string comparison matches chronology.
export function localDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function monthLabel({ year, month }: YearMonth): string {
  return `${MONTH_NAMES[month]} ${year}`;
}

// Shift a year/month by whole months, normalizing the year on over/underflow.
export function addMonths({ year, month }: YearMonth, delta: number): YearMonth {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

// True when the given month falls before the month containing `now` (used to cap
// the prev-month chevron at the current month).
export function isBeforeCurrentMonth(
  { year, month }: YearMonth,
  now: Date,
): boolean {
  return (
    year < now.getFullYear() ||
    (year === now.getFullYear() && month < now.getMonth())
  );
}

export function currentYearMonth(now: Date): YearMonth {
  return { year: now.getFullYear(), month: now.getMonth() };
}

// Sunday-first 6-week (42 cell) grid covering the displayed month plus the
// leading/trailing days needed to fill the weeks.
export function buildMonthGrid({ year, month }: YearMonth): DayCell[] {
  const startOffset = new Date(year, month, 1).getDay(); // 0 = Sunday
  const cells: DayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const date = new Date(year, month, 1 - startOffset + i);
    cells.push({
      date,
      key: localDayKey(date),
      inMonth: date.getMonth() === month,
    });
  }
  return cells;
}

// Bucket activities by their Phoenix start day; within a day, earliest
// first. Skips activities without a start time.
export function groupActivitiesByDay(
  activities: ActivityWithParticipants[],
): Map<string, ActivityWithParticipants[]> {
  const map = new Map<string, ActivityWithParticipants[]>();
  for (const activity of activities) {
    if (!activity.starts_at) continue;
    const key = activityDayKey(activity.starts_at);
    const bucket = map.get(key);
    if (bucket) bucket.push(activity);
    else map.set(key, [activity]);
  }
  for (const bucket of map.values()) {
    bucket.sort((a, b) =>
      a.starts_at! < b.starts_at! ? -1 : a.starts_at! > b.starts_at! ? 1 : 0,
    );
  }
  return map;
}

// Parse a viewer-local YYYY-MM-DD key back to a local-midnight Date.
export function keyToDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// "Sunday, August 16" — the selected-day header above the calendar's day list.
export function longDayLabel(date: Date): string {
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

// The earliest day strictly after `afterKey` that has at least one activity, or
// null. Powers the empty-day state ("nothing today, next is ...").
export function nextDayWithActivities(
  grouped: Map<string, ActivityWithParticipants[]>,
  afterKey: string,
): { key: string; date: Date } | null {
  let best: string | null = null;
  for (const key of grouped.keys()) {
    if (key <= afterKey) continue;
    if (best === null || key < best) best = key;
  }
  return best === null ? null : { key: best, date: keyToDate(best) };
}

// Agenda for one month: days in that month, from today forward, that have at
// least one activity, ordered chronologically.
export function agendaForMonth(
  grouped: Map<string, ActivityWithParticipants[]>,
  { year, month }: YearMonth,
  now: Date,
): DayGroup[] {
  const todayKey = localDayKey(now);
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
  const groups: DayGroup[] = [];
  for (const [key, activities] of grouped) {
    if (!key.startsWith(monthPrefix)) continue;
    if (key < todayKey) continue;
    const [y, m, d] = key.split("-").map(Number);
    groups.push({ key, date: new Date(y, m - 1, d), activities });
  }
  groups.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return groups;
}
