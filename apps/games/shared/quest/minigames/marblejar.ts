/**
 * Marble Jar (docs/quest.md, "Two sides"): one or two sharp eyes against the wisdom of the crowd.
 *
 * - **A round:** the TV shows a jar of marbles (or ducks on a pond, balloons, cookies) for a few
 *   seconds, then covers it. Everyone says how many on their phone, changing it as they like
 *   until time's up, which comes early once everyone has.
 * - **A side's answer** is the middle of its guesses (halfway between, with two).
 * - **The edge:** a sharp eye's own phone shows the picture too, and keeps it longer (`lookMs`),
 *   the bigger the crowd the longer.
 * - **The closer side takes the round,** and as close as each other, neither does. First to 3 wins.
 *   After 5 rounds it's whoever has more, then whoever missed by less in all, then the crowd.
 * - **Secrets:** how many there are and what people guessed are in no view before the reveal
 *   (your own guess is, to you). The picture itself has to be sent to be drawn: it goes to the
 *   TV while it's up and to the sharp eyes' phones while they may look, and to nobody else.
 *
 * No React.
 */
import { sidePlaces, type Minigame } from '../minigame';

/** The picture on the TV. */
export const JAR_SHOW_MS = 4_500;
/** To guess, once nobody can see it. */
export const JAR_GUESS_MS = 12_000;
/** Once everyone has guessed, this long to change your mind. */
export const JAR_CLOSE_MS = 3_000;
/** The guesses land, each side's answer steps forward, and the number. */
export const JAR_REVEAL_MS = 9_000;
/** Who won, before the payout. */
export const JAR_END_MS = 5_000;
export const JAR_ROUNDS = 5;
export const JAR_TO_WIN = 3;
/** The biggest guess a phone can send. */
export const JAR_MAX = 199;

/** The picture, in its own units, and how far a thing reaches from its middle. */
export const JAR_W = 1000;
export const JAR_H = 640;
export const JAR_R = 26;

export const JAR_KINDS = ['marbles', 'ducks', 'balloons', 'cookies'] as const;
export type JarKind = (typeof JAR_KINDS)[number];
/** How few and how many there can be, round by round. */
export const JAR_COUNTS: [number, number][] = [
  [18, 30],
  [28, 44],
  [38, 58],
  [48, 74],
  [58, 92],
];

/**
 * How much longer the sharp eyes can look, for a near even game (the test plays it with people
 * who count what they can and guess the rest): a middle guess gets better with more people.
 */
export const lookMs = (eyes: number, crowd: number): number => Math.max(500, 100 * Math.round(16 + 8 * Math.log2(Math.max(1, crowd)) - 12 * Math.log2(Math.max(1, eyes))));

export interface JarPicture {
  kind: JarKind;
  /** Each thing's middle, and a number for its color. */
  at: [x: number, y: number, look: number][];
}

export interface JarData {
  eyes: string[];
  crowd: string[];
  /** Fixed at the start, like how many there'll be, for the whole game. */
  kinds: JarKind[];
  round: number;
  phase: 'show' | 'look' | 'guess' | 'reveal' | 'end' | 'done';
  until: number;
  /** When guessing ends at the latest. */
  limit: number;
  picture: JarPicture;
  guesses: Record<string, number>;
  /** Each round so far: who took it (null: neither), and by how much each side missed. */
  rounds: { won: 'a' | 'b' | null; miss: { a: number; b: number } }[];
  /** This round's answers, from the reveal on. */
  answers: { a: number | null; b: number | null } | null;
  winner: 'a' | 'b' | null;
}

export type JarMessage = { t: 'guess'; n: number };

export interface JarView {
  phase: JarData['phase'];
  round: number;
  kind: JarKind;
  eyes: string[];
  crowd: string[];
  /** Rounds taken. */
  score: { a: number; b: number };
  /** The picture, for the TV while it's up and a sharp eye's phone while they can look. */
  picture: JarPicture | null;
  /** Who has guessed: never what. */
  guessed: string[];
  /** Your own guess, to you alone. */
  mine: number | null;
  /** From the reveal on. `a` and `b`: each side's answer (null: nobody on it guessed). */
  shown: { n: number; guesses: Record<string, number>; a: number | null; b: number | null; won: 'a' | 'b' | null } | null;
  winner: 'a' | 'b' | null;
  /** How much longer a sharp eye's phone shows it than the TV. */
  lookMs: number;
  endsIn: number;
}

/** The middle guess: between the two in the middle when there's an even number of them, rounded. */
export function middle(guesses: number[]): number | null {
  if (!guesses.length) return null;
  const s = [...guesses].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 ? s[h]! : Math.round((s[h - 1]! + s[h]!) / 2);
}

