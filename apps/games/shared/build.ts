/**
 * Which build of the page is live, and how often a page may reload onto it: the parts of
 * src/build.ts and worker/build.ts with no browser or Worker in them, for the tests.
 */

/** The page's own module script, as Vite writes it into index.html. */
export const entryOf = (html: string): string | null => html.match(/<script[^>]*type="module"[^>]*src="([^"]+)"/)?.[1] ?? null;

export const MAX_RELOADS = 3;
export const RELOAD_WINDOW_MS = 5 * 60_000;

/** The reloads still in the window, and whether one more is allowed. */
export function mayReload(times: number[], now: number): { ok: boolean; times: number[] } {
  const recent = times.filter((t) => now - t < RELOAD_WINDOW_MS);
  return { ok: recent.length < MAX_RELOADS, times: recent };
}
