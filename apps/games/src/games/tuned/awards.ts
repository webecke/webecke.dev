/** Tuned In's awards at the end of a game, worked out from its rounds. No React: the tests check them. */
import { TOP_POINTS, type RoundResult } from '../../../shared/tuned/online';

export interface TunedAward {
  id: 'clue' | 'ear' | 'lost';
  /** Seat keys: whoever won it may have left since. */
  key: string;
  name: string;
  detail: string;
}

/**
 * - **Clue of the night**: the clue that put the room closest to the signal, on average.
 * - **Golden ear**: the most needles right on it (then the most points from needles).
 * - **Lost in space**: the needle that landed furthest away, if it scored nothing.
 * Each is left out when nobody earned it.
 */
export function tunedAwards(history: readonly RoundResult[]): TunedAward[] {
  const awards: TunedAward[] = [];
  const off = (r: RoundResult, at: number) => Math.abs(at - r.signal);

  const clues = history
    .filter((r) => r.clue !== null && r.giverPoints > 0)
    .map((r) => ({ r, off: r.needles.reduce((sum, n) => sum + off(r, n.at), 0) / r.needles.length }))
    .sort((a, b) => b.r.giverPoints - a.r.giverPoints || a.off - b.off);
  const best = clues[0]?.r;
  if (best) awards.push({ id: 'clue', key: best.giver, name: best.giverName, detail: `“${best.clue}”` });

  const ears = new Map<string, { name: string; hits: number; points: number }>();
  for (const n of history.flatMap((r) => r.needles)) {
    const e = ears.get(n.key) ?? { name: n.name, hits: 0, points: 0 };
    ears.set(n.key, { name: n.name, hits: e.hits + (n.points === TOP_POINTS ? 1 : 0), points: e.points + n.points });
  }
  const ear = [...ears].sort(([, a], [, b]) => b.hits - a.hits || b.points - a.points)[0];
  if (ear && ear[1].hits > 0) awards.push({ id: 'ear', key: ear[0], name: ear[1].name, detail: `Locked on ${ear[1].hits === 1 ? 'once' : ear[1].hits === 2 ? 'twice' : `${ear[1].hits} times`}` });

  const lost = history
    .flatMap((r) => r.needles.filter((n) => n.points === 0).map((n) => ({ r, n })))
    .sort((a, b) => off(b.r, b.n.at) - off(a.r, a.n.at))[0];
  if (lost) awards.push({ id: 'lost', key: lost.n.key, name: lost.n.name, detail: lost.r.clue ? `Way off on “${lost.r.clue}”` : 'Way off the signal' });
  return awards;
}
