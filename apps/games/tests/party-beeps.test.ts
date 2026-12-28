/**
 * The party TV's beeps for a clock's last 5 seconds (src/party/beeps.ts): one a second from
 * 5 to 1, only on a TV, and every party game with a countdown on its TV has them.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIVITIES, type ActivityId } from '../shared/party/activities';

/** These use the browser's types, which the tests' typecheck doesn't have: loaded by name, so it doesn't follow them. */
interface Page {
  engine: { context(): unknown };
  useRoomSound(tv: boolean, levels: null): void;
  LAST_FIVE: readonly (5 | 4 | 3 | 2 | 1)[];
  playSecond(secs: number, inMs?: number): () => boolean;
  secondToBeep(was: number | null, secs: number | null): number | null;
}
const page = (path: string) => import(/* @vite-ignore */ path) as Promise<Page>;

/** When each beep's main note started, in ms, and its pitch. */
let started: { at: number; f: number }[] = [];
const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
class FakeCtx {
  state = 'running';
  destination = {};
  get currentTime() {
    return performance.now() / 1000;
  }
  resume = () => Promise.resolve();
  addEventListener() {}
  removeEventListener() {}
  createGain() {
    return { gain: param(), connect: (n: unknown) => n, disconnect() {} };
  }
  createOscillator() {
    const o = { type: '', f: 0, frequency: { ...param(), setValueAtTime: (v: number) => void (o.f = v) }, connect: (n: unknown) => n, stop() {}, start: (at: number) => void (o.type === 'square' && started.push({ at: at * 1000, f: o.f })) };
    return o;
  }
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  started = [];
  vi.stubGlobal('window', { AudioContext: FakeCtx });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The beeps on a party room's TV or phone, or a page outside one (null). */
async function load(tv: boolean | null) {
  const sound = await page('../src/sound');
  sound.engine.context();
  if (tv !== null)
    renderToStaticMarkup(
      createElement(() => {
        sound.useRoomSound(tv, null);
        return null;
      }),
    );
  return { ...(await page('../src/party/beeps')), ...(await import('../src/party/countdown')), ...(await import('../src/party/clock')) };
}

describe('the last 5 seconds', () => {
  it('beep once each on the TV, on the second, rising', async () => {
    const { followCountdown, LAST_FIVE, playSecond, screenNow } = await load(true);
    const t0 = performance.now();
    const stop = followCountdown(screenNow() + 12_000, 'write', { key: null, low: null }, playSecond, LAST_FIVE, () => 60);
    vi.advanceTimersByTime(13_000);
    stop();
    expect(started.map((s) => Math.round((s.at - t0) / 10) * 10)).toEqual([7_000, 8_000, 9_000, 10_000, 11_000]);
    expect(started.map((s) => s.f)).toEqual([...started.map((s) => s.f)].sort((a, b) => a - b));
  });

  it('stop when everyone’s done early', async () => {
    const { followCountdown, LAST_FIVE, playSecond, screenNow } = await load(true);
    const stop = followCountdown(screenNow() + 6_000, 'vote', { key: null, low: null }, playSecond, LAST_FIVE, () => 60);
    vi.advanceTimersByTime(2_500);
    stop();
    vi.advanceTimersByTime(5_000);
    expect(started).toHaveLength(2);
  });

  it('are silent while the host has it paused, and carry on after', async () => {
    const { followCountdown, LAST_FIVE, playSecond, screenNow, holdScreens } = await load(true);
    followCountdown(screenNow() + 6_000, 'vote', { key: null, low: null }, playSecond, LAST_FIVE, () => 60);
    vi.advanceTimersByTime(2_500);
    holdScreens(true);
    vi.advanceTimersByTime(30_000);
    expect(started).toHaveLength(2);
    holdScreens(false);
    vi.advanceTimersByTime(4_000);
    expect(started).toHaveLength(5);
  });

  it('never beep on a phone, or outside a party room', async () => {
    for (const tv of [false, null]) {
      vi.resetModules();
      const { playSecond } = await load(tv);
      playSecond(3);
    }
    expect(started).toEqual([]);
  });

  it('beep as a number on the screen reaches them, not when it first shows or goes up', async () => {
    const { secondToBeep } = await load(true);
    expect(secondToBeep(6, 5)).toBe(5);
    expect(secondToBeep(2, 1)).toBe(1);
    expect(secondToBeep(1, 0)).toBeNull();
    expect(secondToBeep(7, 6)).toBeNull();
    expect(secondToBeep(null, 3)).toBeNull();
    expect(secondToBeep(1, 180)).toBeNull();
    expect(secondToBeep(3, null)).toBeNull();
  });
});

/**
 * Where each party game's TV beeps for its clock, and with what. A new game adds its line;
 * null only for a game whose TV shows nothing counting down.
 */
const BEEPS: Record<ActivityId, [file: string, call: string] | null> = {
  tuned: ['tuned/TunedPages.tsx', "play({ name: secs <= 3 ? 'tock' : 'tick' })"],
  mafia: ['mafia/TvGame.tsx', 'useTimerBeeps('],
  undertow: ['undertow/TvGame.tsx', 'useTimerBeeps('],
  royale: ['royale/RoyaleParty.tsx', 'useSecondBeeps('],
  quips: ['quips/QuipsPages.tsx', 'useTimerBeeps('],
  conartists: ['conartists/ConArtistsTv.tsx', 'useTimerBeeps('],
  rangriot: ['rangriot/RiotParty.tsx', 'useSecondBeeps('],
  // Its clock only counts up.
  solnox: null,
  bannerfall: ['bannerfall/BannerfallParty.tsx', 'useTimerBeeps('],
  quest: ['quest/QuestPages.tsx', 'playCountdown, MARKS'],
};

describe('every party game', () => {
  it('is listed, and beeps if its TV counts down', () => {
    expect(Object.keys(BEEPS).sort()).toEqual(Object.keys(ACTIVITIES).sort());
    for (const b of Object.values(BEEPS)) if (b) expect(readFileSync(join(__dirname, '../src/games', b[0]), 'utf8'), b[0]).toContain(b[1]);
  });
});
