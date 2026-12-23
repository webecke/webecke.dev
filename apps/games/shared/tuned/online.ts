/**
 * Tuned In online: what the page and the Worker send each other, and the scoring every
 * screen shows. Each game lives in a venue (worker/tuned/), which the page talks to over
 * a WebSocket and which sends everyone the game as *they* may see it: only the one giving
 * the clue sees where the signal is, and nobody sees anyone's needle until the reveal.
 * Account ids never leave the Worker: players are known by a short `key` the game makes
 * up. No React.
 *
 * The words: the one giving the clue is on the mic, a card is a channel between two ends,
 * the hidden spot is the signal, and everyone else tunes their own needle to it.
 */

/** `write`: three or more, everyone writing all their clues at once. `clue`: two, one on the mic. */
export type Phase = 'lobby' | 'write' | 'clue' | 'guess' | 'reveal' | 'over' | 'cancelled';

/** The dial's notches: 0 (the left end) to DIAL_MAX (the right end). */
export const DIAL_MAX = 100;

/**
 * The bands round the signal, closest first: how far off a needle may be for each score.
 * Exact or one notch off is a bullseye (5); then 3, 2 and 1, each five notches wide on
 * each side; anything further scores nothing.
 */
export const BANDS = [
  { within: 1, points: 5, name: 'Locked on' },
  { within: 6, points: 3, name: 'Clear' },
  { within: 11, points: 2, name: 'Fuzzy' },
  { within: 16, points: 1, name: 'Static' },
] as const;

/** The most one round can score. */
export const TOP_POINTS = 5;

/** A needle's points: by how many notches it's off the signal. */
export function pointsFor(needle: number, signal: number): number {
  const off = Math.abs(needle - signal);
  return BANDS.find((b) => off <= b.within)?.points ?? 0;
}

/** What a band is called, by its points; 0 is no signal. */
export function bandName(points: number): string {
  return BANDS.find((b) => b.points === points)?.name ?? 'No signal';
}

/**
 * The points for the one on the mic: the median of the needles' points, so one person
 * tuning way off on purpose can't sink a good clue. Between two middle scores it rounds
 * up. No needles, no points.
 */
export function medianUp(points: readonly number[]): number {
  if (points.length === 0) return 0;
  const s = [...points].sort((a, b) => a - b);
  const mid = s.length / 2;
  return s.length % 2 ? s[Math.floor(mid)]! : Math.ceil((s[mid - 1]! + s[mid]!) / 2);
}

/** How a game of two did together, as a share of the most they could have scored. */
export function rating(score: number, rounds: number): string {
  if (rounds === 0) return 'Off the air';
  const share = score / (rounds * TOP_POINTS);
  if (share >= 0.8) return 'Perfectly tuned in';
  if (share >= 0.6) return 'Crystal clear';
  if (share >= 0.4) return 'Coming in clear';
  if (share >= 0.2) return 'Through the static';
  return 'Lost in space';
}

export const MIN_PLAYERS = 2;
/** From this many, everyone writes their clues at once; with fewer, the mic goes back and forth. */
export const WRITE_TOGETHER = 3;
export const MAX_PLAYERS = 16;
export const CLUE_MAX = 40;
/** How many times a prompt may be swapped (a new channel and a new signal) before its clue is given. */
export const SWITCHES = 2;

export type Timer = 'off' | 'relaxed' | 'quick';
export const TIMERS: readonly Timer[] = ['off', 'relaxed', 'quick'];
export const CLUES_EACH = [1, 2, 3] as const;
export type CluesEach = (typeof CLUES_EACH)[number];

export interface Settings {
  /** How many clues each person gives: the game is that many times round the room. */
  cluesEach: CluesEach;
  timer: Timer;
}

export const DEFAULT_SETTINGS: Settings = { cluesEach: 2, timer: 'relaxed' };

/** How long each clue and the tuning last with a timer, in milliseconds. Writing together gets `clue` for each clue a person writes. */
export const TIMER_MS: Record<Exclude<Timer, 'off'>, { clue: number; guess: number }> = {
  relaxed: { clue: 120_000, guess: 90_000 },
  quick: { clue: 60_000, guess: 40_000 },
};

export function parseSettings(raw: unknown): Settings | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!CLUES_EACH.includes(o.cluesEach as CluesEach) || !TIMERS.includes(o.timer as Timer)) return null;
  return { cluesEach: o.cluesEach as CluesEach, timer: o.timer as Timer };
}

export interface PlayerView {
  key: string;
  /** First name only: the app is public. */
  name: string;
  picture: string | null;
  /** Has the game open right now. */
  online: boolean;
  host: boolean;
  score: number;
  /** Clues given this game. */
  given: number;
  /** While everyone writes: how many of their clues are locked in, and out of how many. Zero otherwise. */
  written: number;
  toWrite: number;
  /** Tuning this round (not on the mic, and here when the clue went out). */
  tuning: boolean;
  /** Has locked their needle in this round. */
  locked: boolean;
}

/** One needle at a reveal. `name` stays even if they've left since. */
export interface NeedleResult {
  key: string;
  name: string;
  at: number;
  points: number;
}

