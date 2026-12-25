/**
 * Turkey Trot's pictures, drawn on a canvas: an autumn farm (a sunny afternoon by day, a
 * moonlit harvest night by night), the hay bales, fences, pumpkins and hawks, and Fred
 * himself. Quest's Turkey Trot Race draws with these too, so they stay the game's own.
 */
import { FRED_X, GROUND_Y, UNITS_PER_METRE, WORLD_H, WORLD_W, ducking, type Obstacle, type TrotState } from '../../../shared/turkeytrot';

export interface Palette {
  night: boolean;
  skyTop: string;
  skyBottom: string;
  sun: string;
  cloud: string;
  fieldFar: string;
  fieldNear: string;
  trees: [string, string, string];
  treeTrunk: string;
  barn: string;
  barnRoof: string;
  barnTrim: string;
  window: string;
  verge: string;
  vergeDark: string;
  dirt: string;
  dirtDark: string;
  fence: string;
  fenceShade: string;
  text: string;
}

export const DAY: Palette = {
  night: false,
  skyTop: '#8ecdf0',
  skyBottom: '#fde6c2',
  sun: '#ffd66e',
  cloud: 'rgb(255 255 255 / 0.9)',
  fieldFar: '#e9c27a',
  fieldNear: '#d49a52',
  trees: ['#e3692b', '#c9412c', '#eab03c'],
  treeTrunk: '#6b4428',
  barn: '#b83a2b',
  barnRoof: '#6e2a22',
  barnTrim: '#f6eddc',
  window: '#6e2a22',
  verge: '#9bb24f',
  vergeDark: '#7c9439',
  dirt: '#b47d45',
  dirtDark: '#94622f',
  fence: '#f4ecdd',
  fenceShade: '#cbbfa8',
  text: 'rgb(110 60 20 / 0.6)',
};

export const NIGHT: Palette = {
  night: true,
  skyTop: '#121838',
  skyBottom: '#3d3666',
  sun: '#f4efd0',
  cloud: 'rgb(170 170 220 / 0.25)',
  fieldFar: '#3c3a58',
  fieldNear: '#322f4a',
  trees: ['#7a3d2c', '#652a28', '#7d5c2e'],
  treeTrunk: '#3a2a22',
  barn: '#5e2526',
  barnRoof: '#3a1a1c',
  barnTrim: '#a59c90',
  window: '#ffd27a',
  verge: '#3f5034',
  vergeDark: '#32402a',
  dirt: '#4f3e33',
  dirtDark: '#3e3028',
  fence: '#c3bcae',
  fenceShade: '#8f887c',
  text: 'rgb(20 16 50 / 0.7)',
};

export interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  feather: boolean;
  spin: number;
}

export interface Fx {
  bits: Bit[];
  /** The running legs' phase. */
  stride: number;
  /** A quick squash on landing. */
  squash: number;
  /** Shake after a hit. */
  shake: number;
  /** "100 m!" labels. */
  labels: { text: string; life: number }[];
  blink: number;
}

export const freshFx = (): Fx => ({ bits: [], stride: 0, squash: 0, shake: 0, labels: [], blink: 0 });

const FEATHERS = ['#7a4520', '#d9822b', '#f3e2b8', '#a8562a'];

/** Dust off the track (or feathers, on a hit). */
export function puff(fx: Fx, x: number, y: number, n: number, spread = 50, feathers = false) {
  for (let i = 0; i < n; i++) {
    const a = feathers ? Math.random() * Math.PI * 2 : Math.PI + (Math.random() - 0.5) * 1.6;
    const v = spread * (0.3 + Math.random() * 0.7);
    fx.bits.push({
      x,
      y,
      vx: Math.cos(a) * v - (feathers ? 0 : 40),
      vy: Math.sin(a) * v - (feathers ? 60 : 20),
      life: 1,
      max: feathers ? 1.1 : 0.45,
      size: feathers ? 3 + Math.random() * 3 : 2 + Math.random() * 3,
      color: feathers ? FEATHERS[Math.floor(Math.random() * FEATHERS.length)]! : 'rgb(214 180 130 / 0.8)',
      feather: feathers,
      spin: Math.random() * Math.PI,
    });
  }
}

