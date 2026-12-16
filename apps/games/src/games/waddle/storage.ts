/**
 * What Waddles keeps on this phone: how far you've got, best times, settings and solves
 * waiting for the leaderboard (localStorage), and the round you're partway through
 * (sessionStorage, so it's gone once the browser closes).
 */
import { EMPTY, LIVES, MARK, PENGUIN, QUESTION, type Square } from '../../../shared/waddle';
import type { Attempts } from '../../../shared/waddle-board';
import { isView, type View } from './view';

const PREFIX = 'games:waddle:v1:';
/** The game was called Floes, and kept its things under this. */
const OLD_PREFIX = 'games:floes:v1:';

export interface Progress {
  /** The highest level you can play: one past the last one you solved. */
  level: number;
  /** Fastest solve in seconds, by round key. */
  best: Record<string, number>;
}

/** Lives: a wrong penguin costs one of three lives. Relaxed: no lives, rule breaks show in red. */
export type Mode = 'lives' | 'relaxed';

export interface SavedGame {
  board: Square[];
  seconds: number;
  done: boolean;
  /** The mode it was started in: a round keeps its mode until it's over. */
  mode: Mode;
  lives: number;
  /** A hint was used: the time won't go on the leaderboard. */
  hinted: boolean;
  /** Solved, and the leaderboard has been told. */
  posted: boolean;
  /** Played with super penguin: a round keeps it until it's over, like its mode. */
  superPenguin: boolean;
  /** How this round's board is turned and colored; `board` is in its turned layout. */
  view: View;
  /** When it was solved, by the phone's clock (ms): which of two solves came first. */
  playedAt?: number;
}

/** Lives mode unless you've picked Relaxed. */
export function loadMode(): Mode {
  return read<Mode>('mode') === 'relaxed' ? 'relaxed' : 'lives';
}

export function saveMode(mode: Mode) {
  write('mode', mode);
}

/** Super penguin: each penguin you place marks × on every square it rules out. Off unless you turn it on. */
export function loadSuperPenguin(): boolean {
  return read<boolean>('super') === true;
}

export function saveSuperPenguin(on: boolean) {
  write('super', on);
}

/** Which runs the time leaderboards show: every run, or only runs without super penguin. */
export type Runs = 'all' | 'without-super';

export function loadRuns(): Runs {
  return read<Runs>('runs') === 'without-super' ? 'without-super' : 'all';
}

export function saveRuns(runs: Runs) {
  write('runs', runs);
}

/** Which attempt the time leaderboards rank: each person's best unless you've picked their first. */
export function loadAttempts(): Attempts {
  return read<Attempts>('attempts') === 'first' ? 'first' : 'best';
}

export function saveAttempts(attempts: Attempts) {
  write('attempts', attempts);
}

/** Vibration (a little buzz as you play, on phones that can): on unless you've turned it off. */
export function loadHaptics(): boolean {
  return read<boolean>('haptics') !== false;
}

export function saveHaptics(on: boolean) {
  write('haptics', on);
}

