/**
 * A puzzle race's go on this phone (`puzzleRaceScreens` in race.tsx), kept in
 * `sessionStorage` while you solve it, so a phone that reloads mid-race (a tab the phone
 * put to sleep, a pull to refresh) carries on where it was instead of from a blank board.
 * One puzzle at a time, by the minigame's id and the race's seed: the next race's replaces
 * it, and a saved go from another race is never read. Each game checks what it reads back,
 * and the server checks every answer anyway.
 */
import { useEffect } from 'react';

const KEY = 'games:quest:v1:puzzle';

/** This race's saved go, or null (none, another race's, or storage that's off). */
export function loadPuzzle(id: string, seed: number): unknown {
  try {
    const raw = sessionStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as { id?: unknown; seed?: unknown; data?: unknown }) : null;
    return saved && saved.id === id && saved.seed === seed ? (saved.data ?? null) : null;
  } catch {
    return null;
  }
}

export function savePuzzle(id: string, seed: number, data: unknown): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ id, seed, data }));
  } catch {
    // Storage full or off: the go just isn't kept.
  }
}

/** Saves the go whenever it changes. */
export function useSavedPuzzle(id: string, seed: number, data: unknown): void {
  useEffect(() => savePuzzle(id, seed, data), [id, seed, data]);
}
