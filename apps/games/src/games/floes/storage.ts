/**
 * What Floes keeps on this phone (localStorage): how far you've got, best times, and
 * the board you're partway through. Nothing goes to a server.
 */
import { EMPTY, LIVES, MARK, PENGUIN, type Square } from '../../../shared/floes';

const PREFIX = 'games:floes:v1:';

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

/** Which runs the time leader birds show: every run, or only runs without super penguin. */
export type Runs = 'all' | 'without-super';

export function loadRuns(): Runs {
  return read<Runs>('runs') === 'without-super' ? 'without-super' : 'all';
}

export function saveRuns(runs: Runs) {
  write('runs', runs);
}

/** Vibration (a little buzz as you play, on phones that can): on unless you've turned it off. */
export function loadHaptics(): boolean {
  return read<boolean>('haptics') !== false;
}

export function saveHaptics(on: boolean) {
  write('haptics', on);
}

function read<T>(name: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + name);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(name: string, value: unknown) {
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

export function loadGame(key: string, size: number): SavedGame | null {
  const g = read<SavedGame>(`game:${key}`);
  const ok =
    g && Array.isArray(g.board) && g.board.length === size * size && g.board.every((s) => s === EMPTY || s === MARK || s === PENGUIN);
  if (!ok) return null;
  const lives = Number.isInteger(g.lives) && g.lives >= 0 && g.lives <= LIVES ? g.lives : LIVES;
  return {
    board: g.board,
    seconds: Math.max(0, Math.floor(Number(g.seconds) || 0)),
    done: g.done === true,
    mode: g.mode === 'relaxed' ? 'relaxed' : 'lives',
    lives,
    hinted: g.hinted === true,
    // Rounds saved before leaderboards existed: count them as told, so old solves don't post.
    posted: g.posted !== false,
    superPenguin: g.superPenguin === true,
  };
}

const isUnsent = (g: Partial<SavedGame> | null) => g?.done === true && g.posted === false;

/** Solved rounds the leader bird hasn't heard about yet: round key and the saved round. */
export function unsentSolves(): { key: string; game: SavedGame }[] {
  const out: { key: string; game: SavedGame }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const name = localStorage.key(i);
      if (!name?.startsWith(`${PREFIX}game:`)) continue;
      const key = name.slice(`${PREFIX}game:`.length);
      const raw = read<SavedGame>(`game:${key}`);
      if (!isUnsent(raw) || !Array.isArray(raw!.board)) continue;
      const game = loadGame(key, Math.round(Math.sqrt(raw!.board.length)));
      if (game) out.push({ key, game });
    }
  } catch {
    // As above: nothing to send.
  }
  return out;
}

/** The leader bird has this round (or refused it for good): don't send it again. */
export function markSent(key: string) {
  const g = read<SavedGame>(`game:${key}`);
  if (g) write(`game:${key}`, { ...g, posted: true });
}

export function saveGame(key: string, game: SavedGame) {
  if (key.startsWith('daily:')) forgetOtherDays(key);
  write(`game:${key}`, game);
}

/** Only today's daily board is worth keeping. */
function forgetOtherDays(key: string) {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const name = localStorage.key(i);
      // A solve the leader bird hasn't heard about yet stays until it's sent.
      if (name?.startsWith(`${PREFIX}game:daily:`) && name !== `${PREFIX}game:${key}` && !isUnsent(read<SavedGame>(name.slice(PREFIX.length)))) localStorage.removeItem(name);
    }
  } catch {
    // As above.
  }
}

/** 83 → "1:23". */
export function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
