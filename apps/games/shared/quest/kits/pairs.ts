/**
 * Half against half, by pairs (docs/quest.md, "Half against half"): each match is one person
 * from red (`a`) against one from blue (`b`), and the side that wins the most matches wins.
 * The minigames that pair people up use this; it knows none of them. No React.
 *
 * - **Uneven sides:** there are as many matches as people on the bigger side, each still one
 *   against one, so either side can win them all. A computer plays for each person the
 *   smaller side is missing, and a match it wins counts for that side.
 * - **Level on matches:** the side that got to that many first. Both at the same moment, or
 *   nobody won any: a coin toss. So there's always a winner, and nobody waits on a tie.
 * - **Leaving** is the game's own: a computer takes their board, or they lose the match. A
 *   side that's all gone loses.
 */
import type { Sides } from '../minigame';

export type Side = 'a' | 'b';

export interface Match {
  /** Red's player and blue's; null for a computer player. */
  a: string | null;
  b: string | null;
  /** Who won it, once it's settled. A draw counts for neither. */
  won?: Side | 'draw';
  /** When it was settled (ms on any one clock), for who got there first. */
  at?: number;
}

/** How the side won: the most matches, level but there first, level and a coin toss, or everyone on the other side left. */
export interface SideWin {
  side: Side;
  by: 'matches' | 'first' | 'coin' | 'left';
}

export interface Pairs {
  a: string[];
  b: string[];
  matches: Match[];
  /** Once it's over. */
  won?: SideWin;
}

export interface PairsView extends Pairs {
  /** Matches each side has won so far. */
  wins: Record<Side, number>;
}

function shuffled<T>(xs: readonly T[], rand: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Everyone on a side against someone on the other, at random, or a computer when they run out. */
export function pairOff({ a, b }: Pick<Sides, 'a' | 'b'>, rand: () => number): Pairs {
  const [xs, ys] = [shuffled(a, rand), shuffled(b, rand)];
  return { a, b, matches: Array.from({ length: Math.max(a.length, b.length) }, (_, i) => ({ a: xs[i] ?? null, b: ys[i] ?? null })) };
}

export const winsOf = (matches: Match[]): Record<Side, number> => ({
  a: matches.filter((m) => m.won === 'a').length,
  b: matches.filter((m) => m.won === 'b').length,
});

export const pairsView = (p: Pairs): PairsView => ({ ...p, wins: winsOf(p.matches) });

/** A match settled; one that already is stays as it was. */
export const settleMatch = (p: Pairs, i: number, won: Side | 'draw', at: number): Pairs => ({
  ...p,
  matches: p.matches.map((m, j) => (j === i && !m.won ? { ...m, won, at } : m)),
});

export const sideGone = (p: Pairs): boolean => !p.a.length || !p.b.length;

/** Off their side; a computer has their seat, if the kit plays on. Once it's over, the matches stay as they ended. */
export function leavePairs(p: Pairs, seat: string): Pairs {
  const off = (k: string | null) => (k === seat ? null : k);
  const matches = p.won ? p.matches : p.matches.map((m): Match => (m.won ? m : { ...m, a: off(m.a), b: off(m.b) }));
  return { ...p, a: p.a.filter((k) => k !== seat), b: p.b.filter((k) => k !== seat), matches };
}

/** It's over: which side won. */
export function decide(p: Pairs, rand: () => number): Pairs {
  if (sideGone(p)) return { ...p, won: { side: p.a.length ? 'a' : 'b', by: 'left' } };
  const wins = winsOf(p.matches);
  if (wins.a !== wins.b) return { ...p, won: { side: wins.a > wins.b ? 'a' : 'b', by: 'matches' } };
  // Level: when each side got to that many is when it won its last one.
  const reached = (side: Side) => Math.max(...p.matches.filter((m) => m.won === side).map((m) => m.at ?? 0));
  if (wins.a && reached('a') !== reached('b')) return { ...p, won: { side: reached('a') < reached('b') ? 'a' : 'b', by: 'first' } };
  return { ...p, won: { side: rand() < 0.5 ? 'a' : 'b', by: 'coin' } };
}
