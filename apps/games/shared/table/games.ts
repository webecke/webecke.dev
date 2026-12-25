/**
 * Every table game's rules, by its game id (shared/games.ts). A table game is one played
 * at a shared table (shared/table/table.ts): online by a join code, against the computer,
 * or with friends on one phone. Adding one: write its rules (shared/table/rules.ts) and
 * list them here.
 */
import { chess } from '../chess-table';
import { connect4 } from '../connect4';
import { crowns } from '../crowns';
import { filler } from '../filler';
import { heist } from '../heist';
import { mahjong } from '../mahjong';
import { dots } from '../dots';
import { orbit } from '../orbit';
import { skyfleet } from '../skyfleet';
import { tidepool } from '../tidepool';
import { runeDuel } from '../runes';
import type { AnyRules } from './rules';

export const TABLE_GAMES = {
  chess,
  runes: runeDuel,
  orbit,
  tidepool,
  skyfleet,
  heist,
  crowns,
  mahjong,
  connect4,
  filler,
  dots,
} as const satisfies Record<string, AnyRules>;

export type TableGameId = keyof typeof TABLE_GAMES;
export const TABLE_GAME_IDS = Object.keys(TABLE_GAMES) as TableGameId[];

export function isTableGame(v: unknown): v is TableGameId {
  return typeof v === 'string' && Object.hasOwn(TABLE_GAMES, v);
}

export function rulesFor(id: TableGameId): AnyRules {
  return TABLE_GAMES[id];
}
