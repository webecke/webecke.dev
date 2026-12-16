/**
 * "Pass the phone": 20 Questions with friends on one phone. No React.
 *
 * Each round one player thinks of something, says what kind of thing it is, and can write
 * it down to show at the end. Everyone else asks yes-or-no questions out loud, and the
 * phone keeps count: each answer and each guess uses one of twenty. Guess it and the
 * guesser scores a point; get through twenty without anyone guessing it and the thinker
 * does. Then the next player thinks.
 */
import { MAX_QUESTIONS } from './solver';
import { parseCategory, type Category } from './things';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const NAME_LENGTH = 20;
export const QUESTION_LENGTH = 80;

/** How the thinker answered a question. */
export const ANSWERS = ['yes', 'no', 'sometimes', 'unsure'] as const;
export type Answer = (typeof ANSWERS)[number];
export const ANSWER_NAMES: Record<Answer, string> = { yes: 'Yes', no: 'No', sometimes: 'Sometimes', unsure: 'Not sure' };

/** One of the twenty: a question and its answer, or a guess. `text` is what was asked, if someone typed it. */
export type Entry = { kind: 'ask'; answer: Answer; text: string } | { kind: 'guess'; right: boolean; text: string; by: number | null };

export interface Round {
  thinker: number;
  /** What kind of thing, as the thinker said; null for "anything". */
  category: Category | null;
  /** What it is, if the thinker wrote it down. Shown at the end. */
  secret: string;
  /** Thinking (picking), asking, or over. */
  phase: 'think' | 'ask' | 'over';
  entries: Entry[];
}

export interface FriendsGame {
  names: string[];
  scores: number[];
  round: Round;
  /** Rounds finished, for the scoreboard. */
  played: number;
}

/** A player's name, or "Player n" when it's blank. */
export const nameOf = (game: Pick<FriendsGame, 'names'>, i: number) => game.names[i]?.trim() || `Player ${i + 1}`;

const freshRound = (thinker: number): Round => ({ thinker, category: null, secret: '', phase: 'think', entries: [] });

/** A new game: the first player thinks first. Names are trimmed and cut to length; blank ones stay blank. */
export function newFriendsGame(names: readonly string[]): FriendsGame {
  const list = names.slice(0, MAX_PLAYERS).map((n) => n.trim().slice(0, NAME_LENGTH));
  while (list.length < MIN_PLAYERS) list.push('');
  return { names: list, scores: list.map(() => 0), round: freshRound(0), played: 0 };
}

export const usedOf = (round: Round) => round.entries.length;
export const leftOf = (round: Round) => MAX_QUESTIONS - round.entries.length;

/** The thinker has picked: start the questions. */
export function startAsking(game: FriendsGame, category: Category | null, secret: string): FriendsGame {
  if (game.round.phase !== 'think') return game;
  return { ...game, round: { ...game.round, category, secret: secret.trim().slice(0, 40), phase: 'ask', entries: [] } };
}

/** Who won a finished round: the guesser who got it (or the guessers, as `null`), or the thinker. */
export function winnerOf(round: Round): { side: 'guessers'; by: number | null } | { side: 'thinker' } | null {
  if (round.phase !== 'over') return null;
  const right = round.entries.find((e) => e.kind === 'guess' && e.right);
  return right && right.kind === 'guess' ? { side: 'guessers', by: right.by } : { side: 'thinker' };
}

/** Points for a finished round, added to the scores. */
function scored(game: FriendsGame, round: Round): number[] {
  const scores = [...game.scores];
  const won = winnerOf(round);
  if (!won) return scores;
  if (won.side === 'thinker') scores[round.thinker]! += 1;
  else {
    // With two players there's only one guesser; with more, whoever the thinker picked.
    const by = won.by ?? (game.names.length === 2 ? 1 - round.thinker : null);
    if (by !== null && by !== round.thinker && by >= 0 && by < scores.length) scores[by]! += 1;
  }
  return scores;
}

function add(game: FriendsGame, entry: Entry): FriendsGame {
  const round = game.round;
  if (round.phase !== 'ask' || round.entries.length >= MAX_QUESTIONS) return game;
  const entries = [...round.entries, entry];
  const over = (entry.kind === 'guess' && entry.right) || entries.length >= MAX_QUESTIONS;
  const next: Round = { ...round, entries, phase: over ? 'over' : 'ask' };
  return over ? { ...game, round: next, scores: scored(game, next), played: game.played + 1 } : { ...game, round: next };
}

