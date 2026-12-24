/**
 * Where Maki Loop's belt and boxes go on the page, for any track (shared/maki.ts): the
 * rules give the belt's straights, in order, and which side of its stop each box sits on;
 * this walks the belt round and puts every cell, box and compartment somewhere. No React,
 * so the tests can check nothing overlaps.
 *
 * Boxes are drawn in their own frame, as if they sat above the belt with the open end
 * down; `turn` is how far to rotate that to face the belt.
 */
import { BOX_SIZE, KINDS, SHAPES, trackFor, type Dir, type Track } from '../../../shared/maki';

/** A belt cell's length, in SVG units. */
export const P = 36;
export const BOX_W = 46;
export const CELL_H = 40;
/** A box's length: its compartments and the rim at each end. */
export const BOX_H = BOX_SIZE * CELL_H + 10;
/** From the middle of the belt to a box's open end. */
export const GAP = 30;
export const BELT_W = 34;
/** The belt with its rails. */
export const RAIL_W = BELT_W + 9;
const MARGIN = 14;
/** A quarter turn is one cell long. */
const R = (2 * P) / Math.PI;
/** Widest cell pitch along a leg with boxes, so fewer columns spread out without drifting too far apart. */
export const MAX_BOX_PITCH = 76;
/** Widest cell pitch along an end leg without boxes, so tall loops open up gently without looking hollow. */
export const MAX_END_PITCH = 56;

