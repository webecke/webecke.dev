// The front page's sections by game type, and how many play (src/games/players.ts).
import { describe, expect, it } from 'vitest';
import { GAME_IDS, GAME_TYPE_OF, type GameId } from '../shared/games';
import { byType, playersLabel } from '../src/games/players';

const game = (id: GameId, min: number, max: number) => ({ id, players: { min, max } });

describe('the front page by game type', () => {
  it('says how many play', () => {
    expect(playersLabel({ min: 1, max: 1 })).toBe('1 player');
    expect(playersLabel({ min: 2, max: 2 })).toBe('2 players');
    expect(playersLabel({ min: 1, max: 4 })).toBe('1–4 players');
  });

  it('keeps the types in order and leaves out empty ones', () => {
    const sections = byType([game('mafia', 4, 20), game('waddle', 1, 1), game('sumo', 1, 2)]);
    expect(sections.map((s) => [s.type, s.games.map((g) => g.id)])).toEqual([
      ['puzzle', ['waddle']],
      ['brawl', ['sumo']],
      ['party', ['mafia']],
    ]);
  });

  it('puts each type’s games by the most who can play, then in their own order', () => {
    const sections = byType([
      game('crowns', 1, 4),
      game('chess', 2, 2),
      game('tack', 1, 2),
      game('runes', 1, 4),
      game('mafia', 4, 20),
      game('undertow', 4, 12),
    ]);
    expect(sections.map((s) => s.games.map((g) => g.id))).toEqual([
      ['chess', 'tack', 'crowns', 'runes'],
      ['undertow', 'mafia'],
    ]);
  });

  it('shows every game once', () => {
    const all = byType(GAME_IDS.map((id) => game(id, 1, 1)));
    expect(all.flatMap((s) => s.games.map((g) => g.id)).sort()).toEqual([...GAME_IDS].sort());
    for (const s of all) for (const g of s.games) expect(GAME_TYPE_OF[g.id]).toBe(s.type);
  });
});
