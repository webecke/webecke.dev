/**
 * Round-Up's pictures, drawn in code: the hedge maze and its pen, the goats and the dogs on the
 * TV's canvas (roundup.tsx), and the minigame's icon. The same in both modes.
 */
import { CELL, isOpen, type Maze } from '../../../../shared/quest/minigames/roundup';

const INK = '#1f2430';
type C = CanvasRenderingContext2D;

export function ellipse(c: C, x: number, y: number, rx: number, ry: number, fill?: string | null, line?: string, width = 1) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
  if (fill) (c.fillStyle = fill), c.fill();
  if (line) (c.strokeStyle = line), (c.lineWidth = width), c.stroke();
}

/** Every hedge as a line from post to post, in the maze's units (not the pen's own sides). */
function hedges(m: Maze): [number, number, number, number][] {
  const inPen = (x: number, y: number) => x >= m.pen.x && x < m.pen.x + m.pen.w && y >= m.pen.y && y < m.pen.y + m.pen.h;
  const all: [number, number, number, number][] = [];
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const cell = y * m.w + x;
      if (inPen(x, y)) continue;
      if (x === 0) all.push([0, y, 0, y + 1]);
      if (y === 0) all.push([x, 0, x + 1, 0]);
      if (!isOpen(m, cell, 0) && !inPen(x + 1, y)) all.push([x + 1, y, x + 1, y + 1]);
      if (!isOpen(m, cell, 1) && !inPen(x, y + 1)) all.push([x, y + 1, x + 1, y + 1]);
    }
  return all.map(([a, b, c, d]) => [a * CELL, b * CELL, c * CELL, d * CELL]);
}

/** The maze, still, `u` pixels a unit, with its top left post at 0,0. */
export function drawMaze(c: C, m: Maze, u: number) {
  const [w, h] = [m.w * CELL * u, m.h * CELL * u];
  c.fillStyle = '#e9d8a6';
  c.fillRect(0, 0, w, h);
  // Gravel.
  for (let i = 0; i < m.w * m.h * 5; i++) ellipse(c, ((i * 0.618034) % 1) * w, ((i * 0.754878) % 1) * h, 0.35 * u, 0.28 * u, i % 2 ? '#d9c48a' : '#f4e8c4');
  // The pen: straw, and a fence with a gap for the gate at each end.
  const [x, y, pw, ph] = [m.pen.x * CELL * u, m.pen.y * CELL * u, m.pen.w * CELL * u, m.pen.h * CELL * u];
  c.fillStyle = '#c98f4b';
  c.fillRect(x, y, pw, ph);
  c.strokeStyle = '#e6b566';
  c.lineWidth = 0.35 * u;
  c.lineCap = c.lineJoin = 'round';
  for (let i = 0; i < m.pen.w * 14; i++) {
    const [sx, sy] = [x + u + ((i * 0.618034) % 1) * (pw - 3 * u), y + u + ((i * 0.754878) % 1) * (ph - 2 * u)];
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(sx + Math.cos(i * 2.4) * 1.6 * u, sy + Math.sin(i * 2.4) * 0.8 * u);
    c.stroke();
  }
  // Hedges: a shadow, the leaves, and a lighter top.
  const lines = hedges(m);
  const strokes = (color: string, width: number, dy: number) => {
    c.strokeStyle = color;
    c.lineWidth = width * u;
    c.beginPath();
    for (const [a, b, d, e] of lines) (c.moveTo(a * u, (b + dy) * u), c.lineTo(d * u, (e + dy) * u));
    c.stroke();
  };
  strokes('rgb(70 50 20 / 0.28)', 3, 0.7);
  strokes('#14432f', 3, 0);
  strokes('#1f6b45', 2.3, -0.15);
  strokes('#2f8a57', 1.1, -0.5);
  const rail = (yy: number) => {
    c.strokeStyle = INK;
    c.lineWidth = 1.7 * u;
    c.beginPath();
    c.moveTo(x, yy);
    c.lineTo(x + pw, yy);
    c.stroke();
    c.strokeStyle = '#a4662f';
    c.lineWidth = 1 * u;
    c.stroke();
    for (let px = x; px <= x + pw + 1; px += (CELL / 2) * u) ellipse(c, px, yy, 0.95 * u, 0.95 * u, '#c98042', INK, 0.4 * u);
  };
  rail(y);
  rail(y + ph);
}

/** A gate of the pen, upright at 0,0, `u` pixels a unit: shut, or swung open. */
export function drawGate(c: C, u: number, open: number) {
  c.save();
  c.translate(0, -4.2 * u);
  c.rotate(open * 1.3);
  c.fillStyle = '#ffd84d';
  c.strokeStyle = INK;
  c.lineWidth = 0.45 * u;
  c.beginPath();
  c.roundRect(-0.8 * u, 0, 1.6 * u, 8.4 * u, 0.6 * u);
  c.fill();
  c.stroke();
  c.beginPath();
  for (const y of [2.1, 4.2, 6.3]) (c.moveTo(-0.8 * u, y * u), c.lineTo(0.8 * u, y * u));
  c.stroke();
  c.restore();
}

