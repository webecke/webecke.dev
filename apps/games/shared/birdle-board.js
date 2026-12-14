/**
 * Birdle's leaderboards: what the page sends and gets back.
 *
 * Boards: "daily:<yyyy-mm-dd>" (that day's word: winners first, by fewest tries, then
 * fastest, then whoever finished first) and "wins" (every day's word: most wins, then
 * fewest tries on average). Only each person's first finished result for a day counts,
 * and only while that day is open (the day before to the day after, as for Waddles).
 * What every game's boards share is in shared/boards.ts.
 */
import { dailyBoardDay } from './boards';
/** "wins" or "daily:2026-12-13" (a real date), or null. */
export function parseBirdleBoard(name) {
    if (name === 'wins')
        return { kind: 'wins' };
    const day = dailyBoardDay(name);
    return day ? { kind: 'daily', day } : null;
}
