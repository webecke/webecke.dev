/**
 * Table games online: what the page and the table's Durable Object (worker/table/) send
 * each other. A table is joined by a 4-letter code, the same kind as Mafia's. The table
 * sends everyone the table as *they* may see it after every change; the page sends one
 * of these messages. Seats are known by number; account ids never reach the page.
 */
import { BOT_LEVELS } from './rules';
import { isTableGame } from './games';
export { CODE_ALPHABET, CODE_LENGTH, isCode, normalizeCode } from '../mafia/online';
/** The page's message, or null if it isn't one. Moves and settings are checked by the game's rules. */
export function parseClientMessage(raw) {
    if (typeof raw !== 'string' || raw.length > 8000)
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
    const o = m;
    switch (o.t) {
        case 'join':
        case 'leave':
        case 'start':
        case 'resign':
        case 'again':
        case 'lobby':
        case 'cancel':
            return { t: o.t };
        case 'bot':
            return BOT_LEVELS.includes(o.level) ? { t: 'bot', level: o.level } : null;
        case 'remove':
            return Number.isInteger(o.seat) && o.seat >= 0 && o.seat < 8 ? { t: 'remove', seat: o.seat } : null;
        case 'options':
            return 'options' in o ? { t: 'options', options: o.options } : null;
        case 'move':
            return 'move' in o ? { t: 'move', move: o.move } : null;
        default:
            return null;
    }
}
/** A table's code may start a new table after this long without a change. Turn-by-turn games last longer than an evening. */
export const CODE_REUSE_MS = 30 * 24 * 60 * 60 * 1000;
/** How many unfinished tables one person may host at once, per game. */
export const MAX_HOSTED = 8;
export function isTableGameId(v) {
    return isTableGame(v);
}
