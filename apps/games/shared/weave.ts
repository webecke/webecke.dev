/**
 * Spellweave's rules (no React): a match-3 board of five kinds of gem, with hex stones
 * rising from the bottom. Swap two gems side by side to line up three or more of a kind;
 * they clear, and every hex stone next to a cleared gem cracks. The shape of a match
 * casts a spell:
 *
 * - a line of 4: **Fire** burns its whole row (or column);
 * - a line of 5 or more: **Inferno** burns its row and its column;
 * - an L (two lines meeting at their ends): **Frost** holds the hex back two moves and
 *   shatters the hex around the corner;
 * - a T or a cross: **Storm** strikes every gem of that kind on the board;
 * - a 2×2 square: **Ward**, which blocks the next hex that breaks through (only a square
 *   your own swap makes; at most two at once).
 *
 * Every few moves the hex **rises**: everything moves up a row, and a new row comes in at
 * the bottom with hex stones in it. Hex pushed off the top costs a heart (one a rise).
 * Break enough hex to finish a chapter and pick a boon. Out of hearts ends the run.
 *
 * Score: per stage of a move (the match, then each cascade after it, `chain` 1, 2, 3…):
 * 10 for a gem, 40 for a hex broken, 10 for one cracked and 50 for a spell, all times the
 * chain; 250 × the chapter for finishing one. `reached` on the leaderboards is the chapter.
 *
 * The board is COLS × ROWS, kept as one array, row by row from the top. A move resolves
 * at once; `frames` keeps each stage (the swap, each clear, each fall, a rise) so the page
 * can play them back. Like the other arcade games, these functions change the state
 * they're given.
 */
import { Dice, type Boon } from './arcade';

export const COLS = 7;
export const ROWS = 9;
export const CELLS = COLS * ROWS;
/** Kinds of gem. */
export const KINDS = 5;
export const KIND_NAMES = ['Flame', 'Tide', 'Spark', 'Leaf', 'Dusk'] as const;
export const START_HEARTS = 3;
export const MOST_HEARTS = 5;
export const MOST_WARDS = 2;
/** Moves Frost holds the hex back. */
export const FROST_MOVES = 2;
export const GLORY_POINTS = 750;

export interface Gem {
  id: number;
  kind: 'gem';
  /** 0 to KINDS - 1. */
  color: number;
}
export interface Hex {
  id: number;
  kind: 'hex';
  /** Cracks it takes to break. A spell that hits it directly breaks it at once. */
  hp: number;
}
export type Piece = Gem | Hex;
export type Grid = (Piece | null)[];

export type Spell = 'fire' | 'inferno' | 'frost' | 'storm' | 'ward';
export const SPELL_NAMES: Record<Spell, string> = { fire: 'Fire', inferno: 'Inferno', frost: 'Frost', storm: 'Storm', ward: 'Ward' };

/** A match on the board: its cells, its kind of gem, and the spell its shape casts. */
export interface Match {
  cells: number[];
  color: number;
  spell: Spell | null;
  /** Where the spell centers: the corner of an L, the crossing of a T, the middle of a line. */
  at: number;
  /** Which way a line runs: Fire burns that way. */
  dir: 'h' | 'v';
}

export interface Cast {
  spell: Spell;
  color: number;
  at: number;
  dir: 'h' | 'v';
}

/** A piece the stage took off the board (or cracked). */
export interface Hit {
  at: number;
  piece: Piece;
  /** For hex: broken (gone) or only cracked. Gems are always gone. */
  broke: boolean;
}

export type Frame =
  | { kind: 'swap'; grid: Grid; a: number; b: number }
  | { kind: 'clear'; grid: Grid; chain: number; points: number; score: number; hits: Hit[]; casts: Cast[] }
  | { kind: 'fall'; grid: Grid }
  | { kind: 'rise'; grid: Grid; pushed: Piece[]; hurt: boolean; blocked: boolean; hearts: number }
  | { kind: 'shuffle'; grid: Grid }
  | { kind: 'chapter'; chapter: number; points: number; score: number };

