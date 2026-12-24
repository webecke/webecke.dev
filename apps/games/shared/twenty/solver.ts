/**
 * "Stump the phone": you think of something, and the phone tries to guess it in twenty
 * yes-or-no questions. No React.
 *
 * The phone keeps a weight on everything it knows (`things.ts`). Each answer multiplies
 * the weights: a thing that agrees keeps its weight, a "sometimes" thing keeps half, and
 * one that disagrees keeps a little, so a single mistaken answer doesn't rule the right
 * thing out for good. It then asks whichever question splits what's left closest to half
 * and half, and guesses once one thing stands well clear of the rest. A guess is a
 * question too, so twenty means twenty, guesses included.
 */
import { QUESTION_IDS, THINGS, isQuestionId, questionText, truthOf, type QuestionId, type Thing, type Truth } from './things';

export const MAX_QUESTIONS = 20;

/** What you can answer the phone. */
export const REPLIES = ['yes', 'no', 'sometimes', 'unsure'] as const;
export type Reply = (typeof REPLIES)[number];
export const REPLY_NAMES: Record<Reply, string> = { yes: 'Yes', no: 'No', sometimes: 'Sometimes', unsure: 'Not sure' };

/** One turn: a question you answered, or a guess (`right` says whether it was). */
export type Turn = { kind: 'ask'; q: QuestionId; reply: Reply } | { kind: 'guess'; thing: string; right: boolean };

export interface PhoneGame {
  turns: Turn[];
  /** A seed for breaking ties, so the phone doesn't ask the same things every game. */
  seed: number;
}

/** How much a thing's weight keeps, given its truth and your reply. */
const KEEP: Record<Reply, Record<Truth, number>> = {
  yes: { yes: 1, sometimes: 0.5, no: 0.04 },
  no: { yes: 0.04, sometimes: 0.5, no: 1 },
  sometimes: { yes: 0.5, sometimes: 1, no: 0.25 },
  unsure: { yes: 1, sometimes: 1, no: 1 },
};

export const newPhoneGame = (seed: number): PhoneGame => ({ turns: [], seed });

export const used = (game: PhoneGame) => game.turns.length;
export const isWon = (game: PhoneGame) => game.turns.some((t) => t.kind === 'guess' && t.right);
export const isOver = (game: PhoneGame) => isWon(game) || used(game) >= MAX_QUESTIONS;

/** Every thing's weight after the answers so far (a wrong guess is out for good). */
export function weights(game: PhoneGame): number[] {
  const w = THINGS.map(() => 1);
  for (const turn of game.turns) {
    if (turn.kind === 'ask') THINGS.forEach((t, i) => (w[i]! *= KEEP[turn.reply][truthOf(t, turn.q)]));
    else if (!turn.right) {
      const i = THINGS.findIndex((t) => t.name === turn.thing);
      if (i >= 0) w[i] = 0;
    }
  }
  return w;
}

/** What the phone thinks it might be: its best few, with how sure it is of each (0 to 1). */
export function leaders(game: PhoneGame, count = 3): { thing: Thing; share: number }[] {
  const w = weights(game);
  const total = w.reduce((a, b) => a + b, 0) || 1;
  return THINGS.map((thing, i) => ({ thing, share: w[i]! / total }))
    .sort((a, b) => b.share - a.share)
    .slice(0, count);
}

/** A small, steady wobble per question and game, for breaking near-ties. */
function wobble(seed: number, q: number, turn: number): number {
  let h = (seed ^ Math.imul(q + 1, 0x9e3779b1) ^ Math.imul(turn + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return (h % 1000) / 1000;
}

export type Move = { kind: 'ask'; q: QuestionId; text: string } | { kind: 'guess'; thing: Thing; share: number };

/** The phone's next question or guess. Undefined once the game is over. */
export function nextMove(game: PhoneGame): Move | undefined {
  if (isOver(game)) return undefined;
  const w = weights(game);
  const total = w.reduce((a, b) => a + b, 0);
  const left = MAX_QUESTIONS - used(game);
  const ranked = THINGS.map((thing, i) => ({ thing, share: total ? w[i]! / total : 0 })).sort((a, b) => b.share - a.share);
  const [top, second] = ranked;

  // Guess when one thing stands clear, or when it's down to the last question or two.
  const clear = top!.share >= 0.5 && top!.share >= 3 * (second?.share ?? 0);
  if (clear || left <= 1 || (left <= 3 && top!.share >= 0.25) || total === 0) return { kind: 'guess', thing: top!.thing, share: top!.share };

  const asked = new Set(game.turns.flatMap((t) => (t.kind === 'ask' ? [t.q] : [])));
  let best: { q: QuestionId; score: number } | undefined;
  QUESTION_IDS.forEach((q, qi) => {
    if (asked.has(q)) return;
    // How much of what's left would say yes, counting "sometimes" as half.
    // "Sometimes" answers say less than a clean yes or no, so a fuzzy question scores a little lower.
    let yes = 0;
    let fuzzy = 0;
    THINGS.forEach((t, i) => {
      if (t.yes.has(q)) yes += w[i]!;
      else if (t.sometimes.has(q)) fuzzy += w[i]!;
    });
    const p = (yes + fuzzy / 2) / total;
    if (p <= 0.001 || p >= 0.999) return;
    const entropy = -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));
    const score = entropy - 0.35 * (fuzzy / total) + 0.02 * wobble(game.seed, qi, game.turns.length);
    if (!best || score > best.score) best = { q, score };
  });
  if (!best) return { kind: 'guess', thing: top!.thing, share: top!.share };
  return { kind: 'ask', q: best.q, text: questionText(best.q) };
}

/** You answered the phone's question. */
export function answer(game: PhoneGame, q: QuestionId, reply: Reply): PhoneGame {
  if (isOver(game)) return game;
  return { ...game, turns: [...game.turns, { kind: 'ask', q, reply }] };
}

/** You told the phone whether its guess was right. */
export function judgeGuess(game: PhoneGame, thing: Thing, right: boolean): PhoneGame {
  if (isOver(game)) return game;
  return { ...game, turns: [...game.turns, { kind: 'guess', thing: thing.name, right }] };
}

/** Takes back your last answer (or the phone's last guess). */
export const undoTurn = (game: PhoneGame): PhoneGame => ({ ...game, turns: game.turns.slice(0, -1) });

/** A saved game read back, or null if it doesn't hold together. */
export function parsePhoneGame(raw: unknown): PhoneGame | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { turns?: unknown; seed?: unknown };
  if (!Array.isArray(r.turns) || r.turns.length > MAX_QUESTIONS || typeof r.seed !== 'number' || !Number.isFinite(r.seed)) return null;
  const turns: Turn[] = [];
  for (const t of r.turns as unknown[]) {
    if (!t || typeof t !== 'object') return null;
    const x = t as Record<string, unknown>;
    if (x.kind === 'ask' && isQuestionId(x.q) && (REPLIES as readonly unknown[]).includes(x.reply)) turns.push({ kind: 'ask', q: x.q, reply: x.reply as Reply });
    else if (x.kind === 'guess' && typeof x.thing === 'string' && THINGS.some((th) => th.name === x.thing) && typeof x.right === 'boolean') turns.push({ kind: 'guess', thing: x.thing, right: x.right });
    else return null;
  }
  return { turns, seed: r.seed };
}