/** `n` things, none touching: marbles piled from the bottom of the jar, the rest anywhere. */
export function layOut(kind: JarKind, n: number, rand: () => number): JarPicture {
  const at: JarPicture['at'] = [];
  const look = () => Math.floor(rand() * 6);
  if (kind === 'marbles') {
    // Rows from the bottom, each shifted by half a marble, with a little wobble.
    const [left, right, bottom] = [272, 728, JAR_H - 62];
    const step = JAR_R * 2 + 2;
    for (let row = 0; at.length < n; row++) {
      const shift = row % 2 ? step / 2 : 0;
      const spots: number[] = [];
      for (let x = left + shift; x <= right + 0.1; x += step) spots.push(x);
      // The top row isn't full: any of its places.
      while (spots.length > n - at.length) spots.splice(Math.floor(rand() * spots.length), 1);
      for (const x of spots) at.push([Math.round(x), Math.round(bottom - row * step * 0.87), look()]);
    }
    return { kind, at };
  }
  const [mx, my] = [48, 48];
  for (let gap = JAR_R * 2 + 8, tries = 0; at.length < n; tries++) {
    // Getting crowded: they may stand a little closer, but never touch.
    if (tries > 400) (gap = Math.max(JAR_R * 2 + 1, gap - 1)), (tries = 0), gap === JAR_R * 2 + 1 && rand() < 0.05 && at.splice(0);
    const x = Math.round(mx + rand() * (JAR_W - 2 * mx));
    const y = Math.round(my + rand() * (JAR_H - 2 * my));
    if (at.every(([ox, oy]) => Math.hypot(ox - x, oy - y) >= gap)) at.push([x, y, look()]), (tries = 0);
  }
  return { kind, at };
}

function deal(kinds: JarKind[], round: number, rand: () => number): JarPicture {
  const [lo, hi] = JAR_COUNTS[round]!;
  return layOut(kinds[round]!, lo + Math.floor(rand() * (hi - lo + 1)), rand);
}

const scoreOf = (d: Pick<JarData, 'rounds'>) => ({ a: d.rounds.filter((r) => r.won === 'a').length, b: d.rounds.filter((r) => r.won === 'b').length });
const guessing = (d: JarData) => d.phase === 'show' || d.phase === 'look' || d.phase === 'guess';
const all = (d: JarData) => [...d.eyes, ...d.crowd];

/** Everyone has guessed: a moment to change your mind, then the reveal. */
const closing = (d: JarData, now: number): JarData =>
  d.phase === 'guess' ? { ...d, until: all(d).every((k) => d.guesses[k] !== undefined) ? Math.min(d.limit, now + JAR_CLOSE_MS) : d.limit } : d;

function reveal(d: JarData, now: number): JarData {
  const n = d.picture.at.length;
  const off = (g: number) => Math.abs(g - n);
  const answer = (side: string[]) => middle(side.flatMap((k) => d.guesses[k] ?? []));
  const [a, b] = [answer(d.eyes), answer(d.crowd)];
  // Saying nothing misses by all of them.
  const miss = { a: a === null ? n : off(a), b: b === null ? n : off(b) };
  const won = a === null && b === null ? null : b === null || (a !== null && miss.a < miss.b) ? 'a' : a === null || miss.b < miss.a ? 'b' : null;
  return { ...d, phase: 'reveal', until: now + JAR_REVEAL_MS, answers: { a, b }, rounds: [...d.rounds, { won, miss }] };
}

/** Who has won, once enough rounds are done. */
function winnerOf(d: JarData): 'a' | 'b' | null {
  const { a, b } = scoreOf(d);
  if (a >= JAR_TO_WIN || b >= JAR_TO_WIN) return a > b ? 'a' : 'b';
  if (d.rounds.length < JAR_ROUNDS) return null;
  if (a !== b) return a > b ? 'a' : 'b';
  const miss = (side: 'a' | 'b') => d.rounds.reduce((sum, r) => sum + r.miss[side], 0);
  return miss('a') < miss('b') ? 'a' : 'b';
}

