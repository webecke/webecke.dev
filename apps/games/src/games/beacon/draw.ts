/**
 * Beacon's pictures, drawn on a canvas every frame: the stormy sea, the rock and the
 * lighthouse with its turning beam, the shades coming out of the dark, shots of light
 * (bolts, embers, frost, chain lightning, the lance), the augments that fight beside it
 * (sentries, the thorn reef, the halo, kites, the seawall, mines, mortar shells and the
 * storm spire), abilities (Flare, Storm, Tide, Ward, Surge, Kindle), and the little
 * effects (sparks, blasts, numbers). The sea is dark in
 * light and dark mode alike, like a night at sea.
 *
 * The view shows a little less than the whole world (`VIEW`), and shades are drawn a
 * little bigger than they are (`SIZE`), so they read well on a laptop as well as a phone.
 */
import { GEAR, HALO_ORB, MORTAR_FLIGHT, THORN_R, WALL_R } from '../../../shared/beacon/gear';
import { KIND_INFO, SPIT_RANGE, TOWER_R, WARD_REACH, fmt, haloSpots, kiteSpots, mineSpots, sentrySpots, type BeaconEvent, type Kind, type Run, type Shade } from '../../../shared/beacon/rules';

/** Half the width the board shows, in world units. */
const VIEW = 430;
/** Shades are drawn this much bigger than they are. */
const SIZE = 1.25;

export const SHADE_COLORS: Record<Kind, { body: string; glow: string }> = {
  wisp: { body: '#9b7bff', glow: '#6d4dff' },
  dart: { body: '#ff6fb5', glow: '#ff2f8f' },
  brute: { body: '#e0533d', glow: '#a3261a' },
  spitter: { body: '#5fd38a', glow: '#22a35a' },
  swarm: { body: '#ffb0d8', glow: '#ff7ab8' },
  husk: { body: '#a08a6a', glow: '#5c4a30' },
  warden: { body: '#7fe3e0', glow: '#2bb5b0' },
  splitter: { body: '#ffa34d', glow: '#e0651a' },
  shard: { body: '#ffd0a0', glow: '#ff9a4d' },
  boss: { body: '#7a3cff', glow: '#3a0fa8' },
  maw: { body: '#2a1450', glow: '#b03cff' },
};

const SHOT_COLORS = { bolt: '#ffd166', ember: '#ff7a2f', frost: '#9fe8ff', sentry: '#c9a7ff', kite: '#8ff0c8' } as const;

const GOLD = '#ffd166';

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  /** Flies in to the beacon (a spark picked up). */
  home: boolean;
}

interface Float {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  size: number;
}

export interface Fx {
  motes: Mote[];
  floats: Float[];
  rings: { x: number; y: number; r: number; max: number; life: number; span: number; color: string }[];
  /** Chain lightning, a beam of the lance, and Storm's strikes, fading. */
  arcs: { pts: number[]; life: number }[];
  beams: { angle: number; len: number; life: number }[];
  strikes: { x: number; y: number; life: number }[];
  /** Tide's wash, 1 to 0. */
  wash: number;
  /** The beam's angle, turning slowly. */
  beam: number;
  /** The lantern's flash after a shot, 1 to 0. */
  flash: number;
  /** The last shot's direction. */
  aim: number;
  shake: number;
  /** The red edge after the beacon's hit, 1 to 0. */
  hurt: number;
  banner: { text: string; sub: string; life: number } | null;
  /** Rain streaks, in screen fractions. */
  rain: { x: number; y: number; len: number }[];
  /** Time, for gentle motion. */
  t: number;
}

export function freshFx(): Fx {
  const rain = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), len: 0.01 + Math.random() * 0.02 }));
  return { motes: [], floats: [], rings: [], arcs: [], beams: [], strikes: [], wash: 0, beam: 0, flash: 0, aim: -Math.PI / 2, shake: 0, hurt: 0, banner: null, rain, t: 0 };
}

function burst(fx: Fx, x: number, y: number, n: number, speed: number, color: string, size = 3) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    const max = 0.35 + Math.random() * 0.35;
    fx.motes.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, size: size * (0.6 + Math.random() * 0.8), color, home: false });
  }
}

