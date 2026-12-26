/**
 * Buzzy Bee's pictures, drawn on a canvas: the meadow (sunny by day, a firefly meadow at
 * twilight), the flower-covered tree trunks, and the chubby little bee herself.
 */
import { BEE_X, BEE_RX, BEE_RY, GROUND_Y, TRUNK_W, WORLD_H, WORLD_W, type BeeState, type Trunk } from '../../../shared/buzzybee';

export interface Palette {
  night: boolean;
  skyTop: string;
  skyBottom: string;
  sun: string;
  cloud: string;
  hillFar: string;
  hillNear: string;
  grass: string;
  grassDark: string;
  trunk: string;
  trunkDark: string;
  trunkLight: string;
  bark: string;
}

export const DAY: Palette = {
  night: false,
  skyTop: '#8fd3ff',
  skyBottom: '#e6f7ff',
  sun: '#ffe27a',
  cloud: 'rgb(255 255 255 / 0.92)',
  hillFar: '#bfe8a6',
  hillNear: '#9ad67f',
  grass: '#7cc95e',
  grassDark: '#5faa46',
  trunk: '#b5794a',
  trunkDark: '#8a5631',
  trunkLight: '#cf9463',
  bark: '#9a6239',
};

export const NIGHT: Palette = {
  night: true,
  skyTop: '#1d2150',
  skyBottom: '#4a3f7a',
  sun: '#f4efd0',
  cloud: 'rgb(190 190 230 / 0.35)',
  hillFar: '#2f3f62',
  hillNear: '#263a4e',
  grass: '#2d5a45',
  grassDark: '#214534',
  trunk: '#7a5238',
  trunkDark: '#553722',
  trunkLight: '#946a4a',
  bark: '#64432c',
};

export interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  petal: boolean;
  spin: number;
}

export interface Fx {
  puffs: Puff[];
  /** Wing beat phase. */
  wing: number;
  /** A quick squash after a flap. */
  flapPulse: number;
  /** Shake after a bonk. */
  shake: number;
  /** Floating "+1" labels. */
  labels: { x: number; y: number; life: number }[];
  blink: number;
}

export const freshFx = (): Fx => ({ puffs: [], wing: 0, flapPulse: 0, shake: 0, labels: [], blink: 0 });

const PETALS = ['#ff8fb1', '#ffb3c6', '#c9a7ff', '#ff9f7a', '#ffffff', '#ffd166'];

export function puff(fx: Fx, x: number, y: number, n: number, spread = 60, petals = false) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = spread * (0.3 + Math.random() * 0.7);
    const petal = petals && Math.random() < 0.6;
    fx.puffs.push({
      x,
      y,
      vx: Math.cos(a) * v - (petals ? 40 : 20),
      vy: Math.sin(a) * v - (petal ? 10 : 0),
      life: 1,
      max: petal ? 0.9 : 0.55,
      size: petal ? 3 + Math.random() * 3 : 2 + Math.random() * 2.5,
      color: petal ? PETALS[Math.floor(Math.random() * PETALS.length)]! : Math.random() < 0.5 ? '#ffe27a' : '#fff3b0',
      petal,
      spin: Math.random() * Math.PI,
    });
  }
}

export function advanceFx(fx: Fx, dt: number, flying: boolean) {
  fx.wing += dt * (flying ? 38 : 22);
  fx.flapPulse = Math.max(0, fx.flapPulse - dt * 6);
  fx.shake = Math.max(0, fx.shake - dt * 3);
  fx.blink += dt;
  for (const p of fx.puffs) {
    p.life -= dt / p.max;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.petal ? 40 : -10) * dt;
    p.spin += dt * 4;
  }
  fx.puffs = fx.puffs.filter((p) => p.life > 0).slice(-120);
  for (const l of fx.labels) {
    l.life -= dt * 1.2;
    l.y -= dt * 40;
  }
  fx.labels = fx.labels.filter((l) => l.life > 0);
}

