/**
 * "Read the phone's mind": the phone thinks of something, and you have twenty questions
 * to guess it. You pick each question from the phone's list (`things.ts`) and it answers
 * yes, no or sometimes; a guess, typed in, is a question too. No React.
 */
import { MAX_QUESTIONS } from './solver';
import { THINGS, isQuestionId, isRightGuess, parseCategory, thingIndex, thingsIn, truthOf, type Category, type QuestionId, type Thing, type Truth } from './things';

export type SoloTurn = { kind: 'ask'; q: QuestionId } | { kind: 'guess'; text: string; right: boolean };

export interface SoloGame {
  /** What the phone thought of, by name. */
  secret: string;
  category: Category | null;
  turns: SoloTurn[];
}

export const GUESS_LENGTH = 40;

/** A new game: the phone picks something from the category (or anything). */
export function newSoloGame(category: Category | null, rand: () => number): SoloGame {
  const pool = thingsIn(category);
  return { secret: pool[Math.floor(rand() * pool.length)]!.name, category, turns: [] };
}

export const secretOf = (game: SoloGame): Thing => THINGS[thingIndex(game.secret)]!;
export const soloUsed = (game: SoloGame) => game.turns.length;
export const soloWon = (game: SoloGame) => game.turns.some((t) => t.kind === 'guess' && t.right);
export const soloOver = (game: SoloGame) => soloWon(game) || game.turns.length >= MAX_QUESTIONS;
export const askedIn = (game: SoloGame) => new Set(game.turns.flatMap((t) => (t.kind === 'ask' ? [t.q] : [])));

/** The phone's answer to a question about its thing. */
export const answerOf = (game: SoloGame, q: QuestionId): Truth => truthOf(secretOf(game), q);

/** You asked a question (each one once). */
export function ask(game: SoloGame, q: QuestionId): SoloGame {
  if (soloOver(game) || askedIn(game).has(q)) return game;
  return { ...game, turns: [...game.turns, { kind: 'ask', q }] };
}

/** You guessed. Blank guesses don't count. */
export function guess(game: SoloGame, text: string): SoloGame {
  const t = text.trim().slice(0, GUESS_LENGTH);
  if (soloOver(game) || !t) return game;
  return { ...game, turns: [...game.turns, { kind: 'guess', text: t, right: isRightGuess(t, secretOf(game)) }] };
}

/** A saved game read back, or null if it doesn't hold together. */
export function parseSoloGame(raw: unknown): SoloGame | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.secret !== 'string' || thingIndex(r.secret) < 0) return null;
  if (r.category !== null && !parseCategory(r.category)) return null;
  if (!Array.isArray(r.turns) || r.turns.length > MAX_QUESTIONS) return null;
  const game: SoloGame = { secret: r.secret, category: r.category as Category | null, turns: [] };
  for (const t of r.turns as unknown[]) {
    if (!t || typeof t !== 'object') return null;
    const x = t as Record<string, unknown>;
    if (x.kind === 'ask' && isQuestionId(x.q)) game.turns.push({ kind: 'ask', q: x.q });
    else if (x.kind === 'guess' && typeof x.text === 'string' && x.text.length <= GUESS_LENGTH) game.turns.push({ kind: 'guess', text: x.text, right: isRightGuess(x.text, secretOf(game)) });
    else return null;
  }
  return game;
}
