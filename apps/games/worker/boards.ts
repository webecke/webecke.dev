/**
 * Reading a leader-bird board in the Worker. Each game ranks its board with its own query
 * (`Ranking`); these run it the same way for every game: the top of the board, and where
 * one person is on it.
 */
import { BOARD_SIZE, type Leaderboard, type RankedEntry } from '../shared/boards';

/**
 * SQL that defines a table named `ranked`, with a `userId` and a `rank` (1 for the top)
 * for each person on the board, and whatever else the game shows. It binds `args` as ?1,
 * ?2 and so on; the queries here bind theirs after.
 */
export interface Ranking {
  sql: string;
  args: unknown[];
}

/**
 * Where one person is on a board, or null if they're not on it. On a board where someone
 * can have more than one row (Waddles' best tries), their highest.
 */
export async function rankOf<R>(db: D1Database, ranking: Ranking, userId: string): Promise<R | null> {
  return db
    .prepare(`${ranking.sql} select * from ranked where userId = ?${ranking.args.length + 1} order by rank limit 1`)
    .bind(...ranking.args, userId)
    .first<R>();
}

/** A board as the page gets it: the top `BOARD_SIZE`, and where `userId` is. */
export async function readBoard<R extends RankedEntry, E extends RankedEntry>(
  db: D1Database,
  board: string,
  ranking: Ranking,
  userId: string,
  entry: (row: R) => E,
): Promise<Leaderboard<E>> {
  const { results } = await db
    .prepare(`${ranking.sql} select * from ranked order by rank limit ?${ranking.args.length + 1}`)
    .bind(...ranking.args, BOARD_SIZE)
    .all<R>();
  const me = await rankOf<R>(db, ranking, userId);
  return { board, entries: results.map(entry), me: me ? entry(me) : null };
}
