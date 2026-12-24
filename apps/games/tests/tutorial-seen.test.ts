// When a tutorial card shows by itself: once per person (src/tutorial/seen.ts), whatever phone they're on.
import { noteSignedIn, slotKey } from '@webecke/sdk/offline';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isGameId } from '../shared/games';
import { SAVE_KEYS } from '../shared/saves';
import { TUTORIALS_SEEN } from '../shared/tutorials-seen';
import { syncSaves } from '../src/saves';
import { hasSeen, markSeen, shouldShow } from '../src/tutorial/seen';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { testDb } from './d1';

const KEY = SAVE_KEYS['tutorials-seen'];
const ann = { id: 'u-ann', name: 'Ann', picture: null };
const ben = { id: 'u-ben', name: 'Ben', picture: null };
const nobody = async () => {};

class MemoryStorage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  key = (i: number) => [...this.data.keys()][i] ?? null;
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
  removeItem = (k: string) => void this.data.delete(k);
}

/** Switches to a phone (a new one unless given), as globalThis.localStorage. */
const usePhone = (phone = new MemoryStorage()) => {
  vi.stubGlobal('localStorage', phone);
  return phone;
};

beforeEach(() => {
  vi.useFakeTimers();
  usePhone();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('tutorials seen', () => {
  it('shows a new game once', async () => {
    expect(await shouldShow('birdle', nobody)).toBe(true);
    markSeen('birdle');
    expect(await shouldShow('birdle', nobody)).toBe(false);
    expect(await shouldShow('tack', nobody)).toBe(true);
  });

  it('follows the account to another phone', async () => {
    const env = { DB: testDb().db } as unknown as Env;
    const fetchAsAnn = (async (path: RequestInfo | URL, init?: RequestInit) =>
      routeApi(new Request(`https://games.webecke.dev${String(path)}`, init), env, ann as never)) as typeof fetch;
    const sync = () => syncSaves({ fetch: fetchAsAnn });

    noteSignedIn(ann);
    markSeen('tack');
    expect(await sync()).toBe('done');

    usePhone();
    // The new phone only learns who's here while the card waits.
    const ask = async () => {
      noteSignedIn(ann);
      await sync();
    };
    expect(hasSeen('tack')).toBe(false);
    expect(await shouldShow('tack', ask)).toBe(false);
    expect(await shouldShow('chess', ask)).toBe(true);
  });

  it('counts a game with progress as seen, from before the list was kept', () => {
    localStorage.setItem(SAVE_KEYS['waddle-progress'], JSON.stringify({ level: 4, best: {} }));
    expect(hasSeen('waddle')).toBe(true);
    expect(hasSeen('birdle')).toBe(false);
  });

  it('keeps the list a phone had, through signing in and out', () => {
    localStorage.setItem(KEY, JSON.stringify(['tack', 'chess']));
    noteSignedIn(ann);
    markSeen('birdle');
    expect(JSON.parse(localStorage.getItem(slotKey(KEY, ann.id))!).sort()).toEqual(['birdle', 'chess', 'tack']);
    noteSignedIn(null);
    expect(hasSeen('tack')).toBe(true);
    expect(hasSeen('birdle')).toBe(true);
  });

  it('is each person’s own on a shared phone', () => {
    noteSignedIn(ann);
    markSeen('tack');
    noteSignedIn(ben);
    expect(hasSeen('tack')).toBe(false);
  });

  it('shows anyway when the account doesn’t answer', async () => {
    const show = shouldShow('tack', () => new Promise(() => {}), 3000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await show).toBe(true);
    expect(await shouldShow('tack', () => Promise.reject(new Error('no signal')))).toBe(true);
  });

  it('shrugs off a broken or missing store', () => {
    localStorage.setItem(KEY, '{oops');
    expect(hasSeen('tack')).toBe(false);
    vi.stubGlobal('localStorage', undefined);
    expect(hasSeen('tack')).toBe(false);
    expect(() => markSeen('tack')).not.toThrow();
  });

  it('merges to every game either copy has, in one order', () => {
    const { parse, merge } = TUTORIALS_SEEN;
    expect(parse(['tack', 'not-a-game', 3, 'tack'])).toEqual(['tack']);
    expect(merge(parse(['tack']), parse(['birdle']))).toEqual(merge(parse(['birdle']), parse(['tack'])));
    expect(merge(['tack'], ['birdle']).every(isGameId)).toBe(true);
  });
});
