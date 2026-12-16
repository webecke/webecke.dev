/**
 * Undertow's art: the divers (a round brass helmet with a porthole and a lamp, over a
 * suit in their color), a ghost, the empty helmet a Mimic leaves behind, and the station
 * itself, drawn once onto a canvas the stage scrolls over (with soft contact shadows under
 * its walls and furniture baked in), and the glow of its screens and lamps. Canvas for the
 * game, SVG for the pages around it.
 */
import { cn } from '@webecke/ui';
import { FIXES, FURNITURE, GRID, H, HALLS, PIPES, ROOMS, SEA, STATIONS, W, type Minigame } from '../../../shared/undertow/map';
import { SUITS } from '../../../shared/undertow/online';

/** The station's drawing is laid out at this many units a tile. */
export const MAP_PX = 32;
/** And drawn at twice that many pixels, so it stays sharp on phone screens. */
export const STATION_SCALE = 2;

const BRASS = '#c99a3e';
const BRASS_DARK = '#7d5a1c';

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${c(n >> 16)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
}

/** Where the light on someone comes from, in the same units as their position. */
export interface LightFrom {
  x: number;
  y: number;
}

/**
 * A diver at (x, y) in pixels, `s` pixels to a tile. `step` (0–1) swings the legs as
 * they walk; `facing` -1 looks left. `light` is the lamp they're seen by: their shadow
 * falls away from it and their helmet shines on the side facing it (their own lamp, on
 * top of their helmet, when left out).
 */
