/**
 * Every game in the app and its family, for the page and the Worker alike. No React.
 *
 * A game's id is the name its code, storage and API use: its API is `/api/<id>/…`. It's
 * the same as the page's address except for Waddles, whose code says `waddle`.
 * The page's list (src/games/index.ts) adds each game's name, icon and look; the
 * Worker's (worker/games.ts) adds its API.
 */

/**
 * - puzzle: a puzzle each day (Waddles has levels too), each game with its own rules;
 *   Rounds is cases to solve, one decision at a time; Spellweave is a map of levels.
 * - arcade: endless runs for the best score of the day; one handler and table for all.
 * - turn-based: two people taking turns, by a link to the game, with watchers and records.
 * - party: a room of people on their own phones, by a join code, with a host.
 * - versus: 2 to 4 players head to head. Most sit at a shared table (shared/table/):
 *   online by a join code, against computer players, or with friends on one phone;
 *   Goat Sumo is played live on one phone.
 */
export const FAMILIES = ['puzzle', 'arcade', 'turn-based', 'party', 'versus'] as const;
export type Family = (typeof FAMILIES)[number];

export const FAMILY_NAMES: Record<Family, string> = { puzzle: 'Puzzle', arcade: 'Arcade', 'turn-based': 'Turn based', party: 'Party', versus: 'Versus' };

/** Every game, by id, and its family, in the front page's order. Adding a game starts here. */
export const GAME_FAMILIES = {
  waddle: 'puzzle',
  birdle: 'puzzle',
  rounds: 'puzzle',
  weave: 'puzzle',
  dash: 'arcade',
  parry: 'arcade',
  slinger: 'arcade',
  tiles: 'arcade',
  chess: 'turn-based',
  mafia: 'party',
  undertow: 'party',
  tack: 'turn-based',
  runes: 'versus',
  sumo: 'versus',
  orbit: 'versus',
  tidepool: 'versus',
  skyfleet: 'versus',
  heist: 'versus',
  crowns: 'versus',
  royale: 'versus',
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
