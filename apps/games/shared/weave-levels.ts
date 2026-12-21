/**
 * Spellweave's levels, in order along the map, in chapters of ten. Each is a layout (see
 * `Level` in weave.ts), its goals, its moves and the scores for its stars. The moves and
 * stars were tuned by playing every level many times with a simple computer player
 * (tests/weave.test.ts plays a few of them): early levels are easy to finish, and later
 * ones take a few tries. The first 50 stay as they shipped. Later levels reuse those
 * layouts, picked from the level number so every phone gets the same board, with the
 * same goals so they stay playable. There is no last level.
 */
import type { Goal, Level } from './weave';

export interface Chapter {
  name: string;
  /** What the map looks like there: the ground and the path. */
  ground: string;
  glow: string;
}

export const CHAPTERS: Chapter[] = [
  { name: 'The Reading Room', ground: '#2c4a3c', glow: '#f2c14e' },
  { name: 'Candle Vaults', ground: '#4a2f1f', glow: '#ffb15c' },
  { name: 'Moonlit Stacks', ground: '#1f2c4f', glow: '#a6c8ff' },
  { name: 'The Ember Archive', ground: '#4a1f24', glow: '#ff7a45' },
  { name: 'The Star Atlas', ground: '#2a1f4a', glow: '#d3b8ff' },
];

/** Levels in a chapter. */
export const PER_CHAPTER = 10;

const FULL = '.......';
/** Nine rows: the ones given, at the bottom, under full rows. */
const rows = (...bottom: string[]) => [...Array<string>(9 - bottom.length).fill(FULL), ...bottom];

const score = (target: number): Goal => ({ kind: 'score', target });
const gems = (color: number, count: number): Goal => ({ kind: 'gems', color, count });
const HEX: Goal = { kind: 'hex', count: 0 };
const hex = (count: number): Goal => ({ kind: 'hex', count });
const GLYPH: Goal = { kind: 'glyph', count: 0 };
const relic = (count: number): Goal => ({ kind: 'relic', count });

// Kinds of gem, by name.
const FLAME = 0;
const TIDE = 1;
const SPARK = 2;
const LEAF = 3;
const DUSK = 4;

type Spec = Omit<Level, 'n'>;