export type BoonId = 'mend' | 'vigor' | 'ward' | 'slow' | 'thin' | 'reach' | 'scholar' | 'glory';

export const BOONS: Record<BoonId, Omit<Boon<BoonId>, 'id'>> = {
  mend: { name: 'Second wind', text: 'Get a heart back.' },
  vigor: { name: 'Tough', text: 'One more heart, and they’re all full.' },
  ward: { name: 'Ward', text: 'Blocks the next hex that breaks through.' },
  slow: { name: 'Slow tide', text: 'The hex rises one move later.' },
  thin: { name: 'Thin veil', text: 'Rising rows bring one less hex stone.' },
  reach: { name: 'Long reach', text: 'Matches crack hex at their corners too.' },
  scholar: { name: 'Scholar', text: 'A quarter more points for everything.' },
  glory: { name: 'Glory', text: `${GLORY_POINTS} points, right now.` },
};

export interface WeaveState {
  seed: number;
  grid: Grid;
  nextId: number;
  hearts: number;
  maxHearts: number;
  score: number;
  chapter: number;
  /** Hex broken this chapter, and how many the chapter needs. */
  broken: number;
  moves: number;
  /** Moves until the hex rises. */
  untilRise: number;
  ward: number;
  slow: number;
  thin: number;
  reach: boolean;
  scholar: number;
  phase: 'play' | 'boon' | 'dead';
  offer: BoonId[];
  /** What the last call did, stage by stage. */
  frames: Frame[];
}

// ---------------------------------------------------------------------------------------
// The board's geometry.

export const rowOf = (i: number) => Math.floor(i / COLS);
export const colOf = (i: number) => i % COLS;
export const at = (row: number, col: number) => row * COLS + col;
const inside = (row: number, col: number) => row >= 0 && row < ROWS && col >= 0 && col < COLS;

/** Whether two cells are side by side (not diagonal). */
export function adjacent(a: number, b: number): boolean {
  return Math.abs(rowOf(a) - rowOf(b)) + Math.abs(colOf(a) - colOf(b)) === 1;
}

/** The cells around `i`: the four beside it, or all eight with `corners`. */
export function around(i: number, corners = false): number[] {
  const r = rowOf(i);
  const c = colOf(i);
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      if (!corners && dr && dc) continue;
      if (inside(r + dr, c + dc)) out.push(at(r + dr, c + dc));
    }
  return out;
}

/** The kind of gem at a cell, or -1 for hex or nothing. */
const colorAt = (grid: Grid, i: number) => {
  const p = grid[i];
  return p && p.kind === 'gem' ? p.color : -1;
};

// ---------------------------------------------------------------------------------------
// The chapters.

/** Hex a chapter needs broken. */
export const need = (chapter: number) => 12 + 6 * chapter;
/** Moves between rises, before Slow tide. */
export const riseEvery = (chapter: number) => Math.max(2, 4 - Math.floor((chapter - 1) / 2));
/** Hex stones in a rising row, before Thin veil. */
export const hexPerRow = (chapter: number) => Math.min(6, 4 + Math.floor((chapter - 1) / 2));
/** The chance that a hex stone in a rising row takes two cracks. */
export const thickChance = (chapter: number) => Math.min(0.6, 0.15 * (chapter - 1));

const movesToRise = (s: WeaveState) => riseEvery(s.chapter) + s.slow;

// ---------------------------------------------------------------------------------------
// Finding matches.

/**
 * Every match on the board. Lines of 3 or more of a kind, joined where they share a gem
 * (an L, T or cross), then 2×2 squares of a kind that aren't part of a line.
 */