export function advanceFx(fx: Fx, dt: number, s: Pick<TrotState, 'phase' | 'speed' | 'ground'>) {
  if (s.phase === 'play') fx.stride += dt * (8 + s.speed / 30);
  fx.squash = Math.max(0, fx.squash - dt * 6);
  fx.shake = Math.max(0, fx.shake - dt * 3);
  fx.blink += dt;
  for (const b of fx.bits) {
    b.life -= dt / b.max;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vy += (b.feather ? 70 : 30) * dt;
    if (b.feather) b.vx *= 1 - dt * 1.5;
    b.spin += dt * (b.feather ? 3 : 0);
  }
  fx.bits = fx.bits.filter((b) => b.life > 0).slice(-140);
  for (const l of fx.labels) l.life -= dt * 0.8;
  fx.labels = fx.labels.filter((l) => l.life > 0);
}

function ellipse(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

/** A number from 0 to 1 for slot `i` of something scrolling, the same every time. */
const hash = (i: number) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** A barn with a silo, the size `k`, standing on `base`. */
function barn(c: CanvasRenderingContext2D, p: Palette, x: number, base: number, k: number) {
  // Silo.
  c.fillStyle = p.night ? '#4a4a5c' : '#c9c2b6';
  c.fillRect(x + 46 * k, base - 52 * k, 16 * k, 52 * k);
  ellipse(c, x + 54 * k, base - 52 * k, 8 * k, 6 * k);
  c.fill();
  // Barn.
  c.fillStyle = p.barn;
  c.beginPath();
  c.moveTo(x, base);
  c.lineTo(x, base - 26 * k);
  c.lineTo(x + 10 * k, base - 38 * k);
  c.lineTo(x + 30 * k, base - 38 * k);
  c.lineTo(x + 40 * k, base - 26 * k);
  c.lineTo(x + 40 * k, base);
  c.closePath();
  c.fill();
  c.strokeStyle = p.barnRoof;
  c.lineWidth = 3 * k;
  c.beginPath();
  c.moveTo(x - 2 * k, base - 25 * k);
  c.lineTo(x + 10 * k, base - 39 * k);
  c.lineTo(x + 30 * k, base - 39 * k);
  c.lineTo(x + 42 * k, base - 25 * k);
  c.stroke();
  // Door with its white cross.
  c.fillStyle = p.barnRoof;
  c.fillRect(x + 12 * k, base - 16 * k, 16 * k, 16 * k);
  c.strokeStyle = p.barnTrim;
  c.lineWidth = 1.5 * k;
  c.strokeRect(x + 12 * k, base - 16 * k, 16 * k, 16 * k);
  c.beginPath();
  c.moveTo(x + 12 * k, base - 16 * k);
  c.lineTo(x + 28 * k, base);
  c.moveTo(x + 28 * k, base - 16 * k);
  c.lineTo(x + 12 * k, base);
  c.stroke();
  // Hayloft window, lit by night.
  c.fillStyle = p.window;
  c.fillRect(x + 16 * k, base - 31 * k, 8 * k, 7 * k);
  if (p.night) {
    c.fillStyle = 'rgb(255 210 122 / 0.18)';
    ellipse(c, x + 20 * k, base - 27 * k, 14 * k, 12 * k);
    c.fill();
  }
}

/** A round autumn tree. */
function tree(c: CanvasRenderingContext2D, p: Palette, x: number, base: number, r: number, color: string) {
  c.fillStyle = p.treeTrunk;
  c.fillRect(x - r * 0.12, base - r * 1.2, r * 0.24, r * 1.2);
  c.fillStyle = color;
  ellipse(c, x, base - r * 1.55, r, r * 0.9);
  c.fill();
  ellipse(c, x - r * 0.55, base - r * 1.25, r * 0.6, r * 0.55);
  c.fill();
  ellipse(c, x + r * 0.55, base - r * 1.3, r * 0.6, r * 0.55);
  c.fill();
  c.fillStyle = 'rgb(255 255 255 / 0.12)';
  ellipse(c, x - r * 0.3, base - r * 1.85, r * 0.4, r * 0.3);
  c.fill();
}

function drawBackground(c: CanvasRenderingContext2D, s: TrotState, p: Palette) {
  const g = c.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, p.skyTop);
  g.addColorStop(1, p.skyBottom);
  c.fillStyle = g;
  c.fillRect(0, 0, WORLD_W, WORLD_H);

  // Sun or moon, low in the sky.
  c.fillStyle = p.night ? 'rgb(244 239 208 / 0.15)' : 'rgb(255 214 110 / 0.3)';
  ellipse(c, 370, 66, 40, 40);
  c.fill();
  c.fillStyle = p.sun;
  ellipse(c, 370, 66, 26, 26);
  c.fill();
  if (p.night) {
    c.fillStyle = 'rgb(200 196 170 / 0.5)';
    for (const [x, y, r] of [[362, 60, 4], [378, 74, 3], [374, 56, 2]] as const) {
      ellipse(c, x, y, r, r);
      c.fill();
    }
    for (let i = 0; i < 26; i++) {
      const x = hash(i) * WORLD_W;
      const y = hash(i + 50) * 130;
      const tw = 0.5 + 0.5 * Math.sin(s.clock / 500 + i * 2.1);
      c.fillStyle = `rgb(255 255 240 / ${0.35 + 0.5 * tw})`;
      ellipse(c, x, y, 1 + hash(i + 99), 1 + hash(i + 99));
      c.fill();
    }
  }

  // Clouds, drifting slowly.
  c.fillStyle = p.cloud;
  const cx = -(s.dist * 0.04 + s.clock * 0.004) % 600;
  for (let i = -1; i < 3; i++) {
    const x = cx + i * 300 + 80;
    const y = 50 + ((i + 3) % 2) * 40;
    ellipse(c, x, y, 30, 12);
    c.fill();
    ellipse(c, x + 20, y - 8, 20, 13);
    c.fill();
    ellipse(c, x - 20, y - 3, 16, 10);
    c.fill();
  }

  // Far fields, rolling, with a barn now and then.
  const horizon = GROUND_Y - 62;
  const far = s.dist * 0.12;
  c.fillStyle = p.fieldFar;
  c.beginPath();
  c.moveTo(0, GROUND_Y);
  for (let x = 0; x <= WORLD_W; x += 8) c.lineTo(x, horizon + Math.sin((x + far) / 90) * 7 + Math.sin((x + far) / 37) * 3);
  c.lineTo(WORLD_W, GROUND_Y);
  c.closePath();
  c.fill();
  const barnEvery = 700;
  for (let i = Math.floor(far / barnEvery) - 1; i <= Math.floor((far + WORLD_W) / barnEvery) + 1; i++) {
    const x = i * barnEvery - far + 120 + hash(i) * 300;
    barn(c, p, x, horizon + 8 + Math.sin((x + far) / 90) * 7, 0.9);
  }

  // A row of autumn trees.
  const mid = s.dist * 0.3;
  const treeEvery = 54;
  for (let i = Math.floor(mid / treeEvery) - 1; i <= Math.floor((mid + WORLD_W) / treeEvery) + 1; i++) {
    if (hash(i + 7) < 0.3) continue;
    const x = i * treeEvery - mid + hash(i + 3) * 30;
    tree(c, p, x, GROUND_Y - 22, 12 + hash(i + 11) * 9, p.trees[Math.floor(hash(i + 5) * 3)]!);
  }

  // Near field: stubble rows of a cut cornfield.
  c.fillStyle = p.fieldNear;
  c.fillRect(0, GROUND_Y - 24, WORLD_W, 24);
  c.strokeStyle = p.night ? 'rgb(0 0 0 / 0.18)' : 'rgb(140 90 40 / 0.35)';
  c.lineWidth = 1.5;
  const near = s.dist * 0.6;
  for (let i = Math.floor(near / 18) - 1; i <= Math.floor((near + WORLD_W) / 18) + 1; i++) {
    const x = i * 18 - near;
    c.beginPath();
    c.moveTo(x, GROUND_Y - 4);
    c.lineTo(x + 3, GROUND_Y - 12 - hash(i) * 6);
    c.stroke();
  }

  // The track: a grassy verge, then dirt with pebbles and leaves going by.
  c.fillStyle = p.dirt;
  c.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
  c.fillStyle = p.verge;
  c.fillRect(0, GROUND_Y - 4, WORLD_W, 7);
  c.fillStyle = p.vergeDark;
  for (let i = Math.floor(s.dist / 10) - 1; i <= Math.floor((s.dist + WORLD_W) / 10) + 1; i++) {
    const x = i * 10 - s.dist;
    c.beginPath();
    c.moveTo(x, GROUND_Y - 3);
    c.lineTo(x + 2, GROUND_Y - 7 - hash(i) * 4);
    c.lineTo(x + 4, GROUND_Y - 3);
    c.fill();
  }
  c.fillStyle = p.dirtDark;
  c.fillRect(0, GROUND_Y + 3, WORLD_W, 2);
  for (let i = Math.floor(s.dist / 26) - 1; i <= Math.floor((s.dist + WORLD_W) / 26) + 1; i++) {
    const x = i * 26 - s.dist + hash(i) * 20;
    const y = GROUND_Y + 12 + hash(i + 40) * (WORLD_H - GROUND_Y - 18);
    if (hash(i + 80) < 0.35) {
      c.fillStyle = p.trees[Math.floor(hash(i + 60) * 3)]!;
      ellipse(c, x, y, 4, 2, hash(i) * 3);
    } else {
      c.fillStyle = p.dirtDark;
      ellipse(c, x, y, 1.5 + hash(i + 20) * 2, 1 + hash(i + 30));
    }
    c.fill();
  }
}