const SPECS: Spec[] = [
  // The Reading Room: one new thing at a time.
  { moves: 12, colors: 4, layout: rows(), goals: [score(2500)], stars: [2500, 11500, 28000] },
  { moves: 14, colors: 4, layout: rows(), goals: [gems(FLAME, 20)], stars: [1, 14000, 34000] },
  { moves: 16, colors: 4, layout: rows('.x.x.x.', 'x.x.x.x'), goals: [HEX], stars: [1, 15000, 30500] },
  { moves: 14, colors: 4, layout: rows('#.....#', '##...##', '##...##', '#.....#', FULL, FULL), goals: [score(3000)], stars: [3000, 9500, 17000] },
  { moves: 16, colors: 4, layout: [FULL, FULL, '..ggg..', '..ggg..', '..ggg..', '..ggg..', FULL, FULL, FULL], goals: [GLYPH], stars: [1, 16000, 31000] },
  { moves: 16, colors: 4, layout: rows(), goals: [gems(TIDE, 18), gems(LEAF, 18)], stars: [1, 13000, 23000] },
  { moves: 18, colors: 4, layout: rows('x.....x', 'X.x.x.X', 'XxXxXxX'), goals: [HEX], stars: [1, 23000, 33000] },
  { moves: 18, colors: 4, layout: rows(), goals: [relic(2)], relics: 2, stars: [1, 20500, 32500] },
  { moves: 20, colors: 4, layout: ['GGGGGGG', 'g.....g', 'g.....g', FULL, FULL, FULL, 'g.....g', 'g.....g', 'GGGGGGG'], goals: [GLYPH], stars: [1, 35000, 50500] },
  { moves: 20, colors: 4, layout: rows('..ggg..', '.ggggg.', '..ggg..', FULL, '.x.x.x.', 'xxxxxxx'), goals: [HEX, GLYPH], stars: [1, 26000, 41000] },

  // Candle Vaults: five kinds of gem.
  { moves: 14, colors: 5, layout: rows(), goals: [score(3500)], stars: [3500, 8000, 11500] },
  { moves: 16, colors: 5, layout: ['##...##', '#.....#', FULL, FULL, FULL, FULL, FULL, '#.....#', '##...##'], goals: [gems(SPARK, 22)], stars: [1, 7500, 12500] },
  { moves: 20, colors: 5, layout: rows('x.x.x.x', '.X.X.X.', 'X.X.X.X', 'xxxxxxx'), goals: [HEX], stars: [1, 14500, 21500] },
  { moves: 24, colors: 4, layout: [FULL, FULL, '.#.#.#.', FULL, FULL, '.#.#.#.', FULL, FULL, FULL], goals: [relic(2)], relics: 2, stars: [1, 15500, 24500] },
  { moves: 20, colors: 5, layout: rows('ggggggg', 'ggggggg', 'ggggggg', 'ggggggg', 'ggggggg'), goals: [GLYPH], stars: [1, 15500, 27000] },
  { moves: 18, colors: 5, layout: [FULL, FULL, '#.....#', '##...##', '##...##', '##...##', '#.....#', FULL, FULL], goals: [gems(FLAME, 20), gems(DUSK, 20)], stars: [1, 6500, 9000] },
  { moves: 20, colors: 5, layout: rows('gaaaaag', 'ggggggg', FULL), goals: [HEX, GLYPH], stars: [1, 10500, 14500] },
  { moves: 20, colors: 5, layout: rows(), goals: [score(6000), relic(2)], relics: 2, stars: [6000, 12000, 18500] },
  { moves: 20, colors: 5, layout: [FULL, '.GGGGG.', '.G...G.', '.G...G.', '.G...G.', '.G...G.', '.GGGGG.', FULL, FULL], goals: [GLYPH], stars: [1, 13500, 19500] },
  { moves: 24, colors: 5, layout: rows('g.....g', 'gg...gg', 'ggg.ggg', FULL, '..XXX..', '.XHHHX.', 'XXXXXXX'), goals: [HEX, GLYPH], stars: [1, 19500, 27500] },

  // Moonlit Stacks: relics and gaps.
  { moves: 26, colors: 4, layout: [FULL, FULL, FULL, '#.#.#.#', FULL, FULL, '#.#.#.#', FULL, FULL], goals: [relic(2)], relics: 2, stars: [1, 14000, 23000] },
  { moves: 20, colors: 5, layout: ['...#...', '...#...', '...#...', '...#...', FULL, FULL, '...#...', '...#...', '...#...'], goals: [gems(TIDE, 28)], stars: [1, 6000, 8500] },
  { moves: 22, colors: 5, layout: rows('ggggggg', 'ggggggg', 'ggggggg'), goals: [GLYPH, relic(2)], relics: 2, stars: [1, 14000, 22000] },
  { moves: 22, colors: 5, layout: ['x.x.x.x', FULL, FULL, FULL, FULL, FULL, '.X.X.X.', 'X.x.x.X', 'XXXXXXX'], goals: [HEX], stars: [1, 14500, 21500] },
  { moves: 18, colors: 5, layout: ['##...##', '##...##', '##...##', FULL, FULL, FULL, '##...##', '##...##', '##...##'], goals: [score(6000)], stars: [6000, 7500, 11000] },
  { moves: 26, colors: 5, layout: rows(), goals: [relic(3)], relics: 3, stars: [1, 14500, 21500] },
  { moves: 22, colors: 5, layout: ['..ggg..', '..ggg..', '..GGG..', '..GGG..', '..GGG..', '..GGG..', '..GGG..', '..ggg..', '..ggg..'], goals: [GLYPH], stars: [1, 16000, 22500] },
  { moves: 22, colors: 5, layout: rows('x.....x', 'xx...xx'), goals: [gems(SPARK, 25), gems(LEAF, 25), HEX], stars: [1, 11000, 17000] },
  { moves: 24, colors: 5, layout: [FULL, FULL, '#.....#', FULL, FULL, FULL, 'x.x.x.x', 'X.X.X.X', 'xxxxxxx'], goals: [relic(2), HEX], relics: 2, stars: [1, 13500, 18500] },
  { moves: 34, colors: 5, layout: ['#.....#', FULL, FULL, '..ggg..', '.ggggg.', '..ggg..', FULL, '.XxXxX.', 'XXXXXXX'], goals: [GLYPH, HEX, relic(2)], relics: 2, stars: [1, 18000, 29500] },

  // The Ember Archive: the hex rises.
  { moves: 20, colors: 5, layout: rows('x.x.x.x', 'xx.x.xx'), goals: [hex(16)], rise: { every: 4, hex: 3 }, stars: [1, 12500, 18000] },
  { moves: 17, colors: 5, layout: rows('x..x..x'), goals: [gems(FLAME, 28)], rise: { every: 4, hex: 3 }, stars: [1, 8500, 14500] },
  { moves: 24, colors: 5, layout: ['ggggggg', 'g.....g', 'g.ggg.g', 'g.g.g.g', 'g.ggg.g', 'g.....g', 'ggggggg', FULL, FULL], goals: [GLYPH], stars: [1, 14500, 21000] },
  { moves: 22, colors: 5, layout: rows('.x.x.x.', 'x.x.x.x'), goals: [hex(20)], rise: { every: 3, hex: 3 }, stars: [1, 15000, 26500] },
  { moves: 18, colors: 5, layout: rows('x.x.x.x'), goals: [score(8000)], rise: { every: 4, hex: 4 }, stars: [8000, 11500, 17000] },
  { moves: 26, colors: 5, layout: [FULL, FULL, '.#...#.', FULL, FULL, FULL, '.x.x.x.', 'X.X.X.X', 'xxxxxxx'], goals: [relic(2), HEX], relics: 2, stars: [1, 13000, 19500] },
  { moves: 22, colors: 5, layout: rows('.X.X.X.', 'x.x.x.x'), goals: [hex(22)], rise: { every: 3, hex: 4 }, stars: [1, 13000, 19500] },
  { moves: 23, colors: 5, layout: rows('GGGGGGG', 'GGGGGGG', 'ggggggg', 'ggggggg'), goals: [GLYPH], stars: [1, 18000, 27000] },
  { moves: 21, colors: 5, layout: rows('x.x.x.x', '.x.x.x.'), goals: [gems(DUSK, 28), hex(14)], rise: { every: 3, hex: 4 }, stars: [1, 11000, 21000] },
  { moves: 24, colors: 5, layout: rows('X.x.x.X', 'xXxXxXx'), goals: [hex(26), score(9000)], rise: { every: 3, hex: 4 }, stars: [9000, 15000, 27500] },

  // The Star Atlas: everything at once.
  { moves: 19, colors: 5, layout: ['##...##', '#.....#', FULL, '..GGG..', '..GGG..', '..GGG..', FULL, '#.....#', '##...##'], goals: [GLYPH], stars: [1, 8500, 14000] },
  { moves: 32, colors: 5, layout: ['...#...', '...#...', FULL, FULL, '#.....#', FULL, FULL, '...#...', '...#...'], goals: [relic(3)], relics: 3, stars: [1, 12500, 19000] },
  { moves: 24, colors: 5, layout: rows('ggggggg', 'gaaaaag', 'gbbbbbg', 'ggggggg'), goals: [HEX, GLYPH], stars: [1, 15500, 25500] },
  { moves: 19, colors: 5, layout: ['#.....#', FULL, FULL, FULL, FULL, FULL, FULL, FULL, '#.....#'], goals: [gems(TIDE, 25), gems(SPARK, 25), gems(LEAF, 25)], stars: [1, 11000, 16500] },
  { moves: 24, colors: 5, layout: rows('.X.X.X.', 'X.H.H.X', 'XXXXXXX'), goals: [HEX], stars: [1, 14500, 30000] },
  { moves: 22, colors: 5, layout: rows('x.x.x.x'), goals: [score(10000), relic(2)], relics: 2, stars: [10000, 14000, 25000] },
  { moves: 36, colors: 5, layout: ['GGG.GGG', 'G#...#G', 'G.....G', '...#...', '...#...', '...#...', 'G.....G', 'G#...#G', 'GGG.GGG'], goals: [GLYPH], stars: [1, 13000, 21500] },
  { moves: 36, colors: 5, layout: [FULL, FULL, '.#.#.#.', FULL, 'g.g.g.g', 'ggggggg', 'xxxxxxx', 'XXXXXXX', 'xxxxxxx'], goals: [HEX, GLYPH, relic(2)], relics: 2, stars: [1, 19000, 27000] },
  { moves: 24, colors: 5, layout: rows('x.X.X.x', 'XxXxXxX'), goals: [hex(28), gems(DUSK, 25)], rise: { every: 3, hex: 4 }, stars: [1, 14000, 26500] },
  { moves: 34, colors: 5, layout: ['GGGGGGG', 'G.....G', 'G.#.#.G', 'G.....G', FULL, '..ggg..', 'xgaaagx', 'XXbbbXX', 'XXXHXXX'], goals: [HEX, GLYPH], stars: [1, 21500, 38000] },
];

