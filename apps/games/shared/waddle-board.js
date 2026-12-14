/**
 * Waddles' leaderboards: what the page sends and gets back, and the checks both sides use.
 *
 * Boards: "furthest" (highest level solved), "level:<n>" and "daily:<yyyy-mm-dd>"
 * (fastest times). Only each person's first solve of a round counts on a time board: one
 * with super penguin and one "organic" (without it). That first solve gets a time if it
 * was in 3-lives mode without a hint, however many lives were lost; a Relaxed or hinted
 * first solve uses up that turn, and replays never count. Every solve of a level counts
 * toward "furthest". Times come from the phone's clock.
 *
 * A time board shows every run (each person's faster of their two) or only organic ones
 * (`?without=super`). On the page these are the "leader birds". What every game's boards
 * share (the day, the clock, how a board comes back) is in shared/boards.ts.
 */
import { dailyBoardDay } from './boards';
export const MAX_LEVEL = 99_999;
/** "level:12" or "daily:2026-12-13", or null if it's neither. */
export function parseRound(key) {
    if (typeof key !== 'string')
        return null;
    const level = key.match(/^level:([1-9]\d{0,4})$/);
    if (level)
        return { kind: 'level', level: Number(level[1]) };
    const day = dailyBoardDay(key);
    return day ? { kind: 'daily', day } : null;
}
/** Whether a first solve gets a time on the board, and why not. */
export function countsForTime(report) {
    if (report.mode !== 'lives')
        return { counted: false, reason: 'relaxed' };
    if (report.hinted)
        return { counted: false, reason: 'hinted' };
    return { counted: true };
}
