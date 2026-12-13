/**
 * Progress and Watch Plan math, carried over from the first Couch Log. Pure functions,
 * so they're tested (tests/progress.test.ts) and shared by the page.
 *
 * Watch Plan rules (agreed with Dallin):
 * - Weeks run Sunday to Saturday, whatever the start date.
 * - A plan covers every episode from `from` through the end of the show. Episodes
 *   already watched count toward the week they're scheduled in.
 * - Behind = unwatched episodes in weeks or months that have already ended. Being
 *   partway through the current week never counts as behind.
 * - Pace mode spreads `n` episodes across each period. Finish-by mode spreads the
 *   remaining episodes evenly through the end date.
 */
import type { Plan, Season, Watched } from './types';

export interface Ep {
  /** 0-based season index */
  si: number;
  /** 1-based episode number */
  e: number;
}

type HasSeasons = { seasons: Season[] };

export function watchedSet(watched: Watched, si: number): Set<number> {
  return new Set(watched['s' + (si + 1)] ?? []);
}
export function isWatched(watched: Watched, ep: Ep): boolean {
  return (watched['s' + (ep.si + 1)] ?? []).includes(ep.e);
}

export interface Stats {
  watched: number;
  total: number;
  /** Seasons fully watched */
  done: number;
  per: { w: number; n: number }[];
  next: Ep | null;
  pct: number;
}

export function stats(show: HasSeasons, watched: Watched): Stats {
  let w = 0;
  let total = 0;
  let done = 0;
  let next: Ep | null = null;
  const per = show.seasons.map((s, si) => {
    const n = s.episodes.length;
    const set = watchedSet(watched, si);
    let c = 0;
    for (let e = 1; e <= n; e++) {
      if (set.has(e)) c++;
      else if (!next) next = { si, e };
    }
    w += c;
    total += n;
    if (n && c === n) done++;
    return { w: c, n };
  });
  return { watched: w, total, done, per, next, pct: total ? Math.round((w / total) * 100) : 0 };
}

export function epTitle(show: HasSeasons, ep: Ep): string {
  return (show.seasons[ep.si]?.episodes[ep.e - 1] ?? '').trim();
}
export function seasonLabel(show: HasSeasons, si: number): string {
  return show.seasons[si]?.label || 'Season ' + (si + 1);
}
/** "S2 · E5", or "A Year in the Life · Part 2" for a special. */
export function code(show: HasSeasons, ep: Ep): string {
  const l = show.seasons[ep.si]?.label;
  return l ? `${l} · Part ${ep.e}` : `S${ep.si + 1} · E${ep.e}`;
}
/** "S2 E5" */
export function shortCode(show: HasSeasons, ep: Ep): string {
  const l = show.seasons[ep.si]?.label;
  return l ? `${l} ${ep.e}` : `S${ep.si + 1} E${ep.e}`;
}
export function flat(show: HasSeasons): Ep[] {
  const out: Ep[] = [];
  show.seasons.forEach((s, si) => s.episodes.forEach((_, i) => out.push({ si, e: i + 1 })));
  return out;
}
export function globalIndex(show: HasSeasons, ep: Ep): number {
  let k = 0;
  for (let i = 0; i < ep.si; i++) k += show.seasons[i]!.episodes.length;
  return k + ep.e - 1;
}
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------- dates (all UTC midnights) ---------- */
export const DAY = 86400000;
export const pd = (s: string): number => {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
};
/** Today in the viewer's own time zone, as YYYY-MM-DD. */
export function todayStr(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
export const isoOf = (t: number) => new Date(t).toISOString().slice(0, 10);
const monthStart = (t: number) => {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
};
const addMonths = (t: number, m: number) => {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, 1);
};
/** The Sunday on or before t: weeks run Sunday to Saturday. */
export const sunday = (t: number) => t - new Date(t).getUTCDay() * DAY;

export function fmt(t: number, withYear = false, thisYear = new Date().getFullYear()): string {
  const o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', timeZone: 'UTC' };
  if (withYear || new Date(t).getUTCFullYear() !== thisYear) o.year = 'numeric';
  return new Date(t).toLocaleDateString(undefined, o);
}
export function fmtRange(a: number, b: number): string {
  const da = new Date(a);
  const db = new Date(b);
  if (a === b) return fmt(a);
  if (da.getUTCMonth() === db.getUTCMonth() && da.getUTCFullYear() === db.getUTCFullYear()) return `${fmt(a)} – ${db.getUTCDate()}`;
  return `${fmt(a)} – ${fmt(b)}`;
}

