/**
 * Whistle Stop's pictures, drawn on a canvas: a toy railway seen from above, on a green
 * afternoon in light mode and under lamps at night in dark mode. The trains, the ring that
 * shows how long one will wait, smoke, sparks and the crash.
 */
import {
  CAR_GAP,
  CAR_LEN,
  STOP_AT,
  URGENT,
  WORLD_H,
  WORLD_W,
  pointAt,
  tailOf,
  waitLeft,
  type Point,
  type StopState,
  type Track,
  type Train,
  type TrainKind,
} from '../../../shared/whistlestop';

interface Palette {
  night: boolean;
  grass: string;
  patch: string;
  tree: string;
  treeTop: string;
  water: string;
  shore: string;
  bed: string;
  tie: string;
  rail: string;
  shadow: string;
  smoke: string;
  ringBack: string;
}

export const DAY: Palette = {
  night: false,
  grass: '#a9cf7d',
  patch: '#9cc470',
  tree: '#4f8a45',
  treeTop: '#6ba657',
  water: '#7cc4dc',
  shore: '#e6d9a8',
  bed: '#cdbb9b',
  tie: '#8a6747',
  rail: '#59606b',
  shadow: 'rgb(30 50 20 / 0.25)',
  smoke: '255 255 255',
  ringBack: 'rgb(255 255 255 / 0.85)',
};

export const NIGHT: Palette = {
  night: true,
  grass: '#24403a',
  patch: '#1f3833',
  tree: '#16302a',
  treeTop: '#2b5144',
  water: '#274c69',
  shore: '#4b5448',
  bed: '#4c4a4b',
  tie: '#30282a',
  rail: '#a3acba',
  shadow: 'rgb(0 0 0 / 0.4)',
  smoke: '190 200 215',
  ringBack: 'rgb(10 22 24 / 0.75)',
};

/** Each kind's engine, cars and trim. Its shape and length tell it apart too, not only its color. */
export const COATS: Record<TrainKind, { engine: string; cars: string[]; trim: string }> = {
  shunter: { engine: '#f0a92e', cars: ['#7d5a3c'], trim: '#5c3a12' },
  local: { engine: '#2f6fc4', cars: ['#4b8be0'], trim: '#ffffff' },
  express: { engine: '#f7f4ec', cars: ['#f7f4ec'], trim: '#d2392f' },
  freight: { engine: '#3b434f', cars: ['#a8472f', '#5b7f4a', '#c08a35', '#6d5a86'], trim: '#e9c35c' },
};

const WARN = '#e5383b';
const CALM = '#1f9d63';

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  grow: number;
  life: number;
  max: number;
  /** "r g b", so it can fade. */
  color: string;
}

export interface Fx {
  bits: Bit[];
  shake: number;
  /** "+1" where a train left. */
  labels: { text: string; at: Point; life: number }[];
  /** When each track opened, so it can flash (seconds left). */
  flash: Map<number, number>;
  puffIn: number;
}

export const freshFx = (): Fx => ({ bits: [], shake: 0, labels: [], flash: new Map(), puffIn: 0 });

function bit(fx: Fx, at: Point, speed: number, color: string, size: number, grow: number, max: number) {
  const a = Math.random() * Math.PI * 2;
  const v = speed * (0.3 + Math.random() * 0.7);
  fx.bits.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size, grow, life: 1, max, color });
}

/** A burst of steam as a train sets off or speeds up. */
export function steam(fx: Fx, s: StopState, id: number, n: number) {
  const t = s.trains.find((o) => o.id === id);
  if (!t) return;
  const at = pointAt(s.tracks[t.track]!, t.head - 8);
  for (let i = 0; i < n; i++) bit(fx, at, 45, '255 255 255', 3 + Math.random() * 3, 12, 0.6);
}

export function bang(fx: Fx, at: Point) {
  fx.shake = 1;
  for (let i = 0; i < 26; i++) bit(fx, at, 190, ['255 196 61', '240 110 40', '255 240 190'][i % 3]!, 2 + Math.random() * 4, 0, 0.8);
  for (let i = 0; i < 16; i++) bit(fx, at, 50, '90 90 95', 7 + Math.random() * 7, 16, 1.6);
}

