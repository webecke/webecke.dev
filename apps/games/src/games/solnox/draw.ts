/**
 * Draws a Sol & Nox level on a canvas: the dusk sky, the tiles, everything that moves or
 * switches, the doors, and the characters. The level looks the same in light and dark mode.
 * No React.
 */
import { tileAt, type Level, type Role } from '../../../shared/solnox/level';
import { BODY_H, BODY_W } from '../../../shared/solnox/physics';
import { CRAWLER_H, crawlerAt, deviceProgress, deviceRect, moverRect, switchOn, type WorldState } from '../../../shared/solnox/world';

export interface Camera {
  /** Pixels per tile. */
  tile: number;
  /** The tile at the view's top-left corner (fractions allowed). */
  x0: number;
  y0: number;
}

/** A character to draw: where its body is (tiles), which way it faces, and how it looks. */
export interface Figure {
  x: number;
  y: number;
  vx: number;
  face: 1 | -1;
  ground: boolean;
  role: Role;
  color: string;
  name: string;
  /** Someone else's (drawn a little lighter, with a name over them). */
  other: boolean;
  /** Seconds since it died, while it waits to come back; null when alive. */
  dead: number | null;
}

export interface Scene {
  level: Level;
  world: WorldState;
  /** World time, ms. */
  t: number;
  figures: Figure[];
  /** Gems this page has picked up but the venue hasn't said yet. */
  taking: Set<number>;
  /** The team whose checkpoint flags light up. */
  team: number;
  /** The lever this page's character could pull now, which shows a ↓ over it. */
  near: { lever: string | null };
}

export const SKY_TOP = '#141a46';
const SKY_MID = '#3b2f6e';
const SKY_LOW = '#e8866a';
const STONE = '#3b3154';
const STONE_DARK = '#2a2340';
const STONE_LIP = '#7d69a6';
const SUN = '#ffc93c';
const MOON = '#8fa4ff';
const OUTLINE = '#160f2b';

/** Where the camera goes: the level's height fills the view if it can, following `focus` across (and down, on a short screen). */
export function frameCamera(level: Level, w: number, h: number, focus: { x: number; y: number }[], minTile = 22, maxTile = 54): Camera {
  let tile = Math.max(minTile, Math.min(maxTile, h / level.h));
  // Two players on one screen: zoom out until both fit.
  if (focus.length > 1) {
    const xs = focus.map((f) => f.x);
    const spread = Math.max(...xs) - Math.min(...xs) + 8;
    if (spread * tile > w) tile = Math.max(14, w / spread);
  }
  const vw = w / tile;
  const vh = h / tile;
  const cx = focus.reduce((s, f) => s + f.x, 0) / Math.max(1, focus.length);
  const cy = focus.reduce((s, f) => s + f.y, 0) / Math.max(1, focus.length);
  const fit = (c: number, view: number, size: number) => (size <= view ? (size - view) / 2 : Math.min(size - view, Math.max(0, c - view / 2)));
  return { tile, x0: fit(cx, vw, level.w), y0: fit(cy, vh, level.h) };
}

/** Moves a camera part of the way toward another, so it glides. */
export const easeCamera = (from: Camera, to: Camera, k: number): Camera => ({
  tile: from.tile + (to.tile - from.tile) * k,
  x0: from.x0 + (to.x0 - from.x0) * k,
  y0: from.y0 + (to.y0 - from.y0) * k,
});

/** Stars that stay put on the sky, made once. */
const STARS = Array.from({ length: 70 }, (_, i) => ({ x: (i * 0.6180339) % 1, y: ((i * 0.41421356) % 1) * 0.55, r: 0.6 + ((i * 7) % 5) * 0.25 }));