/** Leaves drifting down across the field, made from the clock so they cost nothing. */
function drawLeaves(c: CanvasRenderingContext2D, s: TrotState, p: Palette) {
  const t = s.clock / 1000;
  for (let i = 0; i < 9; i++) {
    const fall = 26 + hash(i) * 20;
    const cycle = (GROUND_Y + 30) / fall;
    const k = (t + hash(i + 9) * cycle) % cycle;
    const y = -10 + k * fall;
    const x = ((hash(i + 3) * WORLD_W - s.dist * 0.7 - k * 20 + Math.sin(t * 1.3 + i) * 14) % (WORLD_W + 40) + WORLD_W + 40) % (WORLD_W + 40) - 20;
    c.fillStyle = p.trees[i % 3]!;
    c.globalAlpha = p.night ? 0.6 : 0.85;
    ellipse(c, x, y, 4.5, 2.2, t * 2 + i);
    c.fill();
  }
  c.globalAlpha = 1;
}

export function shadow(c: CanvasRenderingContext2D, x: number, w: number, lift: number) {
  const k = Math.max(0.35, 1 - lift / 140);
  c.fillStyle = `rgb(40 20 0 / ${0.22 * k})`;
  ellipse(c, x, GROUND_Y + 3, (w / 2) * k, 3.5 * k);
  c.fill();
}

