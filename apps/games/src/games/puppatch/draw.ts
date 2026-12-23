/**
 * Puppy Patch on a canvas: the meadow, the dirt path, garden spots, baby puppies,
 * locked baskets, backyard pests and the Cozy Doghouse. Rules live in shared/puppatch.ts.
 */
import {
  PATH_HALF,
  WORLD_H,
  WORLD_W,
  basketAt,
  gameLayout,
  pathPoint,
  puppyAt,
  puppyRange,
  spotById,
  type Basket,
  type Breed,
  type Enemy,
  type Game,
  type Puppy,
} from '../../../shared/puppatch';

export interface Palette {
  sky: string;
  grass: string;
  grassDark: string;
  path: string;
  pathEdge: string;
  tree: string;
  treeDark: string;
  flower: string[];
  ring: string;
  night: boolean;
}

export const DAY: Palette = {
  sky: '#9fd4ff',
  grass: '#8ed06a',
  grassDark: '#6fb34e',
  path: '#d2a36a',
  pathEdge: '#b8844a',
  tree: '#3f8a3a',
  treeDark: '#2d682c',
  flower: ['#ffffff', '#ff9ec0', '#ffd166', '#c9a7ff'],
  ring: '#6a9a48',
  night: false,
};

export const NIGHT: Palette = {
  sky: '#1b2448',
  grass: '#2d4a38',
  grassDark: '#243c2e',
  path: '#8a6840',
  pathEdge: '#6a4e2e',
  tree: '#1e3d28',
  treeDark: '#163020',
  flower: ['#dfe8ff', '#f0a0c0', '#ffe08a', '#c4b0ff'],
  ring: '#4a6a48',
  night: true,
};

export interface ShotFx {
  x: number;
  y: number;
  tx: number;
  ty: number;
  life: number;
  breed: Breed;
}

export interface Burst {
  x: number;
  y: number;
  life: number;
  color: string;
}

export interface Label {
  x: number;
  y: number;
  text: string;
  life: number;
}

export interface Fx {
  shots: ShotFx[];
  bursts: Burst[];
  labels: Label[];
  pulse: number;
}

export const freshFx = (): Fx => ({ shots: [], bursts: [], labels: [], pulse: 0 });

export function puff(fx: Fx, x: number, y: number, color: string, n = 10) {
  for (let i = 0; i < n; i++) fx.bursts.push({ x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10, life: 0.45 + Math.random() * 0.25, color });
}

export function advanceFx(fx: Fx, dt: number) {
  fx.pulse = (fx.pulse + dt) % 1;
  for (const s of fx.shots) s.life -= dt * 3.2;
  fx.shots = fx.shots.filter((s) => s.life > 0);
  for (const b of fx.bursts) {
    b.life -= dt;
    b.y -= dt * 18;
  }
  fx.bursts = fx.bursts.filter((b) => b.life > 0);
  for (const l of fx.labels) {
    l.life -= dt;
    l.y -= dt * 22;
  }
  fx.labels = fx.labels.filter((l) => l.life > 0);
}

const INK = '#2a1a10';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function outline(ctx: CanvasRenderingContext2D, width = 1.6) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function fillStroke(ctx: CanvasRenderingContext2D, fill: string, width = 1.6) {
  ctx.fillStyle = fill;
  ctx.fill();
  outline(ctx, width);
}

