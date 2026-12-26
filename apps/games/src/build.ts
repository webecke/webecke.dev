/**
 * Keeping an open page on the live build. A deploy replaces the page's files and restarts
 * every game's Durable Object, so a page loaded before it would run old screens against
 * new rules, and can't fetch its old lazy-loaded files any more: a game that won't load, or
 * a blank screen. So a page asks which build is live (GET /api/build) whenever it has
 * reason to think one came out (its game connection dropped and came back, it was hidden
 * and is back, a download failed, a game it doesn't know started) and reloads itself if
 * it's not that one. Seats survive a reload (party seats are kept on the phone).
 *
 * A TV in a game waits for the game to end before a routine reload (`holdReloads`), unless
 * something is broken; and one that was full screen asks for a button press to go back to it
 * (`BackToFullscreen`), since browsers only allow full screen after one.
 *
 * Reloads are rate-limited (`MAX_RELOADS` in `RELOAD_WINDOW_MS`, shared/build.ts), so a page that keeps
 * failing for another reason shows its error instead of reloading forever.
 */

import { mayReload } from '../shared/build';

const KEY = 'games:build:reloads';

/** This page's main script, as the built index.html names it; null in dev (no build) and with no page (tests). */
export function pageEntry(): string | null {
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute('src') ?? null;
}

function readTimes(): number[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((t): t is number => typeof t === 'number') : [];
  } catch {
    return [];
  }
}

/** Set across a reload when the page was full screen, so it can offer to go back. */
export const WAS_FULLSCREEN = 'games:build:fullscreen';

/** Reloads the page now, unless it has reloaded too often lately. Says whether it did. */
export function reloadPage(): boolean {
  const now = Date.now();
  const { ok, times } = mayReload(readTimes(), now);
  if (!ok) return false;
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...times, now]));
    if (document.fullscreenElement) sessionStorage.setItem(WAS_FULLSCREEN, '1');
  } catch {
    // No storage (private mode): reload anyway; the browser keeps a reload loop slow.
  }
  location.reload();
  return true;
}

let checking: Promise<boolean> | null = null;
let lastCheck = 0;
let holds = 0;
/** A newer build is out, waiting for the holds to end. */
let waiting = false;

/**
 * Asks which build is live and reloads if this page isn't it. Says whether it's reloading.
 * At most one ask at a time and one every 10 seconds. `urgent` (something is broken, or
 * this page met something it doesn't know) skips the 10 seconds and any hold.
 */
export function checkBuild(urgent = false): Promise<boolean> {
  const mine = pageEntry();
  if (!mine) return Promise.resolve(false);
  if (checking) return checking;
  if (!urgent && Date.now() - lastCheck < 10_000) return Promise.resolve(false);
  lastCheck = Date.now();
  checking = fetch('/api/build', { cache: 'no-store' })
    .then((r) => (r.ok ? (r.json() as Promise<{ entry: string | null }>) : { entry: null }))
    .then(({ entry }) => {
      if (!entry || entry === mine) return false;
      if (holds > 0 && !urgent) {
        waiting = true;
        return false;
      }
      return reloadPage();
    })
    .catch(() => false)
    .finally(() => (checking = null));
  return checking;
}

/**
 * Holds off routine reloads (a TV while a game is on) until the returned function is
 * called; a newer build found meanwhile reloads then.
 */
export function holdReloads(): () => void {
  holds++;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holds--;
    if (holds === 0 && waiting) {
      waiting = false;
      void checkBuild(true);
    }
  };
}

/** Something this page doesn't know turned up (a new minigame): a newer build is out. */
export function needsNewerBuild(): void {
  void checkBuild(true);
}

/** Watches for a newer build: when the page comes back into view, and when Vite can't fetch a file. */
export function watchBuild(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkBuild();
  });
  // A lazy file that didn't come: gone after a deploy (reload onto the new build), or no
  // signal (the loaders try again by themselves).
  window.addEventListener('vite:preloadError', () => void checkBuild(true));
}
