/**
 * Beacon's pictures, drawn on a canvas every frame: the stormy sea, the rock and the
 * lighthouse with its turning beam, the shades coming out of the dark, bolts of light,
 * and the little effects (sparks, blasts, numbers). The sea is dark in light and dark
 * mode alike, like a night at sea.
 */
import { ARENA, KIND_INFO, SPIT_RANGE, TOWER_R, fmt, type BeaconEvent, type Kind, type Run, type Shade } from '../../../shared/beacon/rules';

export const SHADE_COLORS: Record<Kind, { body: string; glow: string }> = {
  wisp: { body: '#9b7bff', glow: '#6d4dff' },
  dart: { body: '#ff6fb5', glow: '#ff2f8f' },
  brute: { body: '#e0533d', glow: '#a3261a' },
  spitter: { body: '#5fd38a', glow: '#22a35a' },
  swarm: { body: '#ffb0d8', glow: '#ff7ab8' },
  boss: { body: '#7a3cff', glow: '#3a0fa8' },
};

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
  rings: { r: number; max: number; life: number; color: string }[];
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
  return { motes: [], floats: [], rings: [], beam: 0, flash: 0, aim: -Math.PI / 2, shake: 0, hurt: 0, banner: null, rain, t: 0 };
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
export function react(fx: Fx, events: BeaconEvent[]) {
  for (const e of events) {
    if (e.type === 'shot') {
      fx.flash = 1;
      fx.aim = e.angle;
    } else if (e.type === 'hit') {
      if (e.crit) fx.floats.push({ x: e.x, y: e.y - 14, text: fmt(e.dmg), color: '#ffffff', life: 0.8, size: 22 });
    } else if (e.type === 'kill') {
      const c = SHADE_COLORS[e.kind];
      burst(fx, e.x, e.y, e.kind === 'boss' ? 40 : e.kind === 'brute' ? 16 : 9, e.kind === 'boss' ? 260 : 140, c.body, e.kind === 'boss' ? 6 : 3);
      const n = Math.min(6, Math.max(1, Math.round(e.sparks / 2)));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        fx.motes.push({ x: e.x, y: e.y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, life: 1.2, max: 1.2, size: 3.2, color: GOLD, home: true });
      }
      if (e.lucky) fx.floats.push({ x: e.x, y: e.y - 18, text: '×2', color: GOLD, life: 0.9, size: 20 });
      if (e.kind === 'boss') fx.shake = Math.max(fx.shake, 1);
    } else if (e.type === 'hurt') {
      fx.hurt = Math.min(1, fx.hurt + 0.35 + e.dmg / 60);
      fx.shake = Math.max(fx.shake, 0.35);
    } else if (e.type === 'wave') {
      fx.banner = { text: e.boss ? `Wave ${e.wave}` : `Wave ${e.wave}`, sub: e.boss ? 'A Leviathan rises' : '', life: 2.2 };
    } else if (e.type === 'tribute') {
      fx.floats.push({ x: 0, y: -TOWER_R - 40, text: `+${fmt(e.sparks)} ✦`, color: GOLD, life: 1.4, size: 24 });
    } else if (e.type === 'flare') {
      fx.rings.push({ r: TOWER_R, max: e.radius, life: 0.6, color: '#fff4c2' });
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
  } else if (s.kind === 'boss') {
    const n = 14;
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

function drawShade(ctx: CanvasRenderingContext2D, s: Shade, t: number) {
  const c = SHADE_COLORS[s.kind];
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.shadowColor = c.glow;
  ctx.shadowBlur = s.kind === 'boss' ? 30 : 14;
  ctx.fillStyle = s.hitAgo < 0.08 ? '#ffffff' : c.body;
  shadeShape(ctx, s, t);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgb(255 255 255 / 0.35)';
  ctx.stroke();
  // Eyes, looking at the beacon.
  if (s.kind !== 'swarm') {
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
  if (s.hp < s.maxHp && (s.kind === 'brute' || s.kind === 'boss' || s.kind === 'spitter')) {
    const w = s.r * 2;
    const y = s.y - s.r - 9;
    ctx.fillStyle = 'rgb(0 0 0 / 0.6)';
    ctx.fillRect(s.x - w / 2, y, w, 4);
    ctx.fillStyle = c.body;
    ctx.fillRect(s.x - w / 2, y, w * Math.max(0, s.hp / s.maxHp), 4);
  }
}

function drawBeacon(ctx: CanvasRenderingContext2D, run: Run, fx: Fx) {
  const dark = run.over;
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
  ctx.fillStyle = dark ? '#4a4450' : `rgb(255 ${210 + 30 * fx.flash} ${110 + 80 * fx.flash} / ${glow})`;
  ctx.beginPath();
  ctx.arc(Math.cos(fx.aim) * 2, Math.sin(fx.aim) * 2, 9 + 2 * fx.flash, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function draw(canvas: HTMLCanvasElement | null, run: Run, fx: Fx) {
  if (!canvas) return;
  const fit = fitCanvas(canvas);
  if (!fit) return;
  const { ctx, size } = fit;
  const k = size / (ARENA * 2);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // The sea.
  const sea = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.75);
  sea.addColorStop(0, run.over ? '#141a26' : '#163248');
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

  // Flare's reach, while it's charged.
  if (!run.over && run.flareCool <= 0) {
    ctx.strokeStyle = `rgb(255 244 194 / ${0.15 + 0.1 * Math.sin(fx.t * 5)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, run.stats.flareRadius, 0, Math.PI * 2);
    ctx.stroke();
  }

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
  for (const s of shades) drawShade(ctx, s, fx.t);

  // Bolts of light, with a short tail.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const b of run.bolts) {
    const len = 0.045;
    ctx.strokeStyle = b.crit ? '#ffffff' : GOLD;
    ctx.lineWidth = b.crit ? 7 : 4.5;
    ctx.shadowColor = GOLD;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(b.x - b.vx * len, b.y - b.vy * len);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();

  // Blasts, bits and sparks.
  for (const r of fx.rings) {
    const p = 1 - r.life / 0.6;
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = 1 - p;
    ctx.lineWidth = 14 * (1 - p) + 2;
    ctx.beginPath();
    ctx.arc(0, 0, r.r + (r.max - r.r) * Math.sqrt(p), 0, Math.PI * 2);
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

  if (fx.hurt > 0) {
    const edge = ctx.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.75);
    edge.addColorStop(0, 'rgb(220 40 40 / 0)');
    edge.addColorStop(1, `rgb(220 40 40 / ${0.45 * fx.hurt})`);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, size, size);
  }

  if (fx.banner && !run.over) {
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
