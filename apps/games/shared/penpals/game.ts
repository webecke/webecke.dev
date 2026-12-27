/**
 * Pen Pals' rules: two people take turns drawing a word for the other to guess. Plain
 * functions on a book (two people's score) and its drawing now, used by the Worker
 * (worker/penpals/). No React.
 *
 * The one drawing picks one of three words, or writes their own, and draws it, with no
 * clock. Once it's sent the other has three guesses, with hints, or gives up; then it's their turn to draw. Guessed: the streak grows and both get the word's points
 * (1 to 3). Given up, or out of guesses: the streak starts over, and the word is shown. It
 * never ends.
 */
import { isDrawn, type Sketch } from '../sketch';
import { shown, type Level } from './levels';

export const GUESS_MAX = 60;
/** Wrong guesses a drawing takes: the last ends it. */
export const GUESSES = 3;
/** The longest thing to draw someone can write. */
export const OWN_MAX = 40;
/** Its place in a drawing's words, after the three offered, and what it's worth. */
export const OWN = 3;
const OWN_LEVEL: Level = 2;
/** Books one person can have at once. */
export const MAX_BOOKS = 50;
/** Finished drawings in one page of the sketchbook. */
export const PAGE = 12;

/** A book's id is its invite link too: long enough that nobody guesses one. */
export const BOOK_ID = /^[a-z2-9]{20}$/;

export type Phase = 'pick' | 'draw' | 'guess' | 'solved' | 'gaveup';

