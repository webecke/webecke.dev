/**
 * Sleeping Giant's pictures, drawn in code: the mountain meadow at dawn, the giant and its
 * marbles on the TV's canvas (giant.tsx), and the minigame's icon.
 */
import { INK, ellipse } from './saucer-art';

type C = CanvasRenderingContext2D;

function ridge(c: C, w: number, base: number, high: number, seed: number, fill: string) {
  c.beginPath();
  c.moveTo(0, base);
  const n = 7;
  for (let i = 0; i <= n; i++) c.lineTo((i / n) * w, base - high * (0.35 + 0.65 * Math.abs(Math.sin(i * 2.1 + seed))));
  c.lineTo(w, base);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

/** The scene behind everyone: dawn sky, mountains, and grass from `ground` down. */
export function drawMeadow(c: C, w: number, h: number, ground: number) {
  const sky = c.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, '#5b7fb5');
  sky.addColorStop(1, '#ffd9b0');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, ground + 2);
  ellipse(c, w * 0.3, ground * 0.86, h * 0.07, h * 0.07, '#fff1c4');
  ridge(c, w, ground + 1, ground * 0.62, 1.3, '#8f9cc0');
  ridge(c, w, ground + 1, ground * 0.4, 4.2, '#6f86a0');
  const grass = c.createLinearGradient(0, ground, 0, h);
  grass.addColorStop(0, '#86b36a');
  grass.addColorStop(1, '#5a9150');
  c.fillStyle = grass;
  c.fillRect(0, ground, w, h - ground);
  c.strokeStyle = 'rgb(40 80 40 / 0.35)';
  c.lineCap = 'round';
  c.lineWidth = h * 0.004;
  for (let i = 0; i < 70; i++) {
    const [x, y, s] = [((i * 0.618034) % 1) * w, ground + ((i * 0.754878) % 1) * (h - ground), h * 0.012];
    c.beginPath();
    c.moveTo(x - s * 0.6, y - s);
    c.lineTo(x, y);
    c.lineTo(x + s * 0.6, y - s);
    c.stroke();
  }
}

/** A pile of marbles, its middle at 0,0 and `r` a marble across. */
export function drawMarbles(c: C, r: number) {
  const colors = ['#3f8efc', '#8b5cf6', '#22b8a6', '#ff8a3c', '#3f8efc', '#e5487a'];
  let i = 0;
  for (const [n, y] of [[4, 0], [3, -1.6], [2, -3.2], [1, -4.8]] as const)
    for (let k = 0; k < n; k++) {
      const [x, m] = [(k - (n - 1) / 2) * 2 * r, y * r];
      ellipse(c, x, m, r, r, colors[i++ % colors.length], INK, r * 0.28);
      ellipse(c, x - r * 0.3, m - r * 0.35, r * 0.25, r * 0.25, 'rgb(255 255 255 / 0.8)');
    }
}

const STONE = '#a7b08c';
const STONE_DARK = '#7f8a68';

/**
 * A giant sitting with its back to a hill, looking left: its seat at 0,0, `u` a hundredth of its
 * height. `open`: how far its eyes are, 0 to 1. `breath`: -1 to 1. Its cap is the team's color.
 * Its chest is at `GIANT_CHEST`, for its face or name.
 */
