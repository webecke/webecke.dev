/** Chess: types and limits used by both the page (src/games/chess/) and the Worker (worker/chess.ts). */
/** The choices on the start screen. Any minutes and increment within the limits below work. */
export const TIME_CONTROLS = [
    { label: '3 min', minutes: 3, increment: 0 },
    { label: '3 min + 2 sec', minutes: 3, increment: 2 },
    { label: '5 min', minutes: 5, increment: 0 },
    { label: '10 min', minutes: 10, increment: 0 },
    { label: '15 min + 10 sec', minutes: 15, increment: 10 },
    { label: '30 min', minutes: 30, increment: 0 },
    { label: '60 min', minutes: 60, increment: 0 },
];
export const MAX_CLOCK_MINUTES = 180;
export const MAX_INCREMENT_SECONDS = 60;
/** "10 min", "15 min + 10 sec": how a game's time control reads. */
export function timeControlLabel(t) {
    if (!t)
        return 'No clock';
    return t.increment ? `${t.minutes} min + ${t.increment} sec` : `${t.minutes} min`;
}
/** A waiting game nobody joined within this long drops out of the lobby. */
export const WAITING_EXPIRES_MS = 24 * 60 * 60 * 1000;
/** Most games one person can have going (waiting or active) at once. */
export const MAX_OPEN_GAMES = 20;
/** Longest game, in moves by either side; past this it's recorded as a draw. */
export const MAX_PLY = 600;
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