/** A hay bale, its bottom left corner at (x, y). */
function bale(c: CanvasRenderingContext2D, p: Palette, x: number, y: number, w: number, h: number, look: number) {
  const g = c.createLinearGradient(0, y - h, 0, y);
  g.addColorStop(0, p.night ? '#b39a55' : '#f0d06a');
  g.addColorStop(1, p.night ? '#8c7640' : '#d4ab48');
  c.fillStyle = g;
  c.beginPath();
  c.roundRect(x, y - h, w, h, 4);
  c.fill();
  // Straw lines.
  c.strokeStyle = p.night ? 'rgb(60 45 20 / 0.45)' : 'rgb(160 115 30 / 0.55)';
  c.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const ly = y - (h * i) / 4;
    c.beginPath();
    c.moveTo(x + 2, ly + ((look + i) % 2));
    c.lineTo(x + w - 2, ly - ((look + i) % 2));
    c.stroke();
  }
  // Twine.
  c.fillStyle = p.night ? '#6a4a2c' : '#a35d2a';
  c.fillRect(x + w * 0.28, y - h, 2.5, h);
  c.fillRect(x + w * 0.68, y - h, 2.5, h);
  // Tufts on top.
  c.strokeStyle = p.night ? '#b39a55' : '#f3d77a';
  c.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    const tx = x + 4 + ((i * 9 + look * 5) % (w - 8));
    c.beginPath();
    c.moveTo(tx, y - h + 1);
    c.lineTo(tx + (i % 2 ? 3 : -3), y - h - 4);
    c.stroke();
  }
}

function pumpkin(c: CanvasRenderingContext2D, p: Palette, cx: number, y: number, r: number, h: number) {
  const body = p.night ? '#b55e1f' : '#f0892a';
  const rib = p.night ? '#8f4513' : '#cf6a16';
  c.fillStyle = body;
  ellipse(c, cx, y - h / 2, r, h / 2);
  c.fill();
  c.strokeStyle = rib;
  c.lineWidth = 1.6;
  for (const f of [-0.55, 0, 0.55]) {
    ellipse(c, cx + f * r * 0.5, y - h / 2, r * (0.9 - Math.abs(f) * 0.7) * 0.6, h / 2 - 0.5);
    c.stroke();
  }
  c.fillStyle = 'rgb(255 255 255 / 0.16)';
  ellipse(c, cx - r * 0.45, y - h * 0.7, r * 0.22, h * 0.14, -0.5);
  c.fill();
  // Stem and a curl of vine.
  c.fillStyle = p.night ? '#45562a' : '#5f7a2a';
  c.beginPath();
  c.roundRect(cx - 2, y - h - 5, 4, 7, 1.5);
  c.fill();
  c.strokeStyle = p.night ? '#45562a' : '#6f8d33';
  c.lineWidth = 1.2;
  c.beginPath();
  c.arc(cx + 5, y - h - 2, 3, Math.PI, Math.PI * 2.4);
  c.stroke();
}