export const marblejar: Minigame<JarData, JarMessage> = {
  id: 'marblejar',
  name: 'Marble Jar',
  how: 'How many are in the jar? One or two sharp eyes against the whole crowd. The closer side takes the round.',
  controls: 'Type how many',
  tips: [
    'Your side’s answer is the middle of its guesses, so one wild guess won’t sink a crowd.',
    'Sharp eyes, your own phone keeps the picture a little longer than the TV.',
    'Two sharp eyes? Your answer is halfway between your guesses, so talk it over.',
    'Change your guess as often as you like until time’s up.',
    'First side to win 3 rounds. After 5, whoever’s ahead, or was closer overall.',
  ],
  players: { min: 3, max: 24 },
  round: false,
  duel: false,
  sides: {
    shape: 'few',
    a: { one: 'Sharp Eye', many: 'Sharp Eyes', how: 'Guess how many, closer than the crowd does. Your phone shows you the picture for longer.' },
    b: { one: 'Guesser', many: 'Guessers', how: 'Watch the TV and guess how many. Your side’s answer is the middle of all your guesses.' },
  },
  runsOn: 'server',

  start(players, ctx, sides) {
    const keys = players.map((p) => p.key);
    // The jar first, as the name says, then the rest in any order, and the jar again to finish.
    const rest: JarKind[] = JAR_KINDS.filter((k) => k !== 'marbles');
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.rand() * (i + 1));
      [rest[i], rest[j]] = [rest[j]!, rest[i]!];
    }
    const kinds: JarKind[] = ['marbles', ...rest, 'marbles'];
    return {
      eyes: sides?.a ?? keys.slice(0, 1),
      crowd: sides?.b ?? keys.slice(1),
      kinds,
      round: 0,
      phase: 'show',
      until: ctx.now.getTime() + JAR_SHOW_MS,
      limit: 0,
      picture: deal(kinds, 0, ctx.rand),
      guesses: {},
      rounds: [],
      answers: null,
      winner: null,
    };
  },

  parse(raw) {
    const m = raw as { t?: unknown; n?: unknown } | null;
    return m?.t === 'guess' && Number.isInteger(m.n) && (m.n as number) >= 1 && (m.n as number) <= JAR_MAX ? { t: 'guess', n: m.n as number } : null;
  },

  apply(d, seat, msg, ctx) {
    if (!all(d).includes(seat)) return { error: 'You’re not in this one.' };
    // A guess just after time's up: let go quietly.
    if (!guessing(d) || d.guesses[seat] === msg.n) return { data: d };
    return { data: closing({ ...d, guesses: { ...d.guesses, [seat]: msg.n } }, ctx.now.getTime()) };
  },

  leave(d, seat, ctx) {
    const now = ctx.now.getTime();
    const next: JarData = { ...d, eyes: d.eyes.filter((k) => k !== seat), crowd: d.crowd.filter((k) => k !== seat) };
    if (d.phase === 'end' || d.phase === 'done') return next;
    if (!next.eyes.length || !next.crowd.length) return { ...next, phase: 'end', until: now + JAR_END_MS, winner: next.eyes.length ? 'a' : 'b' };
    // Mid-reveal the guesses stay, so the TV finishes what it's showing.
    if (d.phase === 'reveal') return next;
    const { [seat]: _gone, ...guesses } = d.guesses;
    return closing({ ...next, guesses }, now);
  },

  deadline: (d) => (d.phase === 'done' ? null : d.until),

  timeout(d, ctx) {
    const now = ctx.now.getTime();
    if (d.phase === 'done' || now < d.until) return null;
    if (d.phase === 'show') return { ...d, phase: 'look', until: now + lookMs(d.eyes.length, d.crowd.length) };
    if (d.phase === 'look') return closing({ ...d, phase: 'guess', limit: now + JAR_GUESS_MS }, now);
    if (d.phase === 'guess') return reveal(d, now);
    if (d.phase === 'end') return { ...d, phase: 'done' };
    const winner = winnerOf(d);
    if (winner) return { ...d, phase: 'end', until: now + JAR_END_MS, winner };
    const round = d.round + 1;
    return { ...d, round, phase: 'show', until: now + JAR_SHOW_MS, picture: deal(d.kinds, round, ctx.rand), guesses: {}, answers: null };
  },

  view(d, looking): JarView {
    const secret = guessing(d);
    const sees = (d.phase === 'show' && looking.tv) || ((d.phase === 'show' || d.phase === 'look') && looking.seat !== null && d.eyes.includes(looking.seat));
    return {
      phase: d.phase,
      round: d.round,
      kind: d.kinds[d.round]!,
      eyes: d.eyes,
      crowd: d.crowd,
      score: scoreOf(d),
      picture: sees ? d.picture : null,
      guessed: secret ? Object.keys(d.guesses) : [],
      mine: looking.seat === null ? null : (d.guesses[looking.seat] ?? null),
      shown: secret || !d.answers ? null : { n: d.picture.at.length, guesses: d.guesses, ...d.answers, won: d.rounds.at(-1)?.won ?? null },
      winner: d.winner,
      lookMs: lookMs(d.eyes.length, d.crowd.length),
      endsIn: d.phase === 'done' ? 0 : Math.max(0, d.until - looking.now),
    };
  },

  result: (d) => (d.phase === 'done' && d.winner ? sidePlaces({ a: d.eyes, b: d.crowd }, d.winner) : null),
};
