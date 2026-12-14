/**
 * Draws Goat Royale on a canvas: the floating island over the clouds (crumbling at the
 * edge), rocks, the golden clover, the goats from above in their colors with their
 * dizziness, and sparks. The island fills the shorter side of the canvas.
 */
import { ARENA, CHARGE_TIME, CLOVER_R, COUNTDOWN, FALL_FOR, ISLAND_START, radiusOf, type Goat, type RoyaleEvent, type RoyaleState } from '../../../shared/royale';
import { GOAT_LOOKS } from '../../../shared/royale-online';

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

/** Sparks and dust for what just happened. */
export function effects(events: RoyaleEvent[], s: RoyaleState, sparks: Spark[]) {
  const burst = (x: number, y: number, n: number, speed: number, color: string, size = 1.8) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.4, color, size });
    }
  };
  for (const e of events) {
    if (e.k === 'hit') burst(e.x, e.y, Math.min(26, 6 + e.force / 20), 60 + e.force / 4, '#ffe066', 2.2);
    else if (e.k === 'clash') burst(e.x, e.y, 18, 120, '#ffffff', 2);
    else if (e.k === 'bump') burst(e.x, e.y, 5, 50, '#e9dcc3');
    else if (e.k === 'dash') {
      const g = s.goats[e.goat]!;
      burst(g.x - Math.cos(g.face) * 10, g.y - Math.sin(g.face) * 10, 6, 40, '#d8c79f');
    } else if (e.k === 'bonk') {
      const g = s.goats[e.goat]!;
      burst(g.x, g.y, 10, 70, '#adb5bd');
    } else if (e.k === 'clover') {
      const g = s.goats[e.goat]!;
      burst(g.x, g.y, 16, 80, '#f2c94c', 2.4);
    } else if (e.k === 'back') {
      const g = s.goats[e.goat]!;
      burst(g.x, g.y, 14, 70, GOAT_LOOKS[e.goat]!.color);
    }
  }
}

/** Sets the canvas to its size on screen and returns the context, scaled so `view` units fit the shorter side. */
function fit(c: HTMLCanvasElement, view: number) {
  const w = c.clientWidth;
  const h = c.clientHeight;
  if (!w || !h) return null;
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const ctx = c.getContext('2d')!;
  const k = (Math.min(w, h) * dpr) / view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return { ctx, k, w: w * dpr, h: h * dpr };
}

