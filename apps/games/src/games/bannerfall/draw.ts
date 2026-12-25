/**
 * Bannerfall's battlefield on a canvas (no React): the ground, the river (or gorge, or
 * chasm) and its bridges, the keeps and towers, every troop, stones in the air, and what just happened (arrows,
 * booms, heals, a charge sounded). `drawScene` paints one frame from a scene (the game
 * itself, or a snap's copy online). The field is 100 by 160 units; `flip` turns it end
 * over end, for a page whose players are Red, so their own keep is at the bottom.
 */
import { H, W, type GameEvent, type Side } from '../../../shared/bannerfall/game';
import { DEPLOY_Y, type BattleMap, type Decor } from '../../../shared/bannerfall/maps';
import type { Scene } from '../../../shared/bannerfall/online';
import { TROOPS, type TroopId } from '../../../shared/bannerfall/troops';

export const SIDE_COLORS: Record<Side, { main: string; dark: string; light: string }> = {
  0: { main: '#2f6fdc', dark: '#1d3f8a', light: '#9cc0ff' },
  1: { main: '#d6453a', dark: '#82221b', light: '#ffb0a6' },
};

const GROUND = {
  meadow: { base: '#86c25f', patch: '#78b553', road: '#dcc48e', edge: '#b9a06a' },
  autumn: { base: '#b9ad63', patch: '#a99d55', road: '#d9be8c', edge: '#ad9262' },
  snow: { base: '#e9f1f6', patch: '#dbe7ef', road: '#c9d3da', edge: '#a9b6c0' },
  rock: { base: '#c9b48e', patch: '#bba57f', road: '#e2cfa4', edge: '#a88e66' },
} as const;

/** Something that happened, kept a moment for drawing. `at` is the page's clock (ms). */
export interface Fx {
  ev: GameEvent;
  at: number;
}

export const FX_MS = { shot: 260, boom: 520, hit: 220, heal: 600, fall: 500, send: 400, power: 900 } as const;

/** A troop being dragged (or about to be dropped) onto the field: drawn faint, with a ring that says if it can go there. */
export interface Ghost {
  troop: TroopId;
  side: Side;
  x: number;
  y: number;
  ok: boolean;
}

/** What the page wants marked: where its players can drop troops, troops on their way down, key labels, and the catapult's aim. */
export interface Marks {
  /** Sides whose deploy line to show (a player there has a troop picked); `dim` also dims where they can't drop it (while dragging). */
  zones: { side: Side; dim: boolean }[];
  ghosts: Ghost[];
  /** Spots a key drops the picked troop at (keyboard). */
  spots: { x: number; y: number; label: string }[];
  aim: { side: Side; x: number; y: number } | null;
  /** Show where on the field the catapult can land (a tint). */
  aiming: boolean;
  /** A troop picked to give an order to (its id), and the players here whose orders to show. */
  selected: number | null;
  owners: number[];
}

