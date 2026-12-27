/**
 * Off Brief (docs/offbrief.md): its numbers, settings, the messages pages send, and what
 * each page sees. The rules are game.ts; the activity for a Webecke Party room is
 * activity.ts. No React.
 */
import { parseSketch, type Sketch } from '../sketch';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
/** A made-up brief's length, in characters. */
export const PITCH_MAX = 45;
/** Every vote has at least this many briefs to pick from: the intern fills in. */
export const MIN_OPTIONS = 4;
export const MAX_OPTIONS = Math.max(MIN_OPTIONS, MAX_PLAYERS);
/** After the last player votes, the audience gets this much longer. */
export const AUDIENCE_GRACE_MS = 3000;
/** When drawing time is up, phones send what's on the pad; the room waits this long for them. */
export const HANDOFF_MS = 4000;
/** How long an ad's result and the quarter's report stay up. */
export const REVEAL_MS = 14_000;
export const REPORT_MS = 12_000;
/** How long an ad takes to draw itself on the TV. */
export const PLAY_MS = 6000;

export const PACES = ['relaxed', 'normal', 'quick'] as const;
export type Pace = (typeof PACES)[number];
/** Each pace's timers, in ms: drawing, making up a brief, and voting. */
export const PACE_MS: Record<Pace, { draw: number; pitch: number; vote: number }> = {
  relaxed: { draw: 150_000, pitch: 60_000, vote: 35_000 },
  normal: { draw: 100_000, pitch: 45_000, vote: 25_000 },
  quick: { draw: 70_000, pitch: 30_000, vote: 18_000 },
};

/** Dollars, in the quarters before the last; the last of two pays double. */
export const PAY = { found: 1000, clear: 500, fooled: 500 } as const;

export interface Settings {
  pace: Pace;
  /** How many ads each player draws. */
  quarters: 1 | 2;
}
export const DEFAULT_SETTINGS: Settings = { pace: 'normal', quarters: 2 };

export function parseSettings(raw: unknown): Settings | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!PACES.includes(o.pace as Pace)) return null;
  if (o.quarters !== 1 && o.quarters !== 2) return null;
  return { pace: o.pace as Pace, quarters: o.quarters };
}

/** Quarters are named so the last is always Q4. */
export const quarterName = (quarter: number, quarters: number) => `Q${4 - quarters + quarter}`;
export const payRate = (quarter: number, quarters: number) => (quarters > 1 && quarter === quarters ? 2 : 1);

/**
 * Tidies a made-up brief to look like the real ones: single spaces, a capital first, no
 * full stop, at most PITCH_MAX characters. Empty if nothing's left.
 */
export function tidyPitch(raw: string): string {
  const text = [...raw.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim()]
    .slice(0, PITCH_MAX)
    .join('')
    .replace(/[\s.,;:]+$/, '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A brief boiled down, to tell when two are the same: its words, without a, an, the, small marks or plurals. */
export const gist = (text: string) =>
  text
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !['a', 'an', 'the'].includes(w))
    .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w))
    .join(' ');

/** A page's message. Votes and strikes name a brief by its place on screen, never by who wrote it. */
export type ClientMessage =
  | { t: 'draw'; sketch: Sketch }
  /** Trade your client for another, once a quarter. */
  | { t: 'swap' }
  | { t: 'pitch'; text: string }
  | { t: 'vote'; i: number }
  | { t: 'strike'; i: number; on: boolean }
  /** The host takes the ad on screen off the air. */
  | { t: 'pull' }
  | { t: 'next' };

const isPlace = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < MAX_OPTIONS;

export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  switch (o.t) {
    case 'draw': {
      const sketch = parseSketch(o.sketch);
      return sketch && { t: 'draw', sketch };
    }
    case 'pitch':
      return typeof o.text === 'string' && o.text.length <= 400 ? { t: 'pitch', text: o.text } : null;
    case 'vote':
      return isPlace(o.i) ? { t: 'vote', i: o.i } : null;
    case 'strike':
      return isPlace(o.i) && typeof o.on === 'boolean' ? { t: 'strike', i: o.i, on: o.on } : null;
    case 'swap':
    case 'pull':
    case 'next':
      return { t: o.t };
  }
  return null;
}

// ---------- What pages see ----------

export type Phase = 'draw' | 'pitch' | 'vote' | 'reveal' | 'report' | 'over';

export interface Face {
  key: string;
  name: string;
  picture: string | null;
}

export interface PlayerView extends Face {
  score: number;
  /** Left the game. */
  gone: boolean;
  /** They've done what this phase waits for: drawn, or made up a brief. */
  done: boolean;
}

export interface OptionView {
  i: number;
  text: string;
  struck: boolean;
  /** You wrote it. */
  mine: boolean;
  /** Once the vote is in: */
  real?: boolean;
  /** Who made it up; null for the real one and the intern's. */
  by?: Face | null;
  voters?: string[];
}

export interface AdView {
  /** Which of the quarter's ads, from 1, and how many there are. */
  n: number;
  of: number;
  artist: Face;
  sketch: Sketch;
  /** It's yours: you can't write or vote for it. */
  yours: boolean;
  /** What you made up for it, or null. */
  yourPitch: string | null;
  /** The briefs to pick from, once writing is over. */
  options: OptionView[] | null;
  voted: number;
  canVote: boolean;
  yourVote: number | null;
  /** Once the vote is in: what everyone made on it. */
  earned: Record<string, number> | null;
}

/** An ad on the wall at the end. */
export interface WallAd {
  quarter: number;
  artist: Face;
  brief: string;
  sketch: Sketch;
  found: number;
}

export interface Award {
  id: 'clear' | 'spin';
  who: Face;
  n: number;
}

export interface GameView {
  phase: Phase;
  quarter: number;
  quarters: number;
  settings: Settings;
  players: PlayerView[];
  playing: boolean;
  /** A seat in the room that isn't playing: votes with the audience. */
  audience: boolean;
  host: boolean;
  /** While drawing, only for a player: their own brief, and their drawing as the room last had it. */
  mine: { brief: string; sketch: Sketch; sent: boolean; canSwap: boolean } | null;
  ad: AdView | null;
  /** Players whose ad this quarter was never drawn. */
  missed: string[];
  wall: WallAd[] | null;
  awards: Award[];
  /** Ms left on the clock, or null. */
  timeLeft: number | null;
  /** The game ended with too few players left. */
  ended: boolean;
}