export function draw(c: HTMLCanvasElement | null, s: RoyaleState, sparks: Spark[], dt: number, names: string[], time: number) {
  if (!c) return;
  // The view closes in as the island crumbles, so goats stay big.
  const f = fit(c, Math.min(ARENA, s.island * 2 + 50));
  if (!f) return;
  const { ctx, k, w, h } = f;
  // The sky, with clouds drifting by below the island.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#5aa9e6');
  sky.addColorStop(1, '#bfe3ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.setTransform(k, 0, 0, k, w / 2, h / 2);
  const vw = w / k;
  const vh = h / k;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 9; i++) {
    const x = ((i * 97 + time * (6 + (i % 3) * 3)) % (vw + 140)) - vw / 2 - 70;
    const y = ((i * 61) % vh) - vh / 2 + 10;
    for (const [dx, dy, r] of [
      [0, 0, 18],
      [16, -6, 14],
      [-16, -3, 12],
      [28, 4, 10],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Goats falling go under the island.
  s.goats.forEach((g, i) => g.fall !== null && drawGoat(ctx, g, i, s, time));

  // The island: rock underneath, grass on top, and where it has crumbled from.
  ctx.fillStyle = '#7a5c3e';
  ctx.beginPath();
  ctx.ellipse(0, 10, s.island + 4, s.island + 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (s.island < ISLAND_START) {
    ctx.strokeStyle = 'rgba(122,92,62,0.35)';
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, ISLAND_START, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const grass = ctx.createRadialGradient(0, -s.island * 0.3, 10, 0, 0, s.island);
  grass.addColorStop(0, '#9be36b');
  grass.addColorStop(1, '#5fb543');
  ctx.fillStyle = grass;
  ctx.beginPath();
  ctx.arc(0, 0, s.island, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4a8f34';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Tufts, fixed to the ground.
  ctx.strokeStyle = 'rgba(60,120,40,0.45)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4;
    const d = ((i * 37) % 100) / 100;
    const x = Math.cos(a) * d * s.island * 0.92;
    const y = Math.sin(a) * d * s.island * 0.92;
    ctx.beginPath();
    ctx.moveTo(x - 2, y + 2);
    ctx.lineTo(x, y - 2);
    ctx.lineTo(x + 2, y + 2);
    ctx.stroke();
  }

  for (const r of s.rocks) {
    ctx.fillStyle = 'rgba(40,60,20,0.25)';
    ctx.beginPath();
    ctx.ellipse(r.x + 2, r.y + 3, r.r, r.r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9aa0a6';
    ctx.strokeStyle = '#5f656b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c4c9cd';
    ctx.beginPath();
    ctx.arc(r.x - r.r * 0.3, r.y - r.r * 0.35, r.r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  if (s.clover) {
    const { x, y } = s.clover;
    const glow = ctx.createRadialGradient(x, y, 1, x, y, CLOVER_R * 2.6);
    glow.addColorStop(0, 'rgba(255,215,80,0.85)');
    glow.addColorStop(1, 'rgba(255,215,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, CLOVER_R * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(time * 2) * 0.3);
    ctx.fillStyle = '#e8b923';
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 3.2, Math.sin(a) * 3.2, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  s.goats.forEach((g, i) => g.fall === null && g.lives > 0 && drawGoat(ctx, g, i, s, time));
  s.goats.forEach((g, i) => g.fall === null && g.lives > 0 && drawTag(ctx, g, i, names[i] ?? ''));

  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i]!;
    p.life -= dt;
    if (p.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    ctx.globalAlpha = Math.min(1, p.life * 2.5);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  let word: string | null = null;
  if (s.phase === 'countdown') word = String(Math.max(1, Math.ceil(COUNTDOWN - s.t)));
  else if (s.phase === 'fight' && s.t < 0.7) word = 'Butt heads!';
  if (word) {
    ctx.font = `bold ${word.length > 2 ? 24 : 44}px "Space Grotesk", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(30,60,20,0.85)';
    ctx.strokeText(word, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillText(word, 0, 0);
  }
}

function drawGoat(ctx: CanvasRenderingContext2D, g: Goat, i: number, s: RoyaleState, time: number) {
  const look = GOAT_LOOKS[i]!;
  const r = radiusOf(g);
  ctx.save();
  ctx.translate(g.x, g.y);
  if (g.fall !== null) {
    // Tumbling away below the island.
    const f = Math.min(1, g.fall / FALL_FOR);
    ctx.translate(0, f * 30);
    ctx.scale(1 - f * 0.7, 1 - f * 0.7);
    ctx.rotate(g.fall * 8);
    ctx.globalAlpha = 1 - f * 0.8;
  } else if (g.safe > 0 && Math.floor(time * 10) % 2) ctx.globalAlpha = 0.45;
  if (g.fall === null) {
    if (g.holding) {
      // The wind-up: a ring filling up, and the way it'll go.
      ctx.strokeStyle = look.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.charge);
      ctx.stroke();
      ctx.save();
      ctx.rotate(g.face);
      ctx.globalAlpha *= 0.7;
      ctx.fillStyle = look.color;
      const len = r + 8 + g.charge * (CHARGE_TIME * 30);
      ctx.beginPath();
      ctx.moveTo(len + 7, 0);
      ctx.lineTo(len - 2, -6);
      ctx.lineTo(len - 2, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (g.heavy > 0) {
      ctx.fillStyle = 'rgba(255,210,70,0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, r + 7, 0, Math.PI * 2);
      ctx.fill();
    }
    if (g.dash > 0) {
      // Speed lines behind a charging goat.
      ctx.save();
      ctx.rotate(g.face);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      for (const y of [-6, 0, 6]) {
        ctx.beginPath();
        ctx.moveTo(-r - 4, y);
        ctx.lineTo(-r - 16, y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.rotate(g.face);
  ctx.fillStyle = 'rgba(30,60,20,0.25)';
  ctx.beginPath();
  ctx.ellipse(2, 3, r * 1.05, r * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = look.coat;
  ctx.strokeStyle = look.shade;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(-2, 0, r * 1.05, r * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // A bandana in its color.
  ctx.fillStyle = look.color;
  ctx.fillRect(3, -r * 0.72, 4, r * 1.44);
  ctx.fillStyle = look.coat;
  ctx.beginPath();
  ctx.ellipse(r * 0.85, 0, r * 0.48, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#8a7356';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(r * 0.7, side * r * 0.25);
    ctx.quadraticCurveTo(r * 0.45, side * r * 0.75, r * 0.05, side * r * 0.62);
    ctx.stroke();
  }
  ctx.fillStyle = look.shade;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(r * 0.75, side * r * 0.55, 2.6, 1.4, side * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Stars round a dizzy (or bonked) goat's head.
  if (g.fall === null && (g.stun > 0 || g.daze >= 60)) {
    const n = g.daze >= 120 ? 3 : 2;
    ctx.fillStyle = '#ffe066';
    for (let k = 0; k < n; k++) {
      const a = time * 5 + (k * Math.PI * 2) / n;
      ctx.beginPath();
      ctx.arc(g.x + Math.cos(a) * (r + 3), g.y + Math.sin(a) * (r + 3) * 0.5 - r * 0.4, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void s;
}

/** The goat's name and dizziness above it. */
function drawTag(ctx: CanvasRenderingContext2D, g: Goat, i: number, name: string) {
  const look = GOAT_LOOKS[i]!;
  const r = radiusOf(g);
  const label = `${Math.round(g.daze)}%`;
  ctx.font = 'bold 8px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const y = g.y - r - 9;
  const text = name ? `${name.slice(0, 8)} ${label}` : label;
  const w = ctx.measureText(text).width + 8;
  ctx.fillStyle = look.color;
  ctx.beginPath();
  ctx.roundRect(g.x - w / 2, y - 5.5, w, 11, 5.5);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(text, g.x, y + 0.5);
}
