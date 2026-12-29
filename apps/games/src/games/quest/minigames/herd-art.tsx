/**
 * Hiding in the Herd's pictures (shared/quest/minigames/herd.ts), drawn in code on the live
 * kit's canvas: the goats, the flags, the crosshairs and splashes, the meadow, and the
 * minigame's icon. Every goat is drawn by `drawGoat` from its walk alone, so nothing in the
 * picture tells a sneak's from the computer's.
 */
import type { Walk } from '../../../../shared/quest/minigames/herd';

const INK = '#1f2430';
/** Each flag has its own color and mark, never color alone. */
export const FLAG_COLORS = ['#c0392b', '#1d6fb8', '#7d3c98'];
export const FLAG_NAMES = ['Red', 'Blue', 'Purple'];

/** A flag's mark, by number: a dot, a bar, a triangle; centered on 0, 0 and about 2 across. */
export function flagMark(c: CanvasRenderingContext2D, i: number) {
  c.beginPath();
  if (i === 0) c.arc(0, 0, 0.9, 0, Math.PI * 2);
  else if (i === 1) c.rect(-0.95, -0.5, 1.9, 1);
  else {
    c.moveTo(0, -1);
    c.lineTo(1, 0.8);
    c.lineTo(-1, 0.8);
    c.closePath();
  }
  c.fill();
}

const line = (c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, width: number, color: string) => {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
};
const blob = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, turn = 0) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  c.fill();
  c.stroke();
};

