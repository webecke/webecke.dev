/**
 * Draws Gatecrash on a canvas, every frame: a road seen from just behind the band,
 * running off toward the hills. No React. The rules are shared/gatecrash/game.ts; this
 * only looks at a game and paints it, plus the numbers that pop up when something
 * happens (`Pop`, made from the game's events by PlayField.tsx).
 *
 * Everything sits on the road in road units and goes through `project`: a simple
 * perspective, so things grow as they come closer. Far things are drawn first.
 */
import {
  BLADE_HALF,
  CRATE_HALF,
  ROAD,
  bandLayout,
  banditRadius,
  bladeX,
  chargeBonus,
  gateLabel,
  gateMood,
  progress,
  type Game,
  type Thing,
} from '../../../shared/gatecrash/game';

/** How far behind the band the camera sits, and how high. */
export const CAM_BACK = 8;
const CAM_Y = 5.2;
const FAR = 110;

/** Colors, here so the icon and the tutorial pictures can match them. */
export const COLORS = {
  band: '#2f7de1',
  bandDark: '#1b4f99',
  bandLight: '#8cc3ff',
  bandit: '#d8433a',
  banditDark: '#8f2420',
  good: '#2a9df4',
  bad: '#e5484d',
  same: '#8a8f99',
  road: '#e2d3ae',
  roadDark: '#d3c197',
  curb: '#a8916a',
  grass: '#7cc35a',
  grassFar: '#a5d77f',
  gold: '#f5b912',
  stone: '#8b8fa3',
};

export interface Pop {
  text: string;
  color: string;
  x: number;
  z: number;
  /** When it appeared (performance.now()). */
  at: number;
  big?: boolean;
}

export interface View {
  w: number;
  h: number;
  camX: number;
  camZ: number;
  f: number;
  hy: number;
}

export function makeView(g: Game, w: number, h: number): View {
  return { w, h, camX: g.x * 0.45, camZ: g.z - CAM_BACK, f: w * 1.15, hy: h * 0.2 };
}

/** Where a point on (or above) the road lands on the screen, and how big things are there. */
export function project(v: View, x: number, y: number, z: number): { X: number; Y: number; s: number } | null {
  const dz = z - v.camZ;
  if (dz < 0.6) return null;
  const s = v.f / dz;
  return { X: v.w / 2 + (x - v.camX) * s, Y: v.hy + (CAM_Y - y) * s, s };
}

/** Pixels across the road at the band, for turning a drag into steering. */
export const roadPixels = (w: number) => (2 * ROAD * w * 1.15) / CAM_BACK;

export function drawGame(ctx: CanvasRenderingContext2D, g: Game, w: number, h: number, now: number, pops: Pop[], shake: number) {
  const v = makeView(g, w, h);
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  scenery(ctx, v);
  roadway(ctx, v);
  props(ctx, v);

  // Far to near.
  const items: { z: number; draw: () => void }[] = [];
  items.push({ z: g.boss.z + 0.5, draw: () => gatekeeper(ctx, v, g, now) });
  for (const th of g.things) {
    if (th.z < v.camZ + 1 || th.z > v.camZ + FAR) continue;
    items.push({ z: th.z, draw: () => thing(ctx, v, g, th, now) });
  }
  items.push({ z: g.z, draw: () => band(ctx, v, g, now) });
  items.sort((a, b) => b.z - a.z);
  for (const it of items) it.draw();
  arrows(ctx, v, g);
  popups(ctx, v, pops, now);
  ctx.restore();
  hud(ctx, g, w);
}