function read<T>(name: string): T | null {
  moveFromFloes();
  try {
    const raw = localStorage.getItem(PREFIX + name);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(name: string, value: unknown) {
  moveFromFloes();
  try {
    localStorage.setItem(PREFIX + name, JSON.stringify(value));
  } catch {
    // Private browsing or a full disk: the game still plays, it just won't remember.
  }
}

export function loadProgress(): Progress {
  const p = read<Partial<Progress>>('progress');
  return {
    level: Number.isInteger(p?.level) && p!.level! >= 1 ? p!.level! : 1,
    best: p?.best && typeof p.best === 'object' ? p.best : {},
  };
}

/** Records a solve: unlocks the next level and keeps the best time. */
export function recordSolve(key: string, seconds: number, level?: number): Progress {
  const p = loadProgress();
  if (level !== undefined && level >= p.level) p.level = level + 1;
  if (!(p.best[key] <= seconds)) p.best[key] = seconds;
  write('progress', p);
  return p;
}

/**
 * Takes in how far your account has got (from another phone, say): opens every level
 * up to the one after it. Returns the progress as it now stands.
 */
export function mergeSolved(solved: number): Progress {
  const p = loadProgress();
  if (solved + 1 > p.level) {
    p.level = solved + 1;
    write('progress', p);
  }
  return p;
}

/**
 * The round you're partway through lives only as long as the browser does: it's kept in
 * sessionStorage, which the browser clears when the tab or the browser is closed, and
 * it's forgotten after AWAY_MS without a move (phones sometimes bring an old tab back).
 * Either way the level starts fresh, with a new turn and new colors.
 */
export const AWAY_MS = 60 * 60 * 1000;

const ROUND = `${PREFIX}round:`;

export function loadGame(key: string, size: number, now = Date.now()): SavedGame | null {
  moveFromFloes();
  tidyOldGames();
  let g: (Partial<SavedGame> & { savedAt?: number; supersPenguin?: unknown }) | null = null;
  try {
    const raw = sessionStorage.getItem(ROUND + key);
    g = raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
  // Supers Penguin (shown where the penguins go) was taken out, with its times: a round
  // that used it starts over instead of going to the leader bird.
  if (g?.supersPenguin === true) return null;
  if (!g || !Array.isArray(g.board) || g.board.length !== size * size || !g.board.every(isSquare)) return null;
  if (!isView(g.view, size) || !(typeof g.savedAt === 'number' && now - g.savedAt < AWAY_MS && g.savedAt <= now + 60_000)) return null;
  const lives = Number.isInteger(g.lives) && g.lives! >= 0 && g.lives! <= LIVES ? g.lives! : LIVES;
  return {
    board: g.board,
    seconds: Math.max(0, Math.floor(Number(g.seconds) || 0)),
    done: g.done === true,
    mode: g.mode === 'relaxed' ? 'relaxed' : 'lives',
    lives,
    hinted: g.hinted === true,
    // Solved, and sent already or not waiting to be sent (sync.ts may have sent it from
    // another page). An unfinished round hasn't been sent, whatever it says.
    posted: g.done === true && (g.posted === true || !isWaiting(key, cleanFacts(g))),
    superPenguin: g.superPenguin === true,
    view: g.view,
    ...(isTime(g.playedAt) && { playedAt: g.playedAt }),
  };
}

export function saveGame(key: string, game: SavedGame, now = Date.now()) {
  moveFromFloes();
  try {
    sessionStorage.setItem(ROUND + key, JSON.stringify({ ...game, savedAt: now }));
  } catch {
    // Private browsing or a full disk: the round still plays, it just won't come back.
  }
}

const isSquare = (s: unknown) => s === EMPTY || s === MARK || s === PENGUIN || s === QUESTION;

// ── Solves waiting for the leaderboard ─────────────────────────────────────────────────
// Kept in localStorage, so a solve made signed out or offline survives the browser
// closing, until sync.ts gets it to the leaderboard.

/** What the leaderboard needs to know about a solved round. */
export type SolveFacts = Pick<SavedGame, 'seconds' | 'mode' | 'lives' | 'hinted' | 'superPenguin' | 'playedAt'>;

/**
 * Each round waits as a list, in the order the solves were played: every solve is an
 * attempt on the leaderboard (Relaxed and hinted ones too, though they get no time), so
 * playing a round again before an earlier solve has gone keeps both. A round keeps its
 * first `MAX_WAITING`; more than that waiting at once is someone playing offline for a
 * long time, and the first ones are the ones that number the rest.
 */
const UNSENT = 'unsent:';
export const MAX_WAITING = 20;

/** A solved round, waiting to go to the leaderboard. */
export function queueSolve(key: string, facts: SolveFacts) {
  const waiting = readWaiting(key);
  const solve = cleanFacts(facts);
  if (waiting.some((f) => sameSolve(f, solve))) return;
  writeWaiting(key, [...waiting, solve].slice(0, MAX_WAITING));
}

/** Solved rounds the leaderboard hasn't heard about yet: a round may have several. */
export function unsentSolves(): { key: string; facts: SolveFacts }[] {
  tidyOldGames();
  const out: { key: string; facts: SolveFacts }[] = [];
  for (const name of keysStartingWith(PREFIX + UNSENT)) {
    const key = name.slice((PREFIX + UNSENT).length);
    for (const facts of readWaiting(key)) out.push({ key, facts });
  }
  return out;
}

/** The leaderboard has this solve (or refused it for good): don't send it again. */
export function markSent(key: string, facts: SolveFacts) {
  writeWaiting(key, readWaiting(key).filter((f) => !sameSolve(f, facts)));
}

function isWaiting(key: string, facts: SolveFacts): boolean {
  return readWaiting(key).some((f) => sameSolve(f, facts));
}

/** The same solve, as the leaderboard would see it (it counts at least a second). */
function sameSolve(a: SolveFacts, b: SolveFacts): boolean {
  return (
    Math.max(1, a.seconds) === Math.max(1, b.seconds) &&
    a.mode === b.mode &&
    a.lives === b.lives &&
    a.hinted === b.hinted &&
    a.superPenguin === b.superPenguin &&
    a.playedAt === b.playedAt
  );
}

function readWaiting(key: string): SolveFacts[] {
  const raw = read<unknown>(UNSENT + key);
  // One solve on its own is how a round waited before it could hold more.
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  return list
    .filter((f): f is object => !!f && typeof f === 'object')
    // Solves that used Supers Penguin (taken out) never go to the leader bird.
    .filter((f) => (f as { supersPenguin?: unknown }).supersPenguin !== true)
    .map(cleanFacts);
}

function writeWaiting(key: string, solves: SolveFacts[]) {
  if (solves.length) write(UNSENT + key, solves);
  else {
    moveFromFloes();
    try {
      localStorage.removeItem(PREFIX + UNSENT + key);
    } catch {
      // As above.
    }
  }
}

function cleanFacts(f: Partial<SolveFacts>): SolveFacts {
  return {
    seconds: Math.max(0, Math.floor(Number(f.seconds) || 0)),
    mode: f.mode === 'relaxed' ? 'relaxed' : 'lives',
    lives: Number.isInteger(f.lives) ? f.lives! : LIVES,
    hinted: f.hinted === true,
    superPenguin: f.superPenguin === true,
    ...(isTime(f.playedAt) && { playedAt: f.playedAt }),
  };
}

const isTime = (t: unknown): t is number => typeof t === 'number' && Number.isSafeInteger(t) && t > 0;

function keysStartingWith(prefix: string): string[] {
  moveFromFloes();
  return namesIn(localStorage, prefix);
}

function namesIn(store: Storage, prefix: string): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < store.length; i++) {
      const name = store.key(i);
      if (name?.startsWith(prefix)) out.push(name);
    }
  } catch {
    // As above: nothing there.
  }
  return out;
}

