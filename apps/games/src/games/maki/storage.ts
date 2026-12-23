/**
 * What Maki Loop keeps: how far you've got and your best times (`games:maki:v4:progress`),
 * an account save (src/saves.ts, shared/maki-save.ts): on the phone for each person, and
 * in their account once they're signed in. The speed stays on this phone, and the round
 * you're partway through in sessionStorage, so it's gone once the browser closes. A round
 * is kept as its taps: replaying them rebuilds it exactly. A cleared round's taps wait in
 * the outbox (src/waiting.ts) until they go to the time leaderboards.
 */
import type { Tap } from '../../../shared/maki';
import { MAX_LEVEL_REACHED, isTaps as isClearTaps, type MakiClear, type MakiClearResult, type MakiProgress } from '../../../shared/maki-board';
import { MAKI_SAVE, type MakiSave } from '../../../shared/maki-save';
import { api } from '../../api';
import { localSave } from '../../saves';
import { waiting } from '../../waiting';

// v2 to v4: the levels changed while only the owner was playing, so progress started over.
const PREFIX = 'games:maki:v4:';

/** How many levels the list shows at least, locked ones included. Levels carry on past it. */
export const LEVELS_SHOWN = 24;
/** How many locked levels ahead the list always shows, so there's always more to see coming. */
export const LEVELS_AHEAD = 8;

/**
 * The last level number the list shows: at least LEVELS_SHOWN, and always some locked
 * levels past the one you're on. The list ends with an "and more" tile, as levels never run out.
 */
export function levelsListed(level: number): number {
  return Math.max(LEVELS_SHOWN, level + LEVELS_AHEAD);
}

export type Progress = MakiSave;

const progress = localSave('maki', MAKI_SAVE);

export interface SavedRound {
  taps: Tap[];
  /** How far it got, in ticks. */
  tick: number;
  /** When it was last played, by the phone's clock (ms). */
  at: number;
}

/** A round untouched this long starts over. */
export const AWAY_MS = 60 * 60 * 1000;

function read<T>(key: string, store: Storage | undefined = globalThis.localStorage): T | null {
  try {
    const v = store?.getItem(PREFIX + key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown, store: Storage | undefined = globalThis.localStorage) {
  try {
    store?.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Private mode or full: it's only progress.
  }
}

export const loadProgress = (): Progress => progress.load();

/** A round cleared: keep its time if it's the best, and open the next level. */
export function recordClear(key: string, ms: number, level?: number): Progress {
  const p = loadProgress();
  if (p.best[key] === undefined || ms < p.best[key]!) p.best[key] = ms;
  if (level !== undefined && level >= p.level) p.level = Math.min(level + 1, MAX_LEVEL_REACHED);
  return progress.store(p);
}

function isTaps(v: unknown): v is Tap[] {
  return Array.isArray(v) && v.every((t) => Array.isArray(t) && t.length === 2 && t.every((n) => Number.isInteger(n) && n >= 0));
}

export function loadRound(key: string, now = Date.now()): SavedRound | null {
  const r = read<SavedRound>(`round:${key}`, globalThis.sessionStorage);
  if (!r || !isTaps(r.taps) || !Number.isInteger(r.tick) || typeof r.at !== 'number') return null;
  if (now - r.at > AWAY_MS) return null;
  return r;
}

export function saveRound(key: string, round: SavedRound) {
  write(`round:${key}`, round, globalThis.sessionStorage);
}

export function clearRound(key: string) {
  try {
    globalThis.sessionStorage?.removeItem(`${PREFIX}round:${key}`);
  } catch {
    // Nothing to clear.
  }
}

/** How fast the belt runs: 1 is the normal medium pace, 2 is twice as fast. */
export type Speed = 1 | 2;

export function loadSpeed(): Speed {
  return read<unknown>('speed') === 2 ? 2 : 1;
}

export function saveSpeed(speed: Speed) {
  write('speed', speed);
}

/** A time as m:ss.t */
export function stopwatch(ms: number): string {
  const tenths = Math.floor(ms / 100);
  const s = Math.floor(tenths / 10);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}.${tenths % 10}`;
}

/** Raises the farthest level reached (never lowers it); returns the new one. */
export function raiseLevel(level: number): Progress {
  const p = loadProgress();
  if (!Number.isInteger(level) || level <= p.level) return p;
  return progress.store({ ...p, level: Math.min(level, MAX_LEVEL_REACHED) });
}

/**
 * Shares this phone's farthest level reached with the account, and takes the account's if
 * it's further. Fails (signed out, offline) and the phone keeps its own until next time.
 */
export async function shareLevel(): Promise<number> {
  const got = await api<MakiProgress>('/api/maki/progress', { method: 'POST', body: JSON.stringify({ reached: loadProgress().level }) });
  return raiseLevel(got.reached).level;
}

/** A clear waiting to go: what's sent, and its time (`ms`, which the server works out for itself), to keep the fastest. */
type WaitingClear = MakiClear & { ms: number };

const clears = waiting<WaitingClear>('maki-clears', {
  isBody: (v): v is WaitingClear => {
    const c = v as Partial<WaitingClear> | null;
    return !!c && typeof c.round === 'string' && typeof c.ms === 'number' && isClearTaps(c.taps);
  },
  max: 200,
});

/**
 * A round cleared: its taps wait on the phone for the time leaderboards, stamped with
 * whoever is signed in (a guest's go to whoever signs in next: a time only ever helps).
 * One per round, the fastest.
 */
export function queueClear(round: string, taps: Tap[], ms: number) {
  clears.add(round, { round, taps: [...taps], ms }, (waiting, next) => (next.ms < waiting.ms ? next : waiting));
}

/** Sends every clear waiting for whoever is signed in. Returns how many went. */
export function sendClears(): Promise<number> {
  return clears.send(({ round, taps }) => api<MakiClearResult>('/api/maki/clears', { method: 'POST', body: JSON.stringify({ round, taps }) }));
}
