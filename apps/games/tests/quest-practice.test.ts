/**
 * Practice runs before a Quest minigame (src/games/quest/Practice.tsx): every listed
 * minigame plays on one phone alone by its own rules (src/games/quest/kits/practice-run.ts),
 * from dice of its own, and nothing in practice can reach the room.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Minigame } from '../shared/quest/minigame';
import { MINIGAMES } from '../shared/quest/minigames/index';
import { computerClue } from '../shared/quest/minigames/dial';
import { waddlesPuzzle } from '../shared/quest/minigames/waddles';
import type { RaceView } from '../shared/quest/kits/race';
import { CLUE_MAX, DIAL_MAX, tidyClue } from '../shared/tuned/online';
import { CARDS } from '../shared/tuned/cards';
import { PRACTICE_COMPUTER, practiceLooking, practiceSend, practiceStart, practiceTick } from '../src/games/quest/kits/practice-run';

const APP = resolve(__dirname, '..');
const T0 = Date.parse('2026-12-25T19:00:00Z');

/** The room's dice: a steady generator, as the room's tests use. */
function roomRand(start: number) {
  let seed = start;
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

const seedOf = (d: unknown) => (d as { seed?: number }).seed;
/** Who a practice run starts with: you, and for Dial the computer giving the clue. */
const practicePlayers = (game: Minigame) => (game.players.min > 2 ? ['ann', PRACTICE_COMPUTER] : ['ann']);

describe.each(Object.values(MINIGAMES).map((g) => [g.id, g] as const))('practice: %s', (_id, game) => {
  it('plays to the end on one phone, with its clock and nobody touching it', () => {
    const players = practicePlayers(game);
    let d = practiceStart(game, players, T0);
    let now = T0;
    for (let i = 0; i < 2000 && !game.result(d); i++) {
      for (const seat of ['ann', null]) expect(() => JSON.stringify(game.view(d, practiceLooking(seat, players, now, seat === null)))).not.toThrow();
      const due = game.deadline(d);
      expect(due, `${game.id} stalls in practice`).not.toBeNull();
      now = Math.max(now, due!);
      d = practiceTick(game, d, now);
    }
    expect(game.result(d)).not.toBeNull();
  });

  it('rolls its own dice, never the room’s', () => {
    // A minigame with a seed (its course, puzzle or show): practice's differs from the
    // real one's every time, and from one practice run to the next.
    if (seedOf(game.start([{ key: 'ann', name: 'Ann', picture: null }], { now: new Date(T0), rand: roomRand(7) })) === undefined) return;
    const practice = new Set<number>();
    for (let i = 1; i <= 50; i++) {
      const real = seedOf(game.start([{ key: 'ann', name: 'Ann', picture: null }, { key: 'ben', name: 'Ben', picture: null }], { now: new Date(T0), rand: roomRand(i) }));
      const mine = seedOf(practiceStart(game, ['ann'], T0));
      expect(mine).not.toBe(real);
      practice.add(mine!);
    }
    expect(practice.size).toBeGreaterThan(45);
  });
});

describe('practice by the rules', () => {
  it('takes a message as the room would, and turns down a bad one', () => {
    const game = MINIGAMES.quickdraw;
    let d = practiceStart(game, ['ann'], T0);
    d = practiceTick(game, d, game.deadline(d)!);
    const c = practiceSend(game, d, 'ann', { t: 'tap' }, game.deadline(d)! - 1000);
    expect('data' in c && game.view(c.data, practiceLooking('ann', ['ann'], T0))).toMatchObject({ done: true });
    expect(practiceSend(game, d, 'ann', { t: 'nonsense' }, T0)).toEqual({ error: 'That didn’t make sense.' });
  });

  it('gives a speed duel the game’s own computer player', () => {
    const d = practiceStart(MINIGAMES.connect4, ['ann'], T0) as { tables: { seats: (string | null)[] }[] };
    expect(d.tables).toHaveLength(1);
    expect([...d.tables[0]!.seats].sort()).toEqual(['ann', null].sort());
  });

  it('checks a puzzle race’s answer here', () => {
    const game = MINIGAMES.waddles;
    let d = practiceStart(game, ['ann'], T0);
    d = practiceTick(game, d, game.deadline(d)!);
    expect(practiceSend(game, d, 'ann', { t: 'solve', answer: [0, 0, 0, 0, 0, 0] }, T0 + 4000)).toHaveProperty('error');
    const z = waddlesPuzzle((d as { seed: number }).seed);
    const c = practiceSend(game, d, 'ann', { t: 'solve', answer: z.solution.map((col, row) => row * z.size + col) }, T0 + 4000);
    expect('data' in c && (game.view(c.data, practiceLooking('ann', ['ann'], T0 + 4000)) as RaceView).you).toEqual({ score: 1, finished: true });
  });
});

describe('Dial’s computer clue', () => {
  it('is a clue the rules take, for every card and signal', () => {
    for (const card of CARDS)
      for (let signal = 0; signal <= DIAL_MAX; signal++) {
        const clue = computerClue(card, signal);
        expect(tidyClue(clue)).toBe(clue);
        expect(clue.length).toBeLessThanOrEqual(CLUE_MAX);
        expect(clue).not.toMatch(/\d/);
      }
  });
});

describe('practice reaches nobody', () => {
  // It's given no `send` and no stream (PracticeProps), and its files never touch the room.
  const FILES = ['src/games/quest/Practice.tsx', 'src/games/quest/kits/practice.tsx', 'src/games/quest/kits/practice-run.ts'];
  it.each(FILES)('%s', (file) => {
    const src = readFileSync(join(APP, file), 'utf8');
    expect(src).not.toMatch(/from '[./]*\/party\/(stream|online)'|shared\/party\/online|\bact\(|\.stream\b|WebSocket|fetch\(/);
  });
});
