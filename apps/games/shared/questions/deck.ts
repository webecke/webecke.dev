/**
 * A game of 36 Questions: the deck being played (from a pack, or dealt by the maker), the
 * two players' names, and where they are in it. No React.
 *
 * A game walks through steps: each set opens with a card that names it, then its
 * questions, then the end, with the deck's closing moment. The two players take turns
 * reading the questions out, and both answer every one.
 */
import { LENGTHS, depthsFor, makeSets, parseSetup, pickQuestion, seeded, type Length, type Setup } from './generate';
import { PACKS, isPackId, type Closer, type PackId } from './packs';

export interface Question {
  text: string;
  /** For dealt decks: where it came from, so a swap never deals it again. */
  key?: string;
}

export interface QuestionSet {
  name: string;
  questions: Question[];
}

export type DeckSource = { kind: 'pack'; pack: PackId } | { kind: 'made'; setup: Setup; seed: number };

export interface Deck {
  title: string;
  source: DeckSource;
  sets: QuestionSet[];
  closer: Closer;
}

export interface Game {
  deck: Deck;
  /** The two players, in turn order: the first reads question 1. */
  names: [string, string];
  /** Which step they're on (`stepsOf`). */
  at: number;
  /** The phone lies flat between them: each question turns to face whoever reads it. */
  facing: boolean;
}

export type Step = { kind: 'set'; set: number } | { kind: 'question'; set: number; index: number; number: number } | { kind: 'end' };

/** Every step of a deck, in order. */
export function stepsOf(deck: Deck): Step[] {
  const steps: Step[] = [];
  let number = 0;
  deck.sets.forEach((set, s) => {
    steps.push({ kind: 'set', set: s });
    set.questions.forEach((_, index) => steps.push({ kind: 'question', set: s, index, number: ++number }));
  });
  steps.push({ kind: 'end' });
  return steps;
}

/** How many questions the deck has. */
export const questionCount = (deck: Deck) => deck.sets.reduce((n, set) => n + set.questions.length, 0);

/** Who reads question `number` (counted from 1): the players take turns. */
export const readerOf = (number: number): 0 | 1 => ((number - 1) % 2) as 0 | 1;

/** A pack as a deck: all 36, or 4 or 8 from each set (picked by the seed, kept in order). */
export function packDeck(pack: PackId, length: Length, seed: number): Deck {
  const p = PACKS[pack];
  const per = length / 3;
  const rand = seeded(seed);
  const sets = p.sets.map((questions, s) => {
    const picked = questions
      .map((text, i) => ({ text, i, r: rand() }))
      .sort((a, b) => a.r - b.r)
      .slice(0, per)
      .sort((a, b) => a.i - b.i);
    return { name: p.setNames[s]!, questions: picked.map(({ text }) => ({ text })) };
  });
  return { title: p.name, source: { kind: 'pack', pack }, sets, closer: p.closer };
}

/** A deck dealt by the maker from the players' setup. */
export function madeDeck(setup: Setup, seed: number): Deck {
  const made = makeSets(setup, seed);
  return {
    title: 'Your own deck',
    source: { kind: 'made', setup, seed },
    sets: made.sets.map((questions, s) => ({ name: made.setNames[s]!, questions: questions.map(({ text, key }) => ({ text, key })) })),
    closer: made.closer,
  };
}

/** Whether question `index` of set `set` can be swapped for a freshly dealt one. */
export const canSwap = (deck: Deck) => deck.source.kind === 'made';

/**
 * The deck with one question swapped for a new one at the same depth, which the deck
 * hasn't had yet. Packs can't swap (they just skip).
 */
export function swapQuestion(deck: Deck, set: number, index: number, seed: number): Deck {
  if (deck.source.kind !== 'made') return deck;
  const setup = deck.source.setup;
  const used = deck.sets.flatMap((s) => s.questions.map((q) => q.key).filter((k): k is string => !!k));
  const q = pickQuestion(setup, depthsFor(setup, set), used, seeded(seed));
  return {
    ...deck,
    sets: deck.sets.map((s, i) => (i !== set ? s : { ...s, questions: s.questions.map((old, j) => (j === index ? { text: q.text, key: q.key } : old)) })),
  };
}

export const DEFAULT_NAMES: [string, string] = ['Player 1', 'Player 2'];

/** A name as typed, tidied: trimmed, at most 20 characters, or the default. */
export function cleanName(name: unknown, fallback: string): string {
  if (typeof name !== 'string') return fallback;
  const tidy = name.replace(/\s+/g, ' ').trim().slice(0, 20);
  return tidy || fallback;
}

export function newGame(deck: Deck, names: readonly unknown[] = [], facing = false): Game {
  return { deck, names: [cleanName(names[0], DEFAULT_NAMES[0]), cleanName(names[1], DEFAULT_NAMES[1])], at: 0, facing };
}

/** A game read back from storage, or null when it isn't a whole, sensible one. */
export function parseGame(raw: unknown): Game | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Record<string, unknown>;
  const deck = parseDeck(g.deck);
  if (!deck) return null;
  if (!Array.isArray(g.names)) return null;
  const at = g.at;
  if (typeof at !== 'number' || !Number.isInteger(at) || at < 0 || at >= stepsOf(deck).length) return null;
  return { deck, names: [cleanName(g.names[0], DEFAULT_NAMES[0]), cleanName(g.names[1], DEFAULT_NAMES[1])], at, facing: g.facing === true };
}

function parseDeck(raw: unknown): Deck | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  if (typeof d.title !== 'string' || !Array.isArray(d.sets) || d.sets.length !== 3) return null;
  const source = parseSource(d.source);
  if (!source) return null;
  const sets: QuestionSet[] = [];
  for (const s of d.sets as unknown[]) {
    if (!s || typeof s !== 'object') return null;
    const { name, questions } = s as Record<string, unknown>;
    if (typeof name !== 'string' || !Array.isArray(questions) || questions.length < 1 || questions.length > 12) return null;
    const qs: Question[] = [];
    for (const q of questions as unknown[]) {
      if (!q || typeof q !== 'object') return null;
      const { text, key } = q as Record<string, unknown>;
      if (typeof text !== 'string' || !text || text.length > 300) return null;
      qs.push(typeof key === 'string' ? { text, key } : { text });
    }
    sets.push({ name, questions: qs });
  }
  const c = d.closer as Record<string, unknown> | null;
  if (!c || typeof c !== 'object' || typeof c.text !== 'string') return null;
  const seconds = typeof c.seconds === 'number' && c.seconds > 0 && c.seconds <= 600 ? c.seconds : undefined;
  return { title: d.title, source, sets, closer: seconds ? { text: c.text, seconds } : { text: c.text } };
}

function parseSource(raw: unknown): DeckSource | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (s.kind === 'pack' && isPackId(s.pack)) return { kind: 'pack', pack: s.pack };
  if (s.kind === 'made' && typeof s.seed === 'number') {
    const setup = parseSetup(s.setup);
    if (setup) return { kind: 'made', setup, seed: s.seed };
  }
  return null;
}

export { LENGTHS };