/** Turns what just happened into effects. */
export function react(fx: Fx, events: BeaconEvent[], waves: number | null = null) {
  for (const e of events) {
    if (e.type === 'shot') {
      fx.flash = 1;
      fx.aim = e.angle;
    } else if (e.type === 'hit') {
      if (e.crit) fx.floats.push({ x: e.x, y: e.y - 14, text: fmt(e.dmg), color: '#ffffff', life: 0.8, size: 22 });
    } else if (e.type === 'kill') {
      const c = SHADE_COLORS[e.kind];
      const big = e.kind === 'boss' || e.kind === 'maw';
      burst(fx, e.x, e.y, big ? 40 : e.kind === 'brute' || e.kind === 'husk' ? 16 : 9, big ? 260 : 140, c.body, big ? 6 : 3);
      const n = Math.min(6, Math.max(1, Math.round(e.sparks / 2)));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        fx.motes.push({ x: e.x, y: e.y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, life: 1.2, max: 1.2, size: 3.2, color: GOLD, home: true });
      }
      if (e.lucky) fx.floats.push({ x: e.x, y: e.y - 18, text: '×2', color: GOLD, life: 0.9, size: 20 });
      if (big) fx.shake = Math.max(fx.shake, 1);
    } else if (e.type === 'hurt') {
      fx.hurt = Math.min(1, fx.hurt + 0.35 + e.dmg / 60);
      fx.shake = Math.max(fx.shake, 0.35);
    } else if (e.type === 'blocked') {
      fx.flash = Math.max(fx.flash, 0.5);
    } else if (e.type === 'wave') {
      fx.banner = { text: waves ? `Wave ${e.stage} of ${waves}` : `Wave ${e.wave}`, sub: e.boss === 'maw' ? 'The Maw rises' : e.boss ? 'A Leviathan rises' : waves && e.stage === waves ? 'The last wave' : '', life: 2.2 };
    } else if (e.type === 'tribute') {
      fx.floats.push({ x: 0, y: -TOWER_R - 40, text: `+${fmt(e.sparks)} ✦`, color: GOLD, life: 1.4, size: 24 });
    } else if (e.type === 'arc') {
      fx.arcs.push({ pts: e.pts, life: 0.18 });
    } else if (e.type === 'beam') {
      fx.beams.push({ angle: e.angle, len: e.len, life: 0.22 });
    } else if (e.type === 'storm') {
      for (let i = 0; i < e.pts.length; i += 2) fx.strikes.push({ x: e.pts[i]!, y: e.pts[i + 1]!, life: 0.45 });
      fx.shake = Math.max(fx.shake, 0.6);
    } else if (e.type === 'ability') {
      if (e.id === 'tide') fx.wash = 1;
      if (e.id !== 'flare') fx.floats.push({ x: 0, y: -TOWER_R - 30, text: GEAR[e.id].name, color: '#fff4d6', life: 1, size: 20 });
    } else if (e.type === 'heal') {
      if (e.amount >= 1) fx.floats.push({ x: 0, y: TOWER_R + 34, text: `+${fmt(e.amount)}`, color: '#6ee7a0', life: 1.2, size: 22 });
      fx.rings.push({ x: 0, y: 0, r: TOWER_R, max: TOWER_R + 60, life: 0.6, span: 0.6, color: '#6ee7a0' });
    } else if (e.type === 'burst') {
      fx.rings.push({ x: e.x, y: e.y, r: 6, max: e.r, life: 0.35, span: 0.35, color: '#ff9a4d' });
      burst(fx, e.x, e.y, 10, 180, '#ffb46b', 3);
      fx.shake = Math.max(fx.shake, 0.25);
    } else if (e.type === 'lob') {
      fx.flash = Math.max(fx.flash, 0.3);
    } else if (e.type === 'wall') {
      if (e.up) fx.rings.push({ x: 0, y: 0, r: WALL_R - 20, max: WALL_R, life: 0.4, span: 0.4, color: '#9ec3e6' });
      else {
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          burst(fx, Math.cos(a) * WALL_R, Math.sin(a) * WALL_R, 3, 120, '#9ec3e6', 3);
        }
        fx.shake = Math.max(fx.shake, 0.5);
      }
    } else if (e.type === 'won') {
      burst(fx, 0, 0, 60, 300, GOLD, 4);
    } else if (e.type === 'flare') {
      fx.rings.push({ x: 0, y: 0, r: TOWER_R, max: e.radius, life: 0.6, span: 0.6, color: '#fff4c2' });
      fx.shake = Math.max(fx.shake, 0.5);
      fx.flash = 1;
    } else if (e.type === 'over') {
      fx.shake = 1;
      burst(fx, 0, 0, 40, 220, '#ffe9a8', 4);
    }
  }
}