export function drawDiver(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  suit: number,
  opts: { facing: number; step: number; ghost?: boolean; t?: number; light?: LightFrom },
) {
  const color = SUITS[suit]?.color ?? '#999';
  const f = opts.facing < 0 ? -1 : 1;
  const away = awayFrom(x, y, s, opts.light);
  g.save();
  g.translate(x, y);
  if (opts.ghost) {
    g.globalAlpha = 0.5;
    g.translate(0, Math.sin((opts.t ?? 0) / 300) * s * 0.06);
  }
  const bob = opts.ghost ? 0 : Math.abs(Math.sin(opts.step * Math.PI)) * s * 0.04;
  // A soft shadow on the floor, under their feet and away from the light.
  if (!opts.ghost) softShadow(g, 0, s * 0.42, s * 0.32, s * 0.1, away, s);
  g.translate(0, -bob);
  // Air tank on the back.
  const tank = g.createLinearGradient(-f * s * 0.36 - s * 0.09, 0, -f * s * 0.36 + s * 0.09, 0);
  tank.addColorStop(0, '#6f7d8c');
  tank.addColorStop(0.45, '#b4c1ce');
  tank.addColorStop(1, '#5d6a78');
  g.fillStyle = tank;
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
    // Boots.
    g.fillStyle = 'rgba(20, 26, 34, 0.55)';
    roundRect(g, -s * 0.22 + swing, s * 0.35, s * 0.17, s * 0.07, s * 0.03);
    g.fill();
    roundRect(g, s * 0.05 - swing, s * 0.35, s * 0.17, s * 0.07, s * 0.03);
    g.fill();
  }
  // The suit, lit from above.
  const body = g.createLinearGradient(0, -s * 0.08, 0, s * 0.32);
  body.addColorStop(0, shade(color, 0.14));
  body.addColorStop(0.55, color);
  body.addColorStop(1, shade(color, -0.22));
  g.fillStyle = body;
  roundRect(g, -s * 0.31, -s * 0.08, s * 0.62, s * 0.4, s * 0.16);
  g.fill();
  g.fillStyle = shade(color, -0.25);
  g.fillRect(-s * 0.31, s * 0.16, s * 0.62, s * 0.05);
  // The helmet.
  const hx = away ? -away.ux * 0.75 : 0;
  const hy = away ? -away.uy * 0.75 - 0.5 : -1;
  g.fillStyle = brass(g, 0, -s * 0.2, s * 0.3, hx, hy);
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
  // The lamp on top, with a little glow.
  if (!opts.ghost) {
    const halo = g.createRadialGradient(0, -s * 0.5, 0, 0, -s * 0.5, s * 0.22);
    halo.addColorStop(0, 'rgba(255, 236, 170, 0.55)');
    halo.addColorStop(1, 'rgba(255, 236, 170, 0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(0, -s * 0.5, s * 0.22, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#fff2c2';
  g.beginPath();
  g.arc(0, -s * 0.5, s * 0.06, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** The way from a light to (x, y), as a unit vector and how far (in tiles), or null when they're on top of it. */
function awayFrom(x: number, y: number, s: number, light?: LightFrom): { ux: number; uy: number; d: number } | null {
  if (!light) return null;
  const dx = (x - light.x) / s;
  const dy = (y - light.y) / s;
  const d = Math.hypot(dx, dy);
  return d < 0.05 ? null : { ux: dx / d, uy: dy / d, d };
}

/**
 * A soft oval shadow on the floor at (x, y), `rx` by `ry`. Seen by a lamp some way off, it
 * leans and stretches away from it.
 */
function softShadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, away: { ux: number; uy: number; d: number } | null, s: number) {
  g.save();
  const k = away ? Math.min(1, away.d / 4) : 0;
  g.translate(x + (away ? away.ux * s * 0.12 * k : 0), y + (away ? away.uy * s * 0.08 * k : 0));
  if (away) {
    const a = Math.atan2(away.uy, away.ux);
    g.rotate(a);
    g.scale(1 + 0.45 * k, 1);
    g.rotate(-a);
  }
  g.scale(rx, ry);
  const shadow = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
  shadow.addColorStop(0.55, 'rgba(0, 0, 0, 0.32)');
  shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = shadow;
  g.beginPath();
  g.arc(0, 0, 1, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Polished brass on a ball at (x, y), radius r, shining on the side (hx, hy) points to. */
function brass(g: CanvasRenderingContext2D, x: number, y: number, r: number, hx: number, hy: number): CanvasGradient {
  const n = Math.hypot(hx, hy) || 1;
  const grad = g.createRadialGradient(x + (hx / n) * r * 0.42, y + (hy / n) * r * 0.42, r * 0.05, x, y, r);
  grad.addColorStop(0, '#f6dc96');
  grad.addColorStop(0.4, BRASS);
  grad.addColorStop(1, '#8a6424');
  return grad;
}

/** The empty helmet a Mimic leaves behind: on its side, glass cracked, in a puddle of suit. */
export function drawHelmet(g: CanvasRenderingContext2D, x: number, y: number, s: number, suit: number, light?: LightFrom) {
  const color = SUITS[suit]?.color ?? '#999';
  const away = awayFrom(x, y, s, light);
  g.save();
  g.translate(x, y);
  softShadow(g, s * 0.05, s * 0.2, s * 0.5, s * 0.2, away, s);
  const puddle = g.createRadialGradient(s * 0.05, s * 0.14, s * 0.05, s * 0.05, s * 0.18, s * 0.42);
  puddle.addColorStop(0, shade(color, -0.1));
  puddle.addColorStop(1, shade(color, -0.4));
  g.fillStyle = puddle;
  g.beginPath();
  g.ellipse(s * 0.05, s * 0.18, s * 0.42, s * 0.16, 0.1, 0, Math.PI * 2);
  g.fill();
  g.rotate(-0.5);
  g.fillStyle = brass(g, 0, 0, s * 0.27, away ? -away.ux : 0, away ? -away.uy : -1);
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

/**
 * Draws the whole station once: sea, hull, floors, furniture, consoles and pipes, with soft
 * shadows where the floor meets the walls and under everything standing on it. The shadows
 * have no direction, so they agree with a lamp wherever it is.
 */
export function drawStation(scale = STATION_SCALE): HTMLCanvasElement {
  const P = MAP_PX;
  const c = document.createElement('canvas');
  c.width = W * P * scale;
  c.height = H * P * scale;
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  const cw = W * P;
  const ch = H * P;
  // The deep.
  const sea = g.createLinearGradient(0, 0, 0, ch);
  sea.addColorStop(0, '#04172a');
  sea.addColorStop(1, '#020a14');
  g.fillStyle = sea;
  g.fillRect(0, 0, cw, ch);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(120, 220, 255, ${0.04 + rnd() * 0.12})`;
    g.beginPath();
    g.arc(rnd() * cw, rnd() * ch, 0.6 + rnd() * 1.8, 0, Math.PI * 2);
    g.fill();
  }
  // Floors: halls are grating, rooms are plates in their own tint.
  const solid = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || GRID[y * W + x] === SEA;
  for (const h of HALLS) {
    g.fillStyle = '#1b2733';
    g.fillRect(h.x * P, h.y * P, h.w * P, h.h * P);
    g.save();
    g.beginPath();
    g.rect(h.x * P, h.y * P, h.w * P, h.h * P);
    g.clip();
    g.lineWidth = 2;
    for (let i = 0; i < (h.w + h.h) * 4; i++) {
      // Each bar of the grating, with the gap under it darker.
      g.strokeStyle = 'rgba(0,0,0,0.28)';
      line(g, h.x * P + i * 8 + 1.5, h.y * P, h.x * P + i * 8 - h.h * P + 1.5, h.y * P + h.h * P);
      g.strokeStyle = 'rgba(255,255,255,0.07)';
      line(g, h.x * P + i * 8, h.y * P, h.x * P + i * 8 - h.h * P, h.y * P + h.h * P);
    }
    g.restore();
  }
  for (const r of ROOMS) {
    g.fillStyle = r.tint;
    g.fillRect(r.x * P, r.y * P, r.w * P, r.h * P);
    // A little brighter in the middle, darker toward the corners.
    const mx = (r.x + r.w / 2) * P;
    const my = (r.y + r.h / 2) * P;
    const pool = g.createRadialGradient(mx, my, 0, mx, my, (Math.hypot(r.w, r.h) / 2) * P);
    pool.addColorStop(0, 'rgba(255,255,255,0.06)');
    pool.addColorStop(0.6, 'rgba(255,255,255,0)');
    pool.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = pool;
    g.fillRect(r.x * P, r.y * P, r.w * P, r.h * P);
    // Floor plates: a dark seam and a faint lit edge.
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(0,0,0,0.22)';
    for (let x = r.x; x <= r.x + r.w; x += 2) line(g, x * P + 0.5, r.y * P, x * P + 0.5, (r.y + r.h) * P);
    for (let y = r.y; y <= r.y + r.h; y += 2) line(g, r.x * P, y * P + 0.5, (r.x + r.w) * P, y * P + 0.5);
    g.strokeStyle = 'rgba(255,255,255,0.05)';
    for (let x = r.x; x <= r.x + r.w; x += 2) line(g, x * P + 1.5, r.y * P, x * P + 1.5, (r.y + r.h) * P);
    for (let y = r.y; y <= r.y + r.h; y += 2) line(g, r.x * P, y * P + 1.5, (r.x + r.w) * P, y * P + 1.5);
    for (let x = r.x; x < r.x + r.w; x += 2)
      for (let y = r.y; y < r.y + r.h; y += 2) {
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(x * P + 3.5, y * P + 3.5, 2, 2);
        g.fillStyle = 'rgba(255,255,255,0.14)';
        g.fillRect(x * P + 3, y * P + 3, 2, 2);
      }
  }
  // Where the floor meets the hull, a soft shadow on the floor. Deeper under the walls
  // above (their faces stand over the floor in this view), lighter at the others.
  const AO = 0.5 * P;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (solid(x, y)) continue;
      const px = x * P;
      const py = y * P;
      const edge = (open: boolean, x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number, a: number) => {
        if (open) return;
        const grad = g.createLinearGradient(x0, y0, x1, y1);
        grad.addColorStop(0, `rgba(0, 4, 10, ${a})`);
        grad.addColorStop(0.5, `rgba(0, 4, 10, ${a * 0.35})`);
        grad.addColorStop(1, 'rgba(0, 4, 10, 0)');
        g.fillStyle = grad;
        g.fillRect(rx, ry, rw, rh);
      };
      edge(!solid(x, y - 1), px, py, px, py + AO * 1.3, px, py, P, AO * 1.3, 0.62);
      edge(!solid(x, y + 1), px, py + P, px, py + P - AO * 0.8, px, py + P - AO * 0.8, P, AO * 0.8, 0.4);
      edge(!solid(x - 1, y), px, py, px + AO, py, px, py, AO, P, 0.5);
      edge(!solid(x + 1, y), px + P, py, px + P - AO, py, px + P - AO, py, AO, P, 0.5);
      // Outside corners of a wall: a rounded bit of shadow, so the edges join up.
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        if (!solid(x + dx, y + dy) || solid(x + dx, y) || solid(x, y + dy)) continue;
        const cx = px + (dx > 0 ? P : 0);
        const cy = py + (dy > 0 ? P : 0);
        const rr = dy < 0 ? AO * 1.1 : AO * 0.8;
        const grad = g.createRadialGradient(cx, cy, 0, cx, cy, rr);
        grad.addColorStop(0, `rgba(0, 4, 10, ${dy < 0 ? 0.5 : 0.35})`);
        grad.addColorStop(1, 'rgba(0, 4, 10, 0)');
        g.fillStyle = grad;
        g.fillRect(Math.min(cx, cx - dx * rr), Math.min(cy, cy - dy * rr), rr, rr);
      }
    }
  }
  // The hull: wherever the sea meets the floor.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!solid(x, y)) continue;
      let edge = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!solid(x + dx, y + dy)) edge = true;
      if (!edge) continue;
      const px = x * P;
      const py = y * P;
      const top = g.createLinearGradient(px, py, px, py + P);
      top.addColorStop(0, '#3d546b');
      top.addColorStop(1, '#2f4256');
      g.fillStyle = top;
      g.fillRect(px, py, P, P);
      // The face of the wall, where the floor is in front of it.
      if (!solid(x, y + 1)) {
        const face = g.createLinearGradient(px, py + P - 9, px, py + P);
        face.addColorStop(0, '#5b7791');
        face.addColorStop(1, '#3a5168');
        g.fillStyle = face;
        g.fillRect(px, py + P - 9, P, 9);
        g.fillStyle = 'rgba(200, 230, 255, 0.28)';
        g.fillRect(px, py + P - 9, P, 1.5);
      }
      // A lit rim along any edge that meets the floor.
      g.fillStyle = 'rgba(170, 210, 240, 0.2)';
      if (!solid(x, y - 1)) g.fillRect(px, py, P, 2);
      if (!solid(x - 1, y)) g.fillRect(px, py, 2, P);
      if (!solid(x + 1, y)) g.fillRect(px + P - 2, py, 2, P);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      if (solid(x, y - 1)) g.fillRect(px, py, P, 2);
      // Rivets.
      for (const [rx, ry] of [
        [8, 8],
        [P - 8, 8],
      ]) {
        g.fillStyle = 'rgba(0,0,0,0.35)';
        g.fillRect(px + rx - 1, py + ry - 0.5, 3, 3);
        g.fillStyle = 'rgba(255,255,255,0.22)';
        g.fillRect(px + rx - 1.5, py + ry - 1.5, 2.5, 2.5);
      }
    }
  }
  // Portholes along the top walls of the rooms.
  for (const r of ROOMS) {
    for (let x = r.x + 1; x < r.x + r.w - 1; x += 3) {
      if (!solid(x, r.y - 1)) continue;
      const cx = x * P + P / 2;
      const cy = (r.y - 1) * P + P / 2 - 2;
      g.fillStyle = BRASS_DARK;
      g.beginPath();
      g.arc(cx, cy, 10, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = BRASS;
      g.beginPath();
      g.arc(cx, cy - 0.8, 9, Math.PI * 1.05, Math.PI * 1.95);
      g.lineWidth = 1.5;
      g.strokeStyle = 'rgba(246, 220, 150, 0.6)';
      g.stroke();
      const glass = g.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, 7);
      glass.addColorStop(0, '#2b8fb3');
      glass.addColorStop(1, '#06283a');
      g.fillStyle = glass;
      g.beginPath();
      g.arc(cx, cy, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(190,250,255,0.55)';
      g.beginPath();
      g.arc(cx - 2.5, cy - 2.5, 1.8, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Furniture and consoles stand on the floor: a soft shadow under each first.
  for (const f of FURNITURE) {
    const round = f.kind === 'tank' || f.kind === 'bell';
    dropShadow(g, scale, f.x * P + 2, f.y * P + 3, f.w * P - 4, f.h * P - 4, round ? (f.w * P) / 2 : 5, f.tall ? 0.7 : 0.5, f.tall ? 12 : 8);
  }
  for (const s of [...STATIONS, ...FIXES]) dropShadow(g, scale, s.x * P - 11, s.y * P - 8, 22, 18, 4, 0.55, 6);
  for (const f of FURNITURE) drawFurniture(g, f.kind, f.x * P, f.y * P, f.w * P, f.h * P);
  for (const s of STATIONS) drawConsole(g, s.x * P, s.y * P, s.game);
  for (const s of FIXES) drawConsole(g, s.x * P, s.y * P, s.game);
  for (const p of PIPES) {
    // A grate in the floor: a dark hole with bars across it.
    const hole = g.createRadialGradient(p.x * P, p.y * P, 0, p.x * P, p.y * P, P * 0.4);
    hole.addColorStop(0, '#05090e');
    hole.addColorStop(0.8, '#121b24');
    hole.addColorStop(1, '#1f2b37');
    g.fillStyle = hole;
    g.beginPath();
    g.arc(p.x * P, p.y * P, P * 0.4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#5c7186';
    g.lineWidth = 3;
    g.stroke();
    g.strokeStyle = 'rgba(200,225,245,0.25)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(p.x * P, p.y * P, P * 0.4 + 1, Math.PI * 1.1, Math.PI * 1.9);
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

/**
 * A soft shadow under a box (or a circle when `r` is half its width): the shape is drawn
 * far off the canvas, so only its blurred shadow lands here.
 */
function dropShadow(g: CanvasRenderingContext2D, scale: number, x: number, y: number, w: number, h: number, r: number, alpha: number, blur: number) {
  const far = 100000;
  g.save();
  g.shadowColor = `rgba(0, 3, 8, ${alpha})`;
  g.shadowBlur = blur * scale;
  g.shadowOffsetX = far * scale;
  g.shadowOffsetY = 2 * scale;
  g.fillStyle = '#000';
  g.beginPath();
  g.roundRect(x - far, y, w, h, Math.min(r, w / 2, h / 2));
  g.fill();
  g.restore();
}

/**
 * The glow of the station's own lights (job screens, the reactor core, the moon pool, the
 * portholes), small and blurry: the stage lays it over the dark so the station shows
 * faintly where your lamp doesn't reach.
 */
export function drawGlow(): HTMLCanvasElement {
  const P = 8;
  const c = document.createElement('canvas');
  c.width = W * P;
  c.height = H * P;
  const g = c.getContext('2d')!;
  const blob = (x: number, y: number, r: number, color: string, a: number) => {
    const grad = g.createRadialGradient(x * P, y * P, 0, x * P, y * P, r * P);
    grad.addColorStop(0, rgba(color, a));
    grad.addColorStop(0.4, rgba(color, a * 0.45));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect((x - r) * P, (y - r) * P, r * 2 * P, r * 2 * P);
  };
  for (const s of [...STATIONS, ...FIXES]) blob(s.x, s.y, 1.3, SCREEN[s.game], 0.55);
  for (const f of FURNITURE) {
    const x = f.x + f.w / 2;
    const y = f.y + f.h / 2;
    if (f.kind === 'core') blob(x, y, 1.8, '#ff4fa3', 0.6);
    if (f.kind === 'pool') blob(x, y, 2.8, '#1fb6dd', 0.4);
    if (f.kind === 'bell') blob(x, y, 1, '#f2c14e', 0.4);
    if (f.kind === 'planter') blob(x, y, 1.6, '#3fbf5a', 0.3);
  }
  const solid = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || GRID[y * W + x] === SEA;
  for (const r of ROOMS)
    for (let x = r.x + 1; x < r.x + r.w - 1; x += 3) if (solid(x, r.y - 1)) blob(x + 0.5, r.y - 0.5, 0.8, '#7fd8ff', 0.35);
  return c;
}

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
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
