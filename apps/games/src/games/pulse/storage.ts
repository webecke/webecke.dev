/**
 * What Pulse keeps on this phone (localStorage): your settings (note speed, timing
 * offset, hit sounds, volume), the song and level you picked last, and your best play of
 * each chart. The bests are an account save (src/saves.ts, shared/pulse/save.ts): on the
 * phone for each person, and in their account once they're signed in. Settings and the
 * pick are the phone's.
 */
import { DIFFICULTIES, type Difficulty } from '../../../shared/pulse/chart';
import type { Result } from '../../../shared/pulse/play';
import { PULSE_BESTS, chartKey, type Best } from '../../../shared/pulse/save';
import { SONGS } from '../../../shared/pulse/songs';
import { localSave } from '../../saves';

export type { Best } from '../../../shared/pulse/save';

const SETTINGS = 'games:pulse:v1:settings';
const bests = localSave('pulse-bests', PULSE_BESTS);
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

export function bestOf(song: string, d: Difficulty): Best | null {
  return bests.load()[chartKey(song, d)] ?? null;
}

/** Keeps a play if it's the best yet; says whether it was. A full combo is kept once got, even on a lower score. */
export function recordPlay(song: string, d: Difficulty, r: Result): boolean {
  const all = bests.load();
  const k = chartKey(song, d);
  const old = all[k];
  const better = !old || r.score > old.score;
  all[k] = better
    ? { score: r.score, accuracy: r.accuracy, grade: r.grade, fullCombo: r.fullCombo || !!old?.fullCombo, allPerfect: r.allPerfect || !!old?.allPerfect, at: new Date().toISOString() }
    : { ...old, fullCombo: old.fullCombo || r.fullCombo, allPerfect: old.allPerfect || r.allPerfect };
  bests.store(all);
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
