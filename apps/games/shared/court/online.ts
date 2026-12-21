/**
 * Kangaroo Court online: what the page and the Worker send each other. Each game lives in
 * a venue (worker/court/), one per join code, and every page talks to it over a WebSocket.
 * The game sends everyone the game as *they* may see it (`view` in game.ts): your own
 * answers while you write, nobody else's; each case's two answers without their authors
 * while the jury votes; who wrote what once a case is decided. Account ids never leave
 * the Worker: players are known by a short `key` the game makes up. No React.
 */
import { CODE_ALPHABET, CODE_LENGTH, isCode, normalizeCode } from '../venue';

export { CODE_ALPHABET, CODE_LENGTH, isCode, normalizeCode };

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
/** The longest answer, in characters. */
export const ANSWER_MAX = 60;
/** The longest prompt the host may write, in characters. */
export const PROMPT_MAX = 120;
/** How many prompts of their own the host may add. */
export const HOUSE_MAX = 40;
/** The longest name someone not signed in may give. */
export const NAME_MAX = 16;
/** Votes each juror hands out in closing arguments. */
export const CLOSING_VOTES = 3;

/** A code's game may start over as a new one after this long without a change. */
export const CODE_REUSE_MS = 2 * 24 * 60 * 60 * 1000;
/** How many unfinished games one person may host at once. */
export const MAX_HOSTED = 5;

/**
 * The rounds: opening statements and cross-examination are cases (two people answer each
 * prompt, the jury picks one), the second for double points; closing arguments is one
 * prompt for everyone, and each juror hands out three votes.
 */
export const ROUNDS = [
  { n: 1, name: 'Opening Statements', short: 'Round 1' },
  { n: 2, name: 'Cross-Examination', short: 'Round 2 · double points' },
  { n: 3, name: 'Closing Arguments', short: 'Final round' },
] as const;
export type Round = 1 | 2 | 3;

/** How long each part takes, by the host's pace. */
export const PACES = ['relaxed', 'normal', 'quick'] as const;
export type Pace = (typeof PACES)[number];
export const PACE_NAMES: Record<Pace, string> = { relaxed: 'Relaxed', normal: 'Normal', quick: 'Quick' };

/** Seconds for each part of a round, by pace. */
export const TIMES: Record<Pace, { write: number; closingWrite: number; vote: number; closingVote: number; reveal: number; closingReveal: number; scores: number }> = {
  relaxed: { write: 120, closingWrite: 90, vote: 30, closingVote: 50, reveal: 9, closingReveal: 16, scores: 12 },
  normal: { write: 90, closingWrite: 70, vote: 20, closingVote: 40, reveal: 8, closingReveal: 14, scores: 10 },
  quick: { write: 60, closingWrite: 50, vote: 15, closingVote: 30, reveal: 6, closingReveal: 12, scores: 8 },
};

export interface Settings {
  pace: Pace;
  /** The host's own prompts, mixed in with the built-in ones (inside jokes welcome). */
  house: string[];
  /** Use only the host's prompts (when there are enough for a game). */
  houseOnly: boolean;
}

export const DEFAULT_SETTINGS: Settings = { pace: 'normal', house: [], houseOnly: false };

/** Points for a case, split by the share of votes: more in round 2. */
export const CASE_POINTS: Record<1 | 2, number> = { 1: 1000, 2: 2000 };
/** Every vote for one answer (at least two votes): Case Closed. */
export const CASE_CLOSED_BONUS: Record<1 | 2, number> = { 1: 250, 2: 500 };
/** Each vote in closing arguments. */
export const CLOSING_VOTE_POINTS = 500;

/** Tidies a line someone typed: one line, no runs of spaces, trimmed. */
export const tidy = (v: string) => v.replace(/\s+/g, ' ').trim();

/** Prompts the host typed, one a line: tidied, without blanks, repeats or overlong ones. */
export function parseHouse(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of text.split('\n')) {
    const p = tidy(line);
    if (!p || p.length > PROMPT_MAX || seen.has(p.toLowerCase())) continue;
    seen.add(p.toLowerCase());
    out.push(p);
    if (out.length === HOUSE_MAX) break;
  }
  return out;
}

/** How many prompts a game needs: one per player in each of the first two rounds, and the closing one. */
export const promptsNeeded = (players: number) => players * 2 + 1;

export function parseSettings(v: unknown): Settings | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!PACES.includes(o.pace as Pace)) return null;
  if (!Array.isArray(o.house) || o.house.length > HOUSE_MAX || !o.house.every((p) => typeof p === 'string')) return null;
  if (typeof o.houseOnly !== 'boolean') return null;
  const house = parseHouse((o.house as string[]).join('\n'));
  return { pace: o.pace as Pace, house, houseOnly: o.houseOnly };
}

export type Phase = 'lobby' | 'write' | 'vote' | 'reveal' | 'scores' | 'over' | 'cancelled';

export interface PlayerView {
  key: string;
  /** First name, or the name someone not signed in gave. */
  name: string;
  picture: string | null;
  online: boolean;
  host: boolean;
  score: number;
  /** Points won this round so far. */
  gained: number;
  /**
   * Where they are in this part: writing or done (answers), voting or voted (the jury),
   * up (their own case is being judged), or nothing to do.
   */
  status: 'writing' | 'done' | 'voting' | 'voted' | 'up' | null;
}

