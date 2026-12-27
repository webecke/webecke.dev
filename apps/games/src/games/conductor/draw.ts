/**
 * Conductor's pictures, drawn on a canvas: a toy railway seen from above, by day in light mode
 * and by headlight in dark mode, in each map's own country (meadow, desert, harbor, snow, city).
 * The trains, bridges and tunnels, the signals where trains are about to come in, the ring
 * that shows how long a stopped one will wait, smoke, sparks and the crash.
 */
import { CONDUCTOR_MAPS, type ConductorMap } from '../../../shared/arcade';
import { DECK, MAPS, decksOf, pathOf } from '../../../shared/conductor-maps';
import {
  CAR_LEN,
  HOLD,
  WARNING,
  URGENT,
  WORLD_H,
  WORLD_W,
  carsOf,
  dirAt,
  pointAt,
  tailOf,
  trackOf,
  type Car,
  type Path,
  type Point,
  type StopState,
  type Train,
  type TrainKind,
} from '../../../shared/conductor';

/** What a map's country looks like, by day or night. */
interface Land {
  ground: string;
  patch: string;
  water: string;
  shore: string;
  bed: string;
  /** Trees, cactuses, pines or roofs: the dark side, then the light. */
  plant: string;
  plantTop: string;
  /** Rocks, flowers or other small things. */
  small: string;
  hill: string;
  hillTop: string;
}

const LANDS: Record<ConductorMap, { day: Land; night: Land }> = {
  meadow: {
    day: { ground: '#a9cf7d', patch: '#9cc470', water: '#7cc4dc', shore: '#e6d9a8', bed: '#cdbb9b', plant: '#4f8a45', plantTop: '#6ba657', small: '#fff3c9', hill: '#86b061', hillTop: '#97c070' },
    night: { ground: '#24403a', patch: '#1f3833', water: '#274c69', shore: '#4b5448', bed: '#4c4a4b', plant: '#16302a', plantTop: '#2b5144', small: '#5d7a6b', hill: '#2d4d44', hillTop: '#375b50' },
  },
  mesa: {
    day: { ground: '#eec68c', patch: '#e6b877', water: '#7cc4dc', shore: '#e6d9a8', bed: '#f6e2bd', plant: '#4d8a5b', plantTop: '#6fac74', small: '#c98a5a', hill: '#b9583a', hillTop: '#d27650' },
    night: { ground: '#43303a', patch: '#3b2a34', water: '#274c69', shore: '#4b5448', bed: '#5d4a4c', plant: '#22443a', plantTop: '#33604e', small: '#5f4249', hill: '#6a3338', hillTop: '#834247' },
  },
  harbor: {
    day: { ground: '#b5d5a0', patch: '#a8ca93', water: '#58aecf', shore: '#f0dfae', bed: '#d6c8aa', plant: '#3f8564', plantTop: '#5ba47e', small: '#e4574c', hill: '#86b061', hillTop: '#97c070' },
    night: { ground: '#22403f', patch: '#1d3838', water: '#17466b', shore: '#4f5a55', bed: '#4a4c50', plant: '#14302d', plantTop: '#285048', small: '#a24b4c', hill: '#2d4d44', hillTop: '#375b50' },
  },
  spiral: {
    day: { ground: '#e9f1f6', patch: '#dbe7ef', water: '#9fd0e6', shore: '#ffffff', bed: '#c3c4c6', plant: '#3d7263', plantTop: '#f7fbfd', small: '#a9b8c4', hill: '#a9bac7', hillTop: '#ffffff' },
    night: { ground: '#2c3b55', patch: '#26344c', water: '#24507a', shore: '#51627c', bed: '#4b5162', plant: '#152d38', plantTop: '#8398b0', small: '#475973', hill: '#3d4f6c', hillTop: '#6a7f9d' },
  },
  central: {
    day: { ground: '#cfd3d2', patch: '#c4c9c8', water: '#7cc4dc', shore: '#e6d9a8', bed: '#b9aa97', plant: '#a8614c', plantTop: '#c67b62', small: '#6d9f69', hill: '#9aa19f', hillTop: '#adb4b2' },
    night: { ground: '#262c38', patch: '#212732', water: '#274c69', shore: '#4b5448', bed: '#46434a', plant: '#1a1e28', plantTop: '#343c4e', small: '#29463d', hill: '#363d4b', hillTop: '#434b5a' },
  },
};