function ellipse(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/** A little flower: petals round a middle. */
export function flower(c: CanvasRenderingContext2D, x: number, y: number, r: number, petal: string, middle = '#ffc83d', n = 5, rot = 0) {
  c.fillStyle = petal;
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    ellipse(c, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5, r * 0.34, a);
    c.fill();
  }
  c.fillStyle = middle;
  ellipse(c, x, y, r * 0.36, r * 0.36);
  c.fill();
}

function leaf(c: CanvasRenderingContext2D, x: number, y: number, len: number, a: number, color: string) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(len * 0.5, -len * 0.38, len, 0);
  c.quadraticCurveTo(len * 0.5, len * 0.38, 0, 0);
  c.fill();
  c.restore();
}

/** The sky, hills and grass from `x0` to `x1` (the phone's meadow is 0 to WORLD_W; Quest's TV shows more). */
function drawBackground(c: CanvasRenderingContext2D, s: BeeState, p: Palette, x0 = 0, x1 = WORLD_W) {
  const g = c.createLinearGradient(0, 0, 0, WORLD_H);
  g.addColorStop(0, p.skyTop);
  g.addColorStop(1, p.skyBottom);
  c.fillStyle = g;
  c.fillRect(x0, 0, x1 - x0, WORLD_H);

  // Sun or moon.
  c.fillStyle = p.sun;
  ellipse(c, 292, 70, 28, 28);
  c.fill();
  c.fillStyle = p.night ? 'rgb(244 239 208 / 0.18)' : 'rgb(255 226 122 / 0.3)';
  ellipse(c, 292, 70, 40, 40);
  c.fill();
  if (p.night) {
    c.fillStyle = p.skyTop;
    ellipse(c, 282, 62, 24, 24);
    c.fill();
    c.fillStyle = 'rgb(255 255 240 / 0.85)';
    for (const [x, y, r] of [[40, 40, 1.4], [90, 80, 1], [150, 30, 1.6], [200, 100, 1.1], [330, 140, 1.2], [20, 150, 1], [250, 170, 1.3], [120, 140, 0.9]] as const) {
      ellipse(c, x, y, r, r);
      c.fill();
    }
  }

  // Clouds, drifting slowly.
  c.fillStyle = p.cloud;
  // A wider meadow (the TV's) lets them drift on without starting over.
  const wide = x0 < 0 || x1 > WORLD_W;
  const cx = wide ? -s.scrolled * 0.08 : -(s.scrolled * 0.08) % 420;
  const [first, last] = wide ? [Math.floor((x0 - cx - 120) / 210), Math.ceil((x1 - cx) / 210)] : [-1, 3];
  for (let i = first; i < last; i++) {
    const x = cx + i * 210 + 60;
    const y = 70 + (((i % 3) + 3) % 3) * 55;
    ellipse(c, x, y, 26, 13);
    c.fill();
    ellipse(c, x + 18, y - 8, 18, 14);
    c.fill();
    ellipse(c, x - 18, y - 4, 15, 11);
    c.fill();
    ellipse(c, x + 34, y + 2, 14, 9);
    c.fill();
  }

  // Rolling hills.
  const hill = (base: number, amp: number, len: number, shift: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x0, WORLD_H);
    for (let x = Math.floor(x0 / 8) * 8; x <= x1 + 8; x += 8) c.lineTo(x, base + Math.sin((x + shift) / len) * amp + Math.sin((x + shift) / (len * 0.43)) * amp * 0.3);
    c.lineTo(x1 + 8, WORLD_H);
    c.closePath();
    c.fill();
  };
  hill(GROUND_Y - 70, 16, 70, s.scrolled * 0.15, p.hillFar);
  hill(GROUND_Y - 36, 12, 50, s.scrolled * 0.3 + 200, p.hillNear);

  // Grass.
  c.fillStyle = p.grass;
  c.fillRect(x0, GROUND_Y, x1 - x0, WORLD_H - GROUND_Y);
  c.fillStyle = p.grassDark;
  c.fillRect(x0, GROUND_Y, x1 - x0, 5);
  // Tiny meadow flowers scrolling along the grass.
  const off = -(s.scrolled % 48);
  for (let i = Math.floor((x0 - off) / 48) - 1; i < (x1 - off) / 48 + 2; i++) {
    const x = off + i * 48;
    const k = ((i + Math.floor(s.scrolled / 48)) % 3 + 3) % 3;
    const y = GROUND_Y + 22 + k * 12;
    c.strokeStyle = p.grassDark;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(x, y + 2);
    c.lineTo(x, y + 12);
    c.stroke();
    flower(c, x, y, 5, ['#ffffff', '#ff9ec0', '#ffd166'][k]!, '#f5a623', 5);
    const x2 = x + 24;
    leaf(c, x2, GROUND_Y + 40, 9, -1.2, p.grassDark);
  }

  // Fireflies at night.
  if (p.night) {
    for (let i = 0; i < 12; i++) {
      const x = ((i * 83 - s.scrolled * 0.5) % (WORLD_W + 20) + WORLD_W + 20) % (WORLD_W + 20) - 10;
      const y = 180 + ((i * 57) % 280) + Math.sin(s.clock / 700 + i) * 8;
      const glow = 0.45 + 0.45 * Math.sin(s.clock / 300 + i * 1.7);
      c.fillStyle = `rgb(230 255 140 / ${0.18 * glow})`;
      ellipse(c, x, y, 7, 7);
      c.fill();
      c.fillStyle = `rgb(240 255 160 / ${glow})`;
      ellipse(c, x, y, 1.8, 1.8);
      c.fill();
    }
  }
}