export function across(fx: Fx, track: Track) {
  fx.labels.push({ text: '+1', at: pointAt(track, track.length - 24), life: 1 });
}

export function advanceFx(fx: Fx, dt: number, s: StopState, p: Palette) {
  fx.shake = Math.max(0, fx.shake - dt * 2.2);
  fx.puffIn -= dt;
  if (fx.puffIn <= 0 && s.phase === 'play') {
    fx.puffIn = 0.13;
    for (const t of s.trains) {
      if (t.state !== 'going' || t.kind === 'express' || t.head > s.tracks[t.track]!.length) continue;
      bit(fx, pointAt(s.tracks[t.track]!, t.head - 7), 7, p.smoke, 2.5, 8, 0.9);
    }
  }
  for (const b of fx.bits) {
    b.life -= dt / b.max;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.size += b.grow * dt;
    b.vx *= 1 - dt * 1.8;
    b.vy *= 1 - dt * 1.8;
  }
  fx.bits = fx.bits.filter((b) => b.life > 0).slice(-220);
  for (const l of fx.labels) l.life -= dt * 1.2;
  fx.labels = fx.labels.filter((l) => l.life > 0);
  for (const [track, left] of fx.flash) {
    if (left <= dt) fx.flash.delete(track);
    else fx.flash.set(track, left - dt);
  }
}

function disc(c: CanvasRenderingContext2D, x: number, y: number, r: number, ry = r) {
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
  c.fill();
}

/** Trees and a pond, in the gaps the six tracks leave. */
const TREES: readonly [number, number, number][] = [
  [30, 40, 13], [58, 62, 10], [24, 88, 9], [84, 26, 9], [176, 36, 12], [206, 62, 9], [160, 84, 9], [216, 108, 10], [300, 30, 11], [332, 24, 8],
  [40, 200, 11], [70, 188, 8], [308, 200, 13], [336, 184, 9], [326, 282, 10], [294, 296, 11], [34, 284, 11], [62, 274, 8], [186, 372, 12],
  [214, 392, 9], [170, 440, 11], [200, 456, 9], [302, 380, 13], [334, 404, 10], [286, 448, 9], [326, 452, 12], [76, 448, 10], [36, 458, 9],
];

function drawGround(c: CanvasRenderingContext2D, p: Palette) {
  c.fillStyle = p.grass;
  c.fillRect(-10, -10, WORLD_W + 20, WORLD_H + 20);
  c.fillStyle = p.patch;
  for (const [x, y, rx, ry] of [[60, 60, 70, 40], [310, 110, 60, 34], [190, 210, 60, 26], [60, 380, 50, 40], [300, 420, 80, 50]] as const) disc(c, x, y, rx, ry);
  c.fillStyle = p.shore;
  disc(c, 312, 420, 32, 20);
  c.fillStyle = p.water;
  disc(c, 312, 420, 27, 16);
  for (const [x, y, r] of TREES) {
    // Nothing grows in the pond.
    if (Math.hypot((x - 312) / 36, (y - 420) / 25) < 1) continue;
    c.fillStyle = p.shadow;
    disc(c, x + 3, y + 4, r);
    c.fillStyle = p.tree;
    disc(c, x, y, r);
    c.fillStyle = p.treeTop;
    disc(c, x - r * 0.2, y - r * 0.25, r * 0.6);
  }
}

/** Runs `paint` with x along the track from its start and y across it. */
function onTrack(c: CanvasRenderingContext2D, t: Track, paint: () => void) {
  c.save();
  c.translate(t.from.x, t.from.y);
  c.rotate(Math.atan2(t.dir.y, t.dir.x));
  paint();
  c.restore();
}