interface Palette {
  night: boolean;
  tie: string;
  rail: string;
  shadow: string;
  smoke: string;
  ringBack: string;
}

export const DAY: Palette = {
  night: false,
  tie: '#8a6747',
  rail: '#59606b',
  shadow: 'rgb(30 40 30 / 0.22)',
  smoke: '255 255 255',
  ringBack: 'rgb(255 255 255 / 0.88)',
};

export const NIGHT: Palette = {
  night: true,
  tie: '#30282a',
  rail: '#a3acba',
  shadow: 'rgb(0 0 0 / 0.4)',
  smoke: '190 200 215',
  ringBack: 'rgb(10 18 24 / 0.78)',
};

/** Cars are drawn 26 long and 18 wide, then made the size the rules have them. The rails match. */
const BASE = 26;
const SIZE = CAR_LEN / BASE;

const landOf = (map: ConductorMap, p: Palette) => LANDS[map][p.night ? 'night' : 'day'];

/** Each kind's engine, cars and trim. Its shape and length tell it apart too, not only its color. */
export const COATS: Record<TrainKind, { engine: string; cars: string[]; trim: string; signal: string }> = {
  shunter: { engine: '#f0a92e', cars: ['#7d5a3c'], trim: '#5c3a12', signal: '#d98a12' },
  local: { engine: '#2f6fc4', cars: ['#4b8be0'], trim: '#ffffff', signal: '#2f6fc4' },
  express: { engine: '#f7f4ec', cars: ['#f7f4ec'], trim: '#d2392f', signal: '#d2392f' },
  freight: { engine: '#3b434f', cars: ['#a8472f', '#5b7f4a', '#c08a35', '#6d5a86'], trim: '#e9c35c', signal: '#3b434f' },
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

/** A burst of steam as a train stops, sets off or speeds up. */
export function steam(fx: Fx, s: StopState, id: number, n: number) {
  const t = s.trains.find((o) => o.id === id);
  if (!t) return;
  const at = pointAt(trackOf(s, t.track), t.head - 8);
  for (let i = 0; i < n; i++) bit(fx, at, 45, '255 255 255', 3 + Math.random() * 3, 12, 0.6);
}

export function bang(fx: Fx, at: Point) {
  fx.shake = 1;
  for (let i = 0; i < 26; i++) bit(fx, at, 190, ['255 196 61', '240 110 40', '255 240 190'][i % 3]!, 2 + Math.random() * 4, 0, 0.8);
  for (let i = 0; i < 16; i++) bit(fx, at, 50, '90 90 95', 7 + Math.random() * 7, 16, 1.6);
}

export function across(fx: Fx, track: Path) {
  fx.labels.push({ text: '+1', at: pointAt(track, track.length - 24), life: 1 });
}

export function advanceFx(fx: Fx, dt: number, s: StopState, p: Palette) {
  fx.shake = Math.max(0, fx.shake - dt * 2.2);
  fx.puffIn -= dt;
  if (fx.puffIn <= 0 && s.phase === 'play') {
    fx.puffIn = 0.13;
    for (const t of s.trains) {
      if (t.v < 20 || t.kind === 'express' || t.head <= 0 || t.head > trackOf(s, t.track).length) continue;
      bit(fx, pointAt(trackOf(s, t.track), t.head - 7), 7, p.smoke, 2.5, 8, 0.9);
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

/** A number from 0 to 1 for `i`, the same every time. */
const hash = (i: number) => {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Something standing on the map: where, how big, and a number to vary it by. */
interface Thing {
  x: number;
  y: number;
  r: number;
  i: number;
}

const things = new Map<ConductorMap, Thing[]>();

/** Where a map's trees, rocks and roofs go: scattered, but clear of every track, hill and shore. */
function thingsOn(map: ConductorMap): Thing[] {
  let out = things.get(map);
  if (out) return out;
  out = [];
  const info = MAPS[map];
  const rails = info.lines.flatMap((_, i) => pathOf(map, i, false).points);
  const cell = map === 'central' ? 34 : 27;
  let i = CONDUCTOR_MAPS.indexOf(map) * 1000;
  for (let y = 8; y < WORLD_H; y += cell) {
    for (let x = 8; x < WORLD_W; x += cell) {
      i += 1;
      if (hash(i) < (map === 'mesa' ? 0.35 : 0.12)) continue;
      const at = { x: x + hash(i + 0.3) * cell * 0.7, y: y + hash(i + 0.6) * cell * 0.7, r: 6 + hash(i + 0.9) * 7, i };
      const room = map === 'central' ? at.r * 1.4 + 14 : at.r + 16;
      if (rails.some((q) => Math.hypot(q.x - at.x, q.y - at.y) < room)) continue;
      if (info.hills.some(([hx, hy, w, h]) => Math.hypot((at.x - hx) / (w + 12), (at.y - hy) / (h + 12)) < 1)) continue;
      if (info.water.some(([wx, wy, r]) => Math.hypot(at.x - wx, at.y - wy) < r + at.r + 5)) continue;
      out.push(at);
    }
  }
  things.set(map, out);
  return out;
}

function drawThing(c: CanvasRenderingContext2D, map: ConductorMap, t: Thing, p: Palette, land: Land) {
  const { x, y, r, i } = t;
  const small = hash(i + 0.45) < 0.25;
  if (map === 'central') {
    // Roofs, square to the streets, and a few trees.
    if (small) {
      c.fillStyle = land.small;
      disc(c, x, y, r * 0.8);
      return;
    }
    const [w, h] = [r * (1.7 + hash(i + 0.2) * 0.7), r * (1.7 + hash(i + 0.7) * 0.7)];
    c.fillStyle = p.shadow;
    box(c, x - w / 2 + 4, y - h / 2 + 5, w, h, 2);
    c.fillStyle = hash(i + 0.1) < 0.5 ? land.plant : p.night ? '#222836' : '#8d97a3';
    box(c, x - w / 2, y - h / 2, w, h, 2);
    c.fillStyle = hash(i + 0.1) < 0.5 ? land.plantTop : p.night ? '#3a4356' : '#a9b2bd';
    box(c, x - w / 2 + 2, y - h / 2 + 2, w - 4, h - 4, 1);
    c.fillStyle = p.night ? '#ffd777' : 'rgb(0 0 0 / 0.18)';
    if (p.night ? hash(i + 0.8) < 0.6 : true) c.fillRect(x - 2, y - 2, 4, 4);
    return;
  }
  if (small) {
    c.fillStyle = land.small;
    if (map === 'meadow') for (const [dx, dy] of [[0, 0], [6, 3], [2, 7], [-5, 4]] as const) disc(c, x + dx, y + dy, 1.4);
    else if (map === 'harbor') {
      // A little red-roofed house.
      c.fillStyle = p.shadow;
      c.fillRect(x - 5, y - 3, 14, 11);
      c.fillStyle = land.small;
      c.fillRect(x - 7, y - 6, 14, 11);
      c.fillStyle = 'rgb(0 0 0 / 0.18)';
      c.fillRect(x - 7, y - 0.5, 14, 5.5);
    } else {
      disc(c, x, y, r * 0.55, r * 0.42);
      disc(c, x + r * 0.7, y + 2, r * 0.3, r * 0.25);
    }
    return;
  }
  c.fillStyle = p.shadow;
  if (map === 'mesa') {
    disc(c, x + 3, y + 3, r * 0.6);
    // A cactus from above: a ribbed ball with a flower.
    c.fillStyle = land.plant;
    disc(c, x, y, r * 0.6);
    c.strokeStyle = land.plantTop;
    c.lineWidth = 1.2;
    c.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 4 + i;
      c.moveTo(x - Math.cos(a) * r * 0.5, y - Math.sin(a) * r * 0.5);
      c.lineTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5);
    }
    c.stroke();
    c.fillStyle = p.night ? '#b0607a' : '#f2688f';
    disc(c, x, y, 1.8);
    return;
  }
  disc(c, x + 3, y + 4, r);
  if (map === 'spiral') {
    // A pine from above, snow on top.
    for (const [k, color] of [[1, land.plant], [0.55, land.plantTop]] as const) {
      c.fillStyle = color;
      c.beginPath();
      for (let a = 0; a < 14; a++) {
        const far = r * k * (a % 2 ? 0.68 : 1.08);
        c.lineTo(x + Math.cos((a * Math.PI) / 7 + i) * far, y + Math.sin((a * Math.PI) / 7 + i) * far);
      }
      c.fill();
    }
    return;
  }
  c.fillStyle = land.plant;
  disc(c, x, y, r);
  c.fillStyle = land.plantTop;
  disc(c, x - r * 0.2, y - r * 0.25, r * 0.6);
}

/** Traces a stretch of a track, `side` units off its middle. */
function trace(c: CanvasRenderingContext2D, path: Path, from: number, to: number, side = 0) {
  c.beginPath();
  for (let d = from; ; d = Math.min(to, d + 4)) {
    const [q, dir] = [pointAt(path, d), dirAt(path, d)];
    c.lineTo(q.x - dir.y * side, q.y + dir.x * side);
    if (d >= to) return;
  }
}

function drawBed(c: CanvasRenderingContext2D, path: Path, land: Land, from = -20, to = path.length + 20) {
  trace(c, path, from, to);
  c.strokeStyle = land.bed;
  c.lineWidth = 22 * SIZE;
  c.stroke();
}

function drawRails(c: CanvasRenderingContext2D, path: Path, p: Palette, from = -20, to = path.length + 20) {
  c.strokeStyle = p.tie;
  c.lineWidth = 5;
  c.beginPath();
  for (let d = from + 3; d < to; d += 12) {
    const [q, dir] = [pointAt(path, d), dirAt(path, d)];
    c.moveTo(q.x - dir.y * 11, q.y + dir.x * 11);
    c.lineTo(q.x + dir.y * 11, q.y - dir.x * 11);
  }
  c.stroke();
  c.strokeStyle = p.rail;
  c.lineWidth = 2;
  for (const side of [-6, 6]) {
    trace(c, path, from, to, side);
    c.stroke();
  }
}

/** Everything that stays put: the ground, water, scenery and open tracks. */
function drawLand(c: CanvasRenderingContext2D, map: ConductorMap, open: number, p: Palette) {
  const land = landOf(map, p);
  c.fillStyle = land.ground;
  c.fillRect(0, 0, WORLD_W, WORLD_H);
  c.fillStyle = land.patch;
  for (const [x, y, rx, ry] of [[60, 60, 70, 40], [310, 110, 60, 34], [190, 210, 60, 26], [60, 380, 50, 40], [300, 420, 80, 50]] as const) disc(c, x, y, rx, ry);
  c.fillStyle = land.shore;
  for (const [x, y, r] of MAPS[map].water) disc(c, x, y, r + 6);
  c.fillStyle = land.water;
  for (const [x, y, r] of MAPS[map].water) disc(c, x, y, r);
  if (map === 'harbor') {
    for (const [x, y, a] of [[24, 292, 0.5], [334, 300, 2.4]] as const) {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(-10, -4);
      c.quadraticCurveTo(6, -6, 12, 0);
      c.quadraticCurveTo(6, 6, -10, 4);
      c.fill();
      c.fillStyle = '#c0563d';
      c.fillRect(-7, -2, 9, 4);
      c.restore();
    }
  }
  const paths = MAPS[map].lines.map((_, i) => pathOf(map, i, false));
  // Where a track will open later, the ground is already cleared.
  c.globalAlpha = 0.3;
  for (const path of paths.slice(open)) drawBed(c, path, land);
  c.globalAlpha = 1;
  for (const t of thingsOn(map)) drawThing(c, map, t, p, land);
  for (const path of paths.slice(0, open)) drawBed(c, path, land);
  for (const path of paths.slice(0, open)) drawRails(c, path, p);
}

const inHill = (map: ConductorMap, x: number, y: number) => MAPS[map].hills.some(([hx, hy, w, h]) => Math.hypot((x - hx) / w, (y - hy) / h) < 1);

/** The hills, over the trains, with a dark mouth where each open track goes in. */
function drawHills(c: CanvasRenderingContext2D, map: ConductorMap, open: number, p: Palette) {
  const land = landOf(map, p);
  for (const [x, y, w, h] of MAPS[map].hills) {
    c.fillStyle = p.shadow;
    disc(c, x + 5, y + 7, w, h);
    c.fillStyle = land.hill;
    disc(c, x, y, w, h);
    c.fillStyle = land.hillTop;
    disc(c, x - 3, y - 4, w * 0.68, h * 0.62);
    c.fillStyle = land.hill;
    disc(c, x + 2, y - 2, w * 0.3, h * 0.24);
  }
  for (let i = 0; i < open; i++) {
    const path = pathOf(map, i, false);
    for (let k = 1; k < path.points.length; k++) {
      const [a, b] = [path.points[k - 1]!, path.points[k]!];
      const goesIn = inHill(map, b.x, b.y);
      if (inHill(map, a.x, a.y) === goesIn) continue;
      const dir = path.dirs[k]!;
      c.save();
      c.translate(b.x, b.y);
      c.rotate(Math.atan2(dir.y, dir.x) + (goesIn ? 0 : Math.PI));
      c.fillStyle = p.night ? '#8d8078' : '#efe0c8';
      box(c, -5, -18, 9, 36, 3);
      c.fillStyle = '#1b1719';
      box(c, -5, -14, 6, 28, 2);
      c.restore();
    }
  }
}

const lands = new Map<string, HTMLCanvasElement>();

/** The part that stays put, drawn once for each look and kept. */
function landFor(map: ConductorMap, open: number, p: Palette, scale: number): HTMLCanvasElement {
  const key = `${map}:${open}:${p.night}:${scale.toFixed(3)}`;
  let el = lands.get(key);
  if (el) return el;
  // Only the last few: a resize or a new track makes new ones.
  if (lands.size > 12) lands.clear();
  el = document.createElement('canvas');
  el.width = Math.round(WORLD_W * scale);
  el.height = Math.round(WORLD_H * scale);
  const c = el.getContext('2d');
  if (c) {
    c.setTransform(scale, 0, 0, scale, 0, 0);
    drawLand(c, map, open, p);
  }
  lands.set(key, el);
  return el;
}

function box(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[]) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

/** One car of a train, in its place. */
function drawCar(c: CanvasRenderingContext2D, s: StopState, t: Train, i: number, car: Car, p: Palette) {
  const coat = COATS[t.kind];
  c.save();
  c.translate(car.x, car.y);
  c.rotate(Math.atan2(car.dir.y, car.dir.x));
  c.scale(SIZE, SIZE);
  // One that's about to go again shudders.
  if (t.hold > 0 && t.hold < URGENT && s.phase === 'play') c.translate(0, Math.sin(s.clock / 18) * 0.8);
  if (p.night && i === 0) {
    const g = c.createLinearGradient(12, 0, 72, 0);
    g.addColorStop(0, 'rgb(255 236 170 / 0.5)');
    g.addColorStop(1, 'rgb(255 236 170 / 0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(12, -4);
    c.lineTo(72, -20);
    c.lineTo(72, 20);
    c.lineTo(12, 4);
    c.fill();
  }
  if (t.boosted && i === t.cars - 1) {
    c.strokeStyle = p.night ? 'rgb(255 255 255 / 0.4)' : 'rgb(255 255 255 / 0.8)';
    c.lineWidth = 2;
    c.beginPath();
    for (const y of [-7, 0, 7]) {
      const from = -18 - ((s.clock / 6 + y * 9 + 140) % 14);
      c.moveTo(from, y);
      c.lineTo(from - 13, y);
    }
    c.stroke();
  }
  const x = -BASE / 2;
  c.fillStyle = p.shadow;
  box(c, x + 2, -6, BASE, 18, 4);
  // The coupling to the car in front.
  c.fillStyle = '#2a2d33';
  if (i > 0) c.fillRect(BASE / 2 - 2, -1.5, 7, 3);
  if (i === 0) drawEngine(c, t, x);
  else {
    c.fillStyle = coat.cars[(i + t.look) % coat.cars.length]!;
    // An express ends as it starts, with a rounded nose.
    box(c, x, -9, BASE, 18, t.kind === 'express' && i === t.cars - 1 ? [9, 3, 3, 9] : 3);
    if (t.kind === 'freight' || t.kind === 'shunter') {
      c.fillStyle = 'rgb(0 0 0 / 0.22)';
      box(c, x + 3, -6, BASE - 6, 12, 2);
      c.fillStyle = 'rgb(255 255 255 / 0.18)';
      for (let k = 0; k < 3; k++) c.fillRect(x + 6 + k * 6, -6, 2, 12);
    } else {
      c.fillStyle = coat.trim;
      c.fillRect(x + 2, t.kind === 'express' ? -3 : -1, BASE - 4, t.kind === 'express' ? 6 : 2);
      c.fillStyle = p.night ? '#ffdf8a' : '#26435f';
      for (const y of [-7.5, 5.5]) for (let k = 0; k < 3; k++) c.fillRect(x + 4 + k * 7, y, 4, 2);
    }
  }
  c.restore();
}

/** Every train, under and over the bridges and through the hills. */
function drawTrains(c: CanvasRenderingContext2D, s: StopState, p: Palette) {
  const land = landOf(s.map, p);
  const decks = decksOf(s.map, s.flips).filter((d) => d.over < s.open && d.under < s.open);
  const all = s.trains.filter((t) => t.head > 0 && tailOf(t) < trackOf(s, t.track).length).flatMap((t) => carsOf(s, t).map((car, i) => ({ t, i, car })).reverse());
  const above = (o: (typeof all)[number]) => decks.some((d) => d.over === o.t.track && Math.abs(o.car.d - d.d) < DECK + 6);
  for (const o of all) if (!above(o)) drawCar(c, s, o.t, o.i, o.car, p);
  for (const d of decks) {
    const path = trackOf(s, d.over);
    const [from, to] = [d.d - DECK, d.d + DECK];
    trace(c, path, from, to);
    c.save();
    c.translate(3, 5);
    c.strokeStyle = p.shadow;
    c.lineWidth = 36;
    trace(c, path, from, to);
    c.stroke();
    c.restore();
    trace(c, path, from, to);
    c.strokeStyle = p.night ? '#8b8790' : '#8f8478';
    c.lineWidth = 34;
    c.stroke();
    drawBed(c, path, land, from, to);
    drawRails(c, path, p, from, to);
  }
  for (const o of all) if (above(o)) drawCar(c, s, o.t, o.i, o.car, p);
  if (!MAPS[s.map].hills.length) return;
  drawHills(c, s.map, s.open, p);
  // What's in a tunnel shows faintly, so nothing's a guess.
  c.globalAlpha = 0.38;
  for (const o of all) if (inHill(s.map, o.car.x, o.car.y)) drawCar(c, s, o.t, o.i, o.car, p);
  c.globalAlpha = 1;
}

function drawEngine(c: CanvasRenderingContext2D, t: Train, x: number) {
  const coat = COATS[t.kind];
  c.fillStyle = coat.engine;
  box(c, x, -9, BASE, 18, t.kind === 'express' ? [3, 12, 12, 3] : [3, 6, 6, 3]);
  c.fillStyle = coat.trim;
  if (t.kind === 'express') c.fillRect(x, -3, BASE - 4, 6);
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
  c.fillRect(x + BASE - 3, -6, 2, 3);
  c.fillRect(x + BASE - 3, 3, 2, 3);
}

/** On a stopped train's engine: a ring that runs down until it goes again by itself. */
function drawRing(c: CanvasRenderingContext2D, s: StopState, t: Train, p: Palette) {
  const at = carsOf(s, t)[0]!;
  // Just stopped as it came in, its engine is half off the map: keep the ring on it.
  const [x, y] = [Math.max(16, Math.min(WORLD_W - 16, at.x)), Math.max(16, Math.min(WORLD_H - 16, at.y))];
  const soon = t.hold < URGENT;
  const r = 14 + (soon ? 1.5 * (1 + Math.sin(s.clock / 60)) : 0);
  c.fillStyle = p.ringBack;
  disc(c, x, y, r);
  c.strokeStyle = soon ? CALM : WARN;
  c.lineWidth = 4;
  c.beginPath();
  c.arc(x, y, r - 2, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * t.hold) / HOLD);
  c.stroke();
  // Two bars: it's paused.
  c.fillStyle = soon ? CALM : WARN;
  c.fillRect(x - 4.5, y - 5, 3, 10);
  c.fillRect(x + 1.5, y - 5, 3, 10);
}

/** At the edge where a train is about to come in: a blinking lamp the color of its engine, with its way on it. */
function drawSignal(c: CanvasRenderingContext2D, s: StopState, t: Train, p: Palette) {
  const track = trackOf(s, t.track);
  const [at, dir] = [pointAt(track, 15), dirAt(track, 15)];
  // Nearer means brighter and quicker.
  const near = Math.max(0, Math.min(1, 1 + t.head / (t.top * WARNING)));
  const r = 10 + 3 * near;
  c.globalAlpha = 0.65 + 0.35 * Math.sin(s.clock / (150 - 70 * near));
  c.fillStyle = p.ringBack;
  disc(c, at.x, at.y, r + 3);
  c.fillStyle = COATS[t.kind].signal;
  disc(c, at.x, at.y, r);
  c.save();
  c.translate(at.x, at.y);
  c.rotate(Math.atan2(dir.y, dir.x));
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(7, 0);
  c.lineTo(-4, -6);
  c.lineTo(-4, 6);
  c.fill();
  c.restore();
  c.globalAlpha = 1;
}

/** Beside where each track's trains come in: its number, for people with a keyboard. */
function drawKeys(c: CanvasRenderingContext2D, s: StopState, p: Palette) {
  for (let i = 0; i < s.open; i++) {
    const [at, dir] = [pointAt(trackOf(s, i), 11), dirAt(trackOf(s, i), 11)];
    const [x, y] = [at.x - dir.y * 21, at.y + dir.x * 21];
    c.fillStyle = p.ringBack;
    disc(c, x, y, 8);
    c.fillStyle = p.night ? '#e8f4ec' : '#1d4433';
    text(c, String(i + 1), x, y + 0.5, 11);
  }
}

function text(c: CanvasRenderingContext2D, words: string, x: number, y: number, size: number) {
  c.font = `800 ${size}px Inter, system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(words, x, y);
}

/** Draws the lot. `keys` shows each track's number key where its trains come in, for people with a keyboard. */
export function draw(el: HTMLCanvasElement | null, s: StopState, fx: Fx, p: Palette, keys: boolean) {
  if (!el) return;
  const w = el.clientWidth;
  const h = el.clientHeight;
  // Not laid out yet.
  if (!w || !h) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
  }
  const c = el.getContext('2d');
  if (!c) return;
  const k = (w / WORLD_W) * dpr;
  c.setTransform(k, 0, 0, k, 0, 0);
  // The page behind shows at the edges in a shake otherwise.
  c.fillStyle = landOf(s.map, p).ground;
  c.fillRect(0, 0, WORLD_W, WORLD_H);
  c.save();
  if (fx.shake > 0) c.translate((Math.random() - 0.5) * 9 * fx.shake, (Math.random() - 0.5) * 9 * fx.shake);
  c.drawImage(landFor(s.map, s.open, p, k), 0, 0, WORLD_W, WORLD_H);
  for (const [i, left] of fx.flash) {
    trace(c, trackOf(s, i), 0, trackOf(s, i).length);
    c.strokeStyle = `rgb(255 214 90 / ${0.3 + 0.25 * Math.sin(left * 10)})`;
    c.lineWidth = 29;
    c.stroke();
  }
  drawTrains(c, s, p);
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
  // Over everything, so nothing going by hides one that's about to go, or come.
  if (s.phase === 'play') {
    if (keys) drawKeys(c, s, p);
    for (const t of s.trains) {
      if (t.hold > 0) drawRing(c, s, t, p);
      else if (t.head <= 0) drawSignal(c, s, t, p);
    }
  }
  for (const l of fx.labels) {
    c.globalAlpha = Math.min(1, l.life * 1.5);
    c.fillStyle = p.night ? '#ffe08a' : '#14502f';
    text(c, l.text, Math.max(16, Math.min(WORLD_W - 16, l.at.x)), Math.max(16, Math.min(WORLD_H - 12, l.at.y)) - 18 * (1 - l.life), 17);
    c.globalAlpha = 1;
  }
  c.restore();
}