/** One tree trunk: bark, and a flower-covered end facing the gap. */
function drawTrunkPart(c: CanvasRenderingContext2D, p: Palette, x: number, top: number, bottom: number, endAtBottom: boolean, look: number) {
  const h = bottom - top;
  if (h <= 0) return;
  c.save();
  c.beginPath();
  c.rect(x - 12, top - 2, TRUNK_W + 24, h + 4);
  c.clip();
  const g = c.createLinearGradient(x, 0, x + TRUNK_W, 0);
  g.addColorStop(0, p.trunkDark);
  g.addColorStop(0.3, p.trunkLight);
  g.addColorStop(0.7, p.trunk);
  g.addColorStop(1, p.trunkDark);
  c.fillStyle = g;
  c.fillRect(x, top, TRUNK_W, h);
  // Bark lines.
  c.strokeStyle = p.bark;
  c.lineWidth = 2;
  c.globalAlpha = 0.55;
  for (let i = 0; i < 3; i++) {
    const bx = x + 14 + i * 18;
    c.beginPath();
    for (let y = top; y <= bottom; y += 10) {
      const wob = Math.sin(y / 23 + i * 2 + look) * 3;
      if (y === top) c.moveTo(bx + wob, y);
      else c.lineTo(bx + wob, y);
    }
    c.stroke();
  }
  c.globalAlpha = 1;
  // A knot or two.
  c.fillStyle = p.trunkDark;
  for (let y = top + 40 + look * 17; y < bottom - 30; y += 130) {
    ellipse(c, x + 24 + ((look * 13) % 20), y, 5, 7);
    c.fill();
    c.strokeStyle = p.bark;
    c.lineWidth = 1.5;
    ellipse(c, x + 24 + ((look * 13) % 20), y, 8, 11);
    c.stroke();
  }
  // A vine winding down the trunk.
  const leafColor = p.night ? '#3f7a55' : '#5fae4a';
  c.strokeStyle = leafColor;
  c.lineWidth = 2.5;
  c.beginPath();
  for (let y = top; y <= bottom; y += 6) {
    const vx = x + TRUNK_W / 2 + Math.sin(y / 28 + look) * 20;
    if (y === top) c.moveTo(vx, y);
    else c.lineTo(vx, y);
  }
  c.stroke();
  for (let y = top + 20; y < bottom - 10; y += 34) {
    const vx = x + TRUNK_W / 2 + Math.sin(y / 28 + look) * 20;
    leaf(c, vx, y, 13, Math.sin(y) > 0 ? -0.5 : Math.PI + 0.5, leafColor);
  }
  c.restore();

  // The leafy, flowery end around the gap.
  const endY = endAtBottom ? bottom : top;
  const dir = endAtBottom ? 1 : -1;
  const leafA = p.night ? '#3b7550' : '#62b64c';
  const leafB = p.night ? '#4d8a5c' : '#7ccc5d';
  // A rounded rim of leaves, a bit wider than the trunk.
  c.fillStyle = leafA;
  rr(c, x - 7, endAtBottom ? endY - 20 : endY, TRUNK_W + 14, 20, 9);
  c.fill();
  c.fillStyle = leafB;
  for (let i = 0; i < 5; i++) {
    ellipse(c, x - 4 + i * ((TRUNK_W + 8) / 4), endY - dir * 4, 9, 7);
    c.fill();
  }
  // Blossoms on the rim.
  const kinds = [
    ['#ffffff', '#ffc83d'],
    ['#ff9ec0', '#ffe27a'],
    ['#c9a7ff', '#fff3b0'],
    ['#ff9f7a', '#fff3b0'],
  ] as const;
  const spots = [x + 2, x + TRUNK_W / 2 + (look % 2) * 4 - 2, x + TRUNK_W - 2];
  spots.forEach((fx, i) => {
    const k = kinds[(look + i) % kinds.length]!;
    flower(c, fx, endY - dir * 9 + (i === 1 ? dir * 2 : 0), i === 1 ? 9 : 7.5, k[0], k[1], i === 1 ? 6 : 5, look + i);
  });
  // A daisy or two further along the trunk.
  const k2 = kinds[(look + 2) % kinds.length]!;
  flower(c, x + TRUNK_W * (look % 2 ? 0.3 : 0.7), endY - dir * 44, 7, k2[0], k2[1], 6, look);
}

