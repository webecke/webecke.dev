/**
 * What Pulse keeps on this phone (localStorage): your settings (note speed, timing
 * offset, hit sounds, volume), the song and level you picked last, and your best play of
 * each chart. Nothing goes to the server.
 */
import { DIFFICULTIES, type Difficulty } from '../../../shared/pulse/chart';
import { GRADES, type Grade, type Result } from '../../../shared/pulse/play';
import { SONGS } from '../../../shared/pulse/songs';

const SETTINGS = 'games:pulse:v1:settings';
const BESTS = 'games:pulse:v1:bests';
const PICK = 'games:pulse:v1:pick';

function read(key: string): unknown {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full phone: it plays, it just isn't kept.
  }
}

export interface Settings {
  /** 1 (slow) to 10 (fast): how quickly notes fly out to the ring. */
  speed: number;
  /** Milliseconds: positive if your taps land after the beat (most phones need some). */
  offset: number;
  hitSounds: boolean;
  /** The music's volume, 0 to 1. */
  volume: number;
}

export const DEFAULT_SETTINGS: Settings = { speed: 5, offset: 0, hitSounds: true, volume: 0.9 };
export const SPEEDS = { min: 1, max: 10 };
export const OFFSETS = { min: -250, max: 250 };

const clamp = (n: unknown, lo: number, hi: number, d: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d);

export function loadSettings(): Settings {
  const v = (read(SETTINGS) ?? {}) as Partial<Settings>;
  return {
    speed: Math.round(clamp(v.speed, SPEEDS.min, SPEEDS.max, DEFAULT_SETTINGS.speed)),
    offset: Math.round(clamp(v.offset, OFFSETS.min, OFFSETS.max, DEFAULT_SETTINGS.offset)),
    hitSounds: typeof v.hitSounds === 'boolean' ? v.hitSounds : DEFAULT_SETTINGS.hitSounds,
    volume: clamp(v.volume, 0, 1, DEFAULT_SETTINGS.volume),
  };
}
export const saveSettings = (s: Settings) => write(SETTINGS, s);

/** Seconds a note takes from the middle to the ring at a speed. */
export const approachFor = (speed: number) => 2 - speed * 0.15;

export interface Best {
  score: number;
  accuracy: number;
  grade: Grade;
  fullCombo: boolean;
  allPerfect: boolean;
  /** When, as an ISO date. */
  at: string;
}

type Bests = Record<string, Best>;
const keyOf = (song: string, d: Difficulty) => `${song}:${d}`;

function loadBests(): Bests {
  const v = read(BESTS);
  if (!v || typeof v !== 'object') return {};
  const out: Bests = {};
  for (const [k, b] of Object.entries(v as Record<string, Partial<Best>>)) {
    if (typeof b?.score === 'number' && (GRADES as readonly string[]).includes(b.grade as string)) out[k] = b as Best;
  }
  return out;
}

export function bestOf(song: string, d: Difficulty): Best | null {
  return loadBests()[keyOf(song, d)] ?? null;
}

/** Keeps a play if it's the best yet; says whether it was. A full combo is kept once got, even on a lower score. */
export function recordPlay(song: string, d: Difficulty, r: Result): boolean {
  const all = loadBests();
  const k = keyOf(song, d);
  const old = all[k];
  const better = !old || r.score > old.score;
  all[k] = better
    ? { score: r.score, accuracy: r.accuracy, grade: r.grade, fullCombo: r.fullCombo || !!old?.fullCombo, allPerfect: r.allPerfect || !!old?.allPerfect, at: new Date().toISOString() }
    : { ...old, fullCombo: old.fullCombo || r.fullCombo, allPerfect: old.allPerfect || r.allPerfect };
  write(BESTS, all);
  return better;
}

export interface Pick {
  song: string;
  difficulty: Difficulty;
}

export function loadPick(): Pick {
  const v = read(PICK) as Partial<Pick> | null;
  const song = SONGS.some((s) => s.id === v?.song) ? v!.song! : SONGS[0]!.id;
  const difficulty = (DIFFICULTIES as readonly string[]).includes(v?.difficulty as string) ? v!.difficulty! : 'easy';
  return { song, difficulty };
}
export const savePick = (p: Pick) => write(PICK, p);
