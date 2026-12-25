/**
 * Gambit Grove's computer players: six woodland coaches, from one who still leaves
 * pieces lying around to one who rarely slips. Each plays from the position alone, with
 * our engine (engine.ts). No React.
 */
import { Position } from './engine';
import { positionOf, type GameLine } from './coach';

import type { BotId } from './names';

export type { BotId } from './names';

export interface Bot {
  id: BotId;
  name: string;
  /** Its picture (a lucide animal, drawn by the page). */
  animal: 'rabbit' | 'turtle' | 'squirrel' | 'cat' | 'panda' | 'bird';
  level: number;
  /** How strong, in words. */
  strength: string;
  blurb: string;
  /** What it says when the game starts, and when it wins or loses. */
  hello: string;
  win: string;
  lose: string;
}

export const BOTS: Bot[] = [
  {
    id: 'pip',
    name: 'Pip',
    animal: 'rabbit',
    level: 1,
    strength: 'Beginner',
    blurb: 'Just learned how the pieces move. Leaves things hanging all the time.',
    hello: 'Hi! I just learned chess. Be gentle?',
    win: 'I won?! I can’t believe it!',
    lose: 'Good game! You saw things I didn’t.',
  },
  {
    id: 'clover',
    name: 'Clover',
    animal: 'turtle',
    level: 2,
    strength: 'Novice',
    blurb: 'Slow and steady. Sees simple captures, misses most tactics.',
    hello: 'Let’s take it slow and steady.',
    win: 'Slow and steady wins again.',
    lose: 'Well played. You were quicker than me.',
  },
  {
    id: 'hazel',
    name: 'Hazel',
    animal: 'squirrel',
    level: 3,
    strength: 'Casual',
    blurb: 'Grabs anything left loose, but sometimes forgets her own pieces.',
    hello: 'Leave something loose and I’ll grab it!',
    win: 'Gathered up a win!',
    lose: 'You hid your pieces well. Nice game.',
  },
  {
    id: 'juno',
    name: 'Juno',
    animal: 'cat',
    level: 4,
    strength: 'Club player',
    blurb: 'Patient and sharp. Punishes loose pieces and simple slips.',
    hello: 'I’ll wait for you to slip.',
    win: 'Patience pays.',
    lose: 'Impressive. You didn’t give me a chance.',
  },
  {
    id: 'bruno',
    name: 'Bruno',
    animal: 'panda',
    level: 5,
    strength: 'Strong',
    blurb: 'Calm and solid. Sees a few moves ahead and plays good plans.',
    hello: 'A calm game, then. Show me your plans.',
    win: 'A solid game from me. Keep practicing!',
    lose: 'Excellent! That was a real fight.',
  },
  {
    id: 'wren',
    name: 'Old Wren',
    animal: 'bird',
    level: 6,
    strength: 'Expert',
    blurb: 'The grove’s oldest player. Thinks deeply and rarely misses anything.',
    hello: 'Many have tried. Let us see your best.',
    win: 'A good effort. Study the key moments.',
    lose: 'Remarkable. You have learned a great deal.',
  },
];

export const botById = (id: string): Bot | undefined => BOTS.find((b) => b.id === id);

interface Strength {
  /** Score each move this many plies deep, then add noise (weak bots). */
  depth?: number;
  /** About how far off (centipawns) its judgment is. */
  noise?: number;
  /** The chance it plays a random move instead. */
  wild?: number;
  /** Search this long instead (strong bots). */
  timeMs?: number;
}

const STRENGTH: Record<BotId, Strength> = {
  pip: { depth: 1, noise: 220, wild: 0.22 },
  clover: { depth: 1, noise: 110, wild: 0.08 },
  hazel: { depth: 2, noise: 60, wild: 0.03 },
  juno: { depth: 3, noise: 25 },
  bruno: { timeMs: 700 },
  wren: { timeMs: 1800 },
};

/** A random number from about -1 to 1, bunched near 0. */
const wobble = (rand: () => number) => (rand() + rand() + rand() - 1.5) / 1.5;

/** The bot's move in this game, in UCI, or null if it has none. */
export function botMove(line: GameLine, id: BotId, rand: () => number = Math.random): string | null {
  const pos = positionOf(line);
  return botMoveIn(pos, id, rand);
}

export function botMoveIn(pos: Position, id: BotId, rand: () => number = Math.random): string | null {
  const s = STRENGTH[id];
  const legal = pos.legalUci();
  if (!legal.length) return null;
  if (legal.length === 1) return legal[0];
  if (s.wild && rand() < s.wild) {
    // A slip: any move that doesn't hang a mate in one, if it can help it.
    return legal[Math.floor(rand() * legal.length)];
  }
  if (s.depth) {
    const scored = pos.scoreMoves(s.depth, { timeMs: 1500 });
    if (!scored.length) return legal[0];
    let best = scored[0].move;
    let bestScore = -Infinity;
    for (const { move, score } of scored) {
      const v = score + wobble(rand) * (s.noise ?? 0);
      if (v > bestScore) {
        bestScore = v;
        best = move;
      }
    }
    return best;
  }
  // Strong bots: a little variety in the opening, then their best.
  if (pos.full <= 6) {
    const scored = pos.scoreMoves(2, { timeMs: 600 });
    const top = scored[0]?.score ?? 0;
    const near = scored.filter((m) => m.score >= top - 18);
    if (near.length) return near[Math.floor(rand() * near.length)].move;
  }
  return pos.search({ timeMs: s.timeMs ?? 800 }).move ?? legal[0];
}

/** A seeded random number source (for tests and the puzzle maker). */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