export interface Book {
  id: string;
  /** Who opened it. */
  a: string;
  /** Who joined; null while the link waits for someone. */
  b: string | null;
  streak: number;
  best: number;
  points: number;
  /** Goes up with every change. */
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface Drawing {
  /** Counts a book's drawings from 1. */
  n: number;
  artist: string;
  phase: Phase;
  /** The three words offered, easy to hard, then the artist's own if they wrote one. */
  words: string[];
  /** The one picked, by place, or null. */
  pick: number | null;
  sketch: Sketch;
  guesses: string[];
  hints: number;
  doneAt: string | null;
}

/** Who's looking at the drawing now to guess it: whoever isn't drawing. Null until someone has joined. */
export const guesserOf = (b: Book, d: Drawing): string | null => (d.artist === b.a ? b.b : b.a);
/** Who has something to do now, or null (sent, and nobody has joined to guess it). */
export const toAct = (b: Book, d: Drawing): string | null => (d.phase === 'guess' ? guesserOf(b, d) : d.artist);
export const isMember = (b: Book, userId: string) => b.a === userId || b.b === userId;

// ---------- Guesses ----------

/** Words that don't matter in a guess. */
const SMALL = new Set(['a', 'an', 'the', 'my', 'your', 'some']);

function stem(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(ch|sh|x|ss|z)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/** A guess or a word as they're compared: no capitals, accents, punctuation, small words, plurals or spaces. */
export function plain(text: string): string {
  const words = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const big = words.filter((w) => !SMALL.has(w));
  // "Hot dog" and "hotdog" are the same guess, so the stems go together.
  return (big.length ? big : words).map(stem).join('');
}

const answers = (word: string) => word.split('|').map(plain);

export const isRight = (word: string, guess: string) => {
  const g = plain(guess);
  return g !== '' && answers(word).includes(g);
};

/** More words that don't matter in a guess at something the artist wrote, which may be a whole phrase. */
const LINKS = new Set(['of', 'on', 'in', 'at', 'to', 'and', 'with', 'for', 'is', 'our', 'his', 'her', 'their']);
const parts = (text: string) => text.split(/[^\p{L}\p{M}\p{N}'’&]+/u).filter((w) => w && !SMALL.has(w.toLowerCase()) && !LINKS.has(w.toLowerCase())).map(plain).filter(Boolean);

/** Whether a guess at something the artist wrote has all its words that matter, in any order, with at most one other. */
export function saysIt(own: string, guess: string): boolean {
  const [want, got] = [new Set(parts(own)), new Set(parts(guess))];
  return want.size > 0 && got.size <= want.size + 1 && [...want].every((w) => got.has(w));
}

/** One slip away: a letter wrong, missing, extra or swapped with the next, in a word long enough for that to mean something. */
export function isClose(word: string, guess: string): boolean {
  const g = plain(guess);
  return answers(word).some((a) => a.length >= 5 && a !== g && oneSlip(a, g));
}

function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

const tidy = (raw: string, max: number) =>
  [...raw.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim();
export const tidyGuess = (raw: string) => tidy(raw, GUESS_MAX);
/** Something of their own to draw. A bar would mean another answer (words.ts), so it's a space. */
export const tidyOwn = (raw: string) => tidy(raw.replace(/\|/g, ' '), OWN_MAX);

/** Guesses left. A drawing from before there was a limit may be past it: it gets one more. */
export const guessesLeft = (d: Drawing) => Math.max(1, GUESSES - d.guesses.length);

// ---------- Hints ----------

/** What a hint hides: letters and numbers, as someone's own words may have either. */
const LETTER = /[\p{L}\p{N}]/u;
const letters = (word: string) => [...shown(word)].filter((c) => LETTER.test(c)).length;

/** The first hint shows how many letters; each after it one more letter, up to half of them. */
export const maxHints = (word: string) => 1 + Math.floor(letters(word) / 2);

/** The word with only what the hints give: "_" for a letter still hidden. Null before the first hint. */
export function clue(word: string, hints: number): string | null {
  if (hints < 1) return null;
  const all = [...shown(word)];
  const spots = all.flatMap((c, i) => (LETTER.test(c) ? [i] : []));
  // Every other letter, from the first: spread out, and the same each time it's asked for.
  const order = [...spots.filter((_, i) => i % 2 === 0), ...spots.filter((_, i) => i % 2 === 1)];
  const open = new Set(order.slice(0, Math.min(hints, maxHints(word)) - 1));
  return all.map((c, i) => (LETTER.test(c) && !open.has(i) ? '_' : c)).join('');
}

// ---------- Moves ----------

export type Move = { t: 'pick'; i: number } | { t: 'own'; text: string } | { t: 'send'; sketch: Sketch } | { t: 'guess'; text: string } | { t: 'hint' } | { t: 'giveup' };
/** The book and its drawing after a move. `right`: whether a guess was; `close`: nearly. */
export interface Moved {
  book: Book;
  drawing: Drawing;
  right?: boolean;
  close?: boolean;
}

/** Applies one person's move to drawing `n`, or says why not. */
export function move(b: Book, d: Drawing, userId: string, n: number, m: Move, now: string): Moved | { error: string } {
  if (!isMember(b, userId)) return { error: 'This isn’t your book.' };
  // A double tap, or a page behind: that drawing is done with.
  if (n !== d.n) return { error: 'That drawing is finished.' };
  if (m.t === 'pick' || m.t === 'own' || m.t === 'send') {
    if (d.artist !== userId) return { error: 'It isn’t your turn to draw.' };
    if (d.phase !== 'pick' && d.phase !== 'draw') return { error: 'You’ve sent this one already.' };
    if (m.t === 'pick') return m.i >= OWN || d.words[m.i] === undefined ? { error: 'Pick one of the three words.' } : { book: b, drawing: { ...d, phase: 'draw', pick: m.i } };
    if (m.t === 'own') {
      const own = tidyOwn(m.text);
      // Guesses are compared by plain letters and numbers, so it needs some.
      if (!/[a-z]/.test(plain(own))) return { error: 'Write something with letters in it.' };
      return { book: b, drawing: { ...d, phase: 'draw', words: [...d.words.slice(0, OWN), own], pick: OWN } };
    }
    if (d.phase === 'pick') return { error: 'Pick a word first.' };
    if (!isDrawn(m.sketch)) return { error: 'Draw something first.' };
    return { book: b, drawing: { ...d, phase: 'guess', sketch: m.sketch } };
  }
  if (guesserOf(b, d) !== userId) return { error: 'You drew this one. They’re guessing.' };
  if (d.phase !== 'guess') return { error: 'It hasn’t been sent yet.' };
  const word = wordOf(d)!;
  if (m.t === 'hint') return d.hints >= maxHints(word) ? { error: 'That’s every hint there is.' } : { book: b, drawing: { ...d, hints: d.hints + 1 } };
  if (m.t === 'giveup') return { book: { ...b, streak: 0 }, drawing: { ...d, phase: 'gaveup', doneAt: now } };
  const text = tidyGuess(m.text);
  if (!text) return { error: 'Type a guess first.' };
  // Said twice (or tapped twice) costs nothing.
  if (d.guesses.some((g) => plain(g) === plain(text))) return { error: 'You’ve tried that one already.' };
  const guesses = [...d.guesses, text];
  if (!isRight(word, text) && !(d.pick === OWN && saysIt(word, text))) {
    const close = isClose(word, text);
    if (guessesLeft(d) > 1) return { book: b, drawing: { ...d, guesses }, right: false, close };
    return { book: { ...b, streak: 0 }, drawing: { ...d, guesses, phase: 'gaveup', doneAt: now }, right: false, close };
  }
  const streak = b.streak + 1;
  return {
    book: { ...b, streak, best: Math.max(b.best, streak), points: b.points + levelOf(d)! },
    drawing: { ...d, guesses, phase: 'solved', doneAt: now },
    right: true,
  };
}

export const wordOf = (d: Drawing): string | null => (d.pick === null ? null : (d.words[d.pick] ?? null));
export const levelOf = (d: Drawing): Level | null => (d.pick === null ? null : d.pick === OWN ? OWN_LEVEL : ((d.pick + 1) as Level));
export const isDone = (d: Drawing) => d.phase === 'solved' || d.phase === 'gaveup';

// ---------- What each page sees ----------

/** A finished drawing, in the sketchbook. */
export interface Page {
  n: number;
  /** Account id of who drew it. */
  artist: string;
  word: string;
  level: Level;
  solved: boolean;
  guesses: number;
  hints: number;
  sketch: Sketch;
  doneAt: string;
}

export interface TurnView {
  n: number;
  yours: boolean;
  phase: 'pick' | 'draw' | 'guess';
  /** Only for whoever draws: the words to pick from, then their own if they wrote one. */
  words: string[] | null;
  /** Only for whoever draws: the word picked, by place. */
  pick: number | null;
  /** Once it's sent. */
  level: Level | null;
  sketch: Sketch | null;
  guesses: string[];
  /** How many guesses are left. */
  left: number;
  /** The artist wrote what it is themselves. Once it's sent. */
  own: boolean;
  /** What the hints show. */
  clue: string | null;
  /** Another hint can be had. */
  moreHints: boolean;
}

export interface BookView {
  id: string;
  /** Account id of your pen pal; null while the link waits for someone. */
  other: string | null;
  streak: number;
  best: number;
  points: number;
  version: number;
  turn: TurnView;
  /** The drawing just before this one, unless it was deleted. */
  last: Page | null;
}

export function pageOf(d: Drawing): Page {
  return { n: d.n, artist: d.artist, word: shown(wordOf(d)!), level: levelOf(d)!, solved: d.phase === 'solved', guesses: d.guesses.length, hints: d.hints, sketch: d.sketch, doneAt: d.doneAt! };
}

/** The book as this person may see it. The guesser never gets the word, or the drawing before it's sent. */
export function view(b: Book, d: Drawing, last: Drawing | null, userId: string): BookView {
  const yours = d.artist === userId;
  const sent = d.phase === 'guess';
  const word = wordOf(d);
  return {
    id: b.id,
    other: b.a === userId ? b.b : b.a,
    streak: b.streak,
    best: b.best,
    points: b.points,
    version: b.version,
    turn: {
      n: d.n,
      yours,
      phase: d.phase as TurnView['phase'],
      words: yours ? d.words.map(shown) : null,
      pick: yours ? d.pick : null,
      level: sent ? levelOf(d) : null,
      sketch: sent ? d.sketch : null,
      guesses: d.guesses,
      left: guessesLeft(d),
      own: sent && d.pick === OWN,
      clue: sent ? clue(word!, d.hints) : null,
      moreHints: sent && d.hints < maxHints(word!),
    },
    last: last && isDone(last) ? pageOf(last) : null,
  };
}

/** One of your books, on Pen Pals' own page. */
export interface BookCard {
  id: string;
  other: string | null;
  yourTurn: boolean;
  /** What there is for you to do. */
  todo: 'draw' | 'guess' | null;
  streak: number;
  points: number;
  updatedAt: string;
}

/** What someone with the link sees before joining. */
export interface Invitation {
  invite: true;
  id: string;
  /** Account id of who sent it. */
  from: string;
}

// ---------- Live ----------

/** What two pages of one book say to each other, passed on by the server and never saved (worker/penpals/live.ts). */
export type LiveMessage =
  /** One more stroke on drawing `n`, the `at`-th. */
  | { t: 'stroke'; n: number; at: number; s: unknown }
  /** The whole drawing so far: after an undo, or when asked. */
  | { t: 'sketch'; n: number; sketch: unknown }
  /** Missed something: send it whole. */
  | { t: 'ask' };
/** From the server: who's here has changed, or the book did (fetch it again). */
export type LiveNews = { t: 'here'; them: boolean } | { t: 'changed'; version: number };
export const LIVE_MAX = 64_000;

export function parseLive(raw: unknown): LiveMessage | null {
  if (typeof raw !== 'string' || raw.length > LIVE_MAX) return null;
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object') return null;
  if (o.t === 'ask') return { t: 'ask' };
  if (!Number.isInteger(o.n)) return null;
  if (o.t === 'stroke' && Number.isInteger(o.at) && (o.at as number) >= 0) return { t: 'stroke', n: o.n as number, at: o.at as number, s: o.s };
  if (o.t === 'sketch') return { t: 'sketch', n: o.n as number, sketch: o.sketch };
  return null;
}