export const LEVELS: Level[] = SPECS.map((spec, i) => ({ ...spec, n: i + 1 }));
/** The first stretch of levels, kept exactly as they shipped. */
export const LEVEL_COUNT = LEVELS.length;
export const FIRST_LEVELS = LEVEL_COUNT;
/** The highest level a link or a save will accept. */
export const MAX_LEVEL = 100_000;
/** How many levels the map shows at least, locked ones included. */
export const LEVELS_SHOWN = 24;
/** How many locked levels ahead the map always shows. */
export const LEVELS_AHEAD = 8;

/** A level number the generator and the pages will accept. */
export const isLevelNumber = (n: number) => Number.isSafeInteger(n) && n >= 1 && n <= MAX_LEVEL;

const later = new Map<number, Level>();

/** A later level: a shipped layout and its goals, numbered from n. */
function laterLevel(n: number): Level {
  const hit = later.get(n);
  if (hit) return hit;
  const src = LEVELS[20 + ((n * 13 + 7) % 30)]!;
  const level: Level = {
    n,
    moves: src.moves,
    colors: src.colors,
    layout: [...src.layout],
    goals: src.goals.map((g) => ({ ...g })),
    stars: [...src.stars] as [number, number, number],
    ...(src.relics !== undefined ? { relics: src.relics } : {}),
    ...(src.rise ? { rise: { ...src.rise } } : {}),
  };
  later.set(n, level);
  return level;
}

/** A level by its number, from 1. */
export function levelAt(n: number): Level | null {
  if (!isLevelNumber(n)) return null;
  return LEVELS[n - 1] ?? laterLevel(n);
}

/** The chapter a level is in, from 0. */
export const chapterOf = (n: number) => Math.floor((n - 1) / PER_CHAPTER);

/** The chapter a level sits in, cycling the five shipped chapters after them. */
export function chapterAt(n: number): Chapter {
  const c = chapterOf(n);
  const base = CHAPTERS[c % CHAPTERS.length]!;
  if (c < CHAPTERS.length) return base;
  return { ...base, name: `${base.name} ${Math.floor(c / CHAPTERS.length) + 1}` };
}

/**
 * The last level number the map shows: every level up through the next one you can
 * play, then locked ones ahead, and at least LEVELS_SHOWN.
 */
export function levelsListed(next: number): number {
  const n = isLevelNumber(next) ? next : 1;
  return Math.min(MAX_LEVEL, Math.max(LEVELS_SHOWN, n + LEVELS_AHEAD));
}