/** A goat, its feet at 0, 0, about 9 wide and 8 high in field units. `held` drives its legs and its grazing. */
export function drawGoat(c: CanvasRenderingContext2D, g: Pick<Walk, 'face' | 'going' | 'held'>, wet = false) {
  c.save();
  c.scale(g.face, 1);
  c.lineCap = c.lineJoin = 'round';
  c.fillStyle = 'rgb(20 45 20 / 0.28)';
  c.beginPath();
  c.ellipse(0, 0, 4, 1.1, 0, 0, Math.PI * 2);
  c.fill();
  if (wet) c.translate(0, 1.2);
  const swing = g.going ? Math.sin(g.held / 5) * 1.1 : 0;
  const bob = g.going ? Math.abs(Math.sin(g.held / 5)) * 0.35 : 0;
  // Standing a moment, it puts its head down to graze.
  const down = g.going ? 0 : Math.max(0, Math.min(1, (g.held - 40) / 25));
  const legs = (color: string, k: number) => {
    for (const [x, s] of [
      [-2.1, k],
      [1.9, -k],
    ] as const) {
      line(c, x, -2.6, x + s * swing, wet ? -1 : -0.2, 1.25, INK);
      line(c, x, -2.6, x + s * swing, wet ? -1 : -0.35, 0.7, color);
    }
  };
  legs('#c9bfae', -1);
  c.translate(0, -bob);
  c.strokeStyle = INK;
  c.lineWidth = 0.42;
  c.fillStyle = '#fbf6ea';
  // Tail, body.
  blob(c, -3.7, -5.3, 0.95, 0.55, 0.7);
  blob(c, 0, -4, 3.5, 2.2);
  c.translate(0, bob);
  legs('#efe6d4', 1);
  c.translate(2.9, -5.2 - bob);
  c.rotate(down * 1.05);
  c.translate(down * 0.9, down * 0.3);
  // Horns, ear, head, beard, eye.
  c.lineWidth = 0.95;
  c.strokeStyle = INK;
  c.beginPath();
  c.moveTo(0.2, -1.4);
  c.quadraticCurveTo(-0.2, -3.1, -1.7, -3);
  c.stroke();
  c.strokeStyle = '#a98a5b';
  c.lineWidth = 0.45;
  c.stroke();
  c.strokeStyle = INK;
  c.lineWidth = 0.42;
  c.fillStyle = '#e4dac6';
  c.beginPath();
  c.moveTo(1.5, 0.9);
  c.lineTo(1.35, 2.4);
  c.lineTo(0.6, 0.9);
  c.fill();
  c.stroke();
  c.fillStyle = '#fbf6ea';
  blob(c, 0.9, -0.3, 1.9, 1.35, 0.25);
  c.fillStyle = '#e4b9ac';
  blob(c, -0.7, -0.7, 1, 0.5, 0.5);
  c.fillStyle = INK;
  c.beginPath();
  c.arc(1.2, -0.65, 0.3, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** A flag with its foot at 0, 0. `wave` runs its cloth; `ring` is 1 as it rings, down to 0. */
export function drawFlag(c: CanvasRenderingContext2D, i: number, wave: number, ring: number) {
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.rotate(Math.sin(ring * 22) * ring * 0.14);
  line(c, 0, 0, 0, -14.5, 1.3, INK);
  line(c, 0, -0.2, 0, -14.4, 0.7, '#f1e3c4');
  const k = Math.sin(wave) * 0.5;
  c.fillStyle = FLAG_COLORS[i]!;
  c.strokeStyle = INK;
  c.lineWidth = 0.45;
  c.beginPath();
  c.moveTo(0.4, -14.2);
  c.quadraticCurveTo(3.4, -15.4 + k, 5, -14 + k);
  c.quadraticCurveTo(6.6, -12.8 - k, 8.8, -13.6 - k);
  c.lineTo(8.8, -8.4 - k);
  c.quadraticCurveTo(6.6, -7.6 - k, 5, -8.8 + k);
  c.quadraticCurveTo(3.4, -10 + k, 0.4, -8.8);
  c.closePath();
  c.fill();
  c.stroke();
  c.translate(4.6, -11.5);
  c.scale(1.3, 1.3);
  c.fillStyle = '#fff';
  flagMark(c, i);
  c.restore();
}

/** A hunter's crosshair, centered on 0, 0. `kick` is 1 on a throw, down to 0. */
export function drawCrosshair(c: CanvasRenderingContext2D, color: string, r: number, kick: number, second: boolean) {
  c.save();
  c.lineCap = 'round';
  const s = 1 + kick * 0.35;
  c.scale(s, s);
  for (const [w, k] of [
    [1.7, INK],
    [1, color],
  ] as const) {
    c.strokeStyle = k;
    c.lineWidth = w;
    // The second hunter's ring is dashed.
    c.setLineDash(second ? [3, 2.6] : []);
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    for (const a of [0, 1, 2, 3]) {
      c.beginPath();
      c.moveTo(Math.cos((a * Math.PI) / 2) * (r - 1.6), Math.sin((a * Math.PI) / 2) * (r - 1.6));
      c.lineTo(Math.cos((a * Math.PI) / 2) * (r + 1.8), Math.sin((a * Math.PI) / 2) * (r + 1.8));
      c.stroke();
    }
  }
  c.restore();
}

/** A balloon bursting at 0, 0, its water filling the crosshair's ring (`r`): `k` from 0 to 1. `still`: the water only fades. */
export function drawSplash(c: CanvasRenderingContext2D, r: number, k: number, still: boolean) {
  if (k >= 1) return;
  c.save();
  c.globalAlpha = 1 - k * k;
  c.fillStyle = '#7fd0ff';
  c.strokeStyle = '#1c6ea8';
  // The water, out to the ring at once and wavy at the edge: everything under it is splashed.
  const full = still ? r : r * Math.min(1, 0.45 + k * 4);
  c.save();
  c.globalAlpha *= 0.6;
  c.lineWidth = 0.7;
  c.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const d = full * (1 + Math.sin(a * 8) * 0.07);
    c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
  if (still) return c.restore();
  c.lineWidth = 0.35;
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + (i % 2) * 0.2;
    const d = 2 + k * (i % 3 ? 8 : 11);
    c.beginPath();
    c.arc(Math.cos(a) * d, Math.sin(a) * d * 0.8 + k * k * 4, (i % 2 ? 1.1 : 1.6) * (1 - k * 0.5), 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  c.restore();
}

/** The meadow behind it all: mown bands and tufts, the same every frame. */
export function drawMeadow(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  c.fillStyle = '#7fb65a';
  c.fillRect(x0, y0, x1 - x0, y1 - y0);
  c.fillStyle = '#76ad52';
  for (let y = Math.floor(y0 / 22) * 22; y < y1; y += 22) c.fillRect(x0, y, x1 - x0, 11);
  c.strokeStyle = '#5b9340';
  c.lineWidth = 0.45;
  c.lineCap = 'round';
  c.beginPath();
  for (let i = 0; i < 130; i++) {
    const x = x0 + ((i * 61.8034) % (x1 - x0));
    const y = y0 + ((i * 37.137) % (y1 - y0));
    for (const d of [-0.9, 0, 0.9]) {
      c.moveTo(x + d * 0.4, y);
      c.lineTo(x + d, y - 1.6);
    }
  }
  c.stroke();
  for (let i = 0; i < 26; i++) {
    c.fillStyle = i % 3 ? '#fff6d8' : '#ffd95e';
    c.beginPath();
    c.arc(x0 + ((i * 97.31) % (x1 - x0)), y0 + ((i * 53.77) % (y1 - y0)), 0.5, 0, Math.PI * 2);
    c.fill();
  }
}

/** A flag on a phone and beside a name: colored with its mark once reached, an empty outline before. */
export function FlagMark({ i, on, className }: { i: number; on: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M4 22V3" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" />
      <path d="M5 3.5h16v11H5z" fill={on ? FLAG_COLORS[i] : 'none'} stroke="currentColor" strokeWidth={2} strokeLinejoin="round" opacity={on ? 1 : 0.55} />
      {on && <path d="m8.5 9 3 3 6-6" fill="none" stroke="#fff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

const Goat = ({ x, y, s, coat = '#fbf6ea' }: { x: number; y: number; s: number; coat?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round">
    <path d="M-9 -8V0M-4 -8V0M6 -8V0M11 -8V0" strokeWidth={5} />
    <ellipse cx={1} cy={-15} rx={15} ry={9.5} fill={coat} />
    <path d="M14 -28q-1 -9 -9 -8" fill="none" strokeWidth={4} />
    <ellipse cx={18} cy={-22} rx={8.5} ry={6.5} transform="rotate(14 18 -22)" fill={coat} />
    <circle cx={20} cy={-24} r={1.2} fill={INK} />
  </g>
);

/** The minigame's icon: three goats alike, the middle one peeking out over dark glasses, in a crosshair. */
export function HerdIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect x={3} y={3} width={94} height={94} rx={20} fill="#7fb65a" stroke={INK} strokeWidth={3} />
      <Goat x={24} y={42} s={0.85} />
      <Goat x={67} y={36} s={0.85} />
      <Goat x={42} y={84} s={1.3} />
      <path d="M59 50h15l-1.5 7h-5l-1.5-5l-2 5h-4z" fill={INK} stroke={INK} strokeWidth={1.5} strokeLinejoin="round" />
      <g fill="none">
        <circle cx={52} cy={64} r={27} stroke={INK} strokeWidth={6} />
        <circle cx={52} cy={64} r={27} stroke="#ff6b4a" strokeWidth={3} />
        <path d="M52 31v11M52 86v8M19 64h11M74 64h11" stroke={INK} strokeWidth={6} strokeLinecap="round" />
        <path d="M52 31v11M52 86v8M19 64h11M74 64h11" stroke="#ff6b4a" strokeWidth={3} strokeLinecap="round" />
      </g>
    </svg>
  );
}