/** The day each of T episodes is scheduled for. */
export function planDates(plan: Plan, T: number): number[] {
  const s = pd(plan.start);
  const out: number[] = [];
  if (plan.mode === 'end' && plan.end) {
    const D = Math.max(1, Math.round((pd(plan.end) - s) / DAY) + 1);
    for (let k = 0; k < T; k++) out.push(s + Math.floor((k * D) / T) * DAY);
    return out;
  }
  const n = Math.max(1, plan.n | 0);
  const m0 = monthStart(s);
  const w0 = sunday(s);
  for (let k = 0; k < T; k++) {
    const b = Math.floor(k / n);
    const off = k % n;
    if (plan.per === 'day') out.push(s + b * DAY);
    else if (plan.per === 'week') out.push(Math.max(s, w0 + b * 7 * DAY + Math.floor((off * 7) / n) * DAY));
    else {
      const ps = b === 0 ? s : addMonths(m0, b);
      const pe = addMonths(m0, b + 1);
      const len = Math.max(1, Math.round((pe - ps) / DAY));
      out.push(ps + Math.floor((off * len) / n) * DAY);
    }
  }
  return out;
}

export function paceText(plan: Plan, T: number): string {
  if (plan.mode !== 'end' || !plan.end) return `${plural(plan.n, 'episode')} a ${plan.per}`;
  const days = Math.max(1, Math.round((pd(plan.end) - pd(plan.start)) / DAY) + 1);
  const perDay = T / days;
  if (perDay >= 1) return `about ${Math.round(perDay * 10) / 10} episodes a day`;
  if (perDay * 7 >= 1) return `about ${Math.round(perDay * 70) / 10} episodes a week`;
  return `about ${Math.round(perDay * 300) / 10} episodes a month`;
}

export interface Bucket {
  key: string;
  /** First and last day */
  a: number;
  b: number;
  label: string;
  eps: Ep[];
  /** How many of eps are watched */
  w: number;
}

export interface PlanInfo {
  T: number;
  eps: Ep[];
  buckets: Bucket[];
  /** Index of the current (or next) bucket */
  ci: number;
  /** Is today inside bucket ci? */
  inNow: boolean;
  behind: Ep[];
  ahead: number;
  watched: number;
  today: number;
  start: number;
  finish: number;
  view: 'week' | 'month';
  pace: string;
}

export function planInfo(show: HasSeasons, watched: Watched, plan: Plan, today = pd(todayStr())): PlanInfo | null {
  const all = flat(show);
  const from = Math.min(plan.from || 0, all.length);
  const eps = all.slice(from);
  const T = eps.length;
  if (!T) return null;
  const s = pd(plan.start);
  const dates = planDates(plan, T);
  const view = plan.view || 'week';
  const buckets: Bucket[] = [];
  let cur: Bucket | null = null;
  eps.forEach((ep, k) => {
    const t = dates[k]!;
    let key: string, a: number, b: number, label: string;
    if (view === 'week') {
      const w0 = sunday(s);
      const i = Math.floor((t - w0) / (7 * DAY));
      key = 'w' + i;
      a = w0 + i * 7 * DAY;
      b = a + 6 * DAY;
      label = 'Week ' + (i + 1);
    } else {
      const ms = monthStart(t);
      key = 'm' + ms;
      a = Math.max(ms, s);
      b = addMonths(ms, 1) - DAY;
      label = new Date(ms).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
    }
    if (!cur || cur.key !== key) {
      cur = { key, a, b, label, eps: [], w: 0 };
      buckets.push(cur);
    }
    cur.eps.push(ep);
  });
  const behind: Ep[] = [];
  let ahead = 0;
  let w = 0;
  for (const bk of buckets) {
    for (const ep of bk.eps) {
      const isW = isWatched(watched, ep);
      if (isW) {
        bk.w++;
        w++;
      }
      if (bk.b < today && !isW) behind.push(ep);
      if (bk.a > today && isW) ahead++;
    }
  }
  let ci = buckets.findIndex((bk) => today >= bk.a && today <= bk.b);
  const inNow = ci >= 0;
  if (ci < 0) {
    ci = buckets.findIndex((bk) => bk.a > today);
    if (ci < 0) ci = buckets.length - 1;
  }
  return { T, eps, buckets, ci, inNow, behind, ahead, watched: w, today, start: s, finish: dates[T - 1]!, view, pace: paceText(plan, T) };
}
