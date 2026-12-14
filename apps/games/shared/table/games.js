/**
 * Every table game's rules, by its game id (shared/games.ts). A table game is one played
 * at a shared table (shared/table/room.ts): online by a join code, against the computer,
 * or with friends on one phone. Adding one: write its rules (shared/table/rules.ts) and
 * list them here.
 */
import { runeDuel } from '../runes';
export const TABLE_GAMES = {
    runes: runeDuel,
};
export const TABLE_GAME_IDS = Object.keys(TABLE_GAMES);
export function isTableGame(v) {
    return typeof v === 'string' && Object.hasOwn(TABLE_GAMES, v);
}
export function rulesFor(id) {
    return TABLE_GAMES[id];
}