/** An answer to write: a case you're in, or the closing prompt. */
export interface Task {
  /** Which one: the case's number this round, or 0 for the closing prompt. */
  id: number;
  prompt: string;
  /** What you've sent so far. */
  answer: string | null;
  /** Judge Roo wrote it (you pleaded the Fifth): worth half. */
  fifth: boolean;
}

/** One case: a prompt and its two answers, who wrote them once it's decided. */
export interface CaseView {
  /** This case's number this round, from 0, and how many there are. */
  index: number;
  of: number;
  prompt: string;
  /** The two answers, or null for a no-show. */
  answers: [string | null, string | null];
  /** You're one of the two: which answer is yours. */
  yours: 0 | 1 | null;
  /** You may vote on it (on the jury, or in the gallery, and not one of the two). */
  canVote: boolean;
  /** Your vote. */
  vote: 0 | 1 | null;
  /** Once decided: everything. */
  verdict: Verdict | null;
}

export interface Verdict {
  /** Who wrote each answer. */
  keys: [string, string];
  /** Judge Roo wrote it. */
  fifth: [boolean, boolean];
  /** The jury's votes for each, by player key, and the gallery's count. */
  jury: [string[], string[]];
  gallery: [number, number];
  points: [number, number];
  /** Every vote went to one answer: its side. */
  closed: 0 | 1 | null;
  /** Both wrote the same thing: nobody scores. */
  mistrial: boolean;
  /** Only one answered: they win by default. Both didn't: null answers, no points. */
  noShow: boolean;
}

/** Closing arguments: everyone's answer to one prompt, and three votes each to hand out. */
export interface ClosingView {
  prompt: string;
  /** The answers, in an order made up for the game, without their authors until the end. */
  answers: { text: string; mine: boolean }[];
  /** You may vote (and how many votes you've put on each answer). */
  canVote: boolean;
  votes: number[];
  /** Once decided: who wrote each, their votes and points. */
  verdict: { keys: string[]; votes: number[]; points: number[] } | null;
}

export interface GameView {
  code: string;
  phase: Phase;
  /** The round being played (1–3), or 0 in the lobby. */
  round: number;
  /** Games played with this code, counting this one. */
  game: number;
  /** The person looking is the host. */
  host: boolean;
  hostName: string;
  settings: Settings;
  players: PlayerView[];
  /** The person looking, if they're playing. */
  you: string | null;
  /** The person looking may vote from the gallery: not playing, but known (signed in or a guest with a name). */
  gallery: boolean;
  /** Your answers to write, while writing. */
  tasks: Task[] | null;
  case: CaseView | null;
  closing: ClosingView | null;
  /** Milliseconds left on this part's clock, as of when this was sent, or null. */
  timeLeft: number | null;
  /** How many players still have to write or vote. */
  waiting: number;
  /** Who's ahead at the end. */
  winners: string[] | null;
  /** People connected who aren't playing (the gallery and any TV). */
  watching: number;
}

/** What the page sends the game. Players are named by their `key`. */
export type ClientMessage =
  | { t: 'join'; name: string | null }
  | { t: 'leave' }
  | { t: 'kick'; key: string }
  | { t: 'settings'; settings: Settings }
  | { t: 'start' }
  | { t: 'answer'; task: number; text: string }
  | { t: 'fifth'; task: number }
  | { t: 'vote'; pick: 0 | 1 }
  | { t: 'votes'; votes: number[] }
  | { t: 'advance' }
  | { t: 'again' }
  | { t: 'cancel' };

export type ServerMessage = { t: 'state'; game: GameView } | { t: 'error'; message: string } | { t: 'gone' };

const KEY = /^[a-z0-9]{1,12}$/;
const isKey = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);
const isTask = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 64;

/** The page's message, or null if it isn't one. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > 8000) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case 'leave':
    case 'start':
    case 'advance':
    case 'again':
    case 'cancel':
      return { t: o.t };
    case 'join': {
      if (o.name === null || o.name === undefined) return { t: 'join', name: null };
      if (typeof o.name !== 'string') return null;
      const name = tidy(o.name);
      return name && name.length <= NAME_MAX ? { t: 'join', name } : null;
    }
    case 'kick':
      return isKey(o.key) ? { t: 'kick', key: o.key } : null;
    case 'settings': {
      const settings = parseSettings(o.settings);
      return settings ? { t: 'settings', settings } : null;
    }
    case 'answer': {
      if (!isTask(o.task) || typeof o.text !== 'string') return null;
      const text = tidy(o.text);
      return text && text.length <= ANSWER_MAX ? { t: 'answer', task: o.task, text } : null;
    }
    case 'fifth':
      return isTask(o.task) ? { t: 'fifth', task: o.task } : null;
    case 'vote':
      return o.pick === 0 || o.pick === 1 ? { t: 'vote', pick: o.pick } : null;
    case 'votes': {
      const v = o.votes;
      if (!Array.isArray(v) || v.length > MAX_PLAYERS) return null;
      if (!v.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= CLOSING_VOTES)) return null;
      return { t: 'votes', votes: v as number[] };
    }
    default:
      return null;
  }
}

/** A guest phone's own made-up id (kept on the phone), so it's the same player after a reconnect. */
export const isGuestId = (v: string | null): v is string => !!v && /^[a-zA-Z0-9]{16,40}$/.test(v);
/** How a guest is known to the game: never the same as an account id. */
export const guestPersonId = (guest: string) => `guest:${guest}`;
