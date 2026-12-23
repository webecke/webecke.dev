/**
 * What Webecke Party keeps on this phone: its own made-up id for its seat in a room
 * (`games:party:v1:seat`), so a reload or a dropped signal gets the same seat back, and
 * the last room it was in (`games:party:v1:last`, for a day).
 */
import { ROOM_FOR_MS, isSeatSecret } from '../../shared/party/online';

const SEAT_KEY = 'games:party:v1:seat';
const LAST_KEY = 'games:party:v1:last';

/** This phone's own id for its seats. Only the room sees it; it never shows on a page. */
export function seatId(): string {
  try {
    const old = localStorage.getItem(SEAT_KEY);
    if (isSeatSecret(old)) return old;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
    localStorage.setItem(SEAT_KEY, id);
    return id;
  } catch {
    return ('guest' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).replace(/[^a-z0-9]/g, '').padEnd(20, '0').slice(0, 30);
  }
}

export function saveLastRoom(code: string): void {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    // Private mode: nothing to remember.
  }
}

export function lastRoom(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null') as { code?: unknown; at?: unknown } | null;
    return v && typeof v.code === 'string' && typeof v.at === 'number' && Date.now() - v.at < ROOM_FOR_MS ? v.code : null;
  } catch {
    return null;
  }
}

export function forgetLastRoom(): void {
  try {
    localStorage.removeItem(LAST_KEY);
  } catch {
    // Nothing kept.
  }
}