/** The thinker answered a question. */
export const answerQuestion = (game: FriendsGame, answer: Answer, text = '') => add(game, { kind: 'ask', answer, text: text.trim().slice(0, QUESTION_LENGTH) });

/** Someone guessed. `by` is who, when more than one is guessing (or null). */
export function makeGuess(game: FriendsGame, right: boolean, text = '', by: number | null = null): FriendsGame {
  const guesser = by !== null && by !== game.round.thinker && by >= 0 && by < game.names.length ? by : null;
  return add(game, { kind: 'guess', right, text: text.trim().slice(0, QUESTION_LENGTH), by: guesser });
}

/** Takes back the last answer or guess, even one that ended the round (its point goes too). */
export function undo(game: FriendsGame): FriendsGame {
  const round = game.round;
  if (round.phase === 'think' || round.entries.length === 0) return game;
  const entries = round.entries.slice(0, -1);
  if (round.phase === 'over') {
    // Take the point back: score the round as it was, then subtract it.
    const before = scored({ ...game, scores: game.scores.map(() => 0) }, round);
    return { ...game, scores: game.scores.map((s, i) => s - before[i]!), played: game.played - 1, round: { ...round, entries, phase: 'ask' } };
  }
  return { ...game, round: { ...round, entries } };
}

/** The next round: the next player round the table thinks. */
export function nextRound(game: FriendsGame): FriendsGame {
  if (game.round.phase !== 'over') return game;
  return { ...game, round: freshRound((game.round.thinker + 1) % game.names.length) };
}

/** Goes back to picking, for a thinker who changed their mind before anyone asked. */
export function rethink(game: FriendsGame): FriendsGame {
  if (game.round.phase !== 'ask' || game.round.entries.length > 0) return game;
  return { ...game, round: { ...game.round, phase: 'think' } };
}

/** A saved game read back, or null if it doesn't hold together. */
export function parseFriendsGame(raw: unknown): FriendsGame | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const names = r.names;
  if (!Array.isArray(names) || names.length < MIN_PLAYERS || names.length > MAX_PLAYERS || !names.every((n) => typeof n === 'string' && n.length <= NAME_LENGTH)) return null;
  const scores = r.scores;
  if (!Array.isArray(scores) || scores.length !== names.length || !scores.every((s) => Number.isInteger(s) && s >= 0)) return null;
  if (!Number.isInteger(r.played) || (r.played as number) < 0) return null;
  const round = r.round as Record<string, unknown> | null;
  if (!round || typeof round !== 'object') return null;
  const thinker = round.thinker;
  if (!Number.isInteger(thinker) || (thinker as number) < 0 || (thinker as number) >= names.length) return null;
  if (round.category !== null && !parseCategory(round.category)) return null;
  if (typeof round.secret !== 'string' || round.secret.length > 40) return null;
  if (round.phase !== 'think' && round.phase !== 'ask' && round.phase !== 'over') return null;
  if (!Array.isArray(round.entries) || round.entries.length > MAX_QUESTIONS) return null;
  const entries: Entry[] = [];
  for (const e of round.entries as unknown[]) {
    if (!e || typeof e !== 'object') return null;
    const x = e as Record<string, unknown>;
    if (typeof x.text !== 'string' || x.text.length > QUESTION_LENGTH) return null;
    if (x.kind === 'ask' && (ANSWERS as readonly unknown[]).includes(x.answer)) entries.push({ kind: 'ask', answer: x.answer as Answer, text: x.text });
    else if (x.kind === 'guess' && typeof x.right === 'boolean' && (x.by === null || (Number.isInteger(x.by) && (x.by as number) >= 0 && (x.by as number) < names.length)))
      entries.push({ kind: 'guess', right: x.right, text: x.text, by: x.by as number | null });
    else return null;
  }
  // A round is over exactly when it was guessed or ran out.
  const done = entries.some((e) => e.kind === 'guess' && e.right) || entries.length >= MAX_QUESTIONS;
  if ((round.phase === 'over') !== done) return null;
  if (round.phase === 'think' && entries.length > 0) return null;
  return {
    names: names as string[],
    scores: scores as number[],
    played: r.played as number,
    round: { thinker: thinker as number, category: round.category as Category | null, secret: round.secret, phase: round.phase, entries },
  };
}
