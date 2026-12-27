/**
 * Big Billy's pictures, drawn in code: the mountaintop and the goats on the TV's canvas
 * (billy.tsx), and the minigame's icon. The same in both modes.
 */
export const INK = '#1f2430';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function oval(c: C, x: number, y: number, rx: number, ry: number, fill?: string | null, line?: string, width = 1) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = width;
    c.stroke();
  }
}

/** A goat's body standing at 0,0 (its feet), `k` pixels a unit of its own, facing right. `step` swings its legs; Billy's is shaggy. */
export function drawBody(c: C, k: number, color: string, step: number, shaggy: boolean) {
  const coat = shaggy ? '#e8d9bd' : '#fffaf0';
  c.lineJoin = c.lineCap = 'round';
  for (const [x, turn] of [[-2.2, 1], [-1, -1], [0.8, -1], [2, 1]] as const) {
    c.beginPath();
    c.moveTo(x * k, -2 * k);
    c.lineTo((x + Math.sin(step) * turn * 0.8) * k, -0.2 * k);
    c.lineWidth = 1.5 * k;
    c.strokeStyle = INK;
    c.stroke();
    c.lineWidth = 0.8 * k;
    c.strokeStyle = shaggy ? '#c9b48c' : '#e9e2d2';
    c.stroke();
  }
  oval(c, -3.6 * k, -4.6 * k, 0.9 * k, 0.7 * k, coat, INK, 0.4 * k);
  c.beginPath();
  if (shaggy) {
    // A hem of wool.
    c.moveTo(-3.7 * k, -3.6 * k);
    c.quadraticCurveTo(-3.8 * k, -6 * k, -1.2 * k, -5.9 * k);
    c.lineTo(1.4 * k, -5.9 * k);
    c.quadraticCurveTo(3.7 * k, -5.9 * k, 3.5 * k, -3.4 * k);
    for (let i = 0; i < 6; i++) c.quadraticCurveTo((3.3 - i * 1.2) * k, -0.7 * k, (2.3 - i * 1.2) * k, -1.8 * k);
    c.closePath();
  } else c.roundRect(-3.5 * k, -5.4 * k, 6.8 * k, 3.9 * k, 1.9 * k);
  c.fillStyle = coat;
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = color;
  c.fillRect(-2.2 * k, -7 * k, 3.4 * k, 7 * k);
  c.restore();
  c.lineWidth = (shaggy ? 0.3 : 0.45) * k;
  c.strokeStyle = INK;
  c.stroke();
}

/** Horns behind a face centered on 0,0, `r` across from its middle: little ones, or Billy's great curls. */
export function drawHorns(c: C, r: number, great: boolean) {
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    c.beginPath();
    if (great) {
      c.moveTo(side * r * 0.55, -r * 0.85);
      c.bezierCurveTo(side * r * 1.1, -r * 1.9, side * r * 2.3, -r * 1.1, side * r * 1.75, -r * 0.1);
    } else {
      c.moveTo(side * r * 0.5, -r * 0.8);
      c.quadraticCurveTo(side * r * 0.65, -r * 1.5, side * r * 1.15, -r * 1.45);
    }
    c.strokeStyle = INK;
    c.lineWidth = r * (great ? 0.58 : 0.42);
    c.stroke();
    c.strokeStyle = '#d9b36b';
    c.lineWidth = r * (great ? 0.38 : 0.22);
    c.stroke();
  }
}

/** A rock's wobbly edge at this turn, a little in or out of 1. */
const wobble = (a: number) => 1 + 0.004 * Math.sin(a * 11) + 0.004 * Math.sin(a * 23 + 1);

/** The mountaintop's outline: `r` across and `r * tilt` deep, around x, y. */
function outline(c: C, x: number, y: number, r: number, tilt: number) {
  c.beginPath();
  for (let i = 0; i <= 120; i++) {
    const a = (i / 120) * TAU;
    c.lineTo(x + Math.cos(a) * r * wobble(a), y + Math.sin(a) * r * tilt * wobble(a));
  }
  c.closePath();
}

