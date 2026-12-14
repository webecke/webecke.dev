/**
 * Undertow's art: the divers (a round brass helmet with a porthole and a lamp, over a
 * suit in their color), a ghost, the empty helmet a Mimic leaves behind, and the station
 * itself, drawn once onto a canvas the stage scrolls over. Canvas for the game, SVG for
 * the pages around it.
 */
import { cn } from '@webecke/ui';
import { FIXES, FURNITURE, GRID, H, HALLS, PIPES, ROOMS, SEA, STATIONS, W, type Minigame } from '../../../shared/undertow/map';
import { SUITS } from '../../../shared/undertow/online';

/** The station drawn at this many pixels a tile; the stage scales it. */
export const MAP_PX = 32;

const BRASS = '#c99a3e';
const BRASS_DARK = '#7d5a1c';

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${c(n >> 16)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
}

/**
 * A diver at (x, y) in pixels, `s` pixels to a tile. `step` (0–1) swings the legs as
 * they walk; `facing` -1 looks left.
 */
export function drawDiver(g: CanvasRenderingContext2D, x: number, y: number, s: number, suit: number, opts: { facing: number; step: number; ghost?: boolean; t?: number }) {
  const color = SUITS[suit]?.color ?? '#999';
  const f = opts.facing < 0 ? -1 : 1;
  g.save();
  g.translate(x, y);
  if (opts.ghost) {
    g.globalAlpha = 0.5;
    g.translate(0, Math.sin((opts.t ?? 0) / 300) * s * 0.06);
  }
  const bob = opts.ghost ? 0 : Math.abs(Math.sin(opts.step * Math.PI)) * s * 0.04;
  g.translate(0, -bob);
  // Shadow.
  if (!opts.ghost) {
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.ellipse(0, s * 0.42 + bob, s * 0.3, s * 0.08, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Air tank on the back.
  g.fillStyle = '#8b99a8';
  roundRect(g, -f * s * 0.36 - s * 0.09, -s * 0.02, s * 0.18, s * 0.36, s * 0.07);
  g.fill();
  // Legs (or a ghost's wavy tail).
  if (opts.ghost) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-s * 0.3, s * 0.1);
    for (let i = 0; i <= 6; i++) g.lineTo(-s * 0.3 + (i * s * 0.6) / 6, s * (0.38 + (i % 2 ? 0.08 : 0)));
    g.lineTo(s * 0.3, s * 0.1);
    g.fill();
  } else {
    const swing = Math.sin(opts.step * Math.PI * 2) * s * 0.08;
    g.fillStyle = shade(color, -0.35);
    roundRect(g, -s * 0.22 + swing, s * 0.2, s * 0.17, s * 0.22, s * 0.06);
    g.fill();
    roundRect(g, s * 0.05 - swing, s * 0.2, s * 0.17, s * 0.22, s * 0.06);
    g.fill();
  }
  // The suit.
  g.fillStyle = color;
  roundRect(g, -s * 0.31, -s * 0.08, s * 0.62, s * 0.4, s * 0.16);
  g.fill();
  g.fillStyle = shade(color, -0.2);
  g.fillRect(-s * 0.31, s * 0.16, s * 0.62, s * 0.05);
  // The helmet.
  g.fillStyle = BRASS;
  g.beginPath();
  g.arc(0, -s * 0.2, s * 0.3, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = BRASS_DARK;
  g.lineWidth = s * 0.035;
  g.stroke();
  // The collar, in the suit's color, so you can tell who's who from any side.
  g.fillStyle = shade(color, 0.15);
  roundRect(g, -s * 0.24, -s * 0.03, s * 0.48, s * 0.09, s * 0.04);
  g.fill();
  // The porthole, looking where they're going.
  const gx = f * s * 0.08;
  const glass = g.createRadialGradient(gx - s * 0.05, -s * 0.25, s * 0.02, gx, -s * 0.2, s * 0.19);
  glass.addColorStop(0, '#bff8ff');
  glass.addColorStop(0.55, '#2aa6c4');
  glass.addColorStop(1, '#0b3a4e');
  g.fillStyle = glass;
  g.beginPath();
  g.arc(gx, -s * 0.2, s * 0.17, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#e8c56d';
  g.lineWidth = s * 0.04;
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.beginPath();
  g.ellipse(gx - s * 0.06, -s * 0.27, s * 0.04, s * 0.025, -0.6, 0, Math.PI * 2);
  g.fill();
  // The lamp on top.
  g.fillStyle = '#ffe9a0';
  g.beginPath();
  g.arc(0, -s * 0.5, s * 0.06, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** The empty helmet a Mimic leaves behind: on its side, glass cracked, in a puddle of suit. */
export function drawHelmet(g: CanvasRenderingContext2D, x: number, y: number, s: number, suit: number) {
  const color = SUITS[suit]?.color ?? '#999';
  g.save();
  g.translate(x, y);
  g.fillStyle = shade(color, -0.25);
  g.beginPath();
  g.ellipse(s * 0.05, s * 0.18, s * 0.42, s * 0.16, 0.1, 0, Math.PI * 2);
  g.fill();
  g.rotate(-0.5);
  g.fillStyle = BRASS;
  g.beginPath();
  g.arc(0, 0, s * 0.27, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = BRASS_DARK;
  g.lineWidth = s * 0.035;
  g.stroke();
  g.fillStyle = '#0b2430';
  g.beginPath();
  g.arc(s * 0.05, 0, s * 0.15, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#bff8ff';
  g.lineWidth = s * 0.02;
  g.beginPath();
  g.moveTo(s * -0.05, -s * 0.1);
  g.lineTo(s * 0.06, s * 0.01);
  g.lineTo(s * 0.0, s * 0.06);
  g.moveTo(s * 0.06, s * 0.01);
  g.lineTo(s * 0.15, -s * 0.03);
  g.stroke();
  g.restore();
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** Draws the whole station once: sea, hull, floors, furniture, consoles and pipes. */
export function drawStation(): HTMLCanvasElement {
  const P = MAP_PX;
  const c = document.createElement('canvas');
  c.width = W * P;
  c.height = H * P;
  const g = c.getContext('2d')!;
  // The deep.
  const sea = g.createLinearGradient(0, 0, 0, c.height);
  sea.addColorStop(0, '#04172a');
  sea.addColorStop(1, '#020a14');
  g.fillStyle = sea;
  g.fillRect(0, 0, c.width, c.height);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(120, 220, 255, ${0.04 + rnd() * 0.12})`;
    g.beginPath();
    g.arc(rnd() * c.width, rnd() * c.height, 0.6 + rnd() * 1.8, 0, Math.PI * 2);
    g.fill();
  }
  // Floors: halls are grating, rooms are plates in their own tint.
  const solid = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || GRID[y * W + x] === SEA;
  for (const h of HALLS) {
    g.fillStyle = '#1b2733';
    g.fillRect(h.x * P, h.y * P, h.w * P, h.h * P);
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    g.lineWidth = 2;
    for (let i = 0; i < (h.w + h.h) * 4; i++) {
      g.beginPath();
      g.moveTo(h.x * P + i * 8, h.y * P);
      g.lineTo(h.x * P + i * 8 - h.h * P, h.y * P + h.h * P);
      g.stroke();
    }
  }
  for (const r of ROOMS) {
    g.fillStyle = r.tint;
    g.fillRect(r.x * P, r.y * P, r.w * P, r.h * P);
    g.strokeStyle = 'rgba(255,255,255,0.05)';
    g.lineWidth = 1;
    for (let x = r.x; x <= r.x + r.w; x += 2) line(g, x * P, r.y * P, x * P, (r.y + r.h) * P);
    for (let y = r.y; y <= r.y + r.h; y += 2) line(g, r.x * P, y * P, (r.x + r.w) * P, y * P);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    for (let x = r.x; x < r.x + r.w; x += 2) for (let y = r.y; y < r.y + r.h; y += 2) g.fillRect(x * P + 3, y * P + 3, 2, 2);
  }
  // The hull: wherever the sea meets the floor.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!solid(x, y)) continue;
      let edge = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!solid(x + dx, y + dy)) edge = true;
      if (!edge) continue;
      g.fillStyle = '#34485c';
      g.fillRect(x * P, y * P, P, P);
      g.fillStyle = '#475f77';
      if (!solid(x, y + 1)) g.fillRect(x * P, y * P + P - 6, P, 6);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      g.fillRect(x * P, y * P, P, 3);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(x * P + P / 2 - 1.5, y * P + P / 2 - 1.5, 3, 3);
    }
  }
  // Portholes along the top walls of the rooms.
  for (const r of ROOMS) {
    for (let x = r.x + 1; x < r.x + r.w - 1; x += 3) {
      if (!solid(x, r.y - 1)) continue;
      const cx = x * P + P / 2;
      const cy = (r.y - 1) * P + P / 2;
      g.fillStyle = BRASS_DARK;
      g.beginPath();
      g.arc(cx, cy, 10, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0d4a66';
      g.beginPath();
      g.arc(cx, cy, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(190,250,255,0.5)';
      g.beginPath();
      g.arc(cx - 2, cy - 2, 2, 0, Math.PI * 2);
      g.fill();
    }
  }
  for (const f of FURNITURE) drawFurniture(g, f.kind, f.x * P, f.y * P, f.w * P, f.h * P);
  for (const s of STATIONS) drawConsole(g, s.x * P, s.y * P, s.game);
  for (const s of FIXES) drawConsole(g, s.x * P, s.y * P, s.game);
  for (const p of PIPES) {
    g.fillStyle = '#1a242e';
    g.beginPath();
    g.arc(p.x * P, p.y * P, P * 0.4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#5c7186';
    g.lineWidth = 3;
    g.stroke();
    g.strokeStyle = '#3a4b5c';
    g.lineWidth = 2;
    for (let i = -2; i <= 2; i++) line(g, p.x * P + i * 5, p.y * P - P * 0.3, p.x * P + i * 5, p.y * P + P * 0.3);
  }
  // Room names, faint, on the floor.
  g.textAlign = 'center';
  g.font = `600 ${P * 0.42}px Inter, system-ui, sans-serif`;
  g.fillStyle = 'rgba(255,255,255,0.16)';
  for (const r of ROOMS) g.fillText(r.name.toUpperCase(), (r.x + r.w / 2) * P, (r.y + r.h - 0.35) * P);
  return c;
}

function line(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

function drawFurniture(g: CanvasRenderingContext2D, kind: string, x: number, y: number, w: number, h: number) {
  g.save();
  switch (kind) {
    case 'pool': {
      g.fillStyle = '#3c5266';
      g.fillRect(x - 4, y - 4, w + 8, h + 8);
      const water = g.createRadialGradient(x + w / 2, y + h / 2, 4, x + w / 2, y + h / 2, w / 1.6);
      water.addColorStop(0, '#1592b5');
      water.addColorStop(1, '#063a59');
      g.fillStyle = water;
      g.fillRect(x, y, w, h);
      g.strokeStyle = 'rgba(190,250,255,0.35)';
      g.lineWidth = 2;
      for (let i = 1; i <= 3; i++) {
        g.beginPath();
        g.ellipse(x + w / 2, y + h / 2, (w / 8) * i, (h / 8) * i, 0, 0, Math.PI * 2);
        g.stroke();
      }
      break;
    }
    case 'core': {
      g.fillStyle = '#2b2230';
      g.fillRect(x, y, w, h);
      const glow = g.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, w / 2);
      glow.addColorStop(0, '#ffe0f0');
      glow.addColorStop(0.35, '#ff4fa3');
      glow.addColorStop(1, 'rgba(120,20,80,0.2)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(x + w / 2, y + h / 2, w * 0.42, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#6c5a78';
      g.lineWidth = 4;
      g.strokeRect(x + 2, y + 2, w - 4, h - 4);
      break;
    }
    case 'tank': {
      g.fillStyle = '#4f6f7a';
      g.beginPath();
      g.arc(x + w / 2, y + h / 2, w / 2 - 2, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#8fb3bd';
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.beginPath();
      g.arc(x + w / 2 - 8, y + h / 2 - 8, 6, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'planter': {
      g.fillStyle = '#3b2c1e';
      g.fillRect(x + 2, y + 2, w - 4, h - 4);
      g.strokeStyle = '#3fbf5a';
      g.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const px = x + 6 + (i % 3) * ((w - 12) / 2);
        const py = y + 10 + Math.floor(i / 3) * (h / 2);
        g.beginPath();
        g.moveTo(px, py + 18);
        g.quadraticCurveTo(px + 8, py + 6, px - 2, py - 6);
        g.stroke();
      }
      break;
    }
    case 'bed': {
      g.fillStyle = '#56607d';
      g.fillRect(x, y + 3, w, h - 6);
      g.fillStyle = '#c9d3e6';
      g.fillRect(x + 3, y + 6, 18, h - 12);
      break;
    }
    case 'bench':
    case 'table': {
      g.fillStyle = kind === 'table' ? '#6b4f35' : '#5e6c7c';
      g.fillRect(x + 2, y + 3, w - 4, h - 6);
      g.fillStyle = 'rgba(255,255,255,0.15)';
      g.fillRect(x + 2, y + 3, w - 4, 3);
      if (kind === 'bench') {
        for (let i = 0; i < w / 24; i++) {
          g.fillStyle = ['#5fe3c0', '#ffd75e', '#ff7bd0'][i % 3]!;
          g.fillRect(x + 8 + i * 24, y + 8, 6, 12);
        }
      }
      break;
    }
    case 'scope': {
      g.fillStyle = '#44536a';
      g.fillRect(x + 4, y + 4, w - 8, h - 8);
      g.fillStyle = BRASS;
      g.save();
      g.translate(x + w / 2, y + h / 2);
      g.rotate(-0.5);
      g.fillRect(-w / 2.4, -6, w / 1.2, 12);
      g.restore();
      break;
    }
    case 'dish': {
      g.fillStyle = '#3e5866';
      g.fillRect(x, y + 4, w, h - 8);
      g.strokeStyle = '#5fe3c0';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x + w / 2, y + h, w / 3, Math.PI, Math.PI * 2);
      g.stroke();
      break;
    }
    case 'bell': {
      g.fillStyle = '#4a3a24';
      g.beginPath();
      g.arc(x + w / 2, y + h / 2, w / 2 - 1, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#f2c14e';
      g.beginPath();
      g.moveTo(x + w / 2 - 9, y + h / 2 + 7);
      g.quadraticCurveTo(x + w / 2 - 8, y + h / 2 - 10, x + w / 2, y + h / 2 - 10);
      g.quadraticCurveTo(x + w / 2 + 8, y + h / 2 - 10, x + w / 2 + 9, y + h / 2 + 7);
      g.closePath();
      g.fill();
      break;
    }
  }
  g.restore();
}

const SCREEN: Record<Minigame, string> = {
  sonar: '#5fe3c0',
  pressure: '#ffb347',
  cables: '#ff7bd0',
  barnacles: '#9fe0ff',
  breakers: '#ffe066',
  keypad: '#8fd3ff',
  valve: '#ff6b6b',
};

/** A job's console: a little box with a lit screen. */
function drawConsole(g: CanvasRenderingContext2D, x: number, y: number, game: Minigame) {
  g.fillStyle = '#26313d';
  g.beginPath();
  g.roundRect(x - 11, y - 9, 22, 18, 4);
  g.fill();
  g.strokeStyle = '#5c7186';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = SCREEN[game];
  g.globalAlpha = 0.85;
  g.fillRect(x - 7, y - 5, 14, 8);
  g.globalAlpha = 1;
}

/** A diver for the pages around the game (lists, the meeting, the reveal). */
export function DiverBadge({ suit, ghost, className, facing = 1 }: { suit: number; ghost?: boolean; className?: string; facing?: 1 | -1 }) {
  const color = SUITS[suit]?.color ?? '#999';
  const gx = facing * 5;
  return (
    <svg viewBox="-50 -62 100 112" className={cn('shrink-0', ghost && 'opacity-45', className)} aria-hidden>
      <rect x={-facing * 36 - 9} y={-2} width={18} height={36} rx={7} fill="#8b99a8" />
      {ghost ? (
        <path d="M-30 10 L-30 40 L-20 46 L-10 38 L0 46 L10 38 L20 46 L30 40 L30 10 Z" fill={color} />
      ) : (
        <>
          <rect x={-22} y={20} width={17} height={24} rx={6} fill={shade(color, -0.35)} />
          <rect x={5} y={20} width={17} height={24} rx={6} fill={shade(color, -0.35)} />
        </>
      )}
      <rect x={-31} y={-8} width={62} height={40} rx={16} fill={color} />
      <circle cx={0} cy={-20} r={30} fill={BRASS} stroke={BRASS_DARK} strokeWidth={3.5} />
      <rect x={-24} y={-3} width={48} height={9} rx={4} fill={color} />
      <circle cx={gx} cy={-20} r={17} fill="#2aa6c4" stroke="#e8c56d" strokeWidth={4} />
      <ellipse cx={gx - 6} cy={-27} rx={4} ry={2.5} fill="#fff" opacity={0.8} transform={`rotate(-35 ${gx - 6} -27)`} />
      <circle cx={0} cy={-50} r={6} fill="#ffe9a0" />
    </svg>
  );
}

/** Undertow on the games list: a diver's helmet in the deep, with something watching from behind. */
export function UndertowIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <defs>
        <radialGradient id="ut-deep" cx="50%" cy="35%" r="75%">
          <stop offset="0" stopColor="#0f4a6b" />
          <stop offset="1" stopColor="#020a14" />
        </radialGradient>
        <radialGradient id="ut-glass" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#bff8ff" />
          <stop offset="0.55" stopColor="#2aa6c4" />
          <stop offset="1" stopColor="#0b3a4e" />
        </radialGradient>
      </defs>
      <rect width="512" height="512" fill="url(#ut-deep)" />
      <circle cx="120" cy="120" r="8" fill="#7fe8ff" opacity="0.5" />
      <circle cx="150" cy="80" r="5" fill="#7fe8ff" opacity="0.4" />
      <circle cx="400" cy="140" r="6" fill="#7fe8ff" opacity="0.4" />
      {/* Eyes in the dark. */}
      <ellipse cx="395" cy="330" rx="16" ry="9" fill="#ff4f8b" />
      <ellipse cx="440" cy="322" rx="12" ry="7" fill="#ff4f8b" />
      <circle cx="256" cy="280" r="150" fill="#c99a3e" stroke="#7d5a1c" strokeWidth="12" />
      <circle cx="270" cy="275" r="88" fill="url(#ut-glass)" stroke="#e8c56d" strokeWidth="16" />
      <ellipse cx="238" cy="240" rx="22" ry="12" fill="#fff" opacity="0.8" transform="rotate(-35 238 240)" />
      <rect x="146" y="402" width="220" height="40" rx="18" fill="#ff5d5d" />
      <circle cx="256" cy="118" r="26" fill="#ffe9a0" />
      <circle cx="256" cy="118" r="50" fill="#ffe9a0" opacity="0.18" />
    </svg>
  );
}