function drawTrunk(c: CanvasRenderingContext2D, p: Palette, t: Trunk) {
  drawTrunkPart(c, p, t.x, -10, t.gapY - t.gapHalf, true, t.look);
  drawTrunkPart(c, p, t.x, t.gapY + t.gapHalf, GROUND_Y + 2, false, t.look + 1);
  // A little branch stub on the top trunk.
  if (t.look % 2 === 0 && t.gapY - t.gapHalf > 90) {
    c.fillStyle = p.trunkDark;
    c.beginPath();
    c.moveTo(t.x + TRUNK_W - 2, t.gapY - t.gapHalf - 60);
    c.lineTo(t.x + TRUNK_W + 16, t.gapY - t.gapHalf - 78);
    c.lineTo(t.x + TRUNK_W + 16, t.gapY - t.gapHalf - 70);
    c.lineTo(t.x + TRUNK_W - 2, t.gapY - t.gapHalf - 50);
    c.closePath();
    c.fill();
    leaf(c, t.x + TRUNK_W + 10, t.gapY - t.gapHalf - 74, 12, -0.9, p.night ? '#3f7a55' : '#5fae4a');
  }
}

/** The bee, centered at (x, y). `hurt` gives her wide, startled eyes. */
export function drawBee(c: CanvasRenderingContext2D, x: number, y: number, angle: number, wing: number, pulse: number, hurt: boolean, scale = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(scale * (1 + pulse * 0.08), scale * (1 - pulse * 0.06));
  const rx = BEE_RX + 2;
  const ry = BEE_RY + 2;

  // Far wing.
  const flapA = Math.sin(wing);
  const wingDraw = (wx: number, wy: number, a: number, alpha: number) => {
    c.save();
    c.translate(wx, wy);
    c.rotate(a);
    c.fillStyle = `rgb(240 250 255 / ${alpha})`;
    c.strokeStyle = `rgb(255 255 255 / ${Math.min(1, alpha + 0.25)})`;
    c.lineWidth = 1.2;
    ellipse(c, -4, -12, 8.5, 14, -0.35);
    c.fill();
    c.stroke();
    c.strokeStyle = `rgb(170 205 230 / ${alpha * 0.6})`;
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(-2, -2);
    c.quadraticCurveTo(-6, -12, -7, -22);
    c.stroke();
    c.restore();
  };
  wingDraw(-6, -ry + 5, -0.7 + flapA * 0.75, 0.5);

  // Stinger.
  c.fillStyle = '#5a3a1e';
  c.beginPath();
  c.moveTo(-rx + 2, -2);
  c.lineTo(-rx - 6, 1);
  c.lineTo(-rx + 2, 4);
  c.closePath();
  c.fill();

  // Body with stripes.
  c.save();
  ellipse(c, 0, 0, rx, ry);
  c.clip();
  const body = c.createRadialGradient(4, -5, 2, 0, 0, rx + 4);
  body.addColorStop(0, '#ffe680');
  body.addColorStop(1, '#f7b928');
  c.fillStyle = body;
  c.fillRect(-rx - 2, -ry - 2, rx * 2 + 4, ry * 2 + 4);
  c.fillStyle = '#5a3a1e';
  for (const sx of [-11, -3, 5]) {
    c.beginPath();
    c.moveTo(sx, -ry - 2);
    c.quadraticCurveTo(sx + 3, 0, sx, ry + 2);
    c.lineTo(sx + 4.5, ry + 2);
    c.quadraticCurveTo(sx + 7.5, 0, sx + 4.5, -ry - 2);
    c.closePath();
    c.fill();
  }
  c.restore();
  c.strokeStyle = '#c98a12';
  c.lineWidth = 1.4;
  ellipse(c, 0, 0, rx, ry);
  c.stroke();

  // Near wing.
  wingDraw(-2, -ry + 4, -0.35 - flapA * 0.85, 0.78);

  // Antennae with curly tips.
  c.strokeStyle = '#5a3a1e';
  c.lineWidth = 1.5;
  c.lineCap = 'round';
  for (const [ax, dir] of [[9, -1], [13, 1]] as const) {
    c.beginPath();
    c.moveTo(ax, -ry + 3);
    c.quadraticCurveTo(ax + 2, -ry - 11, ax + 6 + dir * 2, -ry - 12);
    c.stroke();
    c.fillStyle = '#5a3a1e';
    ellipse(c, ax + 6.5 + dir * 2, -ry - 12.5, 2, 2);
    c.fill();
  }

  // Eyes.
  const ex = 11;
  const ey = -3;
  if (hurt) {
    c.fillStyle = '#ffffff';
    ellipse(c, ex, ey, 4.6, 5);
    c.fill();
    c.strokeStyle = '#5a3a1e';
    c.lineWidth = 1;
    c.stroke();
    c.fillStyle = '#2b1a0e';
    ellipse(c, ex + 0.6, ey, 1.8, 1.8);
    c.fill();
    // Dizzy spiral? Just a little frown.
    c.strokeStyle = '#5a3a1e';
    c.lineWidth = 1.3;
    c.beginPath();
    c.arc(ex + 1, ey + 9, 3, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
  } else {
    c.fillStyle = '#2b1a0e';
    ellipse(c, ex, ey, 3, 3.8);
    c.fill();
    c.fillStyle = '#ffffff';
    ellipse(c, ex + 1, ey - 1.4, 1.2, 1.4);
    c.fill();
    // Smile.
    c.strokeStyle = '#5a3a1e';
    c.lineWidth = 1.3;
    c.beginPath();
    c.arc(ex + 1, ey + 5.5, 3, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
  }
  // Rosy cheek.
  c.fillStyle = 'rgb(255 120 140 / 0.55)';
  ellipse(c, 6.5, 3.5, 3.2, 2.2);
  c.fill();
  c.restore();
}

/**
 * The meadow without a bee: sky, hills, grass and the trunks, in world units. Quest's race
 * draws everyone's bees on it, wider than a phone's (`x0` to `x1`), with the trunks it gives
 * (those already flown past too, which the run itself has let go).
 */
export function drawMeadow(c: CanvasRenderingContext2D, s: BeeState, p: Palette, x0 = 0, x1 = WORLD_W, trunks: readonly Trunk[] = s.trunks) {
  drawBackground(c, s, p, x0, x1);
  for (const t of trunks) if (t.x < x1 && t.x + TRUNK_W > x0 - 30) drawTrunk(c, p, t);
}

export function draw(el: HTMLCanvasElement | null, s: BeeState, fx: Fx, p: Palette) {
  if (!el) return;
  const w = el.clientWidth;
  const h = el.clientHeight;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
  }
  const c = el.getContext('2d');
  if (!c) return;
  const k = w / WORLD_W;
  c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
  c.save();
  if (fx.shake > 0) c.translate((Math.random() - 0.5) * 8 * fx.shake, (Math.random() - 0.5) * 8 * fx.shake);
  drawMeadow(c, s, p);

  // Puffs behind the bee.
  for (const q of fx.puffs) {
    c.save();
    c.globalAlpha = Math.max(0, Math.min(1, q.life));
    c.translate(q.x, q.y);
    c.rotate(q.spin);
    c.fillStyle = q.color;
    if (q.petal) {
      ellipse(c, 0, 0, q.size, q.size * 0.55);
    } else {
      ellipse(c, 0, 0, q.size, q.size);
    }
    c.fill();
    c.restore();
  }

  const hurt = s.phase === 'over';
  const blink = !hurt && fx.blink % 3.2 < 0.12;
  drawBee(c, BEE_X, s.y, s.angle, fx.wing, fx.flapPulse, hurt);
  if (blink) {
    c.save();
    c.translate(BEE_X, s.y);
    c.rotate(s.angle);
    c.strokeStyle = '#5a3a1e';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(8.5, -3);
    c.lineTo(13.5, -3);
    c.stroke();
    c.restore();
  }
  if (hurt && s.bonkAt !== null && s.t - s.bonkAt < 1200) {
    // Little stars circling her head after a bonk.
    const tt = (s.t - s.bonkAt) / 1000;
    for (let i = 0; i < 3; i++) {
      const a = tt * 6 + (i * Math.PI * 2) / 3;
      const sx = BEE_X + Math.cos(a) * 22;
      const sy = s.y - 24 + Math.sin(a) * 6;
      c.fillStyle = '#ffe27a';
      star(c, sx, sy, 4);
    }
  }

  for (const l of fx.labels) {
    c.save();
    c.globalAlpha = Math.max(0, Math.min(1, l.life));
    c.font = 'bold 22px system-ui, sans-serif';
    c.textAlign = 'center';
    c.lineWidth = 4;
    c.strokeStyle = 'rgb(90 58 30 / 0.8)';
    c.strokeText('+1', l.x, l.y);
    c.fillStyle = '#fff7d6';
    c.fillText('+1', l.x, l.y);
    c.restore();
  }
  c.restore();

  // Score while flying.
  if (s.phase !== 'ready') {
    c.save();
    c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    c.font = 'bold 46px system-ui, sans-serif';
    c.textAlign = 'center';
    c.lineWidth = 7;
    c.strokeStyle = p.night ? 'rgb(20 16 50 / 0.7)' : 'rgb(120 80 20 / 0.55)';
    c.strokeText(String(s.score), WORLD_W / 2, 70);
    c.fillStyle = '#ffffff';
    c.fillText(String(s.score), WORLD_W / 2, 70);
    c.restore();
  }
}

function star(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr2 = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2);
  }
  c.closePath();
  c.fill();
}
