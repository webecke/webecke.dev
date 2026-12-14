/**
 * Every game in the app and its family, for the page and the Worker alike. No React.
 *
 * A game's id is the name its code, storage and API use: its API is `/api/<id>/…`. It's
 * the same as the page's address except for Waddles, whose code says `waddle`.
 * The page's list (src/games/index.ts) adds each game's name, icon and look; the
 * Worker's (worker/games.ts) adds its API.
 */

/**
 * - puzzle: a puzzle each day (Waddles has levels too), each game with its own rules.
 * - arcade: endless runs for the best score of the day; one handler and table for all.
 * - turn-based: two people taking turns, by a link to the game, with watchers and records.
 * - party: a room of people on their own phones, by a join code, with a host.
 */
export const FAMILIES = ['puzzle', 'arcade', 'turn-based', 'party'] as const;
export type Family = (typeof FAMILIES)[number];

export const FAMILY_NAMES: Record<Family, string> = { puzzle: 'Puzzle', arcade: 'Arcade', 'turn-based': 'Turn based', party: 'Party' };

/** Every game, by id, and its family, in the front page's order. Adding a game starts here. */
export const GAME_FAMILIES = {
  waddle: 'puzzle',
  birdle: 'puzzle',
  dash: 'arcade',
  parry: 'arcade',
  slinger: 'arcade',
  tiles: 'arcade',
  chess: 'turn-based',
  mafia: 'party',
  undertow: 'party',
  tack: 'turn-based',
} as const satisfies Record<string, Family>;

export type GameId = keyof typeof GAME_FAMILIES;
export const GAME_IDS = Object.keys(GAME_FAMILIES) as GameId[];

export function isGameId(id: unknown): id is GameId {
  return typeof id === 'string' && Object.hasOwn(GAME_FAMILIES, id);
}

/** The games in a family, in the order above. */
export function gamesIn(family: Family): GameId[] {
  return GAME_IDS.filter((id) => GAME_FAMILIES[id] === family);
}