function scenery(ctx: CanvasRenderingContext2D, v: View) {
  const sky = ctx.createLinearGradient(0, 0, 0, v.hy);
  sky.addColorStop(0, '#7cc7f2');
  sky.addColorStop(1, '#ffe7b8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, v.w, v.hy + 1);
  // Hills, drifting a little as the band moves across.
  const drift = -v.camX * 6;
  ctx.fillStyle = '#9fc9a3';
  ctx.beginPath();
  ctx.moveTo(0, v.hy);
  for (let i = 0; i <= 12; i++) {
    const x = (i / 12) * v.w;
    const y = v.hy - v.h * (0.035 + 0.03 * Math.abs(Math.sin(i * 1.7 + drift * 0.01)));
    ctx.lineTo(x + drift * 0.3, y);
  }
  ctx.lineTo(v.w, v.hy);
  ctx.closePath();
  ctx.fill();
  // A sun.
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(v.w * 0.78 + drift * 0.2, v.hy * 0.45, v.w * 0.05, 0, Math.PI * 2);
  ctx.fill();
  const grass = ctx.createLinearGradient(0, v.hy, 0, v.h);
  grass.addColorStop(0, COLORS.grassFar);
  grass.addColorStop(1, COLORS.grass);
  ctx.fillStyle = grass;
  ctx.fillRect(0, v.hy, v.w, v.h - v.hy);
}

function quad(ctx: CanvasRenderingContext2D, v: View, x0: number, x1: number, z0: number, z1: number, color: string) {
  const a = project(v, x0, 0, z0);
  const b = project(v, x1, 0, z0);
  const c = project(v, x1, 0, z1);
  const d = project(v, x0, 0, z1);
  if (!a || !b || !c || !d) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(a.X, a.Y);
  ctx.lineTo(b.X, b.Y);
  ctx.lineTo(c.X, c.Y);
  ctx.lineTo(d.X, d.Y);
  ctx.closePath();
  ctx.fill();
}

function roadway(ctx: CanvasRenderingContext2D, v: View) {
  const near = v.camZ + 0.7;
  const far = v.camZ + FAR;
  quad(ctx, v, -ROAD - 0.35, ROAD + 0.35, near, far, COLORS.curb);
  quad(ctx, v, -ROAD, ROAD, near, far, COLORS.road);
  // Bands across the road, so it slides past as you march.
  for (let z = Math.floor(near / 4) * 4; z < far; z += 4) quad(ctx, v, -ROAD, ROAD, Math.max(near, z), z + 2, COLORS.roadDark);
}

function props(ctx: CanvasRenderingContext2D, v: View) {
  // Little trees on both sides, every 9 units, picked by their place so they never jump.
  const start = Math.ceil((v.camZ + 2) / 9) * 9;
  const list: { x: number; z: number; kind: number }[] = [];
  for (let z = start; z < v.camZ + FAR; z += 9) {
    const k = Math.abs(Math.floor(z / 9));
    list.push({ x: -ROAD - 1.4 - (k % 3) * 0.7, z, kind: k % 2 });
    list.push({ x: ROAD + 1.4 + ((k + 1) % 3) * 0.7, z: z + 4, kind: (k + 1) % 2 });
  }
  list.sort((a, b) => b.z - a.z);
  for (const t of list) {
    const p = project(v, t.x, 0, t.z);
    if (!p || p.X < -80 || p.X > v.w + 80) continue;
    const fade = fog(v, t.z);
    ctx.globalAlpha = fade;
    ctx.fillStyle = '#7a5a3a';
    ctx.fillRect(p.X - 0.12 * p.s, p.Y - 1.1 * p.s, 0.24 * p.s, 1.1 * p.s);
    ctx.fillStyle = t.kind ? '#3f9a4a' : '#5fb35a';
    ctx.beginPath();
    if (t.kind) {
      ctx.moveTo(p.X, p.Y - 3 * p.s);
      ctx.lineTo(p.X + 0.9 * p.s, p.Y - 0.9 * p.s);
      ctx.lineTo(p.X - 0.9 * p.s, p.Y - 0.9 * p.s);
    } else {
      ctx.arc(p.X, p.Y - 1.6 * p.s, 0.85 * p.s, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Things far off fade in out of the haze. */
function fog(v: View, z: number): number {
  const dz = z - v.camZ;
  return Math.max(0, Math.min(1, (FAR - dz) / 30));
}

function thing(ctx: CanvasRenderingContext2D, v: View, g: Game, th: Thing, now: number) {
  ctx.globalAlpha = fog(v, th.z);
  switch (th.kind) {
    case 'gates':
      gates(ctx, v, g, th, now);
      break;
    case 'bandits':
      if (th.count > 0) crowd(ctx, v, th.x, th.z, th.count, now, true);
      break;
    case 'spikes':
      spikes(ctx, v, th);
      break;
    case 'blade':
      blade(ctx, v, g, th, now);
      break;
    case 'crate':
      if (!th.open) crate(ctx, v, th);
      break;
  }
  ctx.globalAlpha = 1;
}

function gates(ctx: CanvasRenderingContext2D, v: View, g: Game, th: Extract<Thing, { kind: 'gates' }>, now: number) {
  if (th.passed !== null) return;
  const n = th.gates.length;
  const width = (2 * ROAD) / n;
  th.gates.forEach((gate, i) => {
    const x0 = -ROAD + i * width + 0.12;
    const x1 = x0 + width - 0.24;
    const bonus = chargeBonus(gate);
    const mood = gateMood(gate.spec, g.band, bonus);
    const color = mood === 'good' ? COLORS.good : mood === 'bad' ? COLORS.bad : COLORS.same;
    const tl = project(v, x0, 2.7, th.z);
    const br = project(v, x1, 0, th.z);
    if (!tl || !br) return;
    const wPx = br.X - tl.X;
    const hPx = br.Y - tl.Y;
    // The glowing panel.
    ctx.fillStyle = color;
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha * 0.42;
    ctx.fillRect(tl.X, tl.Y, wPx, hPx);
    ctx.globalAlpha = alpha;
    // Its frame.
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, 0.12 * br.s);
    ctx.strokeRect(tl.X, tl.Y, wPx, hPx);
    // The sign: what it does.
    const label = gateLabel(gate.spec, bonus);
    const size = Math.max(9, Math.min(wPx * 0.42, 0.95 * br.s));
    ctx.font = `800 ${size}px "Space Grotesk", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, size * 0.14);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    const cx = tl.X + wPx / 2;
    const cy = tl.Y + hPx * 0.42;
    ctx.strokeText(label, cx, cy);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, cx, cy);
    // A charging gate: a target under its sign, flashing as arrows land.
    if (gate.spec.op === 'add' && gate.spec.charge) {
      const r = size * 0.3;
      const ty = tl.Y + hPx * 0.75;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, r * 0.25);
      ctx.beginPath();
      ctx.arc(cx, ty, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = gate.hits % 2 ? '#fff3a0' : '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, ty, r * 0.4, 0, Math.PI * 2);
      ctx.fill();
      if (now % 600 < 300 && bonus === 0) {
        ctx.font = `700 ${Math.max(8, size * 0.32)}px system-ui, sans-serif`;
        ctx.fillText('shoot me', cx, ty + r * 2.2);
      }
    }
  });
  // Posts between and at the ends.
  for (let i = 0; i <= n; i++) {
    const x = -ROAD + i * width;
    const top = project(v, x, 2.9, th.z);
    const bot = project(v, x, 0, th.z);
    if (!top || !bot) continue;
    ctx.fillStyle = '#6c6f80';
    const pw = Math.max(2, 0.22 * bot.s);
    ctx.fillRect(top.X - pw / 2, top.Y, pw, bot.Y - top.Y);
  }
}

function figure(ctx: CanvasRenderingContext2D, X: number, Y: number, s: number, bandit: boolean, bob: number) {
  const r = 0.21 * s;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(X, Y, r * 1.05, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = Y - r * 1.25 - bob * s;
  // Body.
  ctx.fillStyle = bandit ? COLORS.bandit : COLORS.band;
  ctx.beginPath();
  ctx.ellipse(X, by, r, r * 1.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = bandit ? COLORS.banditDark : COLORS.bandDark;
  ctx.beginPath();
  ctx.ellipse(X, by + r * 0.55, r * 0.85, r * 0.45, 0, 0, Math.PI);
  ctx.fill();
  if (r < 2.2) return;
  if (bandit) {
    // Facing us: two eyes and little horns.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(X - r * 0.35, by - r * 0.2, r * 0.22, 0, Math.PI * 2);
    ctx.arc(X + r * 0.35, by - r * 0.2, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(X - r * 0.32, by - r * 0.14, r * 0.1, 0, Math.PI * 2);
    ctx.arc(X + r * 0.32, by - r * 0.14, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3e0c0';
    ctx.beginPath();
    ctx.moveTo(X - r * 0.7, by - r * 0.85);
    ctx.lineTo(X - r * 0.45, by - r * 1.45);
    ctx.lineTo(X - r * 0.25, by - r * 0.95);
    ctx.moveTo(X + r * 0.7, by - r * 0.85);
    ctx.lineTo(X + r * 0.45, by - r * 1.45);
    ctx.lineTo(X + r * 0.25, by - r * 0.95);
    ctx.fill();
  } else {
    // From behind: a light hood and a feather.
    ctx.fillStyle = COLORS.bandLight;
    ctx.beginPath();
    ctx.ellipse(X, by - r * 0.45, r * 0.62, r * 0.5, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.ellipse(X + r * 0.5, by - r * 1.05, r * 0.14, r * 0.42, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A crowd: the band (from behind) or bandits (facing us), with its count above. */
function crowd(ctx: CanvasRenderingContext2D, v: View, x: number, z: number, count: number, now: number, bandit: boolean) {
  const layout = bandLayout(count);
  const pts: { X: number; Y: number; s: number; bob: number }[] = [];
  layout.forEach((p, i) => {
    const pz = z + (bandit ? -p.dz : p.dz);
    const q = project(v, x + p.dx, 0, pz);
    if (!q) return;
    const bob = Math.abs(Math.sin(now / 90 + i * 1.3)) * 0.09;
    pts.push({ X: q.X, Y: q.Y, s: q.s, bob });
  });
  pts.sort((a, b) => a.Y - b.Y);
  for (const p of pts) figure(ctx, p.X, p.Y, p.s, bandit, p.bob);
  const top = project(v, x, 1.25 + (bandit ? banditRadius(count) * 0.2 : 0), z);
  if (top) badge(ctx, top.X, top.Y, String(count), bandit ? COLORS.bandit : COLORS.band, top.s);
}

function badge(ctx: CanvasRenderingContext2D, X: number, Y: number, text: string, color: string, s: number) {
  const size = Math.max(11, Math.min(26, 0.5 * s));
  ctx.font = `800 ${size}px "Space Grotesk", system-ui, sans-serif`;
  const w = ctx.measureText(text).width + size * 0.9;
  const h = size * 1.35;
  ctx.fillStyle = color;
  roundRect(ctx, X - w / 2, Y - h, w, h, h / 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, X, Y - h / 2 + 1);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function band(ctx: CanvasRenderingContext2D, v: View, g: Game, now: number) {
  if (g.band <= 0) return;
  const marching = g.phase === 'run';
  crowd(ctx, v, g.x, g.z, g.band, marching ? now : 0, false);
}

function spikes(ctx: CanvasRenderingContext2D, v: View, th: Extract<Thing, { kind: 'spikes' }>) {
  quad(ctx, v, th.x0, th.x1, th.z - 0.5, th.z + 0.7, '#5d5f6e');
  const count = Math.max(3, Math.round((th.x1 - th.x0) / 0.35));
  for (let row = 0; row < 2; row++) {
    const z = th.z - 0.3 + row * 0.6;
    for (let i = 0; i < count; i++) {
      const x = th.x0 + ((i + 0.5 + row * 0.5) * (th.x1 - th.x0)) / (count + 0.5);
      const base = project(v, x, 0, z);
      const tip = project(v, x, 0.55, z);
      if (!base || !tip) continue;
      const half = 0.13 * base.s;
      ctx.fillStyle = '#d6d9e3';
      ctx.beginPath();
      ctx.moveTo(base.X - half, base.Y);
      ctx.lineTo(tip.X, tip.Y);
      ctx.lineTo(base.X + half, base.Y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#9ea3b5';
      ctx.beginPath();
      ctx.moveTo(base.X, base.Y);
      ctx.lineTo(tip.X, tip.Y);
      ctx.lineTo(base.X + half, base.Y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function blade(ctx: CanvasRenderingContext2D, v: View, g: Game, th: Extract<Thing, { kind: 'blade' }>, now: number) {
  // Its rail across the road.
  const l = project(v, -ROAD, 0.9, th.z);
  const r = project(v, ROAD, 0.9, th.z);
  if (!l || !r) return;
  ctx.strokeStyle = '#5d5f6e';
  ctx.lineWidth = Math.max(2, 0.1 * l.s);
  ctx.beginPath();
  ctx.moveTo(l.X, l.Y);
  ctx.lineTo(r.X, r.Y);
  ctx.stroke();
  const bx = bladeX(th, g.t);
  const c = project(v, bx, 0.9, th.z);
  if (!c) return;
  const rad = (BLADE_HALF + 0.1) * c.s;
  const spin = now / 60;
  ctx.fillStyle = '#c9ccd6';
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = spin + (i * Math.PI) / 12;
    const rr = i % 2 ? rad : rad * 0.8;
    ctx.lineTo(c.X + Math.cos(a) * rr, c.Y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7d8193';
  ctx.beginPath();
  ctx.arc(c.X, c.Y, rad * 0.32, 0, Math.PI * 2);
  ctx.fill();
}

function crate(ctx: CanvasRenderingContext2D, v: View, th: Extract<Thing, { kind: 'crate' }>) {
  const tl = project(v, th.x - CRATE_HALF, CRATE_HALF * 2, th.z);
  const br = project(v, th.x + CRATE_HALF, 0, th.z);
  if (!tl || !br) return;
  const w = br.X - tl.X;
  const h = br.Y - tl.Y;
  ctx.fillStyle = '#b77b3c';
  ctx.fillRect(tl.X, tl.Y, w, h);
  ctx.strokeStyle = '#7b4c1f';
  ctx.lineWidth = Math.max(1.5, w * 0.07);
  ctx.strokeRect(tl.X, tl.Y, w, h);
  ctx.beginPath();
  ctx.moveTo(tl.X, tl.Y);
  ctx.lineTo(br.X, br.Y);
  ctx.moveTo(br.X, tl.Y);
  ctx.lineTo(tl.X, br.Y);
  ctx.stroke();
  // What's inside, and how much shooting is left.
  const recruits = 'recruits' in th.prize;
  const text = recruits ? `+${(th.prize as { recruits: number }).recruits}` : `${(th.prize as { coins: number }).coins}`;
  badge(ctx, tl.X + w / 2, tl.Y - w * 0.15, recruits ? `${text} archers` : `${text} coins`, recruits ? COLORS.band : '#b8860b', br.s);
  const share = Math.max(0, th.hp / th.maxHp);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(tl.X, br.Y + 3, w, Math.max(3, w * 0.09));
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(tl.X, br.Y + 3, w * share, Math.max(3, w * 0.09));
}

function gatekeeper(ctx: CanvasRenderingContext2D, v: View, g: Game, now: number) {
  const z = g.boss.z + 0.5;
  if (z - v.camZ > FAR) return;
  ctx.globalAlpha = fog(v, z);
  // The castle wall across the road, with an arch.
  const wl = project(v, -ROAD - 3, 5, z + 0.4);
  const wr = project(v, ROAD + 3, 0, z + 0.4);
  if (wl && wr) {
    ctx.fillStyle = '#9a8f86';
    ctx.fillRect(wl.X, wl.Y, wr.X - wl.X, wr.Y - wl.Y);
    ctx.fillStyle = '#857a71';
    const merlon = (wr.X - wl.X) / 13;
    for (let i = 0; i < 13; i += 2) ctx.fillRect(wl.X + i * merlon, wl.Y - merlon * 0.7, merlon, merlon * 0.7);
    const al = project(v, -ROAD + 0.2, 3.8, z + 0.4);
    const ar = project(v, ROAD - 0.2, 0, z + 0.4);
    if (al && ar) {
      ctx.fillStyle = '#3b332e';
      const aw = ar.X - al.X;
      ctx.beginPath();
      ctx.moveTo(al.X, ar.Y);
      ctx.lineTo(al.X, al.Y + aw / 2);
      ctx.arc(al.X + aw / 2, al.Y + aw / 2, aw / 2, Math.PI, 0);
      ctx.lineTo(ar.X, ar.Y);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (g.boss.hp <= 0) {
    ctx.globalAlpha = 1;
    return;
  }
  // The Gatekeeper: a big stone fellow with glowing eyes, standing in the arch.
  const feet = project(v, 0, 0, z);
  if (!feet) return;
  const s = feet.s;
  const sway = g.phase === 'boss' ? Math.sin(now / 70) * 0.08 * s : 0;
  const bx = feet.X + sway;
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(bx, feet.Y, 1.6 * s, 0.35 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.stone;
  roundRect(ctx, bx - 1.0 * s, feet.Y - 1.0 * s, 0.7 * s, 1.0 * s, 0.2 * s);
  ctx.fill();
  roundRect(ctx, bx + 0.3 * s, feet.Y - 1.0 * s, 0.7 * s, 1.0 * s, 0.2 * s);
  ctx.fill();
  ctx.fillStyle = '#9ea2b6';
  roundRect(ctx, bx - 1.3 * s, feet.Y - 3.1 * s, 2.6 * s, 2.3 * s, 0.6 * s);
  ctx.fill();
  ctx.fillStyle = COLORS.stone;
  roundRect(ctx, bx - 2.0 * s, feet.Y - 2.9 * s, 0.75 * s, 1.8 * s, 0.35 * s);
  ctx.fill();
  roundRect(ctx, bx + 1.25 * s, feet.Y - 2.9 * s, 0.75 * s, 1.8 * s, 0.35 * s);
  ctx.fill();
  ctx.fillStyle = '#b2b6c9';
  roundRect(ctx, bx - 0.75 * s, feet.Y - 3.9 * s, 1.5 * s, 1.05 * s, 0.4 * s);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(bx - 0.3 * s, feet.Y - 3.45 * s, 0.13 * s, 0, Math.PI * 2);
  ctx.arc(bx + 0.3 * s, feet.Y - 3.45 * s, 0.13 * s, 0, Math.PI * 2);
  ctx.fill();
  // Its strength.
  const top = project(v, 0, 4.4, z);
  if (top) badge(ctx, top.X, top.Y, String(g.boss.hp), '#5b5f73', top.s * 1.3);
  ctx.globalAlpha = 1;
}

function arrows(ctx: CanvasRenderingContext2D, v: View, g: Game) {
  ctx.strokeStyle = '#5a3d1e';
  ctx.lineCap = 'round';
  for (const a of g.arrows) {
    const head = project(v, a.x, 0.7, a.z);
    const tail = project(v, a.x, 0.7, a.z - 0.7);
    if (!head || !tail) continue;
    ctx.lineWidth = Math.max(1, 0.05 * head.s);
    ctx.beginPath();
    ctx.moveTo(tail.X, tail.Y);
    ctx.lineTo(head.X, head.Y);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

/** How long a number stays up, in ms. */
export const POP_MS = 1100;

function popups(ctx: CanvasRenderingContext2D, v: View, pops: Pop[], now: number) {
  for (const p of pops) {
    const age = (now - p.at) / POP_MS;
    if (age < 0 || age > 1) continue;
    const q = project(v, p.x, 2.2 + age * 1.5, Math.max(p.z, v.camZ + CAM_BACK - 1));
    if (!q) continue;
    const size = Math.max(14, Math.min(p.big ? 44 : 30, (p.big ? 0.95 : 0.7) * q.s));
    ctx.globalAlpha = 1 - age * age;
    ctx.font = `800 ${size}px "Space Grotesk", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, size * 0.16);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.strokeText(p.text, q.X, q.Y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, q.X, q.Y);
  }
  ctx.globalAlpha = 1;
}

/** The road ahead, as a bar across the top, ending at the Gatekeeper. */
function hud(ctx: CanvasRenderingContext2D, g: Game, w: number) {
  const pad = 14;
  const y = 12;
  const bw = w - pad * 2 - 18;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  roundRect(ctx, pad, y, bw, 8, 4);
  ctx.fill();
  ctx.fillStyle = COLORS.band;
  roundRect(ctx, pad, y, Math.max(8, bw * progress(g)), 8, 4);
  ctx.fill();
  ctx.fillStyle = '#5b5f73';
  ctx.beginPath();
  ctx.arc(pad + bw + 10, y + 4, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(pad + bw + 7, y + 3, 1.6, 0, Math.PI * 2);
  ctx.arc(pad + bw + 13, y + 3, 1.6, 0, Math.PI * 2);
  ctx.fill();
}
