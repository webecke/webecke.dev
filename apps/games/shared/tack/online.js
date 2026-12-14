/**
 * Tack online: what the page and the Worker send each other. Each game lives in its own
 * Durable Object (worker/tack/), which the page talks to over a WebSocket; the lobby and
 * everyone's win/loss records are in the app's database.
 */
import { isLevel } from './ai';
import { isVariant } from './rules';
/** The page's message, or null if it isn't one. */
export function parseClientMessage(raw) {
    if (typeof raw !== 'string' || raw.length > 200)
        return null;
    let m;
    try {
        m = JSON.parse(raw);
    }
    catch {
        return null;
    }
    if (!m || typeof m !== 'object')
        return null;
    const { t, cell, ply } = m;
    if (t === 'join' || t === 'resign' || t === 'rematch' || t === 'cancel')
        return { t };
    if (t === 'move' && Number.isInteger(cell) && Number.isInteger(ply))
        return { t, cell: cell, ply: ply };
    return null;
}
/** Game ids: 10 letters and digits that can't be mixed up (no 0/o, 1/l/i). */
export const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export const ID_LENGTH = 10;
export const isGameId = (id) => id.length === ID_LENGTH && [...id].every((c) => ID_ALPHABET.includes(c));
export const isSidePick = (v) => v === 'X' || v === 'O' || v === 'random';
/** How many waiting or active games one person may have at once. */
export const MAX_OPEN_GAMES = 20;
/** The lobby stops showing a game nobody joined after this long (its link still works). */
export const WAITING_SHOWN_MS = 2 * 24 * 60 * 60 * 1000;
/** …and a game nobody has moved in after this long. */
export const ACTIVE_SHOWN_MS = 14 * 24 * 60 * 60 * 1000;
export const emptyTally = () => ({ wins: 0, losses: 0, draws: 0 });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** The result the page sent, or null if it isn't one (whether the moves add up is checked separately). */
export function parseComputerResult(body) {
    if (!body || typeof body !== 'object')
        return null;
    const { id, variant, level, mark, moves, forfeit } = body;
    if (typeof id !== 'string' || !UUID.test(id))
        return null;
    if (!isVariant(variant) || !isLevel(level) || (mark !== 'X' && mark !== 'O'))
        return null;
    if (!Array.isArray(moves) || moves.length > 81 || !moves.every((m) => Number.isInteger(m)))
        return null;
    if (forfeit !== undefined && typeof forfeit !== 'boolean')
        return null;
    return { id, variant, level, mark, moves: moves, ...(forfeit && { forfeit: true }) };
}