/** Moves the effects on (real seconds, so they don't race at 3×). */
export function advance(fx: Fx, sec: number, fireRate: number, dark: boolean) {
  fx.t += sec;
  if (!dark) fx.beam += sec * (0.5 + fireRate * 0.12);
  fx.flash = Math.max(0, fx.flash - sec * 6);
  fx.shake = Math.max(0, fx.shake - sec * 2.5);
  fx.hurt = Math.max(0, fx.hurt - sec * 1.8);
  for (const m of fx.motes) {
    m.life -= sec;
    if (m.home) {
      const d = Math.hypot(m.x, m.y) || 1;
      const pull = 900 * (1 - m.life / m.max);
      m.vx = m.vx * 0.9 - (m.x / d) * pull * sec * 6;
      m.vy = m.vy * 0.9 - (m.y / d) * pull * sec * 6;
      if (d < TOWER_R * 0.6) m.life = 0;
    } else {
      m.vx *= 1 - sec * 3;
      m.vy *= 1 - sec * 3;
    }
    m.x += m.vx * sec;
    m.y += m.vy * sec;
  }
  fx.motes = fx.motes.filter((m) => m.life > 0);
  if (fx.motes.length > 400) fx.motes.splice(0, fx.motes.length - 400);
  for (const f of fx.floats) {
    f.life -= sec;
    f.y -= sec * 40;
  }
  fx.floats = fx.floats.filter((f) => f.life > 0);
  for (const r of fx.rings) r.life -= sec;
  fx.rings = fx.rings.filter((r) => r.life > 0);
  for (const a of fx.arcs) a.life -= sec;
  fx.arcs = fx.arcs.filter((a) => a.life > 0);
  if (fx.arcs.length > 40) fx.arcs.splice(0, fx.arcs.length - 40);
  for (const b of fx.beams) b.life -= sec;
  fx.beams = fx.beams.filter((b) => b.life > 0);
  for (const k of fx.strikes) k.life -= sec;
  fx.strikes = fx.strikes.filter((k) => k.life > 0);
  fx.wash = Math.max(0, fx.wash - sec * 1.2);
  if (fx.banner) {
    fx.banner.life -= sec;
    if (fx.banner.life <= 0) fx.banner = null;
  }
  for (const d of fx.rain) {
    d.y += sec * 1.1;
    d.x -= sec * 0.25;
    if (d.y > 1.05) {
      d.y = -0.05;
      d.x = Math.random() * 1.2;
    }
    if (d.x < -0.05) d.x += 1.1;
  }
}

/** Sizes the canvas to its box (at the screen's pixel density) and returns its context. */
function fitCanvas(c: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; size: number } | null {
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const css = c.clientWidth;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const px = Math.max(1, Math.round(css * dpr));
  if (c.width !== px || c.height !== px) {
    c.width = px;
    c.height = px;
  }
  return { ctx, size: px };
}