let moved = false;

/**
 * Once per page: moves what the game kept as Floes over to its new names, so nobody
 * loses their levels, times, settings, a solve waiting to be sent or the round they're
 * in. It looks again on every page load, so a tab still running the old page can't
 * strand anything: progress is merged, and anything else already moved is kept.
 */
function moveFromFloes() {
  if (moved) return;
  moved = true;
  for (const storage of [() => localStorage, () => sessionStorage]) {
    try {
      const store = storage();
      for (const old of namesIn(store, OLD_PREFIX)) {
        const name = PREFIX + old.slice(OLD_PREFIX.length);
        const value = store.getItem(old);
        if (value !== null) {
          if (name === `${PREFIX}progress`) store.setItem(name, mergedProgress(store.getItem(name), value));
          else if (store.getItem(name) === null) store.setItem(name, value);
        }
        store.removeItem(old);
      }
    } catch {
      // Private browsing or a full disk: nothing to move, or nowhere to put it.
    }
  }
}

/** Two saved progresses as one: the further level, and the faster time for each round. */
function mergedProgress(a: string | null, b: string): string {
  const parse = (raw: string | null): Partial<Progress> => {
    try {
      const p = raw ? JSON.parse(raw) : null;
      return p && typeof p === 'object' ? p : {};
    } catch {
      return {};
    }
  };
  const x = parse(a);
  const y = parse(b);
  const level = Math.max(Number.isInteger(x.level) ? x.level! : 1, Number.isInteger(y.level) ? y.level! : 1);
  const best: Record<string, number> = { ...(y.best && typeof y.best === 'object' ? y.best : {}) };
  for (const [key, seconds] of Object.entries(x.best && typeof x.best === 'object' ? x.best : {})) {
    if (!(best[key]! <= seconds)) best[key] = seconds;
  }
  return JSON.stringify({ level, best });
}

let tidied = false;

/**
 * Rounds used to be kept in localStorage ("game:<key>"). Once per page: a solve there
 * the leaderboard never got goes in the queue, and the rest are forgotten, as rounds
 * now are when the browser closes.
 */
function tidyOldGames() {
  if (tidied) return;
  tidied = true;
  for (const name of keysStartingWith(`${PREFIX}game:`)) {
    const key = name.slice(`${PREFIX}game:`.length);
    const g = read<Partial<SavedGame>>(`game:${key}`);
    if (g?.done === true && g.posted === false) queueSolve(key, cleanFacts(g));
    try {
      localStorage.removeItem(name);
    } catch {
      // As above.
    }
  }
}

/**
 * Forgets everything Waddles keeps on this phone about how you've played: levels opened,
 * best times, solves waiting for the leader birds and rounds in progress (old Floes ones
 * too). Settings (mode, super penguin, the boards' choices, vibration) stay.
 */
export function forgetPlay() {
  const played = ['progress', 'unsent:', 'game:', 'round:'];
  for (const storage of [() => localStorage, () => sessionStorage]) {
    try {
      const store = storage();
      for (const prefix of [PREFIX, OLD_PREFIX]) {
        for (const name of namesIn(store, prefix)) {
          const rest = name.slice(prefix.length);
          if (played.some((p) => (p.endsWith(':') ? rest.startsWith(p) : rest === p))) store.removeItem(name);
        }
      }
    } catch {
      // Private browsing: nothing kept to forget.
    }
  }
}

/** For tests: move and tidy again on the next call. */
export function resetStorageForTests() {
  moved = false;
  tidied = false;
}
