// Dungeon Dash's board touches: a swipe is one step its way, anything shorter is a tap.
import { describe, expect, it } from 'vitest';
import { SWIPE_PX, swipeDir, tapDir } from '../src/games/dash/controls';

describe('swipeDir', () => {
  it('reads each way: 0 up, 1 right, 2 down, 3 left', () => {
    expect(swipeDir(0, -40)).toBe(0);
    expect(swipeDir(40, 0)).toBe(1);
    expect(swipeDir(0, 40)).toBe(2);
    expect(swipeDir(-40, 0)).toBe(3);
  });

  it('goes the way the finger went furthest, so a slanted swipe still counts', () => {
    expect(swipeDir(50, -20)).toBe(1);
    expect(swipeDir(-12, 45)).toBe(2);
    expect(swipeDir(-60, -59)).toBe(3);
  });

  it('treats a dead-even diagonal as up or down', () => {
    expect(swipeDir(30, 30)).toBe(2);
    expect(swipeDir(-30, -30)).toBe(0);
  });

  it('is still a tap until the finger moves the threshold', () => {
    expect(swipeDir(0, 0)).toBeNull();
    expect(swipeDir(SWIPE_PX - 1, 0)).toBeNull();
    expect(swipeDir(-10, 15)).toBeNull();
    expect(swipeDir(SWIPE_PX, 0)).toBe(1);
    expect(swipeDir(0, -SWIPE_PX)).toBe(0);
  });

  it('takes its own threshold', () => {
    expect(swipeDir(30, 0, 40)).toBeNull();
    expect(swipeDir(30, 0, 20)).toBe(1);
  });
});

describe('tapDir', () => {
  it('waits on your own square', () => {
    expect(tapDir(0, 0)).toBe('wait');
    expect(tapDir(0.4, -0.4)).toBe('wait');
  });

  it('steps toward the tap, along whichever way is further', () => {
    expect(tapDir(0, -3)).toBe(0);
    expect(tapDir(2, 1)).toBe(1);
    expect(tapDir(-1, 4)).toBe(2);
    expect(tapDir(-3, -1)).toBe(3);
    expect(tapDir(0.6, 0)).toBe(1);
  });
});