function legs(c: C, u: number, step: number, color: string, at: readonly number[]) {
  c.lineCap = 'round';
  at.forEach((x, i) => {
    c.beginPath();
    c.moveTo(x * u, -1.8 * u);
    c.lineTo((x + Math.sin(step) * (i % 2 ? -1 : 1) * 0.8) * u, 0);
    c.lineWidth = 1.3 * u;
    c.strokeStyle = INK;
    c.stroke();
    c.lineWidth = 0.7 * u;
    c.strokeStyle = color;
    c.stroke();
  });
}

function body(c: C, u: number, fur: string, blanket: string) {
  c.beginPath();
  c.roundRect(-3.2 * u, -4.6 * u, 6 * u, 3.4 * u, 1.6 * u);
  c.fillStyle = fur;
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = blanket;
  c.fillRect(-1.9 * u, -5 * u, 3 * u, 5 * u);
  c.restore();
  c.lineWidth = 0.4 * u;
  c.strokeStyle = INK;
  c.stroke();
}

/** A goat standing at 0,0 (its feet), `u` pixels a unit, facing right, with no head yet. `step` swings its legs. */
export function drawGoat(c: C, u: number, color: string, step: number) {
  legs(c, u, step, '#e9e2d2', [-2, -1, 0.8, 1.8]);
  ellipse(c, -3.3 * u, -3.9 * u, 0.8 * u, 0.6 * u, '#fffaf0', INK, 0.35 * u);
  body(c, u, '#fffaf0', color);
}

/** Horns over a face centered on 0,0, `r` from its middle to its edge. */
export function drawHorns(c: C, r: number) {
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(side * r * 0.5, -r * 0.8);
    c.quadraticCurveTo(side * r * 0.65, -r * 1.5, side * r * 1.15, -r * 1.45);
    c.strokeStyle = INK;
    c.lineWidth = r * 0.42;
    c.stroke();
    c.strokeStyle = '#d9b36b';
    c.lineWidth = r * 0.22;
    c.stroke();
  }
}

/** A sheepdog, as `drawGoat`: black and white, with a bushy tail. */
export function drawDog(c: C, u: number, color: string, step: number) {
  c.lineCap = 'round';
  for (const [width, ink] of [[2, INK], [1.2, '#3b4358']] as const) {
    c.beginPath();
    c.moveTo(-2.9 * u, -3.6 * u);
    c.quadraticCurveTo(-5 * u, -3.8 * u, -5 * u, (-6 + Math.sin(step * 0.7) * 0.4) * u);
    c.lineWidth = width * u;
    c.strokeStyle = ink;
    c.stroke();
  }
  ellipse(c, -5 * u, -6.1 * u, 0.55 * u, 0.6 * u, '#ffffff');
  legs(c, u, step, '#ffffff', [-2.1, -1, 0.9, 2]);
  body(c, u, '#3b4358', color);
}

/** Two floppy ears, behind a face as `drawHorns` is. */
export function drawEars(c: C, r: number) {
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * r * 0.95, -r * 0.55);
    c.rotate(side * -0.45);
    ellipse(c, 0, 0, r * 0.42, r * 0.8, '#3b4358', INK, r * 0.14);
    c.restore();
  }
}

export function RoundupIcon({ className }: { className?: string }) {
  const line = { stroke: INK, strokeWidth: 3.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect x="4" y="4" width="92" height="92" rx="18" fill="#e9d8a6" />
      <path d="M10 10H90V90H10ZM10 33H34M66 10V33M90 66H68M34 90V70" fill="none" stroke="#14432f" strokeWidth="11" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M10 10H90V90H10ZM10 33H34M66 10V33M90 66H68M34 90V70" fill="none" stroke="#2f8a57" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M31 38C20 38 18 56 27 63L38 50Z" fill="#3b4358" {...line} />
      <path d="M69 38C80 38 82 56 73 63L62 50Z" fill="#3b4358" {...line} />
      <path d="M50 28C67 28 72 40 70 54C68 69 60 76 50 76S32 69 30 54C28 40 33 28 50 28Z" fill="#3b4358" {...line} />
      <path d="M50 29C56 38 55 47 60 55C66 65 58 75 50 75S34 65 40 55C45 47 44 38 50 29Z" fill="#fff" />
      <circle cx="40" cy="48" r="4" fill="#fff" />
      <circle cx="60" cy="48" r="4" fill="#fff" />
      <circle cx="40.5" cy="48.5" r="2.4" fill={INK} />
      <circle cx="59.5" cy="48.5" r="2.4" fill={INK} />
      <ellipse cx="50" cy="59" rx="5" ry="3.8" fill={INK} />
      <path d="M50 63V67M44 67Q47 71 50 67Q53 71 56 67" fill="none" {...line} strokeWidth="2.5" />
    </svg>
  );
}