function shadeShape(ctx: CanvasRenderingContext2D, s: Shade, t: number) {
  const { r } = s;
  ctx.beginPath();
  if (s.kind === 'dart') {
    // A dart points at the beacon.
    const a = Math.atan2(-s.y, -s.x);
    for (let i = 0; i < 3; i++) {
      const aa = a + (i * Math.PI * 2) / 3;
      const rr = i === 0 ? r * 1.5 : r;
      ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
    }
  } else if (s.kind === 'brute') {
    for (let i = 0; i < 6; i++) {
      const aa = (i * Math.PI) / 3 + t * 0.4;
      ctx.lineTo(Math.cos(aa) * r, Math.sin(aa) * r);
    }
  } else if (s.kind === 'spitter') {
    for (let i = 0; i < 4; i++) {
      const aa = (i * Math.PI) / 2 + Math.PI / 4 + Math.atan2(-s.y, -s.x);
      ctx.lineTo(Math.cos(aa) * r * 1.2, Math.sin(aa) * r * 1.2);
    }
  } else if (s.kind === 'husk') {
    // An armored shell: an octagon.
    for (let i = 0; i < 8; i++) {
      const aa = (i * Math.PI) / 4 + Math.PI / 8;
      ctx.lineTo(Math.cos(aa) * r, Math.sin(aa) * r);
    }
  } else if (s.kind === 'warden') {
    // A tall diamond, turning slowly.
    for (let i = 0; i < 4; i++) {
      const aa = (i * Math.PI) / 2 + t * 0.6;
      const rr = i % 2 ? r * 0.75 : r * 1.25;
      ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
    }
  } else if (s.kind === 'splitter') {
    // Four lobes, about to come apart.
    for (let i = 0; i < 16; i++) {
      const aa = (i * Math.PI) / 8 + t * 0.5;
      const rr = r * (0.78 + 0.28 * Math.abs(Math.cos(aa * 2)));
      ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
    }
  } else if (s.kind === 'shard') {
    const a = Math.atan2(-s.y, -s.x);
    for (let i = 0; i < 3; i++) {
      const aa = a + (i * Math.PI * 2) / 3;
      ctx.lineTo(Math.cos(aa) * r * (i === 0 ? 1.4 : 0.9), Math.sin(aa) * r * (i === 0 ? 1.4 : 0.9));
    }
  } else if (s.kind === 'boss' || s.kind === 'maw') {
    const n = s.kind === 'maw' ? 18 : 14;
    for (let i = 0; i < n * 2; i++) {
      const aa = (i * Math.PI) / n + t * 0.3;
      const rr = i % 2 ? r * 0.82 : r * (1.1 + 0.08 * Math.sin(t * 3 + i));
      ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
    }
  } else {
    // Wisps wobble.
    const n = 10;
    for (let i = 0; i < n; i++) {
      const aa = (i * Math.PI * 2) / n;
      const rr = r * (1 + 0.1 * Math.sin(t * 6 + i * 2 + s.id));
      ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
    }
  }
  ctx.closePath();
}

