/**
 * Dates, periods and which theme goes with which week. Used by the page and the Worker.
 *
 * Dates are 'YYYY-MM-DD' strings in the person's own time zone, so they compare and sort
 * as text. Weeks run Monday to Sunday.
 */
import { LEVELS, type Focus, type Level, type Theme } from './types';

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function isDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = utc(v);
  return !Number.isNaN(d.getTime()) && iso(d) === v;
}

export function addDays(date: string, days: number): string {
  const d = utc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}

/** 0 is Sunday. */
export const dayOfWeek = (date: string) => utc(date).getUTCDay();

/** The Monday of this date's week. */
export const weekStart = (date: string) => addDays(date, -((dayOfWeek(date) + 6) % 7));
export const weekEnd = (start: string) => addDays(start, 6);

/** The year, quarter or month a date falls in: '2027', '2027-Q1', '2027-01'. */
export function periodOf(level: Level, date: string): string {
  const year = date.slice(0, 4);
  if (level === 'year') return year;
  const month = Number(date.slice(5, 7));
  return level === 'quarter' ? `${year}-Q${Math.ceil(month / 3)}` : date.slice(0, 7);
}

/** A period's first and last day. */
export function periodRange(period: string): { start: string; end: string } {
  const year = Number(period.slice(0, 4));
  const rest = period.slice(5);
  const [first, months] = rest === '' ? [0, 12] : rest[0] === 'Q' ? [(Number(rest[1]) - 1) * 3, 3] : [Number(rest) - 1, 1];
  return { start: iso(new Date(Date.UTC(year, first, 1))), end: iso(new Date(Date.UTC(year, first + months, 0))) };
}

export const nextPeriod = (level: Level, date: string) => periodOf(level, addDays(periodRange(periodOf(level, date)).end, 1));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** '2027', 'Q1 2027', 'January 2027'. */
export function periodLabel(period: string): string {
  const year = period.slice(0, 4);
  const rest = period.slice(5);
  if (rest === '') return year;
  return rest[0] === 'Q' ? `${rest} ${year}` : `${MONTHS[Number(rest) - 1]} ${year}`;
}

const shortDay = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1]!.slice(0, 3)} ${Number(date.slice(8))}`;
/** 'Dec 28 – Jan 3'. */
export const weekLabel = (start: string) => `${shortDay(start)} – ${shortDay(weekEnd(start))}`;

/** Newest start first; the latest made wins a tie. */
const newest = (a: Theme, b: Theme) => b.startedOn.localeCompare(a.startedOn) || b.createdAt.localeCompare(a.createdAt);

/**
 * The theme at each level today. One whose period ran out earlier this week still counts
 * until the week is over, so a week doesn't lose its theme on a Thursday; one wrapped up
 * a few days ahead keeps going to its last day.
 */
export function inPlay(themes: Theme[], today: string): Theme[] {
  const monday = weekStart(today);
  return LEVELS.flatMap((level) => {
    const open = themes.filter((t) => t.level === level && (!t.closedOn || t.closedOn > today) && t.startedOn <= today).sort(newest);
    return open.find((t) => t.endsOn >= today) ?? open.find((t) => t.endsOn >= monday) ?? [];
  });
}

/** Open themes whose period is over by the end of this week: time to wrap them up. */
export const toWrapUp = (themes: Theme[], start: string) =>
  LEVELS.flatMap((level) => themes.filter((t) => t.level === level && !t.closedOn && t.endsOn <= weekEnd(start)));

/** A period with a theme already set up in it doesn't need another. */
export const openIn = (themes: Theme[], period: string) => themes.find((t) => t.period === period && !t.closedOn);

/** The themes a week belongs to, longest first: at each level, the one that covered most of it. */
export function themesOfWeek(themes: Theme[], start: string): Theme[] {
  const week = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const last = (t: Theme) => (t.closedOn && t.closedOn < t.endsOn ? t.closedOn : t.endsOn);
  return LEVELS.flatMap((level) => {
    const days = themes
      .filter((t) => t.level === level)
      .sort(newest)
      .map((t) => ({ t, n: week.filter((d) => d >= t.startedOn && d <= last(t)).length }))
      .filter((x) => x.n > 0);
    // Stable: the newest wins a tie.
    return days.sort((a, b) => b.n - a.n)[0]?.t ?? [];
  });
}

/** Something happened on it: tapped midweek, a step done, or "yes" or "kind of" at the check-in. */
export const moved = (f: Focus) => f.touched || f.steps.some((s) => s.done.length > 0) || f.outcome === 'yes' || f.outcome === 'some';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** The days a step was done: 'Mon, Thu', or 'Mon ×2'. */
export function daysDone(done: string[]): string {
  return [...new Set(done)].map((d) => [DAYS[dayOfWeek(d)], done.filter((x) => x === d).length] as const).map(([d, n]) => (n > 1 ? `${d} ×${n}` : d)).join(', ');
}

/** What got done, and only that: 'Run ×2, Buy shoes'. Never how many were planned. */
export const stepsDone = (f: Focus) => f.steps.filter((s) => s.done.length).map((s) => (s.done.length > 1 ? `${s.body} ×${s.done.length}` : s.body)).join(', ');

/** How many weeks moved a theme along. It only ever goes up. */
export function weeksTouched(theme: Theme, themes: Theme[], focuses: Focus[]): number {
  const weeks = new Set(focuses.filter((f) => !f.offTheme && moved(f)).map((f) => f.weekStart));
  return [...weeks].filter((w) => themesOfWeek(themes, w).some((t) => t.id === theme.id)).length;
}