function fence(c: CanvasRenderingContext2D, p: Palette, x: number, y: number, w: number, h: number) {
  const post = 7;
  c.fillStyle = p.fenceShade;
  c.fillRect(x + 1, y - h + 1, post, h);
  c.fillRect(x + w - post - 1, y - h + 1, post, h);
  c.fillStyle = p.fence;
  // Rails.
  for (const f of [0.22, 0.55, 0.85]) {
    c.fillStyle = p.fenceShade;
    c.fillRect(x, y - h * f + 1.5, w, 4);
    c.fillStyle = p.fence;
    c.fillRect(x, y - h * f, w, 4);
  }
  // Posts with pointed tops.
  for (const px of [x, x + w - post]) {
    c.fillStyle = p.fence;
    c.beginPath();
    c.moveTo(px, y);
    c.lineTo(px, y - h + 3);
    c.lineTo(px + post / 2, y - h - 1);
    c.lineTo(px + post, y - h + 3);
    c.lineTo(px + post, y);
    c.closePath();
    c.fill();
  }
}

/** A hawk swooping in low, facing left (toward Fred), its body centered at (x, y). */
export function hawk(c: CanvasRenderingContext2D, p: Palette, x: number, y: number, flap: number) {
  const brown = p.night ? '#5a3d26' : '#7d522c';
  const dark = p.night ? '#3e2a1b' : '#583720';
  const cream = p.night ? '#bdb3a2' : '#f2ead8';
  const up = Math.sin(flap);
  // Far wing.
  c.fillStyle = dark;
  c.beginPath();
  c.moveTo(x + 2, y - 2);
  c.quadraticCurveTo(x + 10, y - 12 - up * 10, x + 22, y - 16 - up * 14);
  c.quadraticCurveTo(x + 14, y - 4, x + 8, y + 1);
  c.closePath();
  c.fill();
  // Tail.
  c.fillStyle = p.night ? '#7a4530' : '#b4582f';
  c.beginPath();
  c.moveTo(x + 14, y - 2);
  c.lineTo(x + 26, y - 5);
  c.lineTo(x + 26, y + 4);
  c.lineTo(x + 14, y + 3);
  c.closePath();
  c.fill();
  // Body.
  c.fillStyle = brown;
  ellipse(c, x + 2, y, 15, 6.5);
  c.fill();
  c.fillStyle = cream;
  ellipse(c, x + 1, y + 2.5, 10, 3.2);
  c.fill();
  // Head, with a hooked yellow beak.
  c.fillStyle = cream;
  ellipse(c, x - 13, y - 2, 6, 5);
  c.fill();
  c.fillStyle = '#f2b22e';
  c.beginPath();
  c.moveTo(x - 18, y - 3);
  c.quadraticCurveTo(x - 24, y - 2, x - 22, y + 2);
  c.lineTo(x - 18, y);
  c.closePath();
  c.fill();
  c.fillStyle = '#1e140c';
  ellipse(c, x - 14.5, y - 3, 1.4, 1.4);
  c.fill();
  // A fierce brow.
  c.strokeStyle = dark;
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(x - 17, y - 6);
  c.lineTo(x - 12, y - 4.5);
  c.stroke();
  // Near wing.
  c.fillStyle = brown;
  c.beginPath();
  c.moveTo(x - 2, y - 2);
  c.quadraticCurveTo(x + 4, y - 14 - up * 12, x + 18, y - 22 - up * 16);
  c.quadraticCurveTo(x + 12, y - 6 + up * 2, x + 6, y + 2);
  c.closePath();
  c.fill();
  c.strokeStyle = dark;
  c.lineWidth = 1;
  for (const k of [0.45, 0.7]) {
    c.beginPath();
    c.moveTo(x + 2 + k * 6, y - 2);
    c.lineTo(x + 2 + k * 16, y - 6 - (14 + up * 16) * k);
    c.stroke();
  }
}

