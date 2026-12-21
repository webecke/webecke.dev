/**
 * What Sol & Nox keeps on this phone or computer: its own made-up id for online rooms, so
 * it gets its seat back after a reload (`games:solnox:page:v1`). Nothing else: levels on
 * one keyboard are all open, and nothing is recorded.
 */
const PAGE_KEY = 'games:solnox:page:v1';

/** This page's own id for online rooms (not secret: it only keeps a seat). */
export function pageId(): string {
  try {
    const old = localStorage.getItem(PAGE_KEY);
    if (old && /^[a-zA-Z0-9]{16,40}$/.test(old)) return old;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
    localStorage.setItem(PAGE_KEY, id);
    return id;
  } catch {
    return 'guest' + Math.random().toString(36).slice(2, 14).padEnd(12, '0');
  }
}
