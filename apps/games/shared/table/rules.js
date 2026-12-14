/**
 * What a table game is: the rules one game gives the shared table (shared/table/room.ts),
 * which does everything else. No React.
 *
 * A table is a game for 2 to 4 seats, played online by a join code (a Durable Object per
 * table, worker/table/), against the computer, or with friends on one phone. Each seat is a
 * person or a computer player. The table handles the lobby, seats, who's online, rematches,
 * records and the clock; the rules handle only the game itself:
 *
 * - `start` deals a new game for this many seats.
 * - `move` applies one seat's move, or refuses it. Moves can come in any order: a game where
 *   everyone picks at once takes each seat's pick as it comes and resolves when the last is in.
 * - `view` is the game as one seat may see it (null: a watcher), with nothing hidden leaking.
 * - `toAct` is who has to move now; `result` says how it ended, once it has.
 * - `deadline` and `timeout` run a game's own clock (a turn timer), if it has one.
 * - `bot` is a computer player's move.
 *
 * Every function is pure: it returns new state and never changes what it's given, so the
 * same rules run in the Durable Object and in the page.
 */
export const BOT_LEVELS = ['easy', 'medium', 'hard'];