function drawObstacle(c: CanvasRenderingContext2D, p: Palette, o: Obstacle, dist: number, clock: number) {
  const x = o.at - dist;
  if (x > WORLD_W + 40 || x + o.w < -40) return;
  const y = GROUND_Y + 1;
  if (o.kind === 'hawk') {
    shadow(c, x + o.w / 2, o.w * 0.8, o.lift);
    hawk(c, p, x + o.w / 2 - 2, GROUND_Y - o.lift - o.h / 2 + 2, clock / 70 + o.id);
    return;
  }
  shadow(c, x + o.w / 2, o.w + 6, 0);
  if (o.kind === 'bale') bale(c, p, x, y, o.w, o.h, o.look);
  else if (o.kind === 'stack') {
    bale(c, p, x, y, o.w, 28, o.look);
    bale(c, p, x + 2 + (o.look % 2) * 2, y - 27, o.w - 6, o.h - 27, o.look + 1);
  } else if (o.kind === 'fence') fence(c, p, x, y, o.w, o.h);
  else {
    for (let i = 0; i < o.n; i++) {
      const big = (i + o.look) % 3 === 1;
      pumpkin(c, p, x + 13 + i * 30, y, big ? 13 : 12, big ? o.h : o.h - 3);
    }
  }
}

export interface FredPose {
  /** Feet off the ground. */
  y: number;
  ducking: boolean;
  airborne: boolean;
  hurt: boolean;
  stride: number;
  squash: number;
  /** The idle bob before a run. */
  idle: number;
  blink: boolean;
}