/** The ground and everything that doesn't move, drawn once per map and size. */
export function drawGround(ctx: CanvasRenderingContext2D, map: BattleMap, s: number): void {
  const g = GROUND[map.terrain];
  ctx.fillStyle = g.base;
  ctx.fillRect(0, 0, W * s, H * s);
  // Soft patches of darker grass, the same each time for a map.
  let seed = map.id.length * 977 + map.id.charCodeAt(0);
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = g.patch;
  for (let i = 0; i < 60; i++) {
    ctx.beginPath();
    ctx.ellipse(rnd() * W * s, rnd() * H * s, (2 + rnd() * 5) * s, (1.5 + rnd() * 3) * s, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Water, cliffs and chasms.
  for (const b of map.blocks) {
    const x = b.x * s;
    const y = b.y * s;
    const w = b.w * s;
    const h = b.h * s;
    if (b.kind === 'water') {
      ctx.fillStyle = '#3d93d6';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#6fb6ea';
      ctx.fillRect(x, y + h * 0.15, w, h * 0.12);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 0.5 * s;
      for (let i = 0; i < 12; i++) {
        const wx = x + rnd() * w;
        const wy = y + (0.35 + rnd() * 0.55) * h;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + 1.5 * s, wy - 0.8 * s, wx + 3 * s, wy);
        ctx.stroke();
      }
      ctx.fillStyle = '#5c8f3e';
      ctx.fillRect(x, y - 0.8 * s, w, 0.8 * s);
      ctx.fillRect(x, y + h, w, 0.8 * s);
    } else if (b.kind === 'rock') {
      ctx.fillStyle = '#8b7a66';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#a69580';
      for (let i = 0; i < Math.max(4, (b.w * b.h) / 40); i++) {
        ctx.beginPath();
        ctx.ellipse(x + rnd() * w, y + rnd() * h, (2 + rnd() * 3) * s, (1.5 + rnd() * 2) * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(x, y + h - 1.4 * s, w, 1.4 * s);
    } else {
      const grad = ctx.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, '#2a1d18');
      grad.addColorStop(0.5, '#120c0a');
      grad.addColorStop(1, '#2a1d18');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#7a5a40';
      ctx.fillRect(x, y - 0.8 * s, w, 0.8 * s);
      ctx.fillRect(x, y + h, w, 0.8 * s);
    }
  }
  // Bridges: a shadow on the water, planks, then rails with posts.
  for (const b of map.bridges) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect((b.x + 0.8) * s, (b.y + 1) * s, b.w * s, b.h * s);
    ctx.fillStyle = '#9a683c';
    ctx.fillRect(b.x * s, b.y * s, b.w * s, b.h * s);
    ctx.strokeStyle = '#6a4224';
    ctx.lineWidth = 0.3 * s;
    for (let yy = b.y + 1.2; yy < b.y + b.h; yy += 1.4) {
      ctx.beginPath();
      ctx.moveTo(b.x * s, yy * s);
      ctx.lineTo((b.x + b.w) * s, yy * s);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect((b.x + b.w * 0.3) * s, b.y * s, b.w * 0.4 * s, b.h * s);
    for (const rx of [b.x, b.x + b.w - 1.2]) {
      ctx.fillStyle = '#5a361c';
      ctx.fillRect(rx * s, b.y * s, 1.2 * s, b.h * s);
      ctx.fillStyle = '#3f2412';
      for (let yy = b.y; yy <= b.y + b.h - 1.4; yy += 4) ctx.fillRect((rx - 0.2) * s, yy * s, 1.6 * s, 1.4 * s);
    }
  }
  for (const z of map.zones) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(z.x * s, z.y * s, z.rx * s, z.ry * s, 0, 0, Math.PI * 2);
    if (z.kind === 'mud') {
      ctx.fillStyle = 'rgba(110,78,44,0.75)';
      ctx.fill();
      ctx.fillStyle = 'rgba(80,55,30,0.6)';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.ellipse((z.x + (rnd() - 0.5) * z.rx) * s, (z.y + (rnd() - 0.5) * z.ry) * s, 1.2 * s, 0.7 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (z.kind === 'ice') {
      ctx.fillStyle = 'rgba(170,215,240,0.85)';
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 0.35 * s;
      for (let i = 0; i < 14; i++) {
        const cx = (z.x + (rnd() - 0.5) * 2 * z.rx) * s;
        const cy = (z.y + (rnd() - 0.5) * 2 * z.ry) * s;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (rnd() - 0.5) * 8 * s, cy + (rnd() - 0.5) * 5 * s);
        ctx.lineTo(cx + (rnd() - 0.5) * 10 * s, cy + (rnd() - 0.5) * 6 * s);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = 'rgba(90,80,70,0.55)';
      ctx.fill();
      ctx.fillStyle = '#d9d9de';
      for (let a = 0; a < 7; a++) {
        const px = z.x + Math.cos(a) * z.rx * 0.55;
        const py = z.y + Math.sin(a * 1.7) * z.ry * 0.55;
        ctx.beginPath();
        ctx.moveTo((px - 0.8) * s, (py + 0.7) * s);
        ctx.lineTo(px * s, (py - 1.3) * s);
        ctx.lineTo((px + 0.8) * s, (py + 0.7) * s);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function drawDecor(ctx: CanvasRenderingContext2D, d: Decor, s: number, snow: boolean, autumn: boolean) {
  const x = d.x * s;
  const y = d.y * s;
  if (d.kind === 'tree') {
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.ellipse(x + 0.8 * s, y + 2.4 * s, 3 * s, 1.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4a2a';
    ctx.fillRect(x - 0.4 * s, y, 0.8 * s, 2.4 * s);
    ctx.fillStyle = snow ? '#3f6b52' : autumn ? '#c8742c' : '#3f8a3c';
    ctx.beginPath();
    ctx.arc(x, y - 0.6 * s, 2.8 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = snow ? '#ffffff' : autumn ? '#e39a3f' : '#57a64e';
    ctx.beginPath();
    ctx.arc(x - 0.8 * s, y - 1.5 * s, 1.5 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (d.kind === 'bush') {
    ctx.fillStyle = snow ? '#9fb8a8' : autumn ? '#a5702e' : '#4e9a44';
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -0.8],
    ])
      ctx.beginPath(), ctx.arc(x + dx! * s, y + dy! * s, 1.3 * s, 0, Math.PI * 2), ctx.fill();
  } else if (d.kind === 'rock') {
    ctx.fillStyle = '#8d8a86';
    ctx.beginPath();
    ctx.ellipse(x, y, 2 * s, 1.4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b3b0ab';
    ctx.beginPath();
    ctx.ellipse(x - 0.5 * s, y - 0.5 * s, 1 * s, 0.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (d.kind === 'flag') {
    ctx.fillStyle = '#5a4630';
    ctx.fillRect(x - 0.25 * s, y - 6 * s, 0.5 * s, 6 * s);
    ctx.fillStyle = '#f2d16b';
    ctx.beginPath();
    ctx.moveTo(x + 0.25 * s, y - 6 * s);
    ctx.lineTo(x + 3.5 * s, y - 5 * s);
    ctx.lineTo(x + 0.25 * s, y - 4 * s);
    ctx.fill();
  } else {
    // A windmill on the ridge.
    ctx.fillStyle = '#e9dcc0';
    ctx.fillRect(x - 2.5 * s, y - 3 * s, 5 * s, 6 * s);
    ctx.fillStyle = '#9a4a2e';
    ctx.beginPath();
    ctx.moveTo(x - 3.2 * s, y - 3 * s);
    ctx.lineTo(x, y - 6 * s);
    ctx.lineTo(x + 3.2 * s, y - 3 * s);
    ctx.fill();
    ctx.strokeStyle = '#5a4630';
    ctx.lineWidth = 0.6 * s;
    for (let a = 0; a < 4; a++) {
      ctx.beginPath();
      ctx.moveTo(x, y - 3.5 * s);
      ctx.lineTo(x + Math.cos(a * Math.PI * 0.5 + 0.4) * 6 * s, y - 3.5 * s + Math.sin(a * Math.PI * 0.5 + 0.4) * 6 * s);
      ctx.stroke();
    }
  }
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, share: number, color: string, s: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - w / 2 - 0.15 * s, y - 0.15 * s, w + 0.3 * s, 1.1 * s);
  ctx.fillStyle = share > 0.5 ? color : share > 0.25 ? '#f2b134' : '#e5483b';
  ctx.fillRect(x - w / 2, y, w * Math.max(0, share), 0.8 * s);
}

function drawKeep(ctx: CanvasRenderingContext2D, x: number, y: number, side: Side, share: number, s: number) {
  const c = SIDE_COLORS[side];
  bar(ctx, x, y + 6 * s, 14 * s, share, c.main, s);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.85, 0.85);
  x = 0;
  y = 0;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y + 4.5 * s, 9 * s, 2.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Walls.
  ctx.fillStyle = '#a7a39b';
  ctx.fillRect(x - 8 * s, y - 4 * s, 16 * s, 8 * s);
  ctx.fillStyle = '#8c887f';
  for (let i = -8; i < 8; i += 2.4) ctx.fillRect(x + i * s, y - 5.2 * s, 1.4 * s, 1.4 * s);
  // Towers at the corners.
  for (const dx of [-8, 8]) {
    ctx.fillStyle = '#9a968e';
    ctx.beginPath();
    ctx.arc(x + dx * s, y - 1 * s, 3 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.main;
    ctx.beginPath();
    ctx.moveTo(x + (dx - 3.2) * s, y - 1.5 * s);
    ctx.lineTo(x + dx * s, y - 6 * s);
    ctx.lineTo(x + (dx + 3.2) * s, y - 1.5 * s);
    ctx.fill();
  }
  // The great hall and its banner.
  ctx.fillStyle = '#bdb8ae';
  ctx.fillRect(x - 4 * s, y - 7 * s, 8 * s, 8 * s);
  ctx.fillStyle = c.dark;
  ctx.beginPath();
  ctx.moveTo(x - 4.6 * s, y - 7 * s);
  ctx.lineTo(x, y - 11 * s);
  ctx.lineTo(x + 4.6 * s, y - 7 * s);
  ctx.fill();
  ctx.fillStyle = '#4a3a2a';
  ctx.fillRect(x - 1.3 * s, y - 1.5 * s, 2.6 * s, 2.6 * s);
  ctx.fillStyle = '#5b4630';
  ctx.fillRect(x - 0.2 * s, y - 15 * s, 0.4 * s, 5 * s);
  ctx.fillStyle = c.main;
  ctx.fillRect(x + 0.2 * s, y - 15 * s, 3.2 * s, 2.2 * s);
  if (share < 0.6) smoke(ctx, x - 3 * s, y - 6 * s, s);
  if (share < 0.3) smoke(ctx, x + 4 * s, y - 3 * s, s);
  ctx.restore();
}

function smoke(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = 'rgba(70,60,55,0.5)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(x + i * 0.8 * s, y - i * 1.6 * s, (1.2 + i * 0.4) * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTower(ctx: CanvasRenderingContext2D, x: number, y: number, side: Side, share: number, s: number) {
  const c = SIDE_COLORS[side];
  // A fallen tower stays a heap of stones.
  if (share <= 0) {
    ctx.fillStyle = '#7d756b';
    for (const [dx, dy, r] of [
      [-1.5, 0.5, 1.4],
      [1.2, 0.8, 1.2],
      [0, -0.6, 1.1],
      [2, -0.5, 0.8],
    ]) {
      ctx.beginPath();
      ctx.arc(x + dx! * s, y + dy! * s, r! * s, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2.6 * s, 4.2 * s, 1.4 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // A round stone tower: its wall, the top ring with battlements, a door and a banner.
  ctx.fillStyle = '#aaa59b';
  ctx.fillRect(x - 3 * s, y - 5 * s, 6 * s, 7.5 * s);
  ctx.beginPath();
  ctx.ellipse(x, y + 2.5 * s, 3 * s, 1 * s, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#c3beb4';
  ctx.beginPath();
  ctx.ellipse(x, y - 5 * s, 3.6 * s, 1.3 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8f8a80';
  for (let i = -3; i <= 3; i += 1.5) ctx.fillRect((x + i * s) - 0.45 * s, y - 6.6 * s, 0.9 * s, 1.2 * s);
  ctx.fillStyle = '#5a4428';
  ctx.beginPath();
  ctx.moveTo(x - 1 * s, y + 2.5 * s);
  ctx.lineTo(x - 1 * s, y + 0.6 * s);
  ctx.arc(x, y + 0.6 * s, 1 * s, Math.PI, 0);
  ctx.lineTo(x + 1 * s, y + 2.5 * s);
  ctx.fill();
  ctx.fillStyle = '#2b2b2b';
  ctx.fillRect(x - 0.3 * s, y - 3.2 * s, 0.6 * s, 1.4 * s);
  ctx.fillStyle = '#5b4630';
  ctx.fillRect(x - 0.15 * s, y - 10 * s, 0.3 * s, 4 * s);
  ctx.fillStyle = c.main;
  ctx.beginPath();
  ctx.moveTo(x + 0.15 * s, y - 10 * s);
  ctx.lineTo(x + 3 * s, y - 9.2 * s);
  ctx.lineTo(x + 0.15 * s, y - 8.2 * s);
  ctx.fill();
  ctx.fillRect(x - 3 * s, y - 2 * s, 6 * s, 0.7 * s);
  if (share < 1) bar(ctx, x, y + 3.6 * s, 7 * s, share, c.main, s);
  if (share < 0.4) smoke(ctx, x + 1 * s, y - 6 * s, s);
}

/** A troop, small: (x, y) is where its feet are. */
function drawUnit(ctx: CanvasRenderingContext2D, u: Scene['units'][number], x: number, y: number, face: number, s: number, now: number, rally: boolean) {
  const c = SIDE_COLORS[u.side];
  const big = (u.troop === 'champion' ? 1.35 : u.troop === 'mangonel' || u.troop === 'ram' ? 1.2 : 1) * 1.6;
  const bob = u.busy ? Math.sin(now / 70 + u.id) * 0.25 * s : Math.sin(now / 120 + u.id) * 0.15 * s;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face * big, big);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 0.2 * s, 1.5 * s, 0.6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  if (rally) {
    ctx.fillStyle = 'rgba(255,214,90,0.35)';
    ctx.beginPath();
    ctx.arc(0, -1.2 * s, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  const t: TroopId = u.troop;
  if (t === 'barricade') {
    ctx.strokeStyle = '#9a6a3c';
    ctx.lineWidth = 0.5 * s;
    ctx.lineCap = 'round';
    for (const dx of [-1.6, 0, 1.6]) {
      ctx.beginPath();
      ctx.moveTo((dx - 0.9) * s, 0);
      ctx.lineTo((dx + 0.9) * s, -2.6 * s);
      ctx.moveTo((dx + 0.9) * s, 0);
      ctx.lineTo((dx - 0.9) * s, -2.6 * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a5130';
    ctx.fillRect(-2.6 * s, -1.5 * s, 5.2 * s, 0.6 * s);
    ctx.fillStyle = c.main;
    ctx.fillRect(-0.5 * s, -1.6 * s, 1 * s, 0.8 * s);
    ctx.restore();
    if (u.hp < u.max) bar(ctx, x, y - 4 * big * s, 3 * s, u.hp / u.max, c.main, s);
    return;
  }
  if (t === 'ram') {
    const push = u.busy ? Math.max(0, Math.sin(now / 160)) * 0.6 : 0;
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath();
    ctx.arc(-1.2 * s, -0.1 * s, 0.6 * s, 0, Math.PI * 2);
    ctx.arc(1.2 * s, -0.1 * s, 0.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9a6a3c';
    ctx.fillRect((-0.6 + push) * s, -1.5 * s, 3.2 * s, 0.7 * s);
    ctx.fillStyle = '#6b6560';
    ctx.beginPath();
    ctx.arc((2.6 + push) * s, -1.15 * s, 0.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a5130';
    ctx.beginPath();
    ctx.moveTo(-2 * s, -0.8 * s);
    ctx.lineTo(-1.2 * s, -2.8 * s);
    ctx.lineTo(1.4 * s, -2.8 * s);
    ctx.lineTo(2 * s, -0.8 * s);
    ctx.fill();
    ctx.fillStyle = c.main;
    ctx.fillRect(-1.1 * s, -2.9 * s, 2.4 * s, 0.4 * s);
    ctx.restore();
    if (u.hp < u.max) bar(ctx, x, y - 4.6 * big * s, 3 * s, u.hp / u.max, c.main, s);
    return;
  }
  if (t === 'mangonel') {
    ctx.fillStyle = '#8a5a32';
    ctx.fillRect(-2 * s, -1.4 * s, 4 * s, 1.2 * s);
    ctx.fillStyle = '#3a2a1a';
    ctx.beginPath();
    ctx.arc(-1.4 * s, -0.1 * s, 0.6 * s, 0, Math.PI * 2);
    ctx.arc(1.4 * s, -0.1 * s, 0.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6a4224';
    ctx.lineWidth = 0.45 * s;
    ctx.beginPath();
    const arm = u.busy ? Math.sin(now / 200) * 0.5 : 0;
    ctx.moveTo(-0.6 * s, -1.4 * s);
    ctx.lineTo((1.6 + arm) * s, -3.4 * s);
    ctx.stroke();
    ctx.fillStyle = c.main;
    ctx.fillRect(-2 * s, -1.9 * s, 1 * s, 0.6 * s);
    ctx.restore();
    return;
  }
  if (TROOPS[t].mounted) {
    // The horse.
    ctx.fillStyle = '#7a5434';
    ctx.beginPath();
    ctx.ellipse(0, -1 * s + bob, 1.9 * s, 0.9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(1.9 * s, -1.8 * s + bob, 0.6 * s, 0.9 * s, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c.main;
    ctx.fillRect(-1.6 * s, -1.6 * s + bob, 2 * s, 0.6 * s);
    ctx.translate(-0.2 * s, -1.4 * s);
  }
  // The body.
  const robe = t === 'friar' ? '#7a5b3a' : c.main;
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(-0.9 * s, 0);
  ctx.lineTo(-0.7 * s, -2 * s + bob);
  ctx.lineTo(0.7 * s, -2 * s + bob);
  ctx.lineTo(0.9 * s, 0);
  ctx.fill();
  if (t !== 'friar') {
    ctx.fillStyle = c.dark;
    ctx.fillRect(-0.7 * s, -1.2 * s + bob, 1.4 * s, 0.35 * s);
  }
  // The head.
  const head = -2.7 * s + bob;
  ctx.fillStyle = '#f1c9a0';
  ctx.beginPath();
  ctx.arc(0, head, 0.7 * s, 0, Math.PI * 2);
  ctx.fill();
  if (t === 'squire' || t === 'pikeman' || t === 'knight' || t === 'champion' || t === 'shieldbearer') {
    ctx.fillStyle = t === 'champion' ? '#d9b54a' : t === 'shieldbearer' ? '#9aa0a8' : '#b9bfc8';
    ctx.beginPath();
    ctx.arc(0, head, 0.8 * s, Math.PI, 0);
    ctx.fill();
    if (t === 'knight' || t === 'champion') {
      ctx.fillRect(-0.8 * s, head - 0.1 * s, 1.6 * s, 0.7 * s);
      ctx.fillStyle = '#333';
      ctx.fillRect(0.1 * s, head + 0.05 * s, 0.6 * s, 0.18 * s);
      ctx.fillStyle = c.main;
      ctx.beginPath();
      ctx.moveTo(-0.2 * s, head - 0.8 * s);
      ctx.quadraticCurveTo(-1.2 * s, head - 1.8 * s, -1.6 * s, head - 0.8 * s);
      ctx.lineTo(-0.2 * s, head - 0.6 * s);
      ctx.fill();
    }
  } else if (t === 'archer') {
    ctx.fillStyle = '#3f6b3a';
    ctx.beginPath();
    ctx.moveTo(-0.9 * s, head + 0.1 * s);
    ctx.lineTo(0, head - 1.2 * s);
    ctx.lineTo(0.9 * s, head + 0.1 * s);
    ctx.fill();
  } else if (t === 'friar') {
    ctx.fillStyle = '#5e432a';
    ctx.beginPath();
    ctx.arc(0, head + 0.1 * s, 0.85 * s, Math.PI * 1.05, Math.PI * 1.95, true);
    ctx.fill();
  } else if (t === 'sapper') {
    ctx.fillStyle = '#4a4a4a';
    ctx.beginPath();
    ctx.arc(0, head, 0.8 * s, Math.PI, 0);
    ctx.fill();
  }
  // What it carries.
  const swing = u.busy ? Math.sin(now / 90 + u.id) * 0.6 : 0;
  ctx.lineCap = 'round';
  if (t === 'squire' || t === 'knight') {
    ctx.strokeStyle = '#d7dbe0';
    ctx.lineWidth = 0.35 * s;
    ctx.beginPath();
    ctx.moveTo(0.7 * s, -1.4 * s + bob);
    ctx.lineTo((1.9 + swing) * s, (-2.8 + swing) * s + bob);
    ctx.stroke();
    ctx.fillStyle = c.light;
    ctx.beginPath();
    ctx.ellipse(-0.8 * s, -1.2 * s + bob, 0.5 * s, 0.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (t === 'champion') {
    ctx.strokeStyle = '#cfd4da';
    ctx.lineWidth = 0.55 * s;
    ctx.beginPath();
    ctx.moveTo(0.6 * s, -1.4 * s + bob);
    ctx.lineTo((2.4 + swing) * s, (-3.4 + swing) * s + bob);
    ctx.stroke();
    ctx.fillStyle = '#cfd4da';
    ctx.beginPath();
    ctx.ellipse((2.4 + swing) * s, (-3.4 + swing) * s + bob, 0.7 * s, 0.4 * s, -0.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (t === 'pikeman') {
    ctx.strokeStyle = '#8a6a44';
    ctx.lineWidth = 0.3 * s;
    ctx.beginPath();
    ctx.moveTo(-0.6 * s, -0.4 * s + bob);
    ctx.lineTo((3.2 + swing) * s, -3.6 * s + bob);
    ctx.stroke();
    ctx.fillStyle = '#d7dbe0';
    ctx.beginPath();
    ctx.arc((3.2 + swing) * s, -3.6 * s + bob, 0.35 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (t === 'archer') {
    ctx.strokeStyle = '#7a4f28';
    ctx.lineWidth = 0.3 * s;
    ctx.beginPath();
    ctx.arc(0.7 * s, -1.5 * s + bob, 1.2 * s, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
  } else if (t === 'friar') {
    ctx.strokeStyle = '#7a5b3a';
    ctx.lineWidth = 0.3 * s;
    ctx.beginPath();
    ctx.moveTo(0.9 * s, 0);
    ctx.lineTo(0.9 * s, -3.2 * s + bob);
    ctx.stroke();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.arc(0.9 * s, -3.4 * s + bob, 0.4 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (t === 'shieldbearer') {
    ctx.fillStyle = c.main;
    ctx.strokeStyle = '#e8e2d2';
    ctx.lineWidth = 0.25 * s;
    ctx.beginPath();
    ctx.moveTo(0.5 * s, -2.6 * s + bob);
    ctx.lineTo(2.1 * s, -2.6 * s + bob);
    ctx.lineTo(2.1 * s, -0.8 * s + bob);
    ctx.quadraticCurveTo(1.3 * s, 0.4 * s + bob, 0.5 * s, -0.8 * s + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (t === 'sapper') {
    ctx.fillStyle = '#3b2a1c';
    ctx.beginPath();
    ctx.ellipse(-0.9 * s, -1.4 * s + bob, 0.8 * s, 1 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e9b84a';
    ctx.lineWidth = 0.2 * s;
    ctx.beginPath();
    ctx.moveTo(-0.9 * s, -2.4 * s + bob);
    ctx.lineTo(-0.5 * s, -3 * s + bob);
    ctx.stroke();
    if (Math.floor(now / 120) % 2) {
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath();
      ctx.arc(-0.5 * s, -3.1 * s + bob, 0.25 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  if (u.hp < u.max) bar(ctx, x, y - (TROOPS[t].mounted ? 5.6 : 4.3) * big * s, 3 * s, u.hp / u.max, c.main, s);
  // Stunned by a charge: stars spin over its head.
  if (u.stun) {
    ctx.fillStyle = '#ffd34d';
    for (let i = 0; i < 3; i++) {
      const a = now / 180 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 1.4 * s, y - (TROOPS[t].mounted ? 6.4 : 5.2) * big * s + Math.sin(a) * 0.5 * s, 0.35 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export interface DrawOptions {
  /** Device pixels per field unit. */
  s: number;
  flip: boolean;
  now: number;
  /** The scene's own clock, for stones in the air (game seconds). */
  t: number;
  ground: HTMLCanvasElement | null;
  fx: Fx[];
  marks: Marks;
  /** Show the keys' drop spots (a keyboard is here). */
  keys: boolean;
}

export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene, o: DrawOptions): void {
  const { s, flip, now } = o;
  /** A field point on the canvas (device pixels). Sprites stand upright whichever way the field is turned. */
  const P = (x: number, y: number): [number, number] => (flip ? [(W - x) * s, (H - y) * s] : [x * s, y * s]);
  ctx.save();
  if (flip) {
    ctx.translate(W * s, H * s);
    ctx.rotate(Math.PI);
  }
  if (o.ground) ctx.drawImage(o.ground, 0, 0);
  else drawGround(ctx, scene.map, s);
  ctx.restore();

  const snow = scene.map.terrain === 'snow';
  const autumn = scene.map.terrain === 'autumn';
  for (const d of scene.map.decor) {
    const [x, y] = P(d.x, d.y);
    drawDecor(ctx, { ...d, x: x / s, y: y / s }, s, snow, autumn);
  }
  if (o.marks.aiming) {
    ctx.fillStyle = 'rgba(255,90,60,0.08)';
    ctx.fillRect(0, 0, W * s, H * s);
  }
  // Where a player with a troop in hand can drop it: the rest goes dim, and a line marks the edge.
  for (const side of [0, 1] as Side[]) {
    const list = o.marks.zones.filter((z) => z.side === side);
    if (!list.length) continue;
    const edge = side === 0 ? DEPLOY_Y : H - DEPLOY_Y;
    const [, ey] = P(0, edge);
    const [, far] = P(0, side === 0 ? 0 : H);
    if (list.some((z) => z.dim)) {
      ctx.fillStyle = 'rgba(15,20,35,0.28)';
      ctx.fillRect(0, Math.min(ey, far), W * s, Math.abs(ey - far));
    }
    ctx.strokeStyle = SIDE_COLORS[side].light;
    ctx.lineWidth = 0.5 * s;
    ctx.setLineDash([2 * s, 1.4 * s]);
    ctx.beginPath();
    ctx.moveTo(0, ey);
    ctx.lineTo(W * s, ey);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Orders this page's players gave: a line from each troop to its spot, with a mark (hold a square, defend a ring, attack a cross).
  for (const u of scene.units) {
    const own = o.marks.owners.includes(u.owner);
    if (!own) continue;
    const [ux, uy] = P(u.x, u.y);
    if (u.id === o.marks.selected) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.5 * s;
      ctx.beginPath();
      ctx.ellipse(ux, uy, 3 * s, 1.5 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (!u.order) continue;
    const [ox, oy] = P(u.order.x, u.order.y);
    const c = SIDE_COLORS[u.side];
    ctx.save();
    ctx.strokeStyle = c.light;
    ctx.globalAlpha = u.id === o.marks.selected ? 0.95 : 0.45;
    ctx.lineWidth = 0.3 * s;
    ctx.setLineDash([1 * s, 1 * s]);
    ctx.beginPath();
    ctx.moveTo(ux, uy);
    ctx.lineTo(ox, oy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 0.5 * s;
    ctx.beginPath();
    if (u.order.kind === 'hold') ctx.rect(ox - 1.2 * s, oy - 1.2 * s, 2.4 * s, 2.4 * s);
    else if (u.order.kind === 'defend') ctx.arc(ox, oy, 2.2 * s, 0, Math.PI * 2);
    else {
      ctx.moveTo(ox - 1.4 * s, oy - 1.4 * s);
      ctx.lineTo(ox + 1.4 * s, oy + 1.4 * s);
      ctx.moveTo(ox + 1.4 * s, oy - 1.4 * s);
      ctx.lineTo(ox - 1.4 * s, oy + 1.4 * s);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Buildings and troops, the ones further up the screen first.
  type Thing = { y: number; draw: () => void };
  const things: Thing[] = [];
  for (const b of scene.buildings) {
    const [x, y] = P(b.x, b.y);
    if (b.kind === 'keep') things.push({ y, draw: () => drawKeep(ctx, x, y, b.side, b.hp / b.max, s) });
    else things.push({ y, draw: () => drawTower(ctx, x, y, b.side, b.hp / b.max, s) });
  }
  for (const u of scene.units) {
    const [x, y] = P(u.x, u.y);
    things.push({ y, draw: () => drawUnit(ctx, u, x, y, flip ? -u.face : u.face, s, now, scene.sides[u.side]!.rally > 0) });
  }
  for (const gh of o.marks.ghosts) {
    const [x, y] = P(gh.x, gh.y);
    things.push({
      y,
      draw: () => {
        ctx.save();
        ctx.strokeStyle = gh.ok ? 'rgba(255,255,255,0.9)' : 'rgba(229,72,59,0.95)';
        ctx.fillStyle = gh.ok ? 'rgba(255,255,255,0.18)' : 'rgba(229,72,59,0.2)';
        ctx.lineWidth = 0.45 * s;
        ctx.beginPath();
        ctx.ellipse(x, y, 3.2 * s, 1.6 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.globalAlpha = gh.ok ? 0.75 : 0.4;
        drawUnit(ctx, { id: 0, troop: gh.troop, side: gh.side, owner: -1, x: gh.x, y: gh.y, hp: 1, max: 1, busy: false, face: 1, order: null }, x, y, 1, s, now, false);
        ctx.restore();
      },
    });
  }
  things.sort((a, b) => a.y - b.y);
  for (const t of things) t.draw();
  // Key labels on the drop spots.
  if (o.keys) {
    for (const sp of o.marks.spots) {
      const [x, y] = P(sp.x, sp.y);
      ctx.save();
      ctx.fillStyle = 'rgba(15,20,35,0.8)';
      ctx.beginPath();
      ctx.arc(x, y, 2 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${2.4 * s}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sp.label, x, y + 0.1 * s);
      ctx.restore();
    }
  }

  // Stones in the air.
  for (const st of scene.stones) {
    const k = Math.max(0, Math.min(1, (o.t - st.at) / Math.max(0.01, st.land - st.at)));
    const [fx, fy] = P(st.fromX, st.fromY);
    const [tx, ty] = P(st.x, st.y);
    const x = fx + (tx - fx) * k;
    const y = fy + (ty - fy) * k;
    const lift = Math.sin(k * Math.PI) * (st.big ? 14 : 7) * s;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y, (st.big ? 1.6 : 0.9) * s, (st.big ? 0.8 : 0.5) * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b6560';
    ctx.beginPath();
    ctx.arc(x, y - lift, (st.big ? 1.5 : 0.8) * s, 0, Math.PI * 2);
    ctx.fill();
    if (st.big) {
      ctx.strokeStyle = 'rgba(230,70,50,0.7)';
      ctx.lineWidth = 0.4 * s;
      ctx.setLineDash([1 * s, 1 * s]);
      ctx.beginPath();
      ctx.arc(tx, ty, st.r * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // What just happened.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of o.fx) {
    const age = now - f.at;
    const e = f.ev;
    if (e.kind === 'shot') {
      const k = age / FX_MS.shot;
      if (k > 1 || k < 0) continue;
      const [ax, ay] = P(e.fromX, e.fromY);
      const [bx, by] = P(e.x, e.y);
      const x = ax + (bx - ax) * k;
      const y = ay + (by - ay) * k - Math.sin(k * Math.PI) * 2 * s;
      const d = Math.hypot(bx - ax, by - ay) || 1;
      ctx.strokeStyle = e.bolt === 'keep' ? '#2c2c2c' : '#4a3520';
      ctx.lineWidth = 0.3 * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - ((bx - ax) / d) * 1.6 * s, y - ((by - ay) / d) * 1.6 * s);
      ctx.stroke();
    } else if (e.kind === 'boom') {
      const k = age / FX_MS.boom;
      if (k > 1) continue;
      const [x, y] = P(e.x, e.y);
      ctx.fillStyle = `rgba(255,${Math.round(180 - 120 * k)},60,${0.6 * (1 - k)})`;
      ctx.beginPath();
      ctx.arc(x, y, e.r * (0.5 + k * 0.6) * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(90,80,70,${0.5 * (1 - k)})`;
      ctx.beginPath();
      ctx.arc(x, y - k * 3 * s, e.r * 0.5 * (1 + k) * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'hit') {
      const k = age / FX_MS.hit;
      if (k > 1) continue;
      const [x, y] = P(e.x, e.y);
      ctx.strokeStyle = `rgba(255,255,255,${1 - k})`;
      ctx.lineWidth = 0.3 * s;
      ctx.beginPath();
      ctx.arc(x, y - 1.5 * s, (e.big ? 2.4 : 1) * (0.5 + k) * s, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.kind === 'fall') {
      const k = age / FX_MS.fall;
      if (k > 1) continue;
      const [x, y] = P(e.x, e.y);
      ctx.fillStyle = `rgba(120,110,100,${0.6 * (1 - k)})`;
      ctx.beginPath();
      ctx.arc(x, y - (1 + k * 2) * s, (1 + k * 1.5) * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'send') {
      const k = age / FX_MS.send;
      if (k > 1) continue;
      const [x, y] = P(e.x, e.y);
      ctx.strokeStyle = SIDE_COLORS[e.side].light;
      ctx.globalAlpha = 1 - k;
      ctx.lineWidth = 0.5 * s;
      ctx.beginPath();
      ctx.arc(x, y, (1 + k * 3) * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (e.kind === 'power' && e.power === 'rally') {
      const k = age / FX_MS.power;
      if (k > 1) continue;
      const [x, y] = P(e.x, e.y);
      ctx.strokeStyle = `rgba(255,210,80,${1 - k})`;
      ctx.lineWidth = 1 * s;
      ctx.beginPath();
      ctx.arc(x, y, (6 + k * 40) * s, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.kind === 'heal') {
      const k = age / FX_MS.heal;
      if (k > 1) continue;
      const [x, y] = P(e.x, e.y);
      const rise = 4 + k * 4;
      ctx.globalAlpha = 1 - k * k;
      ctx.font = `bold ${3.2 * s}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillText('+', x + 0.25 * s, y - rise * s + 0.25 * s);
      ctx.fillStyle = '#6ee38a';
      ctx.fillText('+', x, y - rise * s);
      ctx.globalAlpha = 1;
    }
  }

  // Catapult aim.
  if (o.marks.aim) {
    const [x, y] = P(o.marks.aim.x, o.marks.aim.y);
    ctx.strokeStyle = '#ff5a3c';
    ctx.lineWidth = 0.5 * s;
    ctx.beginPath();
    ctx.arc(x, y, 7 * s, 0, Math.PI * 2);
    ctx.moveTo(x - 9 * s, y);
    ctx.lineTo(x + 9 * s, y);
    ctx.moveTo(x, y - 9 * s);
    ctx.lineTo(x, y + 9 * s);
    ctx.stroke();
  }
}

/** Turns a point on the canvas (CSS pixels from its corner) into the field's units. */
export function toField(px: number, py: number, cssW: number, flip: boolean): { x: number; y: number } {
  const k = W / cssW;
  const x = px * k;
  const y = py * k;
  return flip ? { x: W - x, y: H - y } : { x, y };
}
