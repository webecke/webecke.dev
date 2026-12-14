/**
 * How many people play each game, and the front page's sections: one per game type
 * (shared/games.ts), each with its games by how many can play. No React.
 */
import { GAME_TYPES, GAME_TYPE_OF, type GameId, type GameType } from '../../shared/games';

/** How many people can play a game at once: 1 at least when one can play the computer. */
export interface Players {
  min: number;
  max: number;
  /** Computer players can join a real game, as opponents or crewmates (practice doesn't count). */
  computer?: boolean;
}

/** "1 player", "2 players", "1–4 players". */
export function playersLabel({ min, max }: Players): string {
  if (min === max) return `${min} ${min === 1 ? 'player' : 'players'}`;
  return `${min}–${max} players`;
}

/**
 * The front page's sections: every game type in order, leaving out empty ones. Within a
 * type, games go by the most who can play (fewest first), then in the order given.
 */
export function byType<T extends { id: GameId; players: Players }>(games: readonly T[]): { type: GameType; games: T[] }[] {
  return GAME_TYPES.map((type) => ({
    type,
    games: games
      .filter((g) => GAME_TYPE_OF[g.id] === type)
      .map((g, i) => ({ g, i }))
      .sort((a, b) => a.g.players.max - b.g.players.max || a.i - b.i)
      .map(({ g }) => g),
  })).filter((s) => s.games.length > 0);
}