function drawShade(ctx: CanvasRenderingContext2D, s: Shade, t: number, frozen: boolean) {
  const c = SHADE_COLORS[s.kind];
  const burning = (s.burn ?? 0) > 0;
  const cold = frozen || (s.slow ?? 0) > 0;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.scale(SIZE, SIZE);
  ctx.shadowColor = burning ? '#ff7a2f' : cold ? '#9fe8ff' : c.glow;
  ctx.shadowBlur = s.kind === 'boss' || s.kind === 'maw' ? 30 : burning ? 18 : 14;
  ctx.fillStyle = s.hitAgo < 0.08 ? '#ffffff' : c.body;
  shadeShape(ctx, s, t);
  ctx.fill();
  if (cold) {
    ctx.fillStyle = 'rgb(170 230 255 / 0.45)';
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.lineWidth = s.kind === 'husk' ? 3.5 : 2;
  ctx.strokeStyle = burning ? 'rgb(255 140 60 / 0.9)' : cold ? 'rgb(200 245 255 / 0.9)' : s.kind === 'husk' ? 'rgb(255 255 255 / 0.55)' : 'rgb(255 255 255 / 0.35)';
  ctx.stroke();
  if (s.kind === 'husk') {
    // Plates.
    ctx.beginPath();
    ctx.moveTo(-s.r * 0.6, -s.r * 0.15);
    ctx.lineTo(s.r * 0.6, -s.r * 0.15);
    ctx.moveTo(-s.r * 0.6, s.r * 0.35);
    ctx.lineTo(s.r * 0.6, s.r * 0.35);
    ctx.strokeStyle = 'rgb(40 30 20 / 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Eyes, looking at the beacon.
  if (s.kind !== 'swarm' && s.kind !== 'shard') {
    const a = Math.atan2(-s.y, -s.x);
    const e = s.r * 0.32;
    const ex = Math.cos(a) * s.r * 0.25;
    const ey = Math.sin(a) * s.r * 0.25;
    const px = -Math.sin(a) * e;
    const py = Math.cos(a) * e;
    ctx.fillStyle = '#fff8e6';
    const er = Math.max(1.6, s.r * 0.17);
    ctx.beginPath();
    ctx.arc(ex + px, ey + py, er, 0, Math.PI * 2);
    ctx.arc(ex - px, ey - py, er, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Health, once it's hurt, on the bigger ones.
  if (s.hp < s.maxHp && s.kind !== 'wisp' && s.kind !== 'dart' && s.kind !== 'swarm' && s.kind !== 'shard') {
    const w = s.r * 2 * SIZE;
    const y = s.y - s.r * SIZE - 9;
    ctx.fillStyle = 'rgb(0 0 0 / 0.6)';
    ctx.fillRect(s.x - w / 2, y, w, 4);
    ctx.fillStyle = c.body;
    ctx.fillRect(s.x - w / 2, y, w * Math.max(0, s.hp / s.maxHp), 4);
  }
}

function drawBeacon(ctx: CanvasRenderingContext2D, run: Run, fx: Fx) {
  const dark = run.over && !run.won;
  // The beam: two soft cones turning, and a bright one toward the last shot.
  if (!dark) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const a of [fx.beam, fx.beam + Math.PI]) {
      const g = ctx.createRadialGradient(0, 0, 10, 0, 0, run.stats.range * 1.5);
      g.addColorStop(0, 'rgb(255 228 150 / 0.22)');
      g.addColorStop(1, 'rgb(255 228 150 / 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, run.stats.range * 1.5, a - 0.2, a + 0.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  // The rock.
  ctx.fillStyle = '#3a3440';
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const r = TOWER_R + 6 + (i % 3 === 0 ? 5 : i % 2 ? -2 : 2);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Foam round the rock.
  ctx.strokeStyle = 'rgb(220 240 255 / 0.25)';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 9]);
  ctx.lineDashOffset = -fx.t * 12;
  ctx.beginPath();
  ctx.arc(0, 0, TOWER_R + 15 + Math.sin(fx.t * 1.6) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // The tower, from above: white with red rings, and the lantern.
  ctx.fillStyle = '#f2ece2';
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c4393a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#2a2530';
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  const glow = dark ? 0 : 0.7 + 0.3 * fx.flash;
  ctx.save();
  ctx.shadowColor = GOLD;
  ctx.shadowBlur = dark ? 0 : 24 + 20 * fx.flash;
  const surge = run.surge > 0;
  ctx.fillStyle = dark ? '#4a4450' : surge ? `rgb(255 255 ${200 + 55 * fx.flash} / ${glow})` : `rgb(255 ${210 + 30 * fx.flash} ${110 + 80 * fx.flash} / ${glow})`;
  ctx.beginPath();
  ctx.arc(Math.cos(fx.aim) * 2, Math.sin(fx.aim) * 2, (surge ? 11 : 9) + 2 * fx.flash, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Ward: a shield over the rock.
  if (run.ward > 0 && !dark) {
    const fade = Math.min(1, run.ward * 2);
    ctx.save();
    ctx.globalAlpha = fade;
    const g = ctx.createRadialGradient(0, 0, TOWER_R, 0, 0, TOWER_R + 26);
    g.addColorStop(0, 'rgb(150 210 255 / 0)');
    g.addColorStop(1, 'rgb(150 210 255 / 0.35)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, TOWER_R + 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgb(200 235 255 / ${0.6 + 0.3 * Math.sin(fx.t * 8)})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
}

/** Augments that sit in the water, under the shades: the seawall, the thorn reef and the mines. */
function drawGround(ctx: CanvasRenderingContext2D, run: Run, fx: Fx) {
  const aug = run.stats.augments;
  // The seawall: a ring of stone, fading as it's worn down, and a faint outline while it's rebuilt.
  if (run.wallMax > 0) {
    const up = run.wall > 0;
    const left = up ? run.wall / run.wallMax : 0;
    ctx.save();
    ctx.lineWidth = 12;
    ctx.strokeStyle = up ? `rgb(150 175 200 / ${0.35 + 0.5 * left})` : 'rgb(150 175 200 / 0.12)';
    if (!up) ctx.setLineDash([8, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, WALL_R, 0, Math.PI * 2);
    ctx.stroke();
    if (up) {
      // Blocks.
      ctx.strokeStyle = 'rgb(20 30 45 / 0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (WALL_R - 6), Math.sin(a) * (WALL_R - 6));
        ctx.lineTo(Math.cos(a) * (WALL_R + 6), Math.sin(a) * (WALL_R + 6));
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  // The thorn reef: a spiky ring that hurts what crosses it.
  if (aug.thorns) {
    ctx.save();
    ctx.fillStyle = 'rgb(255 120 160 / 0.08)';
    ctx.beginPath();
    ctx.arc(0, 0, THORN_R, 0, Math.PI * 2);
    ctx.arc(0, 0, TOWER_R + 18, 0, Math.PI * 2, true);
    ctx.fill();
    ctx.strokeStyle = 'rgb(255 140 175 / 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const n = 36;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2 + fx.t * 0.1;
      const r = i % 2 ? THORN_R - 7 : THORN_R + 3;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.restore();
  }
  // Sea mines: small dark balls with spikes, bobbing; a faint mark where one is being laid.
  const spots = mineSpots(run);
  spots.forEach((m, i) => {
    const armed = run.mines[i];
    const bob = Math.sin(fx.t * 2 + i) * 1.5;
    ctx.save();
    ctx.translate(m.x, m.y + bob);
    if (!armed) {
      ctx.strokeStyle = 'rgb(255 180 100 / 0.2)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#e8a05a';
      ctx.lineWidth = 2;
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
        ctx.lineTo(Math.cos(a) * 10, Math.sin(a) * 10);
        ctx.stroke();
      }
      ctx.fillStyle = '#2b2730';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgb(255 90 60 / ${0.5 + 0.5 * Math.sin(fx.t * 6 + i)})`;
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });
}

/** Augments drawn over the shades: sentries, the storm spire, halo orbs, kites and mortar shells. */
function drawAbove(ctx: CanvasRenderingContext2D, run: Run, fx: Fx) {
  const aug = run.stats.augments;
  // Sentries: little towers on posts round the rock.
  for (const p of sentrySpots(run)) {
    ctx.fillStyle = '#4a4458';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e9e2f5';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.shadowColor = SHOT_COLORS.sentry;
    ctx.shadowBlur = 10;
    ctx.fillStyle = SHOT_COLORS.sentry;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // The storm spire: a mast on the rock that crackles.
  if (aug.spire) {
    ctx.save();
    ctx.strokeStyle = '#cfe8ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -26);
    ctx.lineTo(-14, -44);
    ctx.stroke();
    ctx.fillStyle = `rgb(190 225 255 / ${0.6 + 0.4 * Math.sin(fx.t * 9)})`;
    ctx.shadowColor = '#a8d8ff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(-14, -46, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Halo: orbs of light circling close.
  for (const o of haloSpots(run)) {
    ctx.shadowColor = '#ffe9a8';
    ctx.shadowBlur = 16;
    ctx.fillStyle = 'rgb(255 236 170 / 0.9)';
    ctx.beginPath();
    ctx.arc(o.x, o.y, HALO_ORB, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Kites: small diamonds of light flying a wide circle.
  const kites = kiteSpots(run);
  kites.forEach((k, i) => {
    const heading = Math.atan2(k.y, k.x) - Math.PI / 2;
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(heading);
    ctx.shadowColor = SHOT_COLORS.kite;
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#d6fff0';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(8, 0);
    ctx.lineTo(0, 10);
    ctx.lineTo(-8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = SHOT_COLORS.kite;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.quadraticCurveTo(5 * Math.sin(fx.t * 6 + i), 18, 0, 26);
    ctx.stroke();
    ctx.restore();
  });
  // Mortar shells: an arc from the rock to where they'll land, and a mark there.
  for (const sh of run.shells) {
    const p = Math.min(1, Math.max(0, 1 - sh.left / MORTAR_FLIGHT));
    ctx.strokeStyle = `rgb(255 150 80 / ${0.25 + 0.35 * p})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sh.x, sh.y, 18 * (1.2 - p), 0, Math.PI * 2);
    ctx.stroke();
    const h = Math.sin(Math.PI * p) * 120;
    const x = sh.x * p;
    const y = sh.y * p - h;
    ctx.save();
    ctx.shadowColor = '#ff9a4d';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffcf9a';
    ctx.beginPath();
    ctx.arc(x, y, 6 + 3 * Math.sin(Math.PI * p), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function draw(canvas: HTMLCanvasElement | null, run: Run, fx: Fx) {
  if (!canvas) return;
  const fit = fitCanvas(canvas);
  if (!fit) return;
  const { ctx, size } = fit;
  const k = size / (VIEW * 2);
  const lit = !run.over || run.won;
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // The sea.
  const sea = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.75);
  sea.addColorStop(0, lit ? '#163248' : '#141a26');
  sea.addColorStop(0.55, '#0c1d2e');
  sea.addColorStop(1, '#05090f');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, size, size);

  // Waves: slow arcs of lighter water.
  ctx.strokeStyle = 'rgb(140 200 255 / 0.06)';
  ctx.lineWidth = size * 0.004;
  for (let i = 0; i < 7; i++) {
    const r = ((fx.t * 0.04 + i / 7) % 1) * size * 0.75;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // The world, centered, with a shake.
  const sh = fx.shake * fx.shake * 10 * k;
  ctx.setTransform(k, 0, 0, k, size / 2 + (Math.random() - 0.5) * sh, size / 2 + (Math.random() - 0.5) * sh);

  // Where the light reaches, and where spitters stop.
  ctx.setLineDash([4, 10]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgb(255 209 102 / 0.28)';
  ctx.beginPath();
  ctx.arc(0, 0, run.stats.range, 0, Math.PI * 2);
  ctx.stroke();
  if (run.shades.some((s) => s.kind === 'spitter')) {
    ctx.strokeStyle = 'rgb(95 211 138 / 0.18)';
    ctx.beginPath();
    ctx.arc(0, 0, SPIT_RANGE, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Wardens' shields.
  for (const w of run.shades) {
    if (w.kind !== 'warden') continue;
    ctx.fillStyle = 'rgb(127 227 224 / 0.06)';
    ctx.strokeStyle = `rgb(127 227 224 / ${0.22 + 0.08 * Math.sin(fx.t * 3 + w.id)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w.x, w.y, WARD_REACH, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  drawGround(ctx, run, fx);
  drawBeacon(ctx, run, fx);

  // Spit.
  ctx.fillStyle = '#7dffa8';
  for (const p of run.spits) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shades, biggest underneath.
  const shades = [...run.shades].sort((a, b) => KIND_INFO[b.kind].r - KIND_INFO[a.kind].r);
  for (const s of shades) drawShade(ctx, s, fx.t, run.frozen > 0);

  drawAbove(ctx, run, fx);

  // Bolts of light, with a short tail.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const b of run.bolts) {
    const len = 0.045;
    const color = SHOT_COLORS[b.kind];
    ctx.strokeStyle = b.crit ? '#ffffff' : color;
    ctx.lineWidth = b.crit ? 7 : 4.5;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(b.x - b.vx * len, b.y - b.vy * len);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Chain lightning: a jagged line through each shade it hit.
  ctx.shadowColor = '#bfe6ff';
  ctx.shadowBlur = 14;
  for (const a of fx.arcs) {
    ctx.globalAlpha = Math.min(1, a.life * 8);
    ctx.strokeStyle = '#e6f6ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i + 3 < a.pts.length; i += 2) {
      const [x1, y1, x2, y2] = [a.pts[i]!, a.pts[i + 1]!, a.pts[i + 2]!, a.pts[i + 3]!];
      ctx.moveTo(x1, y1);
      const n = 5;
      const nx = -(y2 - y1);
      const ny = x2 - x1;
      const d = Math.hypot(nx, ny) || 1;
      for (let j = 1; j < n; j++) {
        const f = j / n;
        const off = (Math.random() - 0.5) * 18;
        ctx.lineTo(x1 + (x2 - x1) * f + (nx / d) * off, y1 + (y2 - y1) * f + (ny / d) * off);
      }
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();
  }
  // The lance: a straight beam out to its reach.
  for (const b of fx.beams) {
    const p = b.life / 0.22;
    ctx.globalAlpha = p;
    ctx.strokeStyle = '#fff8dc';
    ctx.shadowColor = GOLD;
    ctx.lineWidth = 4 + 10 * p;
    ctx.beginPath();
    ctx.moveTo(Math.cos(b.angle) * 26, Math.sin(b.angle) * 26);
    ctx.lineTo(Math.cos(b.angle) * b.len, Math.sin(b.angle) * b.len);
    ctx.stroke();
  }
  // Storm: lightning from the top of the sky.
  for (const k2 of fx.strikes) {
    const p = k2.life / 0.45;
    ctx.globalAlpha = Math.min(1, p * 2);
    ctx.strokeStyle = '#f2f9ff';
    ctx.shadowColor = '#a8d8ff';
    ctx.lineWidth = 5 * p + 1.5;
    ctx.beginPath();
    let x = k2.x + (Math.random() - 0.5) * 40;
    let y = -VIEW - 40;
    ctx.moveTo(x, y);
    while (y < k2.y) {
      y = Math.min(k2.y, y + 40 + Math.random() * 30);
      x = y >= k2.y ? k2.x : k2.x + (Math.random() - 0.5) * 50 * (1 - (y + VIEW) / (k2.y + VIEW + 1));
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = `rgb(230 245 255 / ${0.5 * p})`;
    ctx.beginPath();
    ctx.arc(k2.x, k2.y, 30 * (1.4 - p), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Blasts, bits and sparks.
  for (const r of fx.rings) {
    const p = 1 - r.life / r.span;
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = 1 - p;
    ctx.lineWidth = 14 * (1 - p) + 2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r + (r.max - r.r) * Math.sqrt(p), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const m of fx.motes) {
    ctx.globalAlpha = Math.min(1, (m.life / m.max) * 1.5);
    ctx.fillStyle = m.color;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of fx.floats) {
    ctx.globalAlpha = Math.min(1, f.life * 2);
    ctx.font = `800 ${f.size}px Inter, system-ui, sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgb(0 0 0 / 0.6)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  // Back to the screen: the storm at the edges, rain, the red edge when hit, the banner.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const fog = ctx.createRadialGradient(size / 2, size / 2, size * 0.36, size / 2, size / 2, size * 0.72);
  fog.addColorStop(0, 'rgb(3 6 12 / 0)');
  fog.addColorStop(1, 'rgb(3 6 12 / 0.92)');
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgb(180 210 255 / 0.12)';
  ctx.lineWidth = Math.max(1, size * 0.0016);
  ctx.beginPath();
  for (const d of fx.rain) {
    ctx.moveTo(d.x * size, d.y * size);
    ctx.lineTo((d.x - d.len * 0.25) * size, (d.y + d.len) * size);
  }
  ctx.stroke();

  // Tide: the sea washes over, and stays cold while the shades are frozen.
  if (fx.wash > 0 || run.frozen > 0) {
    ctx.fillStyle = `rgb(120 200 255 / ${0.1 + 0.25 * fx.wash})`;
    ctx.fillRect(0, 0, size, size);
  }

  if (fx.hurt > 0) {
    const edge = ctx.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.75);
    edge.addColorStop(0, 'rgb(220 40 40 / 0)');
    edge.addColorStop(1, `rgb(220 40 40 / ${0.45 * fx.hurt})`);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, size, size);
  }

  if (fx.banner && (!run.over || run.won)) {
    const a = Math.min(1, fx.banner.life * 1.5, (2.2 - fx.banner.life) * 4);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(size * 0.07)}px "Space Grotesk", Inter, system-ui, sans-serif`;
    ctx.fillStyle = '#fff4d6';
    ctx.shadowColor = 'rgb(0 0 0 / 0.7)';
    ctx.shadowBlur = size * 0.02;
    ctx.fillText(fx.banner.text, size / 2, size * 0.24);
    if (fx.banner.sub) {
      ctx.font = `600 ${Math.round(size * 0.035)}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = '#c9a7ff';
      ctx.fillText(fx.banner.sub, size / 2, size * 0.3);
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
}
