/**
 * What Undertow keeps on the phone, under games:undertow:v1: the last game you played in
 * (`last`), for a "Back to game" button, for a day. Sound and narrator switches are in
 * sound.ts.
 */
import { isCode } from '../../../shared/undertow/online';

const KEY = 'games:undertow:v1:last';
const KEEP_MS = 24 * 60 * 60 * 1000;

/** The code of the last game you played in, if it was in the last day. */
export function lastGame(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { code?: unknown; at?: unknown } | null;
    if (!v || typeof v.code !== 'string' || !isCode(v.code) || typeof v.at !== 'number' || Date.now() - v.at > KEEP_MS) return null;
    return v.code;
  } catch {
    return null;
  }
}

export function saveLastGame(code: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    // Private mode: nothing to remember.
  }
}

export function forgetLastGame(code: string): void {
  if (lastGame() === code) {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing to forget.
    }
  }
}