export const GIANT_CHEST = { x: -2, y: -27, r: 10 };
export const GIANT_EYES = { x: -9, y: -63 };
export function drawGiant(c: C, u: number, color: string, { open, breath }: { open: number; breath: number }) {
  const b = breath * 1.2;
  c.lineJoin = c.lineCap = 'round';
  const ink = (w = 1.6) => {
    c.strokeStyle = INK;
    c.lineWidth = w * u;
    c.stroke();
  };
  const shape = (fill: string, path: () => void, w?: number) => {
    c.beginPath();
    path();
    c.fillStyle = fill;
    c.fill();
    ink(w);
  };
  ellipse(c, 0, 1 * u, 36 * u, 5 * u, 'rgb(20 40 30 / 0.3)');
  // Body, and a tunic.
  shape('#8a5a3c', () => {
    c.moveTo(-25 * u, 0);
    c.bezierCurveTo(-32 * u, -30 * u, -22 * u, (-48 - b) * u, 0, (-49 - b) * u);
    c.bezierCurveTo(22 * u, (-48 - b) * u, 33 * u, -28 * u, 26 * u, 0);
    c.closePath();
  });
  // Feet toward us, and hands on its belly.
  for (const x of [-20, 15]) shape(STONE, () => c.ellipse(x * u, -4 * u, 10 * u, 6 * u, 0, 0, Math.PI * 2));
  for (const x of [-23, 21]) shape(STONE, () => c.ellipse(x * u, (-24 - b * 0.5) * u, 7 * u, 8.5 * u, x > 0 ? 0.5 : -0.5, 0, Math.PI * 2));
  c.save();
  c.translate(0, -b * u);
  // Head, ear, cap.
  shape(STONE, () => c.ellipse(16 * u, -60 * u, 5 * u, 6.5 * u, 0, 0, Math.PI * 2));
  shape(STONE, () => c.ellipse(-4 * u, -60 * u, 21 * u, 18 * u, 0, 0, Math.PI * 2));
  shape(color, () => {
    c.moveTo(-22 * u, -69 * u);
    c.quadraticCurveTo(-16 * u, -92 * u, 10 * u, -90 * u);
    c.quadraticCurveTo(29 * u, -87 * u, 30 * u, -68 * u);
    c.quadraticCurveTo(22 * u, -74 * u, 14 * u, -66 * u);
    c.quadraticCurveTo(-4 * u, -76 * u, -22 * u, -69 * u);
  });
  ellipse(c, 30 * u, -65 * u, 4.5 * u, 4.5 * u, '#fff7e8', INK, 1.4 * u);
  // Beard.
  shape('#e9e2d2', () => {
    c.moveTo(-23 * u, -54 * u);
    c.quadraticCurveTo(-24 * u, -40 * u, -7 * u, -37 * u);
    c.quadraticCurveTo(13 * u, -39 * u, 14 * u, -54 * u);
    c.quadraticCurveTo(-4 * u, -46 * u, -23 * u, -54 * u);
  }, 1.4);
  // A mouth that puffs as it breathes, or a frown.
  ellipse(c, -8 * u, -46 * u, (open > 0.5 ? 5 : 3) * u, (open > 0.5 ? 1.2 : 1.8 + breath) * u, '#5a2b2b', INK, 1.1 * u);
  for (const x of [-16, -2]) {
    const y = -62;
    if (open > 0.05) {
      ellipse(c, x * u, y * u, 5.6 * u, 6.2 * open * u, '#fff6a8', INK, 1.4 * u);
      if (open > 0.5) ellipse(c, (x - 2) * u, y * u, 2.1 * u, 2.6 * open * u, INK);
    } else {
      c.beginPath();
      c.arc(x * u, (y - 1) * u, 4.8 * u, 0.25, Math.PI - 0.25);
      ink(1.7);
    }
    c.beginPath();
    const tilt = open > 0.5 ? (x < -9 ? 2.5 : -2.5) : 0;
    c.moveTo((x - 5) * u, (y - 8 - tilt) * u);
    c.lineTo((x + 5) * u, (y - 8 + tilt) * u);
    c.strokeStyle = '#e9e2d2';
    c.lineWidth = 2.6 * u;
    c.stroke();
  }
  ellipse(c, -11 * u, -54 * u, 5.5 * u, 4.6 * u, STONE_DARK, INK, 1.4 * u);
  c.restore();
}

export function GiantIcon({ className }: { className?: string }) {
  const line = { stroke: INK, strokeWidth: 3.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path d="M10 92q0-22 40-22t40 22z" fill="#8a5a3c" {...line} />
      <ellipse cx="50" cy="55" rx="36" ry="29" fill={STONE} {...line} />
      <path d="M13 42q8-34 42-34 28 3 31 32-9-8-18-2-26-12-55 4z" fill="#b23a48" {...line} />
      <circle cx="87" cy="44" r="7" fill="#fff7e8" {...line} />
      <path d="M17 64q0 25 33 25t33-25q-33 16-66 0z" fill="#e9e2d2" {...line} />
      <path d="M26 54q8 7 16 0" fill="none" {...line} />
      <ellipse cx="66" cy="54" rx="9" ry="8.5" fill="#fff6a8" {...line} />
      <circle cx="64" cy="55" r="3.8" fill={INK} />
      <ellipse cx="51" cy="65" rx="8.5" ry="7" fill={STONE_DARK} {...line} />
    </svg>
  );
}
