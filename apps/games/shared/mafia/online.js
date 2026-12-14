/**
 * Mafia online: what the page and the Worker send each other. Each game lives in its own
 * Durable Object (worker/mafia/), which the page talks to over a WebSocket. The game
 * sends everyone the game as *they* may see it: your own role, your Mafia teammates if
 * you're in the Mafia, the dead's roles if the settings reveal them, and everything at the
 * end (or to a narrating host). Account ids never leave the Worker: players are known by a
 * short `key` the game makes up.
 */
import { parseSettings } from './roles';
export const CHAT_MAX = 200;
const KEY = /^[a-z0-9]{1,12}$/;
const isKey = (v) => typeof v === 'string' && KEY.test(v);
/** The page's message, or null if it isn't one. */
export function parseClientMessage(raw) {
    if (typeof raw !== 'string' || raw.length > 2000)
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
        case 'ready':
        case 'reveal':
        case 'advance':
        case 'again':
        case 'cancel':
            return { t: o.t };
        case 'kick':
        case 'remove':
            return isKey(o.key) ? { t: o.t, key: o.key } : null;
        case 'act':
        case 'shoot':
            return o.target === null || isKey(o.target) ? { t: o.t, target: o.target } : null;
        case 'vote':
            return o.target === 'skip' || isKey(o.target) ? { t: 'vote', target: o.target } : null;
        case 'chat': {
            if (typeof o.text !== 'string')
                return null;
            const text = o.text.replace(/\s+/g, ' ').trim();
            return text && text.length <= CHAT_MAX ? { t: 'chat', text } : null;
        }
        case 'settings': {
            const settings = parseSettings(o.settings);
            return settings ? { t: 'settings', settings } : null;
        }
        default:
            return null;
    }
}
/** Join codes: four letters with no vowels (so no words) and nothing easily mixed up. */
export const CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
export const CODE_LENGTH = 4;
export const isCode = (v) => v.length === CODE_LENGTH && [...v].every((c) => CODE_ALPHABET.includes(c));
/** Tidies what someone typed: capitals, no spaces. */
export const normalizeCode = (v) => v.toUpperCase().replace(/[^A-Z]/g, '');
/** A code's game may start over as a new one after this long without a change. */
export const CODE_REUSE_MS = 2 * 24 * 60 * 60 * 1000;
/** How many unfinished games one person may host at once. */
export const MAX_HOSTED = 5;