function drawTracks(c: CanvasRenderingContext2D, s: StopState, fx: Fx, p: Palette) {
  const open = s.tracks.slice(0, s.open);
  for (const t of open) onTrack(c, t, () => {
    c.fillStyle = p.bed;
    c.fillRect(-20, -11, t.length + 40, 22);
  });
  for (const t of open) onTrack(c, t, () => {
    c.fillStyle = p.tie;
    for (let x = -18; x < t.length + 20; x += 10) c.fillRect(x, -9, 4, 18);
  });
  for (const [i, t] of open.entries()) onTrack(c, t, () => {
    c.fillStyle = p.rail;
    c.fillRect(-20, -6, t.length + 40, 2);
    c.fillRect(-20, 4, t.length + 40, 2);
    const flash = fx.flash.get(i);
    if (flash) {
      c.fillStyle = `rgb(255 214 90 / ${0.25 + 0.25 * Math.sin(flash * 10)})`;
      c.fillRect(-20, -12, t.length + 40, 24);
    }
  });
}

function box(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

function drawTrain(c: CanvasRenderingContext2D, s: StopState, t: Train, p: Palette) {
  const coat = COATS[t.kind];
  onTrack(c, s.tracks[t.track]!, () => {
    // In front of a waiting or crashed train nothing shudders; one about to go does.
    const jitter = t.state === 'waiting' && waitLeft(t) < URGENT && s.phase === 'play' ? Math.sin(s.clock / 18) * 0.8 : 0;
    c.translate(t.head, jitter);
    if (p.night) {
      const g = c.createLinearGradient(0, 0, 60, 0);
      g.addColorStop(0, 'rgb(255 236 170 / 0.5)');
      g.addColorStop(1, 'rgb(255 236 170 / 0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-2, -4);
      c.lineTo(60, -20);
      c.lineTo(60, 20);
      c.lineTo(-2, 4);
      c.fill();
    }
    if (t.boosted) {
      c.strokeStyle = p.night ? 'rgb(255 255 255 / 0.4)' : 'rgb(255 255 255 / 0.75)';
      c.lineWidth = 2;
      c.beginPath();
      for (const y of [-7, 0, 7]) {
        const from = -t.len - 5 - ((s.clock / 6 + y * 9) % 14);
        c.moveTo(from, y);
        c.lineTo(from - 14, y);
      }
      c.stroke();
    }
    c.fillStyle = p.shadow;
    box(c, -t.len + 2, -6, t.len, 18, 5);
    c.fillStyle = '#2a2d33';
    c.fillRect(-t.len + 6, -1.5, t.len - 12, 3);
    for (let i = t.cars - 1; i >= 0; i--) {
      const x = -(i + 1) * CAR_LEN - i * CAR_GAP;
      if (i === 0) drawEngine(c, t, x);
      else {
        c.fillStyle = coat.cars[(i + t.look) % coat.cars.length]!;
        // An express ends as it starts, with a rounded nose.
        box(c, x, -9, CAR_LEN, 18, t.kind === 'express' && i === t.cars - 1 ? [9, 3, 3, 9] : 3);
        if (t.kind === 'freight' || t.kind === 'shunter') {
          c.fillStyle = 'rgb(0 0 0 / 0.22)';
          box(c, x + 3, -6, CAR_LEN - 6, 12, 2);
          c.fillStyle = 'rgb(255 255 255 / 0.18)';
          for (let k = 0; k < 3; k++) c.fillRect(x + 6 + k * 6, -6, 2, 12);
        } else {
          c.fillStyle = coat.trim;
          c.fillRect(x + 2, t.kind === 'express' ? -3 : -1, CAR_LEN - 4, t.kind === 'express' ? 6 : 2);
          c.fillStyle = p.night ? '#ffdf8a' : '#26435f';
          for (const y of [-7.5, 5.5]) for (let k = 0; k < 3; k++) c.fillRect(x + 4 + k * 7, y, 4, 2);
        }
      }
    }
  });
}

function drawEngine(c: CanvasRenderingContext2D, t: Train, x: number) {
  const coat = COATS[t.kind];
  c.fillStyle = coat.engine;
  box(c, x, -9, CAR_LEN, 18, t.kind === 'express' ? [3, 12, 12, 3] : [3, 6, 6, 3]);
  c.fillStyle = coat.trim;
  if (t.kind === 'express') c.fillRect(x, -3, CAR_LEN - 4, 6);
  else c.fillRect(x + 1, -9, 3, 18);
  c.fillStyle = '#1d2a38';
  if (t.kind === 'express') box(c, x + 15, -5, 5, 10, 2);
  else {
    box(c, x + 6, -6, 7, 12, 2);
    // The chimney.
    c.fillStyle = coat.trim;
    disc(c, x + 19, 0, 3.6);
    c.fillStyle = '#1d2a38';
    disc(c, x + 19, 0, 2);
  }
  c.fillStyle = '#fff2b0';
  c.fillRect(x + CAR_LEN - 3, -6, 2, 3);
  c.fillRect(x + CAR_LEN - 3, 3, 2, 3);
}

/** In front of a waiting train: a ring that runs down until it goes by itself, with its way in the middle. */
function drawRing(c: CanvasRenderingContext2D, s: StopState, t: Train, p: Palette, keys: boolean) {
  const at = pointAt(s.tracks[t.track]!, STOP_AT + 19);
  const left = Math.max(0, waitLeft(t) / t.patience);
  const soon = waitLeft(t) < URGENT;
  const r = 12 + (soon ? 1.5 * (1 + Math.sin(s.clock / 70)) : 0);
  c.fillStyle = p.ringBack;
  disc(c, at.x, at.y, r);
  c.strokeStyle = soon ? WARN : CALM;
  c.lineWidth = 3.5;
  c.beginPath();
  c.arc(at.x, at.y, r - 1.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
  c.stroke();
  c.fillStyle = soon ? WARN : p.night ? '#e8f4ec' : '#1d4433';
  if (soon || keys) return text(c, keys ? String(t.track + 1) : '!', at.x, at.y + 0.5, 13);
  const d = s.tracks[t.track]!.dir;
  c.save();
  c.translate(at.x, at.y);
  c.rotate(Math.atan2(d.y, d.x));
  c.beginPath();
  c.moveTo(6, 0);
  c.lineTo(-3.5, -5);
  c.lineTo(-3.5, 5);
  c.fill();
  c.restore();
}

function text(c: CanvasRenderingContext2D, words: string, x: number, y: number, size: number) {
  c.font = `800 ${size}px Inter, system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(words, x, y);
}

/** Draws the lot. `keys` shows each track's number key on its ring, for people with a keyboard. */
export function draw(el: HTMLCanvasElement | null, s: StopState, fx: Fx, p: Palette, keys: boolean) {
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
  const k = (w / WORLD_W) * dpr;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.save();
  if (fx.shake > 0) c.translate((Math.random() - 0.5) * 9 * fx.shake, (Math.random() - 0.5) * 9 * fx.shake);
  drawGround(c, p);
  drawTracks(c, s, fx, p);
  for (const t of s.trains) if (t.head > 0 && tailOf(t) < s.tracks[t.track]!.length) drawTrain(c, s, t, p);
  if (s.crash) {
    c.strokeStyle = WARN;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(s.crash.at.x, s.crash.at.y, 24 + 3 * Math.sin(s.clock / 120), 0, Math.PI * 2);
    c.stroke();
  }
  for (const b of fx.bits) {
    c.fillStyle = `rgb(${b.color} / ${Math.max(0, b.life) * 0.7})`;
    disc(c, b.x, b.y, b.size);
  }
  // Over everything, so a train going by never hides one that's about to leave.
  if (s.phase === 'play') for (const t of s.trains) if (t.state === 'waiting') drawRing(c, s, t, p, keys);
  for (const l of fx.labels) {
    c.globalAlpha = Math.min(1, l.life * 1.5);
    c.fillStyle = p.night ? '#ffe08a' : '#14502f';
    text(c, l.text, Math.max(16, Math.min(WORLD_W - 16, l.at.x)), Math.max(16, Math.min(WORLD_H - 12, l.at.y)) - 18 * (1 - l.life), 17);
    c.globalAlpha = 1;
  }
  c.restore();
}
