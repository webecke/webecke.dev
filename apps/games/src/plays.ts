/**
 * Play counts for the stats page (shared/plays.ts says what's counted).
 *
 * **Every game calls `trackPlay('<its id>')` once each time a go starts**: a level or
 * puzzle, an arcade run (Try again too), a match, a party game, a talk session. Call it
 * on the phone of each person playing, never on a watcher's phone or a TV screen. A test
 * (tests/plays.test.ts) checks every game calls it.
 *
 * Pass `once` when the same go could reach the call twice: a page that starts the go in
 * an effect, an online game the phone reconnects to, a saved game opened again after a
 * reload. The phone remembers the keys it has counted (the newest 200) and skips one
 * it has seen. Make the key name that one go: `${code}:${gameNumber}`, a saved game's id.
 *
 * A go that starts when a screen opens (a fight, a match, a practice game nobody saves)
 * uses `usePlayStart(game, go)` instead: it counts once each time `go` changes, the
 * first time included (React's StrictMode double run doesn't count twice). Leave `go` out
 * to count once per mount, or pass a round number that goes up with each Play again.
 *
 * Signed out, a play carries this phone's random id (`games:plays:v1:device`), so the
 * stats can count different people without knowing who; signed in, the server uses the
 * person and ignores it. A play that can't be sent (no signal) is dropped: it never gets
 * in a game's way.
 */
import { useEffect, useRef } from 'react';
import type { GameId } from '../shared/games';
import type { PlayBody } from '../shared/plays';

const DEVICE = 'games:plays:v1:device';
const SEEN = 'games:plays:v1:seen';
const KEEP_SEEN = 200;

export function trackPlay(game: GameId, once?: string): void {
  try {
    if (once !== undefined && !firstTime(`${game}:${once}`)) return;
    const body: PlayBody = { game, device: deviceId() };
    fetch('/api/plays', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
  } catch {
    // No localStorage or fetch (a locked-down browser, a test): don't count.
  }
}

/** Whether this phone hasn't counted `key` before; if so, remembers it. */
export function firstTime(key: string, store: Storage = localStorage): boolean {
  let seen: string[] = [];
  try {
    const read = JSON.parse(store.getItem(SEEN) ?? '[]') as unknown;
    if (Array.isArray(read)) seen = read.filter((k): k is string => typeof k === 'string');
  } catch {
    // Unreadable: start again.
  }
  if (seen.includes(key)) return false;
  store.setItem(SEEN, JSON.stringify([...seen, key].slice(-KEEP_SEEN)));
  return true;
}

/** This phone's random id, made the first time it's needed. */
export function deviceId(store: Storage = localStorage): string {
  const kept = store.getItem(DEVICE);
  if (kept && /^[0-9a-f-]{36}$/.test(kept)) return kept;
  const made = crypto.randomUUID();
  store.setItem(DEVICE, made);
  return made;
}

/** Counts a go when the component mounts, and again each time `go` changes. `null` counts nothing (yet). */
export function usePlayStart(game: GameId, go: string | number | null = 'mount'): void {
  const counted = useRef<string | number | null>(null);
  useEffect(() => {
    if (go === null || counted.current === go) return;
    counted.current = go;
    trackPlay(game);
  }, [game, go]);
}
