// Tiles' rules.
import { describe, expect, it } from 'vitest';
import { plausible } from '../shared/arcade';
import { HEAL_EVERY, MAX_HEARTS, MAX_SPEED, RECOVER_MS, level, newRun, rowBottom, speed, step, tap, type TilesState } from '../shared/tiles';

/** Taps the next tile whenever it's on the bottom two rows, checking every `ms`. */
function play(s: TilesState, ms: number, every = 16) {
  const end = s.t + ms;
  while (s.t < end && s.phase !== 'dead') {
    if (s.phase === 'ready') tap(s, s.rows[s.next]!.lane);
    step(s, every);
    if (rowBottom(s, s.next) < 1.5) tap(s, s.rows[s.next]!.lane);
  }
}

describe('a run', () => {
  it('comes from the seed', () => {
    const a = newRun(4);
    const b = newRun(4);
    play(a, 30_000);
    play(b, 30_000);
    expect(a).toEqual(b);
  });

  it('waits for the first tile, and only the first tile starts it', () => {
    const s = newRun(1);
    step(s, 5000);
    expect([s.t, s.y, s.phase]).toEqual([0, 0, 'ready']);
    tap(s, (s.rows[0]!.lane + 1) % 4);
    expect([s.phase, s.hearts]).toEqual(['ready', MAX_HEARTS]);
    tap(s, s.rows[0]!.lane);
    expect([s.phase, s.tiles, s.score]).toEqual(['play', 1, 1]);
  });

  it('never puts a tile in the same lane three times running', () => {
    const s = newRun(9);
    play(s, 60_000);
    for (let i = 2; i < s.rows.length; i++) expect(s.rows[i]!.lane === s.rows[i - 1]!.lane && s.rows[i]!.lane === s.rows[i - 2]!.lane).toBe(false);
  });

  it('goes on as long as you keep up, faster and faster', () => {
    const s = newRun(2);
    play(s, 2 * 60_000);
    expect(s.phase).toBe('play');
    expect(s.hearts).toBe(MAX_HEARTS);
    expect(s.tiles).toBeGreaterThan(500);
    expect(speed(s.tiles)).toBe(MAX_SPEED);
    expect(plausible('tiles', s.score, s.tiles, Math.round(s.t / 1000))).toBe(true);
  });

  it('ends after three tiles get away', () => {
    const s = newRun(3);
    tap(s, s.rows[0]!.lane);
    for (let i = 0; i < 10_000 && s.phase !== 'dead'; i++) step(s, 16);
    expect(s.phase).toBe('dead');
    expect(s.rows.filter((r) => r.done === 'missed')).toHaveLength(3);
  });
});

describe('tapping', () => {
  it('a wrong lane costs a heart and holds the keys still a moment; the tile waits for you', () => {
    const s = newRun(5);
    tap(s, s.rows[0]!.lane);
    step(s, 100);
    const lane = s.rows[s.next]!.lane;
    tap(s, (lane + 1) % 4);
    expect(s.events).toEqual([{ type: 'wrong', row: 1, lane: (lane + 1) % 4 }]);
    expect(s.hearts).toBe(MAX_HEARTS - 1);
    const y = s.y;
    step(s, RECOVER_MS - 10);
    expect(s.y).toBe(y);
    tap(s, lane);
    expect(s.tiles).toBe(2);
  });

  it('a tile that gets away costs a heart, and the board comes back to the next one', () => {
    const s = newRun(6);
    tap(s, s.rows[0]!.lane);
    while (s.events.every((e) => e.type !== 'missed')) step(s, 16);
    expect(s.hearts).toBe(MAX_HEARTS - 1);
    expect(rowBottom(s, s.next)).toBe(0);
  });

  it('a tile is worth the level; every 50 gives a heart back', () => {
    expect([1, 24, 25, 49, 50].map(level)).toEqual([1, 1, 2, 2, 3]);
    const s = newRun(7);
    s.phase = 'play';
    s.hearts = 1;
    s.tiles = HEAL_EVERY - 1;
    tap(s, s.rows[0]!.lane);
    expect(s.hearts).toBe(2);
    expect(s.events).toContainEqual({ type: 'heal' });
    expect(s.score).toBe(level(HEAL_EVERY));
  });
});