/** Fred, his feet at (x, ground). */
export function drawFred(c: CanvasRenderingContext2D, x: number, ground: number, pose: FredPose, scale = 1) {
  const { ducking: low, airborne, hurt } = pose;
  c.save();
  c.translate(x, ground - pose.y);
  c.scale(scale * (1 + pose.squash * 0.1), scale * (1 - pose.squash * 0.1));
  if (hurt) c.rotate(-0.35);
  else if (airborne) c.rotate(-0.08);
  const bob = !airborne && !hurt ? (pose.idle ? Math.sin(pose.idle / 220) * 1.2 : Math.abs(Math.sin(pose.stride)) * -1.6) : 0;
  const bodyY = (low ? -14 : -21) + bob;
  const bodyRy = low ? 10 : 13.5;

  // Legs: a run cycle, tucked in the air, bent when ducking.
  c.strokeStyle = '#e08a1e';
  c.lineWidth = 3;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const legs = [0, Math.PI];
  for (const off of legs) {
    const ph = pose.stride + off;
    let fx = airborne ? -4 + (off ? 4 : 0) : low ? (off ? 4 : -4) : Math.cos(ph) * 7;
    let fy = airborne ? -6 : low ? 0 : -Math.max(0, Math.sin(ph)) * 5;
    if (pose.idle && !airborne) [fx, fy] = [off ? 3 : -3, 0];
    const hipX = off ? 3 : -3;
    const hipY = bodyY + bodyRy - 3;
    c.beginPath();
    c.moveTo(hipX, hipY);
    c.lineTo((hipX + fx) / 2 + (low ? 4 : 2), (hipY + fy) / 2);
    c.lineTo(fx, fy);
    c.stroke();
    // Toes.
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(fx, fy);
    c.lineTo(fx + 5, fy + 0.5);
    c.moveTo(fx, fy);
    c.lineTo(fx - 3, fy + 1);
    c.stroke();
    c.lineWidth = 3;
  }

  // The tail fan, behind him: banded feathers spread in a half circle.
  const fanX = low ? -12 : -10;
  const fanY = bodyY - (low ? 0 : 3);
  const spread = low ? [-2.95, -2.0] : [-2.75, -0.55];
  const n = 9;
  const len = low ? 19 : 25;
  for (let i = 0; i < n; i++) {
    const a = spread[0]! + ((spread[1]! - spread[0]!) * i) / (n - 1) + (hurt ? Math.sin(i * 3) * 0.15 : 0);
    const fl = len * (i % 2 ? 0.94 : 1);
    const mx = fanX + Math.cos(a) * fl * 0.55;
    const my = fanY + Math.sin(a) * fl * 0.55;
    for (const [k, col] of [[1, '#6b3a1c'], [0.82, '#d9822b'], [0.62, '#8a4a22'], [0.42, '#f1ddb0']] as const) {
      c.fillStyle = col;
      ellipse(c, fanX + Math.cos(a) * fl * 0.55 * k, fanY + Math.sin(a) * fl * 0.55 * k, fl * 0.5 * k, 4.2 * k + 0.6, a);
      c.fill();
    }
    // Pale tip.
    c.fillStyle = '#f6ead0';
    ellipse(c, mx + Math.cos(a) * fl * 0.42, my + Math.sin(a) * fl * 0.42, 3, 2.6, a);
    c.fill();
  }

  // Body: chubby and round.
  const g = c.createRadialGradient(2, bodyY - 5, 2, 0, bodyY, 18);
  g.addColorStop(0, '#9a6a3d');
  g.addColorStop(1, '#5e3a1f');
  c.fillStyle = g;
  ellipse(c, 0, bodyY, 16, bodyRy);
  c.fill();
  // Breast feathers: little scallops.
  c.strokeStyle = 'rgb(40 20 8 / 0.35)';
  c.lineWidth = 1;
  for (const [sx, sy] of [[6, -3], [10, 1], [4, 2], [8, 5]] as const) {
    c.beginPath();
    c.arc(sx, bodyY + sy, 3, 0.1, Math.PI - 0.1);
    c.stroke();
  }
  // Wing.
  c.fillStyle = '#4e2f18';
  ellipse(c, -3, bodyY + 1, 9, bodyRy * 0.62, airborne ? -0.5 : -0.15);
  c.fill();
  c.fillStyle = '#e9d3a4';
  for (let i = 0; i < 3; i++) {
    ellipse(c, -9 + i * 1.5, bodyY + 2 + i * 2.2, 3.4, 1.2, -0.2);
    c.fill();
  }

  // Neck and head: forward and low when ducking.
  const hx = low ? 19 : 13;
  const hy = low ? bodyY - 4 : bodyY - 18;
  c.strokeStyle = '#d9b98f';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(8, bodyY - 6);
  c.quadraticCurveTo(hx - 2, (bodyY - 6 + hy) / 2 + (low ? -3 : 0), hx, hy);
  c.stroke();
  c.fillStyle = '#ebcba0';
  ellipse(c, hx, hy, 7.5, 7);
  c.fill();
  // Beak.
  c.fillStyle = '#f2b22e';
  c.beginPath();
  c.moveTo(hx + 6, hy - 1.5);
  c.lineTo(hx + 12, hy + 0.5);
  c.lineTo(hx + 6, hy + 2.5);
  c.closePath();
  c.fill();
  // Snood over the beak, wattle under the chin.
  c.fillStyle = '#d8342b';
  c.beginPath();
  c.moveTo(hx + 5, hy - 3);
  c.quadraticCurveTo(hx + 10, hy - 2, hx + 9, hy + 5);
  c.quadraticCurveTo(hx + 7, hy + 2, hx + 5, hy - 1);
  c.closePath();
  c.fill();
  ellipse(c, hx + 3, hy + 7, 2.6, 3.6);
  c.fill();
  // Eye.
  if (hurt) {
    c.strokeStyle = '#2b1a0e';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(hx + 0.5, hy - 4);
    c.lineTo(hx + 4.5, hy);
    c.moveTo(hx + 4.5, hy - 4);
    c.lineTo(hx + 0.5, hy);
    c.stroke();
  } else if (pose.blink) {
    c.strokeStyle = '#2b1a0e';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(hx, hy - 2);
    c.lineTo(hx + 5, hy - 2);
    c.stroke();
  } else {
    c.fillStyle = '#2b1a0e';
    ellipse(c, hx + 2.5, hy - 2, 2.2, 2.6);
    c.fill();
    c.fillStyle = '#ffffff';
    ellipse(c, hx + 3.2, hy - 3, 0.9, 1);
    c.fill();
  }
  c.fillStyle = 'rgb(255 120 120 / 0.45)';
  ellipse(c, hx - 2, hy + 2.5, 2.4, 1.6);
  c.fill();
  c.restore();
}

/** Fred's pose in a run, from the rules and the effects. */
export function poseOf(s: TrotState, fx: Fx): FredPose {
  return {
    y: s.y,
    ducking: ducking(s),
    airborne: !s.ground,
    hurt: s.phase === 'over',
    stride: fx.stride,
    squash: fx.squash,
    idle: s.phase === 'ready' ? s.clock : 0,
    blink: fx.blink % 3.4 < 0.12,
  };
}

