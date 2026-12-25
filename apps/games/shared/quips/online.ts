/**
 * Clash of Quips (docs/quips.md): its numbers, settings, the messages pages send, and what
 * each page sees. The rules are game.ts; the activity for a Webecke Party room is
 * activity.ts. No React.
 */

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 16;
/** Prompts each player answers in a round of duels. */
export const PROMPTS_EACH = 2;
/** An answer's length, in characters. */
export const ANSWER_MAX = 60;
/** What a missing answer shows. */
export const BLANK = '(no answer: the scroll was blank)';
/** After the last player votes, the audience gets this much longer. */
export const AUDIENCE_GRACE_MS = 3000;
/** How long a duel's result and the scores stay up before going on. */
export const TALLY_MS = 8000;
export const SCORES_MS = 12000;

export const PACES = ['relaxed', 'normal', 'quick'] as const;
export type Pace = (typeof PACES)[number];

/** Each pace's timers, in ms: writing, voting on a duel, and the Grand Melee's two. */
export const PACE_MS: Record<Pace, { write: number; vote: number; meleeWrite: number; meleeVote: number }> = {
  relaxed: { write: 120_000, vote: 30_000, meleeWrite: 75_000, meleeVote: 40_000 },
  normal: { write: 90_000, vote: 20_000, meleeWrite: 60_000, meleeVote: 30_000 },
  quick: { write: 60_000, vote: 15_000, meleeWrite: 45_000, meleeVote: 20_000 },
};

/** Points for each vote, by round (1 and 2 are duels; the Grand Melee comes after). */
export const VOTE_POINTS = [100, 200] as const;
export const MELEE_POINTS = 300;
/** Unhorsed!: every vote in a duel, by round. */
export const UNHORSED_POINTS = [200, 400] as const;
/** Unhorsed! needs at least this many votes. */
export const UNHORSED_MIN_VOTES = 2;

export interface Settings {
  pace: Pace;
  /** Rounds of duels before the Grand Melee. */
  rounds: 1 | 2;
}

export const DEFAULT_SETTINGS: Settings = { pace: 'normal', rounds: 2 };

export function parseSettings(raw: unknown): Settings | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!PACES.includes(o.pace as Pace)) return null;
  if (o.rounds !== 1 && o.rounds !== 2) return null;
  return { pace: o.pace as Pace, rounds: o.rounds };
}

/** Tidies a typed answer like a name: no control characters, single spaces, at most ANSWER_MAX characters. Empty if nothing's left. */
export function tidyAnswer(raw: string): string {
  return [
    ...raw
      .replace(/[\p{Cc}\p{Cf}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim(),
  ]
    .slice(0, ANSWER_MAX)
    .join('')
    .trim();
}

/**
 * A page's message. Answers name their prompt by its place in the player's own list;
 * votes and strikes name an answer by its place on screen, never by who wrote it.
 */
export type ClientMessage = { t: 'answer'; prompt: number; text: string } | { t: 'vote'; i: number } | { t: 'strike'; i: number; on: boolean } | { t: 'next' };

const isIndex = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < max;

export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  switch (o.t) {
    case 'answer':
      return isIndex(o.prompt, PROMPTS_EACH) && typeof o.text === 'string' && o.text.length <= 400 ? { t: 'answer', prompt: o.prompt, text: o.text } : null;
    case 'vote':
      return isIndex(o.i, MAX_PLAYERS) ? { t: 'vote', i: o.i } : null;
    case 'strike':
      return isIndex(o.i, MAX_PLAYERS) && typeof o.on === 'boolean' ? { t: 'strike', i: o.i, on: o.on } : null;
    case 'next':
      return { t: 'next' };
  }
  return null;
}

// ---------- What pages see ----------

export type Phase = 'write' | 'vote' | 'tally' | 'scores' | 'over';

export interface PlayerView {
  key: string;
  name: string;
  picture: string | null;
  score: number;
  /** Left the game. */
  gone: boolean;
  /** While writing: how many of their prompts they've answered, and how many they have. */
  done: number;
  of: number;
}

/** One of your own prompts while writing. */
export interface MyPrompt {
  prompt: string;
  /** What you sent, or null if you haven't yet. */
  answer: string | null;
}

/** An answer on screen, by its place. Who wrote it, and who voted, only once the vote is in. */
export interface AnswerView {
  i: number;
  /** The answer, or BLANK. */
  text: string;
  blank: boolean;
  struck: boolean;
  /** This page's own answer. */
  mine: boolean;
  /** Once the vote is in: */
  by?: { key: string; name: string; picture: string | null };
  votes?: number;
  voters?: string[];
  points?: number;
  /** Took the most votes (a tie marks both). */
  won?: boolean;
  unhorsed?: boolean;
}

export interface BoutView {
  /** 1 and 2 are duels; rounds + 1 is the Grand Melee. */
  round: number;
  melee: boolean;
  /** Which duel this is in its round, from 1, and how many the round has. */
  n: number;
  of: number;
  prompt: string;
  answers: AnswerView[];
  /** How many have voted so far. */
  voted: number;
  /** In this duel (you can't vote on it). */
  inIt: boolean;
  /** You may vote on it. */
  canVote: boolean;
  /** Your vote (an answer's place), or null. */
  yourVote: number | null;
}

export interface GameView {
  phase: Phase;
  /** The round now: 1 and 2 are duels, rounds + 1 is the Grand Melee. */
  round: number;
  rounds: number;
  melee: boolean;
  settings: Settings;
  players: PlayerView[];
  /** This page plays in this game. */
  playing: boolean;
  /** A seat in the room that isn't playing: votes with the audience. */
  audience: boolean;
  host: boolean;
  /** While writing, only for a player: their own prompts. */
  mine: MyPrompt[] | null;
  /** The duel on screen (vote and tally), or null. */
  bout: BoutView | null;
  /** Ms left on the clock, or null. */
  timeLeft: number | null;
  /** The game ended with too few players left. */
  ended: boolean;
}