export function findMatches(grid: Grid): Match[] {
  const runs: { cells: number[]; dir: 'h' | 'v'; color: number }[] = [];
  for (const dir of ['h', 'v'] as const) {
    const outer = dir === 'h' ? ROWS : COLS;
    const inner = dir === 'h' ? COLS : ROWS;
    for (let o = 0; o < outer; o++) {
      let start = 0;
      for (let k = 1; k <= inner; k++) {
        const cell = (n: number) => (dir === 'h' ? at(o, n) : at(n, o));
        const same = k < inner && colorAt(grid, cell(k)) >= 0 && colorAt(grid, cell(k)) === colorAt(grid, cell(start));
        if (same) continue;
        if (k - start >= 3 && colorAt(grid, cell(start)) >= 0) {
          runs.push({ cells: Array.from({ length: k - start }, (_, n) => cell(start + n)), dir, color: colorAt(grid, cell(start)) });
        }
        start = k;
      }
    }
  }

  // Join runs that share a cell.
  const parent = runs.map((_, n) => n);
  const find = (n: number): number => (parent[n] === n ? n : (parent[n] = find(parent[n]!)));
  const owner = new Map<number, number>();
  runs.forEach((run, n) => {
    for (const c of run.cells) {
      const o = owner.get(c);
      if (o === undefined) owner.set(c, n);
      else parent[find(n)] = find(o);
    }
  });
  const groups = new Map<number, number[]>();
  runs.forEach((_, n) => {
    const root = find(n);
    groups.set(root, [...(groups.get(root) ?? []), n]);
  });

  const matches: Match[] = [];
  const used = new Set<number>();
  for (const members of groups.values()) {
    const group = members.map((n) => runs[n]!);
    const cells = [...new Set(group.flatMap((r) => r.cells))];
    cells.forEach((c) => used.add(c));
    const color = group[0]!.color;
    if (group.length === 1) {
      const run = group[0]!;
      const spell = run.cells.length >= 5 ? 'inferno' : run.cells.length === 4 ? 'fire' : null;
      matches.push({ cells, color, spell, at: run.cells[Math.floor((run.cells.length - 1) / 2)]!, dir: run.dir });
      continue;
    }
    // Lines that cross: an L if they meet at both their ends, a T or a cross if not.
    const across = group.filter((r) => r.dir === 'h');
    const down = group.filter((r) => r.dir === 'v');
    let pivot = -1;
    let corner = false;
    for (const h of across)
      for (const v of down) {
        const shared = h.cells.find((c) => v.cells.includes(c));
        if (shared === undefined) continue;
        const end = (r: typeof h) => shared === r.cells[0] || shared === r.cells[r.cells.length - 1];
        const isCorner = end(h) && end(v);
        // A T anywhere in the group makes it a Storm.
        if (pivot < 0 || (corner && !isCorner)) {
          pivot = shared;
          corner = isCorner;
        }
      }
    if (pivot < 0) {
      // Parallel runs can't share a cell, so this doesn't happen; treat it as a line.
      const longest = group.reduce((a, b) => (b.cells.length > a.cells.length ? b : a));
      matches.push({ cells, color, spell: null, at: longest.cells[0]!, dir: longest.dir });
      continue;
    }
    matches.push({ cells, color, spell: corner ? 'frost' : 'storm', at: pivot, dir: 'h' });
  }

  // Squares.
  for (let r = 0; r < ROWS - 1; r++)
    for (let c = 0; c < COLS - 1; c++) {
      const cells = [at(r, c), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1)];
      const color = colorAt(grid, cells[0]!);
      if (color < 0 || cells.some((x) => colorAt(grid, x) !== color || used.has(x))) continue;
      cells.forEach((x) => used.add(x));
      matches.push({ cells, color, spell: 'ward', at: cells[0]!, dir: 'h' });
    }
  return matches;
}

/** The grid with two cells swapped. */
function swapped(grid: Grid, a: number, b: number): Grid {
  const g = [...grid];
  [g[a], g[b]] = [g[b]!, g[a]!];
  return g;
}

/** Whether swapping two cells is a move: side by side, both gems, and it makes a match. */
export function canSwap(grid: Grid, a: number, b: number): boolean {
  if (!adjacent(a, b) || colorAt(grid, a) < 0 || colorAt(grid, b) < 0) return false;
  if (colorAt(grid, a) === colorAt(grid, b)) return false;
  return findMatches(swapped(grid, a, b)).some((m) => m.cells.includes(a) || m.cells.includes(b));
}