/**
 * Now and then the scene flips for a stretch: day turns to night (or, in dark mode, night
 * to day) from every FLIP_EVERY metres for FLIP_FOR, fading over FLIP_FADE. It goes by
 * distance, so everyone on the same course sees it at the same place.
 */
export const FLIP_EVERY = 700;
export const FLIP_FOR = 200;
const FLIP_FADE = 25;

/** How far into a flip the scene is, from 0 (the page's own day or night) to 1 (the other). */
export function flipOf(dist: number): number {
  const metres = dist / UNITS_PER_METRE;
  if (metres < FLIP_EVERY) return 0;
  const m = metres % FLIP_EVERY;
  if (m < FLIP_FADE) return m / FLIP_FADE;
  if (m < FLIP_FOR) return 1;
  if (m < FLIP_FOR + FLIP_FADE) return 1 - (m - FLIP_FOR) / FLIP_FADE;
  return 0;
}

/**
 * The farm and the course, without Fred, day or night (flipping by distance): what Quest's
 * TV draws everyone's turkey on. Gives the palette it ended up in.
 */
export function drawFarm(c: CanvasRenderingContext2D, s: TrotState, base: Palette): Palette {
  const flip = flipOf(s.dist);
  const other = base.night ? DAY : NIGHT;
  if (flip < 1) drawBackground(c, s, base);
  if (flip > 0) {
    c.globalAlpha = flip;
    drawBackground(c, s, other);
    c.globalAlpha = 1;
  }
  const p = flip > 0.5 ? other : base;
  for (const o of s.obstacles) drawObstacle(c, p, o, s.dist, s.clock);
  return p;
}

/** The whole scene: the farm, the course, Fred, and the distance in the corner with your best beside it. */
export function draw(el: HTMLCanvasElement | null, s: TrotState, fx: Fx, base: Palette, best = 0) {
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
  if (fx.shake > 0) c.translate((Math.random() - 0.5) * 7 * fx.shake, (Math.random() - 0.5) * 7 * fx.shake);
  const p = drawFarm(c, s, base);

  shadow(c, FRED_X, 30, s.y);
  for (const b of fx.bits) {
    c.save();
    c.globalAlpha = Math.max(0, Math.min(1, b.life));
    c.translate(b.x, b.y);
    c.rotate(b.spin);
    c.fillStyle = b.color;
    ellipse(c, 0, 0, b.size * (b.feather ? 1.6 : 1), b.size * (b.feather ? 0.5 : 1));
    c.fill();
    c.restore();
  }
  drawFred(c, FRED_X, GROUND_Y + 1, poseOf(s, fx));
  if (s.phase === 'over' && s.hitAt !== null && s.t - s.hitAt < 1500) {
    // Stars round his head.
    for (let i = 0; i < 3; i++) {
      const a = s.clock / 160 + (i * Math.PI * 2) / 3;
      c.fillStyle = '#ffe27a';
      star(c, FRED_X + 8 + Math.cos(a) * 14, GROUND_Y - 44 - s.y + Math.sin(a) * 4, 3.5);
    }
  }
  drawLeaves(c, s, p);
  c.restore();

  // The distance, top right, flashing every 100 metres, with your best beside it.
  if (s.phase !== 'ready') {
    c.save();
    c.textAlign = 'right';
    c.lineJoin = 'round';
    c.strokeStyle = p.text;
    const flash = fx.labels.length > 0 && Math.floor(fx.labels[0]!.life * 8) % 2 === 0;
    const text = `${s.score} m`;
    c.font = 'bold 26px system-ui, sans-serif';
    c.lineWidth = 5;
    c.strokeText(text, WORLD_W - 14, 36);
    c.fillStyle = flash ? '#ffe27a' : '#ffffff';
    c.fillText(text, WORLD_W - 14, 36);
    if (best > 0) {
      const at = WORLD_W - 14 - c.measureText(text).width - 14;
      c.font = 'bold 15px system-ui, sans-serif';
      c.lineWidth = 4;
      c.strokeText(`Best ${best} m`, at, 34);
      c.fillStyle = 'rgb(255 255 255 / 0.85)';
      c.fillText(`Best ${best} m`, at, 34);
    }
    c.restore();
  }
}

function star(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
}
