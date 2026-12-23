/**
 * Puppy Patch on a canvas: the meadow, the dirt path, garden spots, baby puppies,
 * locked baskets, backyard pests and the Cozy Doghouse. Rules live in shared/puppatch.ts.
 */
import {
  PATH,
  PATH_HALF,
  SPOTS,
  WORLD_H,
  WORLD_W,
  basketAt,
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

const BREED_FILL: Record<Breed, { body: string; ear: string; belly: string }> = {
  pip: { body: '#e0b15a', ear: '#c48a32', belly: '#f6ddb0' },
  mochi: { body: '#f4f7ff', ear: '#b9d7f5', belly: '#ffffff' },
  ember: { body: '#e07a32', ear: '#b4531c', belly: '#f6c89a' },
  clover: { body: '#d8c07a', ear: '#8fbf72', belly: '#f3e6b8' },
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPuppy(ctx: CanvasRenderingContext2D, x: number, y: number, pup: Puppy, scale: number, selected: boolean) {
  const look = BREED_FILL[pup.breed];
  const s = (0.72 + pup.level * 0.08) * scale;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (pup.level >= 6) {
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 220, 90, 0.28)';
    ctx.fill();
  } else if (pup.level >= 4) {
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 210, 80, 0.18)';
    ctx.fill();
  }
  ctx.fillStyle = look.ear;
  ctx.beginPath();
  ctx.ellipse(-9, -10, 5, 8, -0.4, 0, Math.PI * 2);
  ctx.ellipse(9, -10, 5, 8, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = look.body;
  ctx.beginPath();
  ctx.ellipse(0, 2, 13, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -6, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = look.belly;
  ctx.beginPath();
  ctx.ellipse(0, 4, 7, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b1a0e';
  ctx.beginPath();
  ctx.arc(-3.4, -7, 1.5, 0, Math.PI * 2);
  ctx.arc(3.4, -7, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-2.9, -7.5, 0.5, 0, Math.PI * 2);
  ctx.arc(3.9, -7.5, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2414';
  ctx.beginPath();
  ctx.ellipse(0, -3.2, 1.6, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  if (pup.breed === 'clover' || pup.level >= 2) {
    ctx.fillStyle = pup.breed === 'clover' ? '#5fbf78' : '#e85d4c';
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(7, 0);
    ctx.lineTo(0, 6);
    ctx.closePath();
    ctx.fill();
  }
  if (pup.level >= 3) {
    ctx.fillStyle = '#ff7aa2';
    ctx.beginPath();
    ctx.ellipse(-4, -14, 3, 2, -0.4, 0, Math.PI * 2);
    ctx.ellipse(4, -14, 3, 2, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (pup.level >= 4) {
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 1, 8, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  if (pup.level >= 5) {
    ctx.fillStyle = '#ffd24a';
    ctx.beginPath();
    ctx.moveTo(-6, -16);
    ctx.lineTo(-3, -12);
    ctx.lineTo(0, -17);
    ctx.lineTo(3, -12);
    ctx.lineTo(6, -16);
    ctx.lineTo(5, -11);
    ctx.lineTo(-5, -11);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#fff8e0';
  ctx.strokeStyle = '#7a4a12';
  ctx.lineWidth = 1;
  roundRect(ctx, x + 8 * scale, y + 8 * scale, 12 * scale, 10 * scale, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5a3410';
  ctx.font = `bold ${8 * scale}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(pup.level), x + 14 * scale, y + 13 * scale);
  if (selected) {
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 20 * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBasket(ctx: CanvasRenderingContext2D, b: Basket, scale: number, focused: boolean) {
  const s = spotById(b.spot)!;
  const crate = b.breed === 'ember' || b.breed === 'clover';
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.scale(scale, scale);
  if (crate) {
    ctx.fillStyle = '#b5794a';
    roundRect(ctx, -13, -10, 26, 20, 3);
    ctx.fill();
    ctx.strokeStyle = '#7a4a22';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = '#8a5a30';
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(13, 0);
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 10);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#e8c98a';
    ctx.beginPath();
    ctx.ellipse(0, 2, 14, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b8894a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = '#c9a066';
    ctx.beginPath();
    ctx.arc(0, -2, 10, Math.PI, 0);
    ctx.stroke();
  }
  const look = BREED_FILL[b.breed];
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = look.body;
  ctx.beginPath();
  ctx.arc(0, -2, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
  const w = 26 * scale;
  const h = 4 * scale;
  ctx.fillStyle = '#3a2414';
  ctx.fillRect(s.x - w / 2, s.y + 14 * scale, w, h);
  ctx.fillStyle = '#7dce6a';
  ctx.fillRect(s.x - w / 2, s.y + 14 * scale, w * Math.max(0, b.hp / b.maxHp), h);
  ctx.fillStyle = '#fff8e0';
  ctx.font = `bold ${11 * scale}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 3 * scale;
  ctx.strokeStyle = '#3a2414';
  ctx.strokeText(String(Math.ceil(b.hp)), s.x, s.y - 16 * scale);
  ctx.fillText(String(Math.ceil(b.hp)), s.x, s.y - 16 * scale);
  if (focused) {
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 20 * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, scale: number) {
  const p = pathPoint(e.dist);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(scale, scale);
  if (e.kind === 'squirrel') {
    ctx.fillStyle = '#a86b3c';
    ctx.beginPath();
    ctx.ellipse(0, 2, 8, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(8, -4, 4, 7, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b1a0e';
    ctx.beginPath();
    ctx.arc(-2, 0, 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.kind === 'chipmunk') {
    ctx.fillStyle = '#d4a05a';
    ctx.beginPath();
    ctx.ellipse(0, 1, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0d8a8';
    ctx.fillRect(-5, -1, 10, 1.4);
    ctx.fillStyle = '#2b1a0e';
    ctx.beginPath();
    ctx.arc(-2, 0, 1.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.kind === 'raccoon' || e.kind === 'king') {
    ctx.fillStyle = e.kind === 'king' ? '#6a6a78' : '#8a8a96';
    ctx.beginPath();
    ctx.ellipse(0, 2, e.kind === 'king' ? 12 : 9, e.kind === 'king' ? 9 : 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b2b33';
    ctx.fillRect(-6, -1, 12, 3);
    if (e.kind === 'king') {
      ctx.fillStyle = '#ffd24a';
      ctx.beginPath();
      ctx.moveTo(-6, -10);
      ctx.lineTo(0, -16);
      ctx.lineTo(6, -10);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#8a6a48';
    ctx.beginPath();
    ctx.ellipse(0, 2, 9, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5a4030';
    ctx.lineWidth = 1.2;
    for (let i = -6; i <= 6; i += 3) {
      ctx.beginPath();
      ctx.moveTo(i, -4);
      ctx.lineTo(i, -9);
      ctx.stroke();
    }
  }
  ctx.restore();
  if (e.hp < e.maxHp) {
    const w = (e.kind === 'king' ? 28 : 18) * scale;
    ctx.fillStyle = '#3a2414';
    ctx.fillRect(p.x - w / 2, p.y - 16 * scale, w, 3 * scale);
    ctx.fillStyle = '#ef5a5a';
    ctx.fillRect(p.x - w / 2, p.y - 16 * scale, w * Math.max(0, e.hp / e.maxHp), 3 * scale);
  }
}

function drawDoghouse(ctx: CanvasRenderingContext2D, g: Game, pal: Palette, scale: number) {
  const x = 350;
  const y = 404;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = pal.night ? '#6a4a32' : '#c4844a';
  ctx.fillRect(-18, -8, 36, 24);
  ctx.fillStyle = pal.night ? '#8a3a32' : '#d4543c';
  ctx.beginPath();
  ctx.moveTo(-22, -8);
  ctx.lineTo(0, -26);
  ctx.lineTo(22, -8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a2414';
  ctx.beginPath();
  ctx.ellipse(0, 8, 7, 9, 0, Math.PI, 0);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#e5484d';
  ctx.beginPath();
  ctx.moveTo(x, y - 34 * scale);
  ctx.bezierCurveTo(x - 8 * scale, y - 42 * scale, x - 12 * scale, y - 32 * scale, x, y - 24 * scale);
  ctx.bezierCurveTo(x + 12 * scale, y - 32 * scale, x + 8 * scale, y - 42 * scale, x, y - 34 * scale);
  ctx.fill();
  const w = 36 * scale;
  ctx.fillStyle = '#3a2414';
  ctx.fillRect(x - w / 2, y + 18 * scale, w, 5 * scale);
  ctx.fillStyle = g.baseHp > 30 ? '#7dce6a' : '#ef5a5a';
  ctx.fillRect(x - w / 2, y + 18 * scale, w * (g.baseHp / 100), 5 * scale);
  ctx.fillStyle = pal.night ? '#f4efe4' : '#3a2414';
  ctx.font = `bold ${9 * scale}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`${g.baseHp}`, x, y + 32 * scale);
}

function drawMeadow(ctx: CanvasRenderingContext2D, pal: Palette) {
  ctx.fillStyle = pal.sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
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
    [18, 50],
    [372, 140],
    [20, 250],
    [370, 250],
    [16, 620],
    [368, 640],
    [200, 700],
  ];
  for (const [x, y] of trees) {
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

function drawPath(ctx: CanvasRenderingContext2D, pal: Palette) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = pal.pathEdge;
  ctx.lineWidth = PATH_HALF * 2 + 6;
  ctx.beginPath();
  ctx.moveTo(PATH[0]!.x, PATH[0]!.y);
  for (let i = 1; i < PATH.length; i++) ctx.lineTo(PATH[i]!.x, PATH[i]!.y);
  ctx.stroke();
  ctx.strokeStyle = pal.path;
  ctx.lineWidth = PATH_HALF * 2;
  ctx.stroke();
  ctx.fillStyle = pal.night ? '#c9a066' : '#8a5a28';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Pests', PATH[0]!.x, PATH[0]!.y - 10);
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

  drawMeadow(ctx, pal);
  drawPath(ctx, pal);

  const selPup = view.selected != null ? puppyAt(g, view.selected) : view.dragging ? puppyAt(g, view.dragging.spot) : undefined;

  for (const spot of SPOTS) {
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
    const s = spotById(selPup.spot)!;
    ctx.beginPath();
    ctx.arc(s.x, s.y, puppyRange(selPup.breed, selPup.level), 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  for (const b of g.baskets) drawBasket(ctx, b, 1, g.focusBasket === b.id);
  for (const pup of g.puppies) {
    if (view.dragging?.spot === pup.spot) continue;
    const s = spotById(pup.spot)!;
    drawPuppy(ctx, s.x, s.y, pup, 1, view.selected === pup.spot);
  }
  if (view.dragging) {
    const pup = puppyAt(g, view.dragging.spot);
    if (pup) drawPuppy(ctx, view.dragging.x, view.dragging.y, pup, 1.08, true);
  }
  for (const e of g.enemies) drawEnemy(ctx, e, 1);
  drawDoghouse(ctx, g, pal, 1);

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