/** A move that works, or null if there's none: for hints, and to know when to shuffle. */
export function findMove(grid: Grid): [number, number] | null {
  for (let i = 0; i < CELLS; i++) {
    for (const j of [i + 1, i + COLS]) {
      if (j >= CELLS || (j === i + 1 && colOf(j) === 0)) continue;
      if (canSwap(grid, i, j)) return [i, j];
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------
// Making pieces.

function gem(s: WeaveState, color: number): Gem {
  return { id: s.nextId++, kind: 'gem', color };
}

/**
 * A kind of gem for cell `i` that doesn't make a line or square with the cells above it
 * and to its left. The board fills from the top left, so that's all it needs to check.
 */
function safeColor(grid: Grid, i: number, dice: Dice): number {
  const r = rowOf(i);
  const c = colOf(i);
  const banned = new Set<number>();
  const pair = (a: number, b: number) => {
    const x = colorAt(grid, a);
    if (x >= 0 && x === colorAt(grid, b)) banned.add(x);
  };
  if (c >= 2) pair(at(r, c - 1), at(r, c - 2));
  if (r >= 2) pair(at(r - 1, c), at(r - 2, c));
  if (c >= 1 && r >= 1) {
    const x = colorAt(grid, at(r, c - 1));
    if (x >= 0 && x === colorAt(grid, at(r - 1, c)) && x === colorAt(grid, at(r - 1, c - 1))) banned.add(x);
  }
  const allowed = Array.from({ length: KINDS }, (_, n) => n).filter((n) => !banned.has(n));
  return dice.pick(allowed);
}

/** A row of hex stones in random cells, and gems that make no match in the rest. */
function fillRow(s: WeaveState, grid: Grid, row: number, dice: Dice) {
  const count = Math.max(1, hexPerRow(s.chapter) - s.thin);
  const hexCols = new Set(dice.sample(Array.from({ length: COLS }, (_, n) => n), count));
  for (let c = 0; c < COLS; c++) {
    const i = at(row, c);
    if (hexCols.has(c)) grid[i] = { id: s.nextId++, kind: 'hex', hp: dice.chance(thickChance(s.chapter)) ? 2 : 1 };
    else {
      grid[i] = null;
      grid[i] = gem(s, safeColor(grid, i, dice));
    }
  }
}

// ---------------------------------------------------------------------------------------
// A run.

export function newRun(seed: number): WeaveState {
  const s: WeaveState = {
    seed,
    grid: [],
    nextId: 1,
    hearts: START_HEARTS,
    maxHearts: START_HEARTS,
    score: 0,
    chapter: 1,
    broken: 0,
    moves: 0,
    untilRise: riseEvery(1),
    ward: 0,
    slow: 0,
    thin: 0,
    reach: false,
    scholar: 0,
    phase: 'play',
    offer: [],
    frames: [],
  };
  const dice = new Dice(s);
  // Gems above, two rows of hex coming up from the bottom; again until there's a move.
  do {
    s.grid = Array<Piece | null>(CELLS).fill(null);
    for (let i = 0; i < CELLS - 2 * COLS; i++) s.grid[i] = gem(s, safeColor(s.grid, i, dice));
    fillRow(s, s.grid, ROWS - 2, dice);
    fillRow(s, s.grid, ROWS - 1, dice);
  } while (!findMove(s.grid) || findMatches(s.grid).length);
  return s;
}

/** Points after Scholar. */
const worth = (s: WeaveState, points: number) => Math.round(points * (1 + 0.25 * s.scholar));

/**
 * Swaps two gems, if that's a move, and resolves everything it sets off: the matches and
 * their spells, the cascades, the hex rising, a chapter finished, a shuffle if no move is
 * left. False (and nothing changes) if it isn't a move.
 */
export function swap(s: WeaveState, a: number, b: number): boolean {
  s.frames = [];
  if (s.phase !== 'play' || a < 0 || b < 0 || a >= CELLS || b >= CELLS || !canSwap(s.grid, a, b)) return false;
  const dice = new Dice(s);
  s.grid = swapped(s.grid, a, b);
  s.frames.push({ kind: 'swap', grid: [...s.grid], a, b });
  s.moves += 1;
  resolve(s, dice);

  if (s.broken >= need(s.chapter)) {
    const points = worth(s, 250 * s.chapter);
    s.score += points;
    s.frames.push({ kind: 'chapter', chapter: s.chapter, points, score: s.score });
    s.phase = 'boon';
    s.offer = offer(s, dice);
    return true;
  }

  s.untilRise -= 1;
  if (s.untilRise <= 0) {
    rise(s, dice);
    s.untilRise = movesToRise(s);
  }
  if (s.phase === 'play') ensureMove(s, dice);
  return true;
}

/** Clears matches, casts their spells and lets the board fall, until nothing matches. */
function resolve(s: WeaveState, dice: Dice) {
  for (let chain = 1; ; chain++) {
    const matches = findMatches(s.grid);
    if (!matches.length) return;
    const gone = new Set<number>(); // gems cleared
    const direct = new Set<number>(); // hex a spell hits, broken at once
    const casts: Cast[] = [];
    for (const m of matches) {
      m.cells.forEach((c) => gone.add(c));
      if (!m.spell) continue;
      casts.push({ spell: m.spell, color: m.color, at: m.at, dir: m.dir });
      const area: number[] = [];
      const r = rowOf(m.at);
      const c = colOf(m.at);
      const row = () => Array.from({ length: COLS }, (_, n) => at(r, n));
      const col = () => Array.from({ length: ROWS }, (_, n) => at(n, c));
      if (m.spell === 'fire') area.push(...(m.dir === 'h' ? row() : col()));
      if (m.spell === 'inferno') area.push(...row(), ...col());
      if (m.spell === 'storm') for (let i = 0; i < CELLS; i++) if (colorAt(s.grid, i) === m.color) area.push(i);
      if (m.spell === 'frost') {
        area.push(...around(m.at, true));
        s.untilRise += FROST_MOVES;
      }
      // Only a square you make yourself wards: ones that fall into place just clear.
      if (m.spell === 'ward' && chain === 1) s.ward = Math.min(MOST_WARDS, s.ward + 1);
      for (const i of area) {
        const p = s.grid[i];
        if (p?.kind === 'gem') gone.add(i);
        else if (p?.kind === 'hex') direct.add(i);
      }
    }
    // Every gem cleared cracks the hex beside it, once a stage.
    const cracked = new Set<number>();
    for (const i of gone) for (const j of around(i, s.reach)) if (s.grid[j]?.kind === 'hex' && !direct.has(j)) cracked.add(j);

    const hits: Hit[] = [];
    let points = 0;
    for (const i of gone) {
      hits.push({ at: i, piece: s.grid[i]!, broke: true });
      s.grid[i] = null;
      points += 10;
    }
    for (const i of [...direct, ...cracked]) {
      const p = s.grid[i] as Hex;
      const broke = direct.has(i) || p.hp <= 1;
      hits.push({ at: i, piece: p, broke });
      if (broke) {
        s.grid[i] = null;
        s.broken += 1;
        points += 40;
      } else {
        s.grid[i] = { ...p, hp: p.hp - 1 };
        points += 10;
      }
    }
    points += 50 * casts.length;
    const gained = worth(s, points * chain);
    s.score += gained;
    s.frames.push({ kind: 'clear', grid: [...s.grid], chain, points: gained, score: s.score, hits, casts });
    fall(s, dice);
  }
}

/** Everything drops into the gaps below it, and new gems fill the top. */
function fall(s: WeaveState, dice: Dice) {
  for (let c = 0; c < COLS; c++) {
    let write = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      const p = s.grid[at(r, c)];
      if (!p) continue;
      s.grid[at(r, c)] = null;
      s.grid[at(write, c)] = p;
      write -= 1;
    }
    for (let r = write; r >= 0; r--) s.grid[at(r, c)] = gem(s, dice.int(KINDS));
  }
  s.frames.push({ kind: 'fall', grid: [...s.grid] });
}

/** The hex rises: everything moves up a row, and a new row comes in at the bottom. */
function rise(s: WeaveState, dice: Dice) {
  const pushed = s.grid.slice(0, COLS).filter((p): p is Hex => p?.kind === 'hex');
  s.grid = [...s.grid.slice(COLS), ...Array<Piece | null>(COLS).fill(null)];
  fillRow(s, s.grid, ROWS - 1, dice);
  let hurt = false;
  let blocked = false;
  if (pushed.length) {
    if (s.ward > 0) {
      s.ward -= 1;
      blocked = true;
    } else {
      s.hearts -= 1;
      hurt = true;
      if (s.hearts <= 0) s.phase = 'dead';
    }
  }
  s.frames.push({ kind: 'rise', grid: [...s.grid], pushed, hurt, blocked, hearts: s.hearts });
  // The new row is made to match nothing, but what rose with it might now.
  if (s.phase === 'play' && findMatches(s.grid).length) resolve(s, dice);
}

/** If there's no move left, the gems change places until there is. */
function ensureMove(s: WeaveState, dice: Dice) {
  if (findMove(s.grid)) return;
  const spots = s.grid.flatMap((p, i) => (p?.kind === 'gem' ? [i] : []));
  for (let tries = 0; tries < 200; tries++) {
    const gems = dice.sample(
      spots.map((i) => s.grid[i]!),
      spots.length,
    );
    const g = [...s.grid];
    spots.forEach((i, n) => (g[i] = gems[n]!));
    if (!findMatches(g).length && findMove(g)) {
      s.grid = g;
      s.frames.push({ kind: 'shuffle', grid: [...s.grid] });
      return;
    }
  }
  // Hardly ever: too much hex for any move. New gems, then, which always leaves some.
  for (const i of spots) s.grid[i] = null;
  for (const i of spots) s.grid[i] = gem(s, safeColor(s.grid, i, dice));
  s.frames.push({ kind: 'shuffle', grid: [...s.grid] });
}

/** Three boons to pick from, leaving out ones that would do nothing. */
function offer(s: WeaveState, dice: Dice): BoonId[] {
  const pool = (Object.keys(BOONS) as BoonId[]).filter((id) => {
    if (id === 'mend') return s.hearts < s.maxHearts;
    if (id === 'vigor') return s.maxHearts < MOST_HEARTS;
    if (id === 'ward') return s.ward < MOST_WARDS;
    if (id === 'slow') return s.slow < 2;
    if (id === 'thin') return s.thin < 2;
    if (id === 'reach') return !s.reach;
    return true;
  });
  return dice.sample(pool, 3);
}

/** Takes a boon from the offer and starts the next chapter. */
export function choose(s: WeaveState, id: BoonId) {
  if (s.phase !== 'boon' || !s.offer.includes(id)) return;
  s.frames = [];
  if (id === 'mend') s.hearts = Math.min(s.maxHearts, s.hearts + 1);
  if (id === 'vigor') {
    s.maxHearts += 1;
    s.hearts = s.maxHearts;
  }
  if (id === 'ward') s.ward = Math.min(MOST_WARDS, s.ward + 1);
  if (id === 'slow') s.slow += 1;
  if (id === 'thin') s.thin += 1;
  if (id === 'reach') s.reach = true;
  if (id === 'scholar') s.scholar += 1;
  if (id === 'glory') s.score += GLORY_POINTS;
  s.chapter += 1;
  s.broken = 0;
  s.untilRise = movesToRise(s);
  s.offer = [];
  s.phase = 'play';
  ensureMove(s, new Dice(s));
}