export interface Point {
  x: number;
  y: number;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Cell length along horizontal (`px`) and vertical (`py`) straight legs, in board units. */
export interface Spread {
  px?: number;
  py?: number;
}

const UNIT: Record<Dir, Point> = { 0: { x: 1, y: 0 }, 1: { x: 0, y: 1 }, 2: { x: -1, y: 0 }, 3: { x: 0, y: -1 } };

/** A point in a box's own frame (x across it, y toward the belt) turned to face `side`. */
function turned(side: Dir, x: number, y: number): Point {
  // The frame faces up (side 3) unturned; each quarter turn clockwise maps (x, y) to (-y, x).
  let p = { x, y };
  for (let q = 0; q < (side + 1) % 4; q++) p = { x: -p.y, y: p.x };
  return p;
}

export interface Geometry {
  width: number;
  height: number;
  /** The belt as an SVG path, drawn the way it runs. */
  belt: string;
  cell: (c: number) => Point;
  /**
   * Any point along the belt, in cells: `along(c)` is cell `c`'s middle, and in between it
   * follows the belt round its turns, so seats glide smoothly. Wraps round the loop.
   */
  along: (c: number) => Point;
  /** Where box `i`'s frame goes, and how many degrees it turns. */
  frame: (i: number) => { at: Point; turn: number };
  /** Box `i` on the page. */
  box: (i: number) => Rect;
  /** The area that taps box `i`: the box, its chute and the belt in front of it. */
  hit: (i: number) => Rect;
  /** The middle of compartment `k` (0: the first in, furthest from the belt) of box `i`. */
  slot: (i: number, k: number) => Point;
  /** A step from box `i` toward the belt. */
  toBelt: (i: number) => Point;
  /** Box `i`'s opening, where a piece waits for a seat. */
  mouth: (i: number) => Point;
}

/** A rectangle in box `i`'s frame, on the page. */
function rectIn(at: Point, side: Dir, x0: number, x1: number, y0: number, y1: number): Rect {
  const corners = [turned(side, x0, y0), turned(side, x1, y1)];
  const xs = corners.map((c) => at.x + c.x);
  const ys = corners.map((c) => at.y + c.y);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.abs(xs[0]! - xs[1]!), h: Math.abs(ys[0]! - ys[1]!) };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

export function geometry(track: Track, spread?: Spread): Geometry {
  const px = Math.max(P, spread?.px ?? P);
  const py = Math.max(P, spread?.py ?? P);
  // Walk the belt from (0, 0), noting every cell's middle and the path.
  const cells: Point[] = [];
  const corners: Point[] = [];
  const runs: { from: Point; end: Point; next: Point }[] = [];
  const legs: { from: Point; u: Point; v: Point; cells: number; step: number; end: Point }[] = [];
  let at: Point = { x: 0, y: 0 };
  for (const leg of track.legs) {
    const u = UNIT[leg.heading];
    const v = UNIT[((leg.heading + 1) % 4) as Dir];
    const step = leg.heading % 2 === 0 ? px : py;
    for (let i = 0; i < leg.cells; i++) cells.push({ x: at.x + u.x * (i + 0.5) * step, y: at.y + u.y * (i + 0.5) * step });
    const end = { x: at.x + u.x * leg.cells * step, y: at.y + u.y * leg.cells * step };
    const k = Math.SQRT1_2;
    // The turn's one cell, halfway round it.
    cells.push({ x: end.x + R * (u.x * k + v.x * (1 - k)), y: end.y + R * (u.y * k + v.y * (1 - k)) });
    const next = { x: end.x + R * (u.x + v.x), y: end.y + R * (u.y + v.y) };
    runs.push({ from: at, end, next });
    legs.push({ from: at, u, v, cells: leg.cells, step, end });
    corners.push(at, end);
    at = next;
  }

  const frames = track.stops.map((stop, i) => ({ at: cells[stop]!, side: track.sides[i]! }));
  const boxes = frames.map((f) => rectIn(f.at, f.side, -BOX_W / 2, BOX_W / 2, -(GAP + BOX_H), -GAP));

  // Everything drawn, to size the board.
  const xs: number[] = [];
  const ys: number[] = [];
  for (const p of corners) {
    xs.push(p.x - RAIL_W / 2, p.x + RAIL_W / 2);
    ys.push(p.y - RAIL_W / 2, p.y + RAIL_W / 2);
  }
  for (const b of boxes) {
    xs.push(b.x, b.x + b.w);
    ys.push(b.y, b.y + b.h + 2.5);
  }
  const dx = MARGIN - Math.min(...xs);
  const dy = MARGIN - Math.min(...ys);
  const move = (p: Point): Point => ({ x: p.x + dx, y: p.y + dy });
  const moveRect = (r: Rect): Rect => ({ ...r, x: r.x + dx, y: r.y + dy });
  const xy = (p: Point) => `${round(p.x + dx)} ${round(p.y + dy)}`;
  const belt =
    runs.map((r, i) => `${i ? 'L' : 'M'}${xy(r.from)}L${xy(r.end)}A${round(R)} ${round(R)} 0 0 1 ${xy(r.next)}`).join('') + 'Z';

  // Every cell on a straight is `step` long; every turn cell is `P` long along the arc.
  const along = (c: number): Point => {
    let d = (((c + 0.5) % track.length) + track.length) % track.length;
    for (const l of legs) {
      if (d < l.cells) return move({ x: l.from.x + l.u.x * d * l.step, y: l.from.y + l.u.y * d * l.step });
      d -= l.cells;
      if (d < 1) {
        const a = (d * Math.PI) / 2;
        const c = { x: l.end.x + R * l.v.x, y: l.end.y + R * l.v.y };
        return move({ x: c.x + R * (l.u.x * Math.sin(a) - l.v.x * Math.cos(a)), y: c.y + R * (l.u.y * Math.sin(a) - l.v.y * Math.cos(a)) });
      }
      d -= 1;
    }
    return move(cells[0]!);
  };

  return {
    width: Math.max(...xs) + dx + MARGIN,
    height: Math.max(...ys) + dy + MARGIN,
    belt,
    cell: (c) => move(cells[c]!),
    along,
    frame: (i) => ({ at: move(frames[i]!.at), turn: ((frames[i]!.side + 1) % 4) * 90 }),
    box: (i) => moveRect(boxes[i]!),
    // As wide as the boxes are apart, so the tap area is a good size even when the box is narrow.
    hit: (i) => moveRect(rectIn(frames[i]!.at, frames[i]!.side, -(P - 2), P - 2, -(GAP + BOX_H), BELT_W / 2)),
    slot: (i, k) => {
      const f = frames[i]!;
      const p = turned(f.side, 0, -(GAP + BOX_H - 5 - (k + 0.5) * CELL_H));
      return move({ x: f.at.x + p.x, y: f.at.y + p.y });
    },
    toBelt: (i) => turned(frames[i]!.side, 0, 1),
    mouth: (i) => {
      const f = frames[i]!;
      const p = turned(f.side, 0, -(GAP + 4));
      return move({ x: f.at.x + p.x, y: f.at.y + p.y });
    },
  };
}

/** How wide and tall a belt is, in board units. */
export interface BoardSize {
  width: number;
  height: number;
}

/**
 * The most boxes a level deals: one per kind of sushi, plus the spare. One more spare
 * (the rare level made roomier) still fits, because the long side only grows every two boxes.
 */
export const MOST_BOXES = KINDS + 1;

function measureBiggest(): BoardSize {
  let width = 0;
  let height = 0;
  for (const shape of SHAPES) {
    for (let boxes = 2; boxes <= MOST_BOXES; boxes++) {
      const g = geometry(trackFor(shape, boxes));
      if (g.width > width) width = g.width;
      if (g.height > height) height = g.height;
    }
  }
  return { width, height };
}

/**
 * The widest and the tallest belt the game lays out. Every level is drawn at the one
 * scale that fits this, so a box, a piece and the belt stay the same size on every shape.
 */
export const BIGGEST_BOARD: BoardSize = measureBiggest();

/** Screen pixels for one board unit, so the biggest belt fits a column this wide and tall. */
export function unitPx(room: BoardSize, biggest: BoardSize = BIGGEST_BOARD): number {
  return Math.min(room.width / biggest.width, room.height / biggest.height);
}

/** How big the wooden table is in board units when it fills `room` at the shared scale. */
export function tableSize(room: BoardSize, biggest: BoardSize = BIGGEST_BOARD): BoardSize {
  const s = unitPx(room, biggest);
  if (!Number.isFinite(s) || s <= 0) return biggest;
  return { width: room.width / s, height: room.height / s };
}

/**
 * Spread a track's columns (or rows) out across a bigger table without changing the size
 * of any box, sushi piece, or the belt itself.
 */
export function spreadFor(track: Track, table: BoardSize): { px: number; py: number } {
  const base = geometry(track);
  let hCells = 0;
  let vCells = 0;
  let hBoxes = false;
  let vBoxes = false;
  for (const leg of track.legs) {
    const hasStop = track.stops.some((s) => s >= leg.start && s < leg.start + leg.cells);
    if (leg.heading % 2 === 0) {
      if (leg.cells > hCells) hCells = leg.cells;
      if (hasStop) hBoxes = true;
    } else {
      if (leg.cells > vCells) vCells = leg.cells;
      if (hasStop) vBoxes = true;
    }
  }
  const px =
    hCells > 0 && table.width > base.width
      ? Math.min(hBoxes ? MAX_BOX_PITCH : MAX_END_PITCH, P + (table.width - base.width) / hCells)
      : P;
  const py =
    vCells > 0 && table.height > base.height
      ? Math.min(vBoxes ? MAX_BOX_PITCH : MAX_END_PITCH, P + (table.height - base.height) / vCells)
      : P;
  return { px, py };
}

/**
 * Shares of the board's container, rounded the same way the page draws them. `across` is
 * a percent of the container's width; `down` times the container's height is the width
 * the container's height allows.
 */
function fitShares(board: BoardSize, biggest: BoardSize): { across: number; down: number } {
  return {
    across: Number(((board.width / biggest.width) * 100).toFixed(4)),
    down: Number((board.width / biggest.height).toFixed(4)),
  };
}

/**
 * How the page sizes this board inside its container (`container-type: size` on the
 * column the board sits in). The width is the smaller of its share of that container
 * (`cqw`) and what the container's height allows (`cqh`). That is `unitPx` for every
 * shape, so a box, a piece and the belt stay the same size on every level. The board
 * keeps its own shape, and the page centers it.
 */
export function fitStyle(board: BoardSize, biggest: BoardSize = BIGGEST_BOARD): { width: string; aspectRatio: string } {
  const { across, down } = fitShares(board, biggest);
  return {
    width: `min(${across.toFixed(4)}cqw, ${(down * 100).toFixed(4)}cqh)`,
    aspectRatio: `${board.width} / ${board.height}`,
  };
}

/** The width `fitStyle` draws once the container's width and height are known, in screen pixels. */
export function fittedWidthPx(board: BoardSize, room: BoardSize, biggest: BoardSize = BIGGEST_BOARD): number {
  const { across, down } = fitShares(board, biggest);
  return Math.min((across / 100) * room.width, down * room.height);
}