function eyes(ctx: CanvasRenderingContext2D, lx: number, ly: number, rx: number, ry: number, r = 2.1) {
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(lx, ly, r, 0, Math.PI * 2);
  ctx.arc(rx, ry, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(lx + 0.7, ly - 0.7, r * 0.38, 0, Math.PI * 2);
  ctx.arc(rx + 0.7, ry - 0.7, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
}

function puppyCoat(breed: Breed) {
  if (breed === 'mochi') return { body: '#f4efe4', belly: '#fffdf8', tail: '#efe6d4', ear: '#e8dcc8', muzzle: '#fff8ee' };
  if (breed === 'ember') return { body: '#c45a22', belly: '#e8b07a', tail: '#a34418', ear: '#5a2810', muzzle: '#e8b07a' };
  if (breed === 'clover') return { body: '#f7f3ea', belly: '#fffdf8', tail: '#f4efe4', ear: '#f4efe4', muzzle: '#fff8ee' };
  return { body: '#e0b15a', belly: '#f6ddb0', tail: '#d0923e', ear: '#d9a24a', muzzle: '#f6ddb0' };
}

function drawPuppy(ctx: CanvasRenderingContext2D, x: number, y: number, pup: Puppy, wag: number, selected: boolean) {
  const s = 1.12 + pup.level * 0.05;
  const coat = puppyCoat(pup.breed);
  ctx.save();
  ctx.translate(x, y + 2);
  ctx.scale(s, s);

  if (pup.level >= 6) {
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 220, 90, 0.28)';
    ctx.fill();
  } else if (pup.level >= 4) {
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 210, 80, 0.18)';
    ctx.fill();
  }

  // Floppy / perky ears sit behind the round puppy head.
  if (pup.breed === 'pip') {
    ctx.beginPath();
    ctx.moveTo(-7.2, -12.4);
    ctx.quadraticCurveTo(-12.4, -16.8, -10.6, -20.2);
    ctx.quadraticCurveTo(-6.2, -16.4, -3.4, -13.2);
    ctx.closePath();
    fillStroke(ctx, coat.ear, 1.3);
    ctx.beginPath();
    ctx.moveTo(7.2, -12.4);
    ctx.quadraticCurveTo(12.4, -16.8, 10.6, -20.2);
    ctx.quadraticCurveTo(6.2, -16.4, 3.4, -13.2);
    ctx.closePath();
    fillStroke(ctx, coat.ear, 1.3);
    ctx.fillStyle = '#f4a8b8';
    ctx.beginPath();
    ctx.moveTo(-7.4, -13.4);
    ctx.quadraticCurveTo(-10.4, -16.2, -9.6, -18.4);
    ctx.quadraticCurveTo(-6.8, -15.6, -5.2, -13.8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(7.4, -13.4);
    ctx.quadraticCurveTo(10.4, -16.2, 9.6, -18.4);
    ctx.quadraticCurveTo(6.8, -15.6, 5.2, -13.8);
    ctx.closePath();
    ctx.fill();
  } else if (pup.breed === 'mochi') {
    ctx.beginPath();
    ctx.ellipse(-11.4, -6.2, 5.2, 8.4, -0.55, 0, Math.PI * 2);
    fillStroke(ctx, coat.ear, 1.3);
    ctx.beginPath();
    ctx.ellipse(11.4, -6.2, 5.2, 8.4, 0.55, 0, Math.PI * 2);
    fillStroke(ctx, coat.ear, 1.3);
  } else if (pup.breed === 'ember') {
    ctx.beginPath();
    ctx.ellipse(-11.6, -1.4, 4.8, 11.2, -0.18, 0, Math.PI * 2);
    fillStroke(ctx, coat.ear, 1.3);
    ctx.beginPath();
    ctx.ellipse(11.6, -1.4, 4.8, 11.2, 0.18, 0, Math.PI * 2);
    fillStroke(ctx, coat.ear, 1.3);
  } else {
    ctx.beginPath();
    ctx.ellipse(-10.6, -9.4, 4.6, 7.4, -0.7, 0, Math.PI * 2);
    fillStroke(ctx, coat.ear, 1.3);
    ctx.beginPath();
    ctx.ellipse(10.6, -9.4, 4.6, 7.4, 0.7, 0, Math.PI * 2);
    fillStroke(ctx, coat.ear, 1.3);
  }

  const wagX = Math.sin(wag * Math.PI * 2) * 4;
  ctx.save();
  ctx.translate(10.5, 5.5);
  ctx.rotate(-0.85 + wagX * 0.07);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(7, -1, 9.5, -7.5);
  ctx.quadraticCurveTo(6.2, -2.2, 1.6, 2.4);
  ctx.closePath();
  fillStroke(ctx, coat.tail, 1.3);
  ctx.restore();

  // Stocky puppy body and front paws.
  ctx.beginPath();
  ctx.ellipse(0, 7.4, 11.4, 8.2, 0, 0, Math.PI * 2);
  fillStroke(ctx, coat.body, 1.55);
  ctx.fillStyle = coat.belly;
  ctx.beginPath();
  ctx.ellipse(0, 8.8, 6.4, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = coat.body;
  ctx.beginPath();
  ctx.ellipse(-6.8, 13.4, 3.6, 2.5, 0, 0, Math.PI * 2);
  ctx.ellipse(6.8, 13.4, 3.6, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
  outline(ctx, 1.15);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-7.8, 13.6);
  ctx.lineTo(-7.8, 15.2);
  ctx.moveTo(-6.8, 13.8);
  ctx.lineTo(-6.8, 15.4);
  ctx.moveTo(6.8, 13.8);
  ctx.lineTo(6.8, 15.4);
  ctx.moveTo(7.8, 13.6);
  ctx.lineTo(7.8, 15.2);
  ctx.stroke();

  if (pup.breed === 'clover') {
    ctx.fillStyle = '#2a2a2a';
    ctx.beginPath();
    ctx.arc(-5.2, 6.2, 1.8, 0, Math.PI * 2);
    ctx.arc(4.8, 8.2, 1.6, 0, Math.PI * 2);
    ctx.arc(1.2, 4.6, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (pup.breed === 'mochi') {
    ctx.fillStyle = '#efe6d4';
    for (const [cx, cy, r] of [
      [-8.4, 5.2, 3.2],
      [8.2, 6.4, 3],
      [0, 3.4, 2.6],
    ] as const) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Round puppy head.
  ctx.beginPath();
  ctx.arc(0, -6.2, 11.4, 0, Math.PI * 2);
  fillStroke(ctx, coat.body, 1.55);
  if (pup.breed === 'mochi') {
    ctx.fillStyle = '#efe6d4';
    for (const [cx, cy] of [
      [-8.2, -13.4],
      [8.2, -13.4],
      [-11.4, -6.2],
      [11.4, -6.2],
      [0, -16.4],
    ] as const) {
      ctx.beginPath();
      ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (pup.breed === 'clover') {
    ctx.fillStyle = '#2a2a2a';
    ctx.beginPath();
    ctx.ellipse(-5.2, -8.6, 3.8, 4.2, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(6.4, -12.2, 1.7, 0, Math.PI * 2);
    ctx.arc(8.6, -4.4, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Short muzzle, button nose, smile and tongue.
  ctx.beginPath();
  ctx.ellipse(0, -1.6, 6.8, 5.2, 0, 0, Math.PI * 2);
  fillStroke(ctx, coat.muzzle, 1.2);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(0, -3.1, 2.3, 1.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-0.6, -3.5, 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.arc(0, -0.8, 2.8, 0.18, Math.PI - 0.18);
  ctx.stroke();
  ctx.fillStyle = '#f08aa0';
  ctx.beginPath();
  ctx.ellipse(1.8, 1.5, 1.7, 2.1, 0.25, 0, Math.PI * 2);
  ctx.fill();

  if (pup.breed === 'ember') {
    ctx.strokeStyle = '#e8b07a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-7, -10.2);
    ctx.quadraticCurveTo(-4.2, -12, -2, -10);
    ctx.moveTo(7, -10.2);
    ctx.quadraticCurveTo(4.2, -12, 2, -10);
    ctx.stroke();
  }
  if (pup.breed === 'mochi') {
    ctx.fillStyle = 'rgba(240, 140, 150, 0.6)';
    ctx.beginPath();
    ctx.ellipse(-7, -3.6, 2.4, 1.5, 0, 0, Math.PI * 2);
    ctx.ellipse(7, -3.6, 2.4, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  eyes(ctx, -4.1, -7.4, 4.1, -7.4, 2.35);

  const collar = pup.breed === 'pip' ? '#e23b3b' : pup.breed === 'mochi' ? '#5eb0ea' : pup.breed === 'ember' ? '#e0a03a' : '#3faf62';
  ctx.fillStyle = collar;
  ctx.beginPath();
  ctx.ellipse(0, 3.4, 7.6, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  outline(ctx, 1);
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath();
  ctx.arc(0, 5.3, 1.4, 0, Math.PI * 2);
  ctx.fill();
  outline(ctx, 0.9);

  ctx.restore();

  ctx.fillStyle = '#fff8e0';
  ctx.strokeStyle = '#7a4a12';
  ctx.lineWidth = 1.2;
  roundRect(ctx, x + 8, y + 11, 13, 11, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5a3410';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(pup.level), x + 14.5, y + 16.6);

  if (selected) {
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 21, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBasket(ctx: CanvasRenderingContext2D, g: Game, b: Basket, focused: boolean) {
  const s = spotById(g, b.spot)!;
  const crate = b.breed === 'ember' || b.breed === 'clover';
  ctx.save();
  ctx.translate(s.x, s.y);
  if (crate) {
    ctx.beginPath();
    roundRect(ctx, -13, -10, 26, 20, 3);
    fillStroke(ctx, '#b5794a', 1.5);
    ctx.strokeStyle = '#8a5a30';
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(13, 0);
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 10);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 2, 14, 10, 0, 0, Math.PI * 2);
    fillStroke(ctx, '#e8c98a', 1.5);
    ctx.strokeStyle = '#c9a066';
    ctx.beginPath();
    ctx.arc(0, -2, 10, Math.PI, 0);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.95;
  const peek = b.breed === 'mochi' ? '#f7f3ea' : b.breed === 'ember' ? '#c45a22' : b.breed === 'clover' ? '#f4efe4' : '#e0b15a';
  ctx.beginPath();
  ctx.arc(0, -3, 6.5, 0, Math.PI * 2);
  fillStroke(ctx, peek, 1.2);
  ctx.globalAlpha = 1;
  ctx.restore();
  const w = 26;
  const h = 4;
  ctx.fillStyle = '#3a2414';
  ctx.fillRect(s.x - w / 2, s.y + 14, w, h);
  ctx.fillStyle = '#7dce6a';
  ctx.fillRect(s.x - w / 2, s.y + 14, w * Math.max(0, b.hp / b.maxHp), h);
  ctx.fillStyle = '#fff8e0';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#3a2414';
  ctx.strokeText(String(Math.ceil(b.hp)), s.x, s.y - 16);
  ctx.fillText(String(Math.ceil(b.hp)), s.x, s.y - 16);
  if (focused) {
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 20, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawSquirrel(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(4, 6);
  ctx.bezierCurveTo(22, 10, 28, -10, 16, -24);
  ctx.bezierCurveTo(8, -32, -4, -22, 6, -14);
  ctx.bezierCurveTo(18, -8, 16, 4, 4, 6);
  fillStroke(ctx, '#d2652a', 1.7);
  ctx.fillStyle = '#f0b070';
  ctx.beginPath();
  ctx.moveTo(8, 2);
  ctx.bezierCurveTo(18, 2, 20, -12, 13, -20);
  ctx.bezierCurveTo(10, -14, 12, -4, 8, 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-1, 4, 9.4, 7.2, 0, 0, Math.PI * 2);
  fillStroke(ctx, '#c4531c', 1.6);
  ctx.fillStyle = '#f6ddb0';
  ctx.beginPath();
  ctx.ellipse(-2, 6, 5.4, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-7, -4.2, 6.6, 0, Math.PI * 2);
  fillStroke(ctx, '#c4531c', 1.5);
  ctx.beginPath();
  ctx.moveTo(-11.2, -8.4);
  ctx.lineTo(-13.4, -16.2);
  ctx.lineTo(-6.4, -10.2);
  ctx.closePath();
  fillStroke(ctx, '#c4531c', 1.2);
  ctx.beginPath();
  ctx.moveTo(-4.4, -9.4);
  ctx.lineTo(-3.2, -17);
  ctx.lineTo(0.4, -9.2);
  ctx.closePath();
  fillStroke(ctx, '#c4531c', 1.2);
  ctx.fillStyle = '#f4a8b8';
  ctx.beginPath();
  ctx.moveTo(-10.6, -9.4);
  ctx.lineTo(-12, -14.2);
  ctx.lineTo(-7.6, -10.4);
  ctx.closePath();
  ctx.fill();
  eyes(ctx, -9.2, -5.2, -4.8, -5.2, 1.6);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(-12.2, -2.4, 1.3, 1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff8e0';
  ctx.fillRect(-12.6, -1.2, 1.6, 2.6);
  ctx.fillStyle = '#8a5a22';
  ctx.beginPath();
  ctx.ellipse(3.4, 8.4, 2.6, 2, 0.4, 0, Math.PI * 2);
  ctx.fill();
  outline(ctx, 1);
}

function drawChipmunk(ctx: CanvasRenderingContext2D) {
  // Short striped tail held straight up, never a squirrel's big S-curve.
  ctx.beginPath();
  ctx.moveTo(7.2, 5.2);
  ctx.quadraticCurveTo(12.8, 3.4, 12.2, -13.4);
  ctx.quadraticCurveTo(10.2, -4.2, 6.6, 6.2);
  fillStroke(ctx, '#c9954a', 1.45);
  ctx.fillStyle = '#3a220c';
  ctx.fillRect(8.4, -11.6, 2.2, 15.4);
  ctx.fillStyle = '#f8e6bc';
  ctx.fillRect(10.4, -12.2, 1.7, 15.6);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(7.2, 5.2);
  ctx.quadraticCurveTo(12.8, 3.4, 12.2, -13.4);
  ctx.quadraticCurveTo(10.2, -4.2, 6.6, 6.2);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(-0.2, 3.6, 9.4, 6.6, 0, 0, Math.PI * 2);
  fillStroke(ctx, '#d7a45c', 1.6);

  // Bold racing stripes stay on top of the coat so they read on a phone.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(-0.2, 3.6, 9.4, 6.6, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#3a220c';
  ctx.fillRect(-10, -1.8, 14.5, 2.3);
  ctx.fillStyle = '#fff1cc';
  ctx.fillRect(-10, 0.5, 14.5, 1.9);
  ctx.fillStyle = '#3a220c';
  ctx.fillRect(-10, 2.4, 14.5, 2.3);
  ctx.fillStyle = '#fff1cc';
  ctx.fillRect(-10, 4.7, 14.5, 1.7);
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(-0.2, 3.6, 9.4, 6.6, 0, 0, Math.PI * 2);
  outline(ctx, 1.6);

  ctx.fillStyle = '#f6ddb0';
  ctx.beginPath();
  ctx.ellipse(-9.6, 2.2, 5.8, 5.1, 0, 0, Math.PI * 2);
  ctx.ellipse(-2.4, 2.8, 5.2, 4.7, 0, 0, Math.PI * 2);
  ctx.fill();
  outline(ctx, 1.2);

  ctx.beginPath();
  ctx.arc(-5.6, -4.8, 6.1, 0, Math.PI * 2);
  fillStroke(ctx, '#d7a45c', 1.5);
  ctx.beginPath();
  ctx.ellipse(-9.2, -10.4, 2.2, 3.1, -0.25, 0, Math.PI * 2);
  fillStroke(ctx, '#d7a45c', 1.15);
  ctx.beginPath();
  ctx.ellipse(-2.4, -10.6, 2.2, 3.1, 0.25, 0, Math.PI * 2);
  fillStroke(ctx, '#d7a45c', 1.15);
  ctx.fillStyle = '#f4a8b8';
  ctx.beginPath();
  ctx.ellipse(-9.2, -10.4, 1.15, 1.75, -0.25, 0, Math.PI * 2);
  ctx.ellipse(-2.4, -10.6, 1.15, 1.75, 0.25, 0, Math.PI * 2);
  ctx.fill();
  eyes(ctx, -7.8, -5.1, -3.5, -5.1, 1.55);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(-10.8, -2.6, 1.25, 0.95, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawRaccoon(ctx: CanvasRenderingContext2D, king: boolean) {
  const body = king ? '#7a7a88' : '#9a9aa6';
  const sc = king ? 1.32 : 1;
  ctx.scale(sc, sc);
  ctx.beginPath();
  ctx.moveTo(8, 4);
  ctx.quadraticCurveTo(20, 3, 18.5, -9);
  ctx.quadraticCurveTo(15.5, 0, 8, 6);
  fillStroke(ctx, body, 1.55);
  ctx.strokeStyle = '#2b2b33';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(11.2, 2.2);
  ctx.lineTo(16.4, -0.4);
  ctx.moveTo(12.4, -2.4);
  ctx.lineTo(17.6, -5.2);
  ctx.moveTo(12.2, -6.6);
  ctx.lineTo(17.2, -8.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 3.4, 10.4, 7.8, 0, 0, Math.PI * 2);
  fillStroke(ctx, body, 1.6);
  ctx.beginPath();
  ctx.arc(-6.2, -4.2, 7.4, 0, Math.PI * 2);
  fillStroke(ctx, body, 1.5);
  ctx.beginPath();
  ctx.ellipse(-11.4, -10.4, 2.8, 3.4, -0.3, 0, Math.PI * 2);
  fillStroke(ctx, '#3a3a44', 1.2);
  ctx.beginPath();
  ctx.ellipse(-2, -10.8, 2.8, 3.4, 0.3, 0, Math.PI * 2);
  fillStroke(ctx, '#3a3a44', 1.2);
  ctx.fillStyle = '#f4f0ea';
  ctx.beginPath();
  ctx.ellipse(-11.4, -10.2, 1.3, 1.7, -0.3, 0, Math.PI * 2);
  ctx.ellipse(-2, -10.6, 1.3, 1.7, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c1c22';
  ctx.beginPath();
  ctx.ellipse(-6.4, -4.4, 7, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4f0ea';
  ctx.beginPath();
  ctx.ellipse(-6.4, -1.1, 4.6, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4f0ea';
  ctx.beginPath();
  ctx.ellipse(-8.8, -7.6, 2, 1.15, 0, 0, Math.PI * 2);
  ctx.ellipse(-4, -7.6, 2, 1.15, 0, 0, Math.PI * 2);
  ctx.fill();
  eyes(ctx, -8.6, -4.5, -4.2, -4.5, 1.5);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(-6.4, -1.3, 1.6, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  if (king) {
    ctx.fillStyle = '#6b3fa0';
    ctx.beginPath();
    ctx.moveTo(-11, 3.4);
    ctx.quadraticCurveTo(0, 8, 10, 3.6);
    ctx.lineTo(8, 13);
    ctx.lineTo(-9, 12.4);
    ctx.closePath();
    ctx.fill();
    outline(ctx, 1.25);
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.moveTo(-11.4, -11.2);
    ctx.lineTo(-8.2, -19.2);
    ctx.lineTo(-5.2, -12.4);
    ctx.lineTo(-2.1, -20.4);
    ctx.lineTo(1.1, -12.4);
    ctx.lineTo(4.2, -18.4);
    ctx.lineTo(5.4, -11.2);
    ctx.closePath();
    ctx.fill();
    outline(ctx, 1.25);
    ctx.fillStyle = '#e23b3b';
    ctx.beginPath();
    ctx.arc(-2.1, -15.2, 1.7, 0, Math.PI * 2);
    ctx.fill();
    outline(ctx, 0.9);
  }
}

function drawHedgehog(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(-13.5, 6);
  for (let i = 0; i < 13; i++) {
    const a = Math.PI + (i / 12) * Math.PI;
    const r = i % 2 === 0 ? 18.5 : 10.2;
    ctx.lineTo(Math.cos(a) * r, 1.4 + Math.sin(a) * r);
  }
  ctx.lineTo(8, 6);
  ctx.closePath();
  fillStroke(ctx, '#6e4a28', 1.55);
  ctx.strokeStyle = '#3a2414';
  ctx.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + 0.25 + (i / 6) * (Math.PI - 0.5);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 8, 1.4 + Math.sin(a) * 8);
    ctx.lineTo(Math.cos(a) * 17.2, 1.4 + Math.sin(a) * 17.2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(1.4, 4.4, 9.4, 6.2, 0, 0, Math.PI * 2);
  fillStroke(ctx, '#c4a070', 1.4);
  ctx.beginPath();
  ctx.moveTo(6.4, 2.2);
  ctx.quadraticCurveTo(16.2, 3.2, 15.2, 6.4);
  ctx.quadraticCurveTo(11.4, 8.6, 6.2, 6.4);
  fillStroke(ctx, '#e6d0a8', 1.3);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(15.4, 5.5, 1.35, 0, Math.PI * 2);
  ctx.fill();
  eyes(ctx, 8.2, 3.4, 8.2, 3.4, 1.6);
  ctx.fillStyle = '#6a4a28';
  ctx.beginPath();
  ctx.ellipse(-3.2, 9.6, 2.2, 1.4, 0, 0, Math.PI * 2);
  ctx.ellipse(3.4, 9.6, 2.2, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawEnemy(ctx: CanvasRenderingContext2D, g: Game, e: Enemy) {
  const p = pathPoint(g, e.dist);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1.32, 1.32);
  if (e.kind === 'squirrel') drawSquirrel(ctx);
  else if (e.kind === 'chipmunk') drawChipmunk(ctx);
  else if (e.kind === 'raccoon') drawRaccoon(ctx, false);
  else if (e.kind === 'king') drawRaccoon(ctx, true);
  else drawHedgehog(ctx);
  ctx.restore();
  const w = e.kind === 'king' ? 34 : 22;
  const y = p.y - (e.kind === 'king' ? 28 : 20);
  if (e.kind === 'king' || e.hp < e.maxHp) {
    ctx.fillStyle = '#3a2414';
    ctx.fillRect(p.x - w / 2, y, w, 4);
    ctx.fillStyle = e.kind === 'king' ? '#f2c14e' : '#ef5a5a';
    ctx.fillRect(p.x - w / 2, y, w * Math.max(0, e.hp / e.maxHp), 4);
  }
}

function drawDoghouse(ctx: CanvasRenderingContext2D, g: Game, pal: Palette) {
  const end = gameLayout(g).path[gameLayout(g).path.length - 1]!;
  const x = end.x;
  const y = end.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = pal.night ? '#6a4a32' : '#c4844a';
  ctx.fillRect(-18, -8, 36, 24);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-18, -8, 36, 24);
  ctx.fillStyle = pal.night ? '#8a3a32' : '#d4543c';
  ctx.beginPath();
  ctx.moveTo(-22, -8);
  ctx.lineTo(0, -26);
  ctx.lineTo(22, -8);
  ctx.closePath();
  ctx.fill();
  outline(ctx, 1.4);
  ctx.fillStyle = '#3a2414';
  ctx.beginPath();
  ctx.ellipse(0, 8, 7, 9, 0, Math.PI, 0);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#e5484d';
  ctx.beginPath();
  ctx.moveTo(x, y - 34);
  ctx.bezierCurveTo(x - 8, y - 42, x - 12, y - 32, x, y - 24);
  ctx.bezierCurveTo(x + 12, y - 32, x + 8, y - 42, x, y - 34);
  ctx.fill();
  const w = 36;
  ctx.fillStyle = '#3a2414';
  ctx.fillRect(x - w / 2, y + 18, w, 5);
  ctx.fillStyle = g.baseHp > 30 ? '#7dce6a' : '#ef5a5a';
  ctx.fillRect(x - w / 2, y + 18, w * (g.baseHp / 100), 5);
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = pal.night ? '#1b2448' : '#fff8e0';
  ctx.strokeText(`${g.baseHp}`, x, y - 46);
  ctx.fillStyle = pal.night ? '#f4efe4' : '#3a2414';
  ctx.fillText(`${g.baseHp}`, x, y - 46);
}

function drawMeadow(ctx: CanvasRenderingContext2D, g: Game, pal: Palette) {
  ctx.fillStyle = pal.grass;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.fillStyle = pal.grassDark;
  for (let i = 0; i < 18; i++) {
    const x = (i * 47) % WORLD_W;
    const y = 40 + ((i * 83) % (WORLD_H - 60));
    ctx.beginPath();
    ctx.ellipse(x, y, 10, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const trees = [
    [16, 78],
    [374, 128],
    [16, 292],
    [374, 318],
    [16, 528],
    [374, 568],
  ];
  const spots = gameLayout(g).spots;
  for (const [x, y] of trees) {
    if (spots.some((s) => Math.hypot(s.x - x!, s.y - y!) < 28)) continue;
    ctx.fillStyle = '#6a4a28';
    ctx.fillRect(x! - 3, y!, 6, 16);
    ctx.fillStyle = pal.treeDark;
    ctx.beginPath();
    ctx.moveTo(x!, y! - 22);
    ctx.lineTo(x! + 14, y! + 4);
    ctx.lineTo(x! - 14, y! + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.tree;
    ctx.beginPath();
    ctx.moveTo(x!, y! - 30);
    ctx.lineTo(x! + 12, y! - 6);
    ctx.lineTo(x! - 12, y! - 6);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = 0; i < 22; i++) {
    const x = 30 + ((i * 61) % 330);
    const y = 50 + ((i * 97) % 640);
    ctx.fillStyle = pal.flower[i % pal.flower.length]!;
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPath(ctx: CanvasRenderingContext2D, g: Game, pal: Palette) {
  const path = gameLayout(g).path;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = pal.pathEdge;
  ctx.lineWidth = PATH_HALF * 2 + 6;
  ctx.beginPath();
  ctx.moveTo(path[0]!.x, path[0]!.y);
  for (let i = 1; i < path.length; i++) ctx.lineTo(path[i]!.x, path[i]!.y);
  ctx.stroke();
  ctx.strokeStyle = pal.path;
  ctx.lineWidth = PATH_HALF * 2;
  ctx.stroke();
  ctx.fillStyle = pal.night ? '#c9a066' : '#8a5a28';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Pests', path[0]!.x, Math.max(12, path[0]!.y - 12));
}

export interface DrawView {
  selected: number | null;
  dragging: { spot: number; x: number; y: number } | null;
  hover: number | null;
}

export function draw(canvas: HTMLCanvasElement | null, g: Game, fx: Fx, pal: Palette, view: DrawView) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const cssW = canvas.clientWidth || WORLD_W;
  const cssH = canvas.clientHeight || WORLD_H;
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const scale = cssW / WORLD_W;
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);

  drawMeadow(ctx, g, pal);
  drawPath(ctx, g, pal);

  const spots = gameLayout(g).spots;
  const selPup = view.selected != null ? puppyAt(g, view.selected) : view.dragging ? puppyAt(g, view.dragging.spot) : undefined;

  for (const spot of spots) {
    const pup = puppyAt(g, spot.id);
    const bask = basketAt(g, spot.id);
    const match = !!(selPup && pup && pup.breed === selPup.breed && pup.level === selPup.level && pup.spot !== selPup.spot && pup.level < 6);
    const emptyHi = !pup && !bask && (view.hover === spot.id || view.dragging);
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, 15, 0, Math.PI * 2);
    ctx.strokeStyle = match ? '#ffe27a' : emptyHi ? 'rgba(255,255,255,0.55)' : pal.ring;
    ctx.lineWidth = match ? 3 : 1.6;
    ctx.globalAlpha = pup || bask ? 0.35 : 0.85;
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (match) {
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, 18 + Math.sin(fx.pulse * Math.PI * 2) * 2, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffd24a';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }

  if (selPup) {
    const s = spotById(g, selPup.spot)!;
    ctx.beginPath();
    ctx.arc(s.x, s.y, puppyRange(selPup.breed, selPup.level), 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  for (const b of g.baskets) drawBasket(ctx, g, b, g.focusBasket === b.id);
  for (const pup of g.puppies) {
    if (view.dragging?.spot === pup.spot) continue;
    const s = spotById(g, pup.spot)!;
    drawPuppy(ctx, s.x, s.y, pup, fx.pulse, view.selected === pup.spot);
  }
  if (view.dragging) {
    const pup = puppyAt(g, view.dragging.spot);
    if (pup) drawPuppy(ctx, view.dragging.x, view.dragging.y, pup, fx.pulse, true);
  }
  for (const e of g.enemies) drawEnemy(ctx, g, e);
  drawDoghouse(ctx, g, pal);

  for (const s of fx.shots) {
    const t = 1 - s.life;
    const x = s.x + (s.tx - s.x) * t;
    const y = s.y + (s.ty - s.y) * t;
    ctx.fillStyle = s.breed === 'mochi' ? '#d7f1ff' : s.breed === 'ember' ? '#ff9a3c' : s.breed === 'clover' ? '#c4a05a' : '#fff4c8';
    ctx.beginPath();
    ctx.arc(x, y, s.breed === 'ember' ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const b of fx.bursts) {
    ctx.globalAlpha = Math.max(0, b.life * 2);
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  for (const l of fx.labels) {
    ctx.globalAlpha = Math.max(0, l.life);
    ctx.fillStyle = '#fff4c0';
    ctx.fillText(l.text, l.x, l.y);
    ctx.globalAlpha = 1;
  }
}
