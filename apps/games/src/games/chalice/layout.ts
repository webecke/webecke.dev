/**
 * Laying a board of 3 to 5 dimensions out flat: small square boards (X across, Y down),
 * put side by side and in rows for the third and fourth directions, and in blocks for the
 * fifth. No React.
 *
 * Each direction goes across or down, at a level: 0 within a small board, 1 from small
 * board to small board, 2 from block to block. A wide screen spreads them across; a tall
 * one stacks them. In 5D the four blocks can also sit two by two ("square"), read left to
 * right and then the next row. The page uses whichever gives the bigger squares.
 */
import { geometry, type Dims } from '../../../shared/chalice/rules';

export type Orientation = 'wide' | 'tall' | 'square';

/** The gap between small boards, and between blocks, in squares. */
const GAP = [0, 0.45, 1.2];

/** Which directions go across and which down, innermost first. */
const PLACES: Record<Dims, Partial<Record<Orientation, { across: number[]; down: number[]; wrap?: { axis: number; cols: number } }>>> = {
  3: { wide: { across: [0, 2], down: [1] }, tall: { across: [0], down: [1, 2] } },
  4: { wide: { across: [0, 2], down: [1, 3] }, tall: { across: [0, 3], down: [1, 2] } },
  5: { wide: { across: [0, 2, 4], down: [1, 3] }, tall: { across: [0, 3], down: [1, 2, 4] }, square: { across: [0, 2], down: [1, 3], wrap: { axis: 4, cols: 2 } } },
};

export const orientations = (dims: Dims) => Object.keys(PLACES[dims]) as Orientation[];

export interface Layout {
  dims: Dims;
  orientation: Orientation;
  across: number[];
  down: number[];
  /** A direction whose blocks wrap into rows of `cols`, if any. */
  wrap: { axis: number; cols: number } | null;
  /** The whole board's size, in squares. */
  width: number;
  height: number;
  /** Each square's top left corner, in squares. */
  x: number[];
  y: number[];
  /** Each small board's box (x, y, size), and each block's (x, y, w, h). */
  boards: { x: number; y: number; size: number }[];
  blocks: { x: number; y: number; w: number; h: number }[];
}

/** Where each level along a line of axes starts, and how long the line is. */
function span(side: number, axes: number[]) {
  const step: number[] = [];
  let size = 0;
  axes.forEach((_, level) => {
    if (level === 0) {
      step.push(1);
      size = side;
    } else {
      step.push(size + GAP[level]!);
      size = side * size + (side - 1) * GAP[level]!;
    }
  });
  return { step, size };
}

const layouts = new Map<string, Layout>();

export function layout(dims: Dims, orientation: Orientation): Layout {
  const key = `${dims}:${orientation}`;
  const known = layouts.get(key);
  if (known) return known;
  const g = geometry(dims);
  const place = PLACES[dims][orientation] ?? PLACES[dims].wide!;
  const { across, down } = place;
  const wrap = place.wrap ?? null;
  const a = span(g.side, across);
  const d = span(g.side, down);
  const rows = wrap ? Math.ceil(g.side / wrap.cols) : 1;
  const blockAt = (c: number[]) => {
    if (!wrap) return { bx: 0, by: 0 };
    const v = c[wrap.axis]!;
    return { bx: (v % wrap.cols) * (a.size + GAP[2]!), by: Math.floor(v / wrap.cols) * (d.size + GAP[2]!) };
  };
  const x = g.coords.map((c) => across.reduce((sum, axis, level) => sum + c[axis]! * a.step[level]!, 0) + blockAt(c).bx);
  const y = g.coords.map((c) => down.reduce((sum, axis, level) => sum + c[axis]! * d.step[level]!, 0) + blockAt(c).by);
  const boards: Layout['boards'] = [];
  const blocks: Layout['blocks'] = [];
  for (let i = 0; i < g.cells; i++) {
    const c = g.coords[i]!;
    if (c[0] !== 0 || c[1] !== 0) continue;
    boards.push({ x: x[i]!, y: y[i]!, size: g.side });
    const outer = wrap ? [wrap.axis] : ([across[2], down[2]].filter((v) => v !== undefined) as number[]);
    // A block: everything sharing this square's level-2 coordinate, drawn once.
    if (outer.length && c.every((v, axis) => v === 0 || outer.includes(axis))) {
      const w = across.length > 2 ? span(g.side, across.slice(0, 2)).size : a.size;
      const h = down.length > 2 ? span(g.side, down.slice(0, 2)).size : d.size;
      blocks.push({ x: x[i]!, y: y[i]!, w, h });
    }
  }
  const width = wrap ? wrap.cols * a.size + (wrap.cols - 1) * GAP[2]! : a.size;
  const height = wrap ? rows * d.size + (rows - 1) * GAP[2]! : d.size;
  const l: Layout = { dims, orientation, across, down, wrap, width, height, x, y, boards, blocks };
  layouts.set(key, l);
  return l;
}

/** The layout that gives the biggest squares in a box `w` by `h`, and that square size. */
export function bestLayout(dims: Dims, w: number, h: number): { layout: Layout; cell: number } {
  let best: { layout: Layout; cell: number } | null = null;
  for (const o of orientations(dims)) {
    const l = layout(dims, o);
    const cell = Math.min(w / l.width, h / l.height);
    if (!best || cell > best.cell + 0.01) best = { layout: l, cell };
  }
  return best!;
}

/** Where an axis sits: across or down, and at what level. */
export function placeOf(l: Layout, axis: number): { dir: 'across' | 'down' | 'blocks'; level: number } {
  if (l.wrap?.axis === axis) return { dir: 'blocks', level: 2 };
  const i = l.across.indexOf(axis);
  return i >= 0 ? { dir: 'across', level: i } : { dir: 'down', level: l.down.indexOf(axis) };
}

export const LEVEL_WORDS = ['inside each small board', 'from board to board', 'from block to block'];

/** One step from `cell` along `axis` (by +1 or -1), or the same square at the edge. */
export function stepAlong(dims: Dims, cell: number, axis: number, by: 1 | -1): number {
  const g = geometry(dims);
  const v = g.coords[cell]![axis]! + by;
  if (v < 0 || v >= g.side) return cell;
  return cell + by * g.stride[axis]!;
}
