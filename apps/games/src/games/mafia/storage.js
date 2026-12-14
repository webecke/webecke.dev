/**
 * What Mafia keeps on the phone, under games:mafia:v1: the last game you played in
 * (`last`), for a "Back to game" button, for a day. Sound and narrator switches are in
 * sound.ts.
 */
import { isCode } from '../../../shared/mafia/online';
const KEY = 'games:mafia:v1:last';
const KEEP_MS = 24 * 60 * 60 * 1000;
/** The code of the last game you played in, if it was in the last day. */
export function lastGame() {
    try {
        const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
        if (!v || typeof v.code !== 'string' || !isCode(v.code) || typeof v.at !== 'number' || Date.now() - v.at > KEEP_MS)
            return null;
        return v.code;
    }
    catch {
        return null;
    }
}
export function saveLastGame(code) {
    try {
        localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
    }
    catch {
        // Private mode: nothing to remember.
    }
}
export function forgetLastGame(code) {
    if (lastGame() === code) {
        try {
            localStorage.removeItem(KEY);
        }
        catch {
            // Nothing to forget.
        }
    }
}