/** A round once it's revealed. */
export interface RoundResult {
  n: number;
  /** Who was on the mic, and their name (they may have left since). */
  giver: string;
  giverName: string;
  left: string;
  right: string;
  clue: string | null;
  signal: number;
  needles: NeedleResult[];
  giverPoints: number;
}

export interface RoundView {
  n: number;
  giver: string;
  giverName: string;
  left: string;
  right: string;
  clue: string | null;
  /** Where the signal is: for the one on the mic, and for everyone at the reveal. */
  signal: number | null;
  /** Everyone's needles and points: only at the reveal. */
  needles: NeedleResult[] | null;
  giverPoints: number | null;
  /** Channel switches left: only for the one on the mic. */
  switchesLeft: number | null;
}

/** One of your own prompts while everyone writes. Nobody else ever gets it. */
export interface PromptView {
  left: string;
  right: string;
  signal: number;
  /** Your clue, once locked in. */
  text: string | null;
  switchesLeft: number;
}

export interface YouView {
  key: string;
  onMic: boolean;
  tuning: boolean;
  /** Your locked needle this round, or null. */
  needle: number | null;
  /** Your prompts, while everyone writes. */
  prompts: PromptView[] | null;
}

export interface GameView {
  code: string;
  phase: Phase;
  /** Games played with this code, counting this one. */
  game: number;
  /** The person looking is the host. */
  host: boolean;
  hostName: string;
  settings: Settings;
  players: PlayerView[];
  you: YouView | null;
  round: RoundView | null;
  /** Rounds this game: those done, this one, and those still to come. */
  rounds: number;
  /** Another round comes after this one. */
  more: boolean;
  /** Who goes on the mic next (at a reveal), or null: the game is about to end, or whose clue is next is a surprise. */
  next: string | null;
  /** The person looking may start the next round (the host, and whoever's next on the mic or whose clue this was). */
  canNext: boolean;
  /** Milliseconds left on this phase's clock, as of when this was sent, or null for no clock. */
  timeLeft: number | null;
  /** How many still have to lock their needle in (or, while everyone writes, all their clues). */
  waiting: number;
  /** Every round, once the game is over. */
  history: RoundResult[] | null;
  /** People connected who aren't playing. */
  watching: number;
}

/** What the page sends the game. Players are named by their `key`. */
export type ClientMessage =
  | { t: 'join' }
  | { t: 'leave' }
  | { t: 'kick'; key: string }
  | { t: 'settings'; settings: Settings }
  | { t: 'start' }
  /** `i`: which of your prompts, while everyone writes. */
  | { t: 'clue'; text: string; i?: number }
  | { t: 'switch'; i?: number }
  /** The host stops the writing and plays the clues that are in. */
  | { t: 'play' }
  | { t: 'tune'; at: number }
  | { t: 'unlock' }
  | { t: 'reveal' }
  | { t: 'pass' }
  | { t: 'next' }
  | { t: 'again' }
  | { t: 'cancel' };

export type ServerMessage = { t: 'state'; game: GameView } | { t: 'error'; message: string } | { t: 'gone' };

const KEY = /^[a-z0-9]{1,12}$/;
const isKey = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);

const isPrompt = (v: unknown): v is number | undefined => v === undefined || (Number.isInteger(v) && (v as number) >= 0 && (v as number) < Math.max(...CLUES_EACH));

/** A clue as typed, tidied: spaces collapsed and trimmed. */
export const tidyClue = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The page's message, or null if it isn't one. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > 1000) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case 'join':
    case 'leave':
    case 'start':
    case 'play':
    case 'unlock':
    case 'reveal':
    case 'pass':
    case 'next':
    case 'again':
    case 'cancel':
      return { t: o.t };
    case 'kick':
      return isKey(o.key) ? { t: 'kick', key: o.key } : null;
    case 'tune':
      return Number.isInteger(o.at) && (o.at as number) >= 0 && (o.at as number) <= DIAL_MAX ? { t: 'tune', at: o.at as number } : null;
    case 'switch':
      return isPrompt(o.i) ? { t: 'switch', ...(o.i === undefined ? {} : { i: o.i }) } : null;
    case 'clue': {
      if (typeof o.text !== 'string' || !isPrompt(o.i)) return null;
      const text = tidyClue(o.text);
      return text && text.length <= CLUE_MAX ? { t: 'clue', text, ...(o.i === undefined ? {} : { i: o.i }) } : null;
    }
    case 'settings': {
      const settings = parseSettings(o.settings);
      return settings ? { t: 'settings', settings } : null;
    }
    default:
      return null;
  }
}

export { CODE_ALPHABET, CODE_LENGTH, isCode, normalizeCode } from '../venue';

/** A code's game may start over as a new one after this long without a change. */
export const CODE_REUSE_MS = 2 * 24 * 60 * 60 * 1000;
/** How many unfinished games one person may host at once. */
export const MAX_HOSTED = 5;

/** A game, as GET /api/tuned/games/<code> tells the join box. */
export interface GameSummary {
  code: string;
  phase: Phase;
  players: number;
}
