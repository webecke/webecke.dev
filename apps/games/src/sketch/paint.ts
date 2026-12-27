/**
 * Puts a drawing (shared/sketch.ts) on a canvas, all at once or a bit at a time. Always
 * SKETCH_SIZE pixels square, whatever size it shows at, so a fill lands the same on every
 * screen. No React.
 */
import { BRUSHES, BUCKET, INKS, PAPER, SKETCH_SIZE, decodePath, type Points, type Sketch } from '../../shared/sketch';

/** A fill counts for this many points when a drawing plays back: a short pause, then it lands. */
const FILL_POINTS = 6;

export interface Mark {
  ink: number;
  tool: number;
  points: Points;
  /** Its length in playback. */
  length: number;
}

/** A long straight run has only its ends (`thin`): points put back along it, so it plays at a hand's pace and stays straight. */
const STEP = 24;
function fillIn(p: Points): Points {
  const out: Points = [p[0]!, p[1]!];
  for (let i = 2; i < p.length; i += 2) {
    const [x, y, nx, ny] = [p[i - 2]!, p[i - 1]!, p[i]!, p[i + 1]!];
    const steps = Math.max(1, Math.ceil(Math.hypot(nx - x, ny - y) / STEP));
    for (let k = 1; k <= steps; k++) out.push(x + ((nx - x) * k) / steps, y + ((ny - y) * k) / steps);
  }
  return out;
}

export function marksOf(sketch: Sketch): Mark[] {
  return sketch.map(([ink, tool, path]) => {
    const points = fillIn(decodePath(path) ?? [0, 0]);
    return { ink, tool, points, length: tool === BUCKET ? FILL_POINTS : points.length / 2 };
  });
}

export const lengthOf = (marks: Mark[]) => marks.reduce((n, m) => n + m.length, 0);

/**
 * Draws points `from` up to `to` (counts) of one line. Curves run from middle to middle of
 * the points, so drawing a line a piece at a time looks the same as all at once.
 */
export function drawLine(ctx: CanvasRenderingContext2D, ink: number, tool: number, p: Points, from: number, to: number): void {
  const n = p.length / 2;
  const width = BRUSHES[tool] ?? BRUSHES[0];
  ctx.strokeStyle = ctx.fillStyle = INKS[ink]?.color ?? INKS[1].color;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = 'round';
  const mid = (i: number): [number, number] => [(p[i * 2 - 2]! + p[i * 2]!) / 2, (p[i * 2 - 1]! + p[i * 2 + 1]!) / 2];
  ctx.beginPath();
  if (from === 0) {
    ctx.arc(p[0]!, p[1]!, width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
  }
  for (let i = Math.max(1, from); i < to; i++) {
    const start = i === 1 ? ([p[0]!, p[1]!] as const) : mid(i - 1);
    ctx.moveTo(...start);
    if (i > 1) ctx.quadraticCurveTo(p[i * 2 - 2]!, p[i * 2 - 1]!, ...mid(i));
    else ctx.lineTo(...mid(1));
    if (i === n - 1) ctx.lineTo(p[i * 2]!, p[i * 2 + 1]!);
  }
  ctx.stroke();
}

/** Fills the area around a point: everything touching it that's about its color, then a pixel more, to close the soft edge of the lines around it. */
export function fill(ctx: CanvasRenderingContext2D, ink: number, x: number, y: number): void {
  const S = SKETCH_SIZE;
  const image = ctx.getImageData(0, 0, S, S);
  const px = image.data;
  const start = Math.min(S - 1, y) * S + Math.min(S - 1, x);
  const [r, g, b] = [px[start * 4]!, px[start * 4 + 1]!, px[start * 4 + 2]!];
  const like = (i: number) => Math.abs(px[i * 4]! - r) + Math.abs(px[i * 4 + 1]! - g) + Math.abs(px[i * 4 + 2]! - b) < 90;
  const seen = new Uint8Array(S * S);
  const stack = [start];
  seen[start] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    const cx = i % S;
    for (const j of [cx > 0 ? i - 1 : -1, cx < S - 1 ? i + 1 : -1, i - S, i + S]) {
      if (j < 0 || j >= S * S || seen[j]) continue;
      if (like(j)) {
        seen[j] = 1;
        stack.push(j);
      } else seen[j] = 2; // The edge: colored, not crossed.
    }
  }
  const hex = parseInt((INKS[ink]?.color ?? '#000000').slice(1), 16);
  for (let i = 0; i < S * S; i++) {
    if (!seen[i]) continue;
    px[i * 4] = hex >> 16;
    px[i * 4 + 1] = (hex >> 8) & 255;
    px[i * 4 + 2] = hex & 255;
    px[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
}

export function clear(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, SKETCH_SIZE, SKETCH_SIZE);
}

/** Draws a list of marks from one playback position to another. */
export function paint(ctx: CanvasRenderingContext2D, marks: Mark[], from: number, to: number): void {
  let at = 0;
  for (const m of marks) {
    const [a, b] = [Math.max(0, from - at), Math.min(m.length, to - at)];
    at += m.length;
    if (b <= a) continue;
    if (m.tool !== BUCKET) drawLine(ctx, m.ink, m.tool, m.points, a, b);
    else if (b === m.length) fill(ctx, m.ink, m.points[0]!, m.points[1]!);
  }
}

/** A canvas's pen, ready for a drawing. */
export function pen(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  if (canvas.width !== SKETCH_SIZE) canvas.width = canvas.height = SKETCH_SIZE;
  return canvas.getContext('2d', { willReadFrequently: true });
}
