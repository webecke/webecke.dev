// The front page's sections by player count (src/games/players.ts).
import { describe, expect, it } from 'vitest';
import { groupOf, grouped, playersLabel } from '../src/games/players';

describe('sections by player count', () => {
  it('puts a game where the most people who can play it fit', () => {
    expect(groupOf({ min: 1, max: 1 })).toBe('solo');
    expect(groupOf({ min: 1, max: 2 })).toBe('two');
    expect(groupOf({ min: 2, max: 2 })).toBe('two');
    expect(groupOf({ min: 1, max: 4 })).toBe('four');
    expect(groupOf({ min: 3, max: 3 })).toBe('four');
    expect(groupOf({ min: 4, max: 20 })).toBe('party');
    expect(groupOf({ min: 5, max: 5 })).toBe('party');
  });

  it('says how many play', () => {
    expect(playersLabel({ min: 1, max: 1 })).toBe('1 player');
    expect(playersLabel({ min: 2, max: 2 })).toBe('2 players');
    expect(playersLabel({ min: 1, max: 4 })).toBe('1–4 players');
  });

  it('keeps sections in order and games in their own order, and leaves out empty ones', () => {
    const games = [
      { id: 'a', players: { min: 2, max: 2 } },
      { id: 'b', players: { min: 1, max: 1 } },
      { id: 'c', players: { min: 1, max: 2 } },
      { id: 'd', players: { min: 4, max: 20 } },
    ];
    expect(grouped(games).map((s) => [s.group, s.games.map((g) => g.id)])).toEqual([
      ['solo', ['b']],
      ['two', ['a', 'c']],
      ['party', ['d']],
    ]);
  });
});
