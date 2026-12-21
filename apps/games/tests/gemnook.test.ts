// Gem Nook's rules (shared/gemnook.ts) and its levels (shared/gemnook-levels.ts).
import { describe, expect, it } from 'vitest';
import {
  countsMatch,
  isWon,
  misplacedGroup,
  pickup,
  place,
  replay,
  startPlay,
  tapBoard,
  type Level,
} from '../shared/gemnook';
import { LEVELS, LEVEL_COUNT, levelAt, levelsListed, solutionAt } from '../shared/gemnook-levels';
import { nextLevel } from '../src/games/gemnook/storage';
import { GEMNOOK_SAVE, emptyProgress } from '../shared/gemnook-save';

/** A tiny board for the rules: two colors on a 2×3 grid, tray of 3. */
const tiny = (): Level => ({
  n: 0,
  name: 'Tiny',
  rows: 2,
  cols: 3,
  traySize: 3,
  target: [1, 1, 2, 2, 2, 1],
  start: [2, 2, 1, 1, 2, 1],
});

describe('picking up misplaced groups', () => {
  it('lifts the tapped gem and the connected misplaced gems of the same color', () => {
    const level = tiny();
    const play = startPlay(level);
    expect(misplacedGroup(level, play.gems, 0)).toEqual([0, 1]);
    const next = pickup(level, play, 0)!;
    expect(next.gems[0]).toBe(0);
    expect(next.gems[1]).toBe(0);
    expect(next.tray).toEqual([2, 2]);
    expect(next.gems[5]).toBe(1);
  });

  it('leaves a correctly placed gem where it is', () => {
    const level = tiny();
    const play = startPlay(level);
    expect(pickup(level, play, 5)).toBeNull();
    expect(misplacedGroup(level, play.gems, 5)).toEqual([]);
  });

  it('does not join a misplaced gem to a neighbor of the same color that is already home', () => {
    const level: Level = {
      n: 0,
      name: 'Split',
      rows: 1,
      cols: 3,
      traySize: 4,
      target: [1, 2, 1],
      start: [2, 2, 2],
    };
    const play = startPlay(level);
    expect(misplacedGroup(level, play.gems, 0)).toEqual([0]);
    expect(misplacedGroup(level, play.gems, 2)).toEqual([2]);
  });
});

describe('tray capacity', () => {
  it('moves as many of the group as fit when the tray is short of room', () => {
    const level: Level = {
      n: 0,
      name: 'Cap',
      rows: 1,
      cols: 4,
      traySize: 2,
      target: [1, 1, 1, 1],
      start: [2, 2, 2, 2],
    };
    const play = startPlay(level);
    const next = pickup(level, play, 0)!;
    expect(next.tray).toHaveLength(2);
    expect(next.gems.filter((g) => g === 0)).toHaveLength(2);
    expect(pickup(level, next, 2)).toBeNull();
  });

  it('refuses a pickup when the tray is already full', () => {
    const level = tiny();
    let play = startPlay(level);
    play = pickup(level, play, 0)!;
    play = pickup(level, play, 2)!;
    expect(play.tray).toHaveLength(3);
    expect(pickup(level, play, 3)).toBeNull();
  });
});

describe('placing gems', () => {
  it('places a tray gem only on an empty socket of the same color', () => {
    const level = tiny();
    const emptied = pickup(level, startPlay(level), 0)!;
    expect(place(level, emptied, 0)).toBeNull();
    const withOnes = pickup(level, emptied, 2)!;
    const placed = place(level, withOnes, 0)!;
    expect(placed.gems[0]).toBe(1);
    expect(placed.tray.includes(1)).toBe(false);
  });

  it('pulls a matching gem when an empty socket is tapped', () => {
    const level = tiny();
    const emptied = pickup(level, startPlay(level), 0)!;
    const withOnes = pickup(level, emptied, 2)!;
    const placed = tapBoard(level, withOnes, 0)!;
    expect(placed.gems[0]).toBe(1);
  });

  it('does not place onto a filled socket', () => {
    const level = tiny();
    const play = startPlay(level);
    expect(place(level, play, 5)).toBeNull();
  });
});

describe('winning', () => {
  it('is won only when every socket holds its color and the tray is empty', () => {
    const level = tiny();
    const solved = { gems: level.target.slice(), tray: [] as number[] };
    expect(isWon(level, solved)).toBe(true);
    expect(isWon(level, startPlay(level))).toBe(false);
    expect(isWon(level, { gems: level.target.slice(), tray: [1] })).toBe(false);
  });
});

describe('levels', () => {
  it('has at least 8 pictures', () => {
    expect(LEVEL_COUNT).toBeGreaterThanOrEqual(8);
    expect(LEVELS).toHaveLength(LEVEL_COUNT);
  });

  it('starts each picture unsolved, with the same gems as sockets of each color', () => {
    for (const level of LEVELS) {
      expect(isWon(level, startPlay(level))).toBe(false);
      expect(countsMatch(level)).toBe(true);
    }
  });

  it('can finish each picture by the recorded moves', () => {
    for (let n = 1; n <= LEVEL_COUNT; n++) {
      const level = LEVELS[n - 1]!;
      const end = replay(level, solutionAt(n));
      expect(end).not.toBeNull();
      expect(isWon(level, end!)).toBe(true);
    }
  });

  it('keeps the first 10 pictures, then makes more from the number, with no last level', () => {
    for (let n = 1; n <= LEVEL_COUNT; n++) expect(levelAt(n)).toEqual(LEVELS[n - 1]);
    for (const n of [11, 150, 300, 1000]) {
      const level = levelAt(n)!;
      expect(level.n).toBe(n);
      expect(level.target.some((c) => c > 0)).toBe(true);
      expect(countsMatch(level)).toBe(true);
      expect(isWon(level, startPlay(level))).toBe(false);
      const end = replay(level, solutionAt(n));
      expect(end).not.toBeNull();
      expect(isWon(level, end!)).toBe(true);
    }
    expect(levelAt(1_000_000)).toBeNull();
    expect(nextLevel({ done: 10 })).toBe(11);
    expect(nextLevel({ done: 150 })).toBe(151);
    expect(levelsListed(11)).toBeGreaterThan(10);
    expect(GEMNOOK_SAVE.parse({ done: 15 })).toEqual({ done: 15 });
    expect(GEMNOOK_SAVE.parse({ done: 1.5 })).toEqual({ done: 1 });
  });
});

describe('save', () => {
  it('keeps how many pictures are finished', () => {
    expect(emptyProgress()).toEqual({ done: 0 });
    expect(GEMNOOK_SAVE.parse({ done: 3 })).toEqual({ done: 3 });
    expect(GEMNOOK_SAVE.merge({ done: 2 }, { done: 5 })).toEqual({ done: 5 });
  });
});
