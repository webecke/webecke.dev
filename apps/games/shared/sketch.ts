/**
 * A drawing, for every game where people draw (Con Artists and Pen Pals). It's saved as the
 * strokes that made it, in order, not as a picture: small, sharp at any size, and it can
 * draw itself again line by line. The pad and the replay are src/sketch/. No React.
 *
 * A drawing is square, SKETCH_SIZE units a side. Each stroke is `[ink, tool, path]`: a
 * place in INKS, a place in BRUSHES (or BUCKET, to fill from its one point), and its
 * points as text (`encodePath`): each point's step from the last, a character or two a
 * number, since a finger's points sit close together.
 */

export const SKETCH_SIZE = 1000;

/** The paper, and what the eraser draws with. The same in light and dark mode. */
export const PAPER = '#fffdf7';
/** Every ink, by its place. The first is the paper: the eraser. Only ever add to the end: saved drawings name inks by place. */
export const INKS = [
  { name: 'Eraser', color: PAPER },
  { name: 'Black', color: '#1f1d2b' },
  { name: 'Gray', color: '#8c8f9b' },
  { name: 'Brown', color: '#8a5230' },
  { name: 'Skin', color: '#f2b98c' },
  { name: 'Red', color: '#e03a3e' },
  { name: 'Orange', color: '#f5862e' },
  { name: 'Yellow', color: '#ffd23f' },
  { name: 'Green', color: '#2f9e55' },
  { name: 'Sky blue', color: '#5cc3f0' },
  { name: 'Blue', color: '#2b59c3' },
  { name: 'Purple', color: '#8247c4' },
  { name: 'Pink', color: '#f582b4' },
  { name: 'White', color: '#ffffff' },
] as const;
export const ERASER = 0;
const WHITE = 13;

/** Line widths, in the drawing's units. */
export const BRUSHES = [8, 20, 52] as const;
/** The tool number that fills an area instead of drawing a line. */
export const BUCKET = BRUSHES.length;

export type Stroke = [ink: number, tool: number, path: string];
export type Sketch = Stroke[];
/** x, y, x, y… */
export type Points = number[];

export const MAX_STROKES = 800;
/** All a drawing's paths together, in characters: far more than a minute or two of drawing. */
export const MAX_PATH_CHARS = 24_000;
/** Fills are the slow part of drawing it again. */
export const MAX_FILLS = 60;

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VALUE = new Map([...DIGITS].map((c, i) => [c, i]));

/** A whole number as text, 5 bits a character, small numbers first (as source maps do). */
function writeInt(n: number): string {
  let v = n < 0 ? (-n << 1) | 1 : n << 1;
  let out = '';
  do {
    const bits = v & 31;
    v >>>= 5;
    out += DIGITS[v ? bits | 32 : bits];
  } while (v);
  return out;
}

export function encodePath(points: Points): string {
  let [x, y] = [0, 0];
  let out = '';
  for (let i = 0; i + 1 < points.length; i += 2) {
    const nx = clamp(points[i]!);
    const ny = clamp(points[i + 1]!);
    out += writeInt(nx - x) + writeInt(ny - y);
    [x, y] = [nx, ny];
  }
  return out;
}

const clamp = (v: number) => Math.min(SKETCH_SIZE, Math.max(0, Math.round(v)));

/** A path's points, or null if it isn't one (or leaves the paper). */
export function decodePath(path: string): Points | null {
  const out: Points = [];
  const at = [0, 0];
  let v = 0;
  let shift = 0;
  for (const c of path) {
    const digit = VALUE.get(c);
    if (digit === undefined || shift > 10) return null;
    v |= (digit & 31) << shift;
    if (digit & 32) {
      shift += 5;
      continue;
    }
    const axis = out.length % 2;
    const n = (at[axis] = at[axis]! + (v & 1 ? -(v >> 1) : v >> 1));
    if (n < 0 || n > SKETCH_SIZE) return null;
    out.push(n);
    v = shift = 0;
  }
  return shift === 0 && out.length >= 2 && out.length % 2 === 0 ? out : null;
}

/** A line with the points it can do without left out: none it drops was over `slack` units off (Ramer-Douglas-Peucker). */
export function thin(points: Points, slack = 1.5): Points {
  const n = points.length / 2;
  if (n < 3) return points;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const spans: [number, number][] = [[0, n - 1]];
  while (spans.length) {
    const [a, b] = spans.pop()!;
    const [ax, ay, bx, by] = [points[a * 2]!, points[a * 2 + 1]!, points[b * 2]!, points[b * 2 + 1]!];
    const [dx, dy] = [bx - ax, by - ay];
    const len2 = dx * dx + dy * dy;
    let far = slack * slack;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = [points[i * 2]! - ax, points[i * 2 + 1]! - ay];
      const t = len2 ? Math.min(1, Math.max(0, (px * dx + py * dy) / len2)) : 0;
      const d2 = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d2 > far) [far, at] = [d2, i];
    }
    if (at < 0) continue;
    keep[at] = 1;
    spans.push([a, at], [at, b]);
  }
  return points.filter((_, i) => keep[i >> 1]);
}

/** A page's drawing, checked, or null if it isn't one. An empty one is fine: the game says whether that will do. */
export function parseSketch(raw: unknown): Sketch | null {
  if (!Array.isArray(raw) || raw.length > MAX_STROKES) return null;
  const out: Sketch = [];
  let chars = 0;
  let fills = 0;
  for (const s of raw) {
    if (!Array.isArray(s) || s.length !== 3) return null;
    const [ink, tool, path] = s as unknown[];
    if (!Number.isInteger(ink) || !INKS[ink as number]) return null;
    if (!Number.isInteger(tool) || (tool as number) < 0 || (tool as number) > BUCKET) return null;
    if (typeof path !== 'string' || (chars += path.length) > MAX_PATH_CHARS) return null;
    const points = decodePath(path);
    if (!points || (tool === BUCKET && (points.length !== 2 || ++fills > MAX_FILLS))) return null;
    out.push([ink as number, tool as number, path]);
  }
  return out;
}

/** Whether this stroke still fits on the drawing. */
export function hasRoom(sketch: Sketch, next: Stroke): boolean {
  if (sketch.length >= MAX_STROKES) return false;
  if (next[1] === BUCKET && sketch.filter((s) => s[1] === BUCKET).length >= MAX_FILLS) return false;
  return sketch.reduce((n, s) => n + s[2].length, next[2].length) <= MAX_PATH_CHARS;
}

/** Something's on the paper: any mark but the eraser's or white, which don't show on their own. */
export const isDrawn = (sketch: Sketch) => sketch.some((s) => s[0] !== ERASER && s[0] !== WHITE);