export function drawScene(ctx: CanvasRenderingContext2D, w: number, h: number, cam: Camera, s: Scene): void {
  const { tile } = cam;
  const px = (x: number) => (x - cam.x0) * tile;
  const py = (y: number) => (y - cam.y0) * tile;
  const now = s.t / 1000;

  // The sky at dusk, with stars, a sun going down on the left and a moon up on the right.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, SKY_TOP);
  sky.addColorStop(0.6, SKY_MID);
  sky.addColorStop(1, SKY_LOW);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const drift = cam.x0 * tile * 0.05;
  ctx.fillStyle = '#ffffff';
  for (const st of STARS) {
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(now * 1.3 + st.x * 40);
    ctx.beginPath();
    ctx.arc((((st.x * w * 1.4 - drift) % (w * 1.4)) + w * 1.4) % (w * 1.4), st.y * h, st.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  glowDisc(ctx, w * 0.14 - drift * 0.3, h * 0.82, Math.min(w, h) * 0.12, '#ffb347', 'rgba(255,170,80,0)');
  glowDisc(ctx, w * 0.86 - drift * 0.3, h * 0.2, Math.min(w, h) * 0.06, '#e9edff', 'rgba(200,210,255,0)');
  // Far hills.
  ctx.fillStyle = '#2a2252';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + 40; x += 40) ctx.lineTo(x, h * 0.72 + Math.sin((x + cam.x0 * tile * 0.25) / 140) * h * 0.05);
  ctx.lineTo(w, h);
  ctx.fill();

  // Tiles in view.
  const xa = Math.max(0, Math.floor(cam.x0));
  const xb = Math.min(s.level.w - 1, Math.ceil(cam.x0 + w / tile));
  const ya = Math.max(0, Math.floor(cam.y0));
  const yb = Math.min(s.level.h - 1, Math.ceil(cam.y0 + h / tile));
  for (let y = ya; y <= yb; y++)
    for (let x = xa; x <= xb; x++) {
      const c = tileAt(s.level, x, y);
      if (c !== '.') drawTile(ctx, c, px(x), py(y), tile, now, tileAt(s.level, x, y - 1), x, y);
    }

  // Doors.
  s.level.doors.forEach((d, role) => drawDoor(ctx, px(d.x), py(d.y - 1), tile, role as Role, now));

  // Flags.
  s.level.flags.forEach((f, i) => drawFlag(ctx, px(f.x), py(f.y), tile, s.world.flags[s.team]! >= i, now));

  // Plates and levers.
  for (const p of s.level.plates) drawPlate(ctx, px(p.x), py(p.y), (p.w ?? 1) * tile, tile, !!s.world.plates[p.id]);
  for (const l of s.level.levers) drawLever(ctx, px(l.x), py(l.y), tile, !!s.world.levers[l.id], s.near.lever === l.id);

  // Gates and lifts, with a light showing whether they're switched on.
  s.level.devices.forEach((d, i) => {
    const r = deviceRect(s.level, s.world, i, s.t);
    const on = d.by.some((id) => switchOn(s.world, id));
    if (d.kind === 'gate') drawGate(ctx, px(r.x), py(r.y), r.w * tile, r.h * tile, tile, deviceProgress(s.level, s.world, i, s.t));
    else drawPlatform(ctx, px(r.x), py(r.y), r.w * tile, tile, '#8c93a8', '#5a6075', on);
  });
  for (const m of s.level.movers) {
    const r = moverRect(m, s.t);
    drawPlatform(ctx, px(r.x), py(r.y), r.w * tile, tile, '#b57a3e', '#7a4b22', null);
  }

  // Gems.
  s.level.gems.forEach((g, i) => {
    if (s.world.gems[i] !== -1 || s.taking.has(i)) return;
    drawGem(ctx, px(g.x + 0.5), py(g.y + 0.5 + Math.sin(now * 2.4 + i) * 0.08), tile, g.role);
  });

  // Thorn beetles.
  for (const c of s.level.crawlers) {
    const r = crawlerAt(c, s.t);
    drawBeetle(ctx, px(r.x), py(r.y), r.w * tile, CRAWLER_H * tile, r.face, now);
  }

  // Characters: others first, so yours is on top.
  for (const f of [...s.figures].sort((a, b) => Number(!a.other) - Number(!b.other))) drawFigure(ctx, px(f.x), py(f.y), tile, f, now);
}

function glowDisc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, inner: string, outer: string) {
  const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 2.4);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawTile(ctx: CanvasRenderingContext2D, c: string, x: number, y: number, t: number, now: number, above: string, cx: number, cy: number) {
  const open = above === '.' || above === 'x' || above === 's' || above === 'n' || above === 'j';
  switch (c) {
    case '#': {
      ctx.fillStyle = (cx + cy) % 2 ? STONE : '#372e4f';
      ctx.fillRect(x, y, t + 0.5, t + 0.5);
      ctx.fillStyle = STONE_DARK;
      ctx.fillRect(x + t * 0.1, y + t * 0.55, t * 0.35, t * 0.12);
      ctx.fillRect(x + t * 0.55, y + t * 0.25, t * 0.3, t * 0.1);
      if (open) {
        ctx.fillStyle = STONE_LIP;
        ctx.fillRect(x, y, t + 0.5, t * 0.16);
      }
      return;
    }
    case '=': {
      ctx.fillStyle = '#a8743f';
      ctx.fillRect(x, y, t + 0.5, t * 0.28);
      ctx.fillStyle = '#6e4521';
      ctx.fillRect(x, y + t * 0.22, t + 0.5, t * 0.06);
      ctx.fillRect(x + t * 0.48, y, t * 0.04, t * 0.28);
      return;
    }
    case 'L':
    case 'N': {
      const sol = c === 'L';
      ctx.fillStyle = sol ? 'rgba(255,214,90,0.9)' : 'rgba(76,64,190,0.92)';
      ctx.fillRect(x, y, t + 0.5, t * 0.3);
      ctx.fillStyle = sol ? 'rgba(255,240,180,0.9)' : 'rgba(170,160,255,0.85)';
      ctx.fillRect(x, y, t + 0.5, t * 0.07);
      // A soft glow under the bridge, so it reads as made of light or shadow.
      const g = ctx.createLinearGradient(0, y + t * 0.3, 0, y + t);
      g.addColorStop(0, sol ? 'rgba(255,200,80,0.35)' : 'rgba(60,40,160,0.4)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y + t * 0.3, t + 0.5, t * 0.7);
      ctx.fillStyle = sol ? '#fff6d0' : '#c9c2ff';
      const k = (now * 1.5 + cx * 0.37) % 1;
      ctx.beginPath();
      ctx.arc(x + k * t, y + t * 0.15, t * 0.04, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case 's':
    case 'n': {
      const sun = c === 's';
      const top = y + t * 0.42;
      const g = ctx.createLinearGradient(0, top, 0, y + t);
      g.addColorStop(0, sun ? '#ffe07a' : '#5b46c9');
      g.addColorStop(1, sun ? '#ff8f1f' : '#140c33');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x, y + t + 0.5);
      for (let i = 0; i <= 8; i++) ctx.lineTo(x + (i / 8) * (t + 0.5), top + Math.sin(now * 3 + cx * 1.7 + i * 0.8) * t * 0.04);
      ctx.lineTo(x + t + 0.5, y + t + 0.5);
      ctx.fill();
      ctx.fillStyle = sun ? 'rgba(255,255,220,0.8)' : 'rgba(190,170,255,0.7)';
      const k = (now * 0.7 + cx * 0.53) % 1;
      ctx.beginPath();
      ctx.arc(x + t * (0.2 + 0.6 * k), y + t * (0.6 + 0.2 * Math.sin(now + cx)), t * 0.04, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    case 'x': {
      ctx.fillStyle = '#2f4a23';
      ctx.fillRect(x, y + t * 0.82, t + 0.5, t * 0.18);
      ctx.fillStyle = '#3f6b2c';
      for (let i = 0; i < 3; i++) {
        const bx = x + (i + 0.5) * (t / 3);
        ctx.beginPath();
        ctx.moveTo(bx - t * 0.17, y + t);
        ctx.lineTo(bx, y + t * 0.42);
        ctx.lineTo(bx + t * 0.17, y + t);
        ctx.fill();
      }
      ctx.fillStyle = '#d64545';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x + (i + 0.5) * (t / 3), y + t * 0.47, t * 0.035, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    case 'j': {
      ctx.strokeStyle = '#c8cbd6';
      ctx.lineWidth = Math.max(1.5, t * 0.06);
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) ctx.lineTo(x + t * (i % 2 ? 0.7 : 0.3), y + t * (0.95 - i * 0.09));
      ctx.stroke();
      ctx.fillStyle = '#e2544b';
      roundRect(ctx, x + t * 0.12, y + t * 0.5, t * 0.76, t * 0.14, t * 0.06);
      ctx.fill();
      return;
    }
  }
}

function drawDoor(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, role: Role, now: number) {
  const sol = role === 0;
  const glow = ctx.createRadialGradient(x + t / 2, y + t, t * 0.2, x + t / 2, y + t, t * 1.3);
  glow.addColorStop(0, sol ? 'rgba(255,200,70,0.45)' : 'rgba(130,150,255,0.45)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - t, y - t * 0.3, t * 3, t * 2.6);
  ctx.fillStyle = sol ? '#7a4a12' : '#20255e';
  ctx.beginPath();
  ctx.moveTo(x + t * 0.08, y + t * 2);
  ctx.lineTo(x + t * 0.08, y + t * 0.5);
  ctx.arc(x + t / 2, y + t * 0.5, t * 0.42, Math.PI, 0);
  ctx.lineTo(x + t * 0.92, y + t * 2);
  ctx.fill();
  ctx.fillStyle = sol ? '#ffcf5a' : '#9aa9ff';
  ctx.beginPath();
  ctx.moveTo(x + t * 0.2, y + t * 2);
  ctx.lineTo(x + t * 0.2, y + t * 0.55);
  ctx.arc(x + t / 2, y + t * 0.55, t * 0.3, Math.PI, 0);
  ctx.lineTo(x + t * 0.8, y + t * 2);
  ctx.fill();
  // Its sign: a sun or a moon.
  const cx = x + t / 2;
  const cy = y + t * 0.75;
  ctx.fillStyle = sol ? '#b5650d' : '#2a2f78';
  if (sol) {
    ctx.beginPath();
    ctx.arc(cx, cy, t * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = Math.max(1, t * 0.04);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + now * 0.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * t * 0.17, cy + Math.sin(a) * t * 0.17);
      ctx.lineTo(cx + Math.cos(a) * t * 0.24, cy + Math.sin(a) * t * 0.24);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, t * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9aa9ff';
    ctx.beginPath();
    ctx.arc(cx + t * 0.08, cy - t * 0.05, t * 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFlag(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, reached: boolean, now: number) {
  ctx.fillStyle = '#d8d3e8';
  ctx.fillRect(x + t * 0.45, y - t * 0.9, t * 0.08, t * 1.9);
  const wave = Math.sin(now * 4) * t * 0.05;
  ctx.fillStyle = reached ? SUN : '#8a83a3';
  ctx.beginPath();
  ctx.moveTo(x + t * 0.53, y - t * 0.88);
  ctx.lineTo(x + t * 1.1, y - t * 0.7 + wave);
  ctx.lineTo(x + t * 0.53, y - t * 0.48);
  ctx.fill();
  if (reached) {
    ctx.fillStyle = MOON;
    ctx.beginPath();
    ctx.moveTo(x + t * 0.53, y - t * 0.48);
    ctx.lineTo(x + t * 0.95, y - t * 0.36 + wave);
    ctx.lineTo(x + t * 0.53, y - t * 0.22);
    ctx.fill();
  }
}

function drawPlate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, t: number, down: boolean) {
  ctx.fillStyle = '#4b4560';
  ctx.fillRect(x + t * 0.05, y + t * 0.86, w - t * 0.1, t * 0.14);
  ctx.fillStyle = down ? '#7ee081' : '#e0d27e';
  ctx.fillRect(x + t * 0.12, y + t * (down ? 0.82 : 0.72), w - t * 0.24, t * (down ? 0.06 : 0.14));
}

function drawLever(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, on: boolean, near: boolean) {
  const bx = x + t / 2;
  const by = y + t * 0.9;
  ctx.strokeStyle = '#d9d2ea';
  ctx.lineWidth = Math.max(2, t * 0.09);
  ctx.lineCap = 'round';
  const a = on ? Math.PI * 0.32 : -Math.PI * 0.32;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx + Math.sin(a) * t * 0.55, by - Math.cos(a) * t * 0.55);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = on ? '#7ee081' : '#ff7a6b';
  ctx.beginPath();
  ctx.arc(bx + Math.sin(a) * t * 0.55, by - Math.cos(a) * t * 0.55, t * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4b4560';
  roundRect(ctx, x + t * 0.2, y + t * 0.8, t * 0.6, t * 0.2, t * 0.06);
  ctx.fill();
  if (near) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(t * 0.32)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('↓', bx, y - t * 0.05);
  }
}

function drawGate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number, open: number) {
  // Its frame stays, so you can see where it is when it's open.
  ctx.fillStyle = 'rgba(20,16,40,0.35)';
  ctx.fillRect(x, y, w, Math.max(h, t * 0.12));
  if (h < 1) return;
  ctx.fillStyle = '#7d8499';
  ctx.fillRect(x + w * 0.08, y, w * 0.84, h);
  ctx.fillStyle = '#545a6e';
  for (let yy = y + t * 0.25; yy < y + h - 2; yy += t * 0.5) ctx.fillRect(x + w * 0.08, yy, w * 0.84, t * 0.1);
  ctx.fillStyle = open > 0 ? '#7ee081' : '#ff7a6b';
  ctx.fillRect(x + w * 0.08, y + h - t * 0.12, w * 0.84, t * 0.12);
}

function drawPlatform(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, t: number, top: string, side: string, on: boolean | null) {
  ctx.fillStyle = side;
  roundRect(ctx, x, y, w, t * 0.5, t * 0.1);
  ctx.fill();
  ctx.fillStyle = top;
  roundRect(ctx, x, y, w, t * 0.3, t * 0.1);
  ctx.fill();
  if (on !== null) {
    ctx.fillStyle = on ? '#7ee081' : '#ff7a6b';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + t * 0.38, t * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGem(ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number, role: Role) {
  const r = t * 0.26;
  const glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 2);
  glow.addColorStop(0, role === 0 ? 'rgba(255,210,80,0.55)' : 'rgba(140,160,255,0.55)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4);
  ctx.fillStyle = role === 0 ? '#ffd24a' : '#7d95ff';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(1, t * 0.04);
  ctx.beginPath();
  if (role === 0) {
    // A sun gem: a diamond.
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.75, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.75, cy);
    ctx.closePath();
  } else {
    // A moon gem: a crescent.
    ctx.arc(cx, cy, r, Math.PI * 0.25, Math.PI * 1.75);
    ctx.arc(cx + r * 0.45, cy - r * 0.1, r * 0.75, Math.PI * 1.6, Math.PI * 0.4, true);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
}

function drawBeetle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, face: 1 | -1, now: number) {
  const step = Math.sin(now * 14) * h * 0.08;
  ctx.fillStyle = '#1d1424';
  for (let i = 0; i < 3; i++) ctx.fillRect(x + w * (0.2 + i * 0.25), y + h * 0.75 + (i % 2 ? step : -step), w * 0.06, h * 0.25);
  ctx.fillStyle = '#7a2e2e';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h * 0.55, w / 2, h * 0.42, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#c94f3c';
  for (let i = 0; i < 4; i++) {
    const sx = x + w * (0.18 + i * 0.21);
    ctx.beginPath();
    ctx.moveTo(sx - w * 0.06, y + h * 0.3);
    ctx.lineTo(sx, y);
    ctx.lineTo(sx + w * 0.06, y + h * 0.3);
    ctx.fill();
  }
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(x + w / 2 + face * w * 0.32, y + h * 0.4, h * 0.09, 0, Math.PI * 2);
  ctx.fill();
}

function drawFigure(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, f: Figure, now: number) {
  const w = BODY_W * t;
  const h = BODY_H * t;
  if (f.dead !== null) {
    // A puff of light or shadow where they fell.
    const k = Math.min(1, f.dead / 0.6);
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = f.color;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + w / 2 + Math.cos(a) * k * t * 0.8, y + h / 2 + Math.sin(a) * k * t * 0.8, t * 0.12 * (1 - k * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }
  ctx.globalAlpha = f.other ? 0.92 : 1;
  const running = f.ground && Math.abs(f.vx) > 0.5;
  const bob = running ? Math.abs(Math.sin(now * 16)) * t * 0.05 : 0;
  const by = y - bob;

  // Sol's sun rays or Nox's moon horn, behind the head.
  if (f.role === 0) {
    ctx.fillStyle = shade(f.color, 0.2);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      const cx = x + w / 2;
      const cy = by + w * 0.55;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a - 0.18) * w * 0.48, cy + Math.sin(a - 0.18) * w * 0.48);
      ctx.lineTo(cx + Math.cos(a) * w * 0.82, cy + Math.sin(a) * w * 0.82);
      ctx.lineTo(cx + Math.cos(a + 0.18) * w * 0.48, cy + Math.sin(a + 0.18) * w * 0.48);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#e8ecff';
    const cx = x + w / 2 - f.face * w * 0.1;
    const cy = by + w * 0.05;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(cx + f.face * w * 0.14, cy + w * 0.08, w * 0.27, 0, Math.PI * 2);
    ctx.fill();
  }

  // The body.
  ctx.fillStyle = f.color;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(1.5, t * 0.05);
  roundRect(ctx, x, by + h * 0.08, w, h * 0.92 - t * 0.12, w * 0.42);
  ctx.fill();
  ctx.stroke();
  // A lighter belly.
  ctx.fillStyle = shade(f.color, 0.35);
  ctx.beginPath();
  ctx.ellipse(x + w / 2 + f.face * w * 0.06, by + h * 0.64, w * 0.26, h * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Feet.
  ctx.fillStyle = OUTLINE;
  const step = running ? Math.sin(now * 16) * t * 0.08 : 0;
  roundRect(ctx, x + w * 0.1 + step, y + h - t * 0.14, w * 0.32, t * 0.14, t * 0.06);
  ctx.fill();
  roundRect(ctx, x + w * 0.58 - step, y + h - t * 0.14, w * 0.32, t * 0.14, t * 0.06);
  ctx.fill();
  // Eyes, looking the way it faces.
  const ex = x + w / 2 + f.face * w * 0.14;
  const ey = by + h * 0.3;
  for (const dx of [-0.16, 0.16]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex + dx * w, ey, w * 0.12, w * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.arc(ex + dx * w + f.face * w * 0.04, ey + w * 0.02, w * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (f.name) {
    ctx.font = `600 ${Math.max(11, Math.round(t * 0.3))}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const tw = ctx.measureText(f.name).width;
    ctx.fillStyle = 'rgba(15,10,35,0.65)';
    roundRect(ctx, x + w / 2 - tw / 2 - 5, by - t * 0.72, tw + 10, Math.max(15, t * 0.4), 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(f.name, x + w / 2, by - t * 0.72 + Math.max(11, t * 0.3));
  }
}

/** A color mixed toward white by `k`. */
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * k);
  return `rgb(${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