/** The mountain: its cliff down to `floor`, the grass on top, and, `loose` wide at the edge, the ring about to fall (0 when none is). */
export function drawTop(c: C, x: number, y: number, r: number, tilt: number, floor: number, loose: number, u: number) {
  const deep = floor - y;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(x - r, y);
  for (const [dx, dy] of [[-0.93, 0.35], [-0.97, 0.5], [-0.84, 1]] as const) c.lineTo(x + dx * r, y + dy * deep);
  for (const [dx, dy] of [[0.86, 1], [0.95, 0.55], [0.91, 0.3], [1, 0]] as const) c.lineTo(x + dx * r, y + dy * deep);
  c.closePath();
  const rock = c.createLinearGradient(0, y, 0, floor);
  rock.addColorStop(0, '#8d7a69');
  rock.addColorStop(1, '#5a4c4a');
  c.fillStyle = rock;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 0.7 * u;
  c.stroke();
  // Lines down the rock.
  c.lineWidth = 0.6 * u;
  c.strokeStyle = 'rgb(31 36 48 / 0.35)';
  c.lineCap = 'round';
  for (const a of [0.35, 0.8, 1.15, 1.6, 2.05, 2.45, 2.8]) {
    const [px, py] = [x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * tilt + 3 * u];
    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(px + Math.cos(a * 5) * 1.5 * u, py + 5 * u);
    c.lineTo(px - Math.cos(a * 3) * u, py + 9 * u);
    c.stroke();
  }
  outline(c, x, y + 1.6 * u, r, tilt);
  c.fillStyle = '#4b7a3a';
  c.fill();
  c.stroke();
  outline(c, x, y, r, tilt);
  c.fillStyle = '#7fb84f';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 0.7 * u;
  c.stroke();
  // Lighter rings toward the middle, so how near the edge you are is plain.
  oval(c, x, y, r * 0.74, r * 0.74 * tilt, '#8ac45a');
  oval(c, x, y, r * 0.4, r * 0.4 * tilt, '#97cf66');
  for (let i = 0; i < 34; i++) {
    const a = i * 2.39996;
    const d = Math.sqrt((i + 0.5) / 34) * 34 * u;
    if (d > r * 0.9) continue;
    const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d * tilt];
    if (i % 4 === 0) oval(c, px, py, 0.55 * u, 0.45 * u, i % 8 ? '#fff6c8' : '#ffffff');
    else {
      c.strokeStyle = '#5f9a3c';
      c.lineWidth = 0.4 * u;
      c.beginPath();
      for (const k of [-1, 0, 1]) (c.moveTo(px, py), c.lineTo(px + k * 0.8 * u, py - 1.6 * u));
      c.stroke();
    }
  }
  if (loose <= 0) return;
  // The ring that falls next: bare and cracked.
  const inner = r - loose;
  c.save();
  outline(c, x, y, r, tilt);
  c.clip();
  c.beginPath();
  c.rect(x - r * 1.1, y - r, r * 2.2, r * 2);
  c.ellipse(x, y, inner, inner * tilt, 0, 0, TAU, true);
  c.fillStyle = '#d98b3f';
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 0.5 * u;
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU + 0.1;
    const b = a + (i % 2 ? 0.06 : -0.06);
    c.beginPath();
    c.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner * tilt);
    c.lineTo(x + Math.cos(b) * (inner + loose * 0.5), y + Math.sin(b) * (inner + loose * 0.5) * tilt);
    c.lineTo(x + Math.cos(a) * r * 1.02, y + Math.sin(a) * r * 1.02 * tilt);
    c.stroke();
  }
  c.restore();
  c.setLineDash([2 * u, 1.2 * u]);
  oval(c, x, y, inner, inner * tilt, null, '#fff', 0.6 * u);
  c.setLineDash([]);
}

/** Sky, far peaks and clouds, still. */
export function drawSky(c: C, w: number, h: number) {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#4f8fd0');
  sky.addColorStop(1, '#cfe6f2');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  const peaks = (y: number, tall: number, n: number, fill: string, snow: boolean) => {
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * w * 1.1 - w * 0.05;
      const t = tall * (0.7 + 0.45 * Math.abs(Math.sin(i * 2.3 + n)));
      const half = (w / n) * 0.85;
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(x - half, h);
      c.lineTo(x, y - t);
      c.lineTo(x + half, h);
      c.fill();
      if (!snow) continue;
      const k = (0.22 * t) / (h - y + t);
      c.fillStyle = '#f4f8fb';
      c.beginPath();
      c.moveTo(x, y - t);
      c.lineTo(x + half * k, y - t + (h - y + t) * k);
      c.lineTo(x + half * k * 0.3, y - t + (h - y + t) * k * 0.75);
      c.lineTo(x - half * k * 0.3, y - t + (h - y + t) * k * 1.05);
      c.lineTo(x - half * k, y - t + (h - y + t) * k);
      c.fill();
    }
  };
  peaks(h * 0.55, h * 0.3, 5, '#8fb0cf', true);
  peaks(h * 0.85, h * 0.22, 7, '#6d8fae', false);
  c.fillStyle = 'rgb(255 255 255 / 0.7)';
  for (const [x, y, s] of [[0.08, 0.8, 1], [0.92, 0.72, 1.2], [0.14, 0.3, 0.7], [0.86, 0.26, 0.6], [0.04, 0.55, 0.6]] as const)
    for (const [dx, dy, r] of [[-0.05, 0.012, 0.025], [0, 0, 0.038], [0.05, 0.012, 0.028]] as const) oval(c, (x + dx * s) * w, (y + dy * s) * h, r * s * w * 1.3, r * s * w * 0.6, 'rgb(255 255 255 / 0.75)');
}

export function BillyIcon({ className }: { className?: string }) {
  const line = { stroke: INK, strokeWidth: 3.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path d="M6 82L16 100H84L94 82Z" fill="#8d7a69" {...line} />
      <ellipse cx="50" cy="80" rx="46" ry="13" fill="#7fb84f" {...line} />
      <path d="M36 27C22 2 -4 20 11 43" fill="none" stroke={INK} strokeWidth="14" strokeLinecap="round" />
      <path d="M36 27C22 2 -4 20 11 43" fill="none" stroke="#d9b36b" strokeWidth="8" strokeLinecap="round" />
      <path d="M64 27C78 2 104 20 89 43" fill="none" stroke={INK} strokeWidth="14" strokeLinecap="round" />
      <path d="M64 27C78 2 104 20 89 43" fill="none" stroke="#d9b36b" strokeWidth="8" strokeLinecap="round" />
      <path d="M27 40C26 16 74 16 73 40C73 60 63 74 50 74S27 60 27 40Z" fill="#e8d9bd" {...line} />
      <path d="M41 72L50 90L59 72Z" fill="#fffaf0" {...line} />
      <path d="M33 37L46 43M67 37L54 43" fill="none" {...line} strokeWidth="5" />
      <circle cx="40" cy="47" r="4" fill={INK} />
      <circle cx="60" cy="47" r="4" fill={INK} />
      <ellipse cx="50" cy="62" rx="11" ry="8" fill="#c98d78" {...line} strokeWidth="3" />
      <circle cx="46" cy="61" r="1.8" fill={INK} />
      <circle cx="54" cy="61" r="1.8" fill={INK} />
    </svg>
  );
}
