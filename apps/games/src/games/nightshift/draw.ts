/**
 * Night Shift on a canvas: the tower seen from the side, cut open, the fox and the watchbots
 * walking its floors. Everything is drawn from shapes, in world units (the tower is WIDTH
 * across; each floor is FLOOR_H tall) scaled to the canvas. The rules are
 * shared/nightshift/; this only paints what they leave.
 */
import { JUMP_TIME, carLevel, fileFloors, filesLeft, street, type Bot, type Game, type Height } from '../../../shared/nightshift/game';
import { SHAFT_HALF, WIDTH } from '../../../shared/nightshift/tower';

/** A floor's height, in units. */
export const FLOOR_H = 3;
const SLAB = 0.3;
/** Units shown across: the tower and a little outside wall each side. */
const VIEW_W = WIDTH + 1;

export const COLORS = {
  fox: '#f07a2b',
  foxDark: '#b8521a',
  coat: '#2d3a5a',
  mask: '#1a1a24',
  teal: '#36e2c7',
  bot: '#a4adbf',
  botDark: '#5f6779',
  visor: '#ff3b4e',
  foxShot: '#8ff7ff',
  botShot: '#ffb14a',
  gold: '#ffd166',
};

const PALETTES = [
  { wall: '#2c3150', wall2: '#272b47', trim: '#3d4470', slab: '#141729', lobby: '#3a3550' },
  { wall: '#22403f', wall2: '#1e3938', trim: '#2f5a58', slab: '#0f1d1d', lobby: '#2b4a46' },
  { wall: '#3b2a48', wall2: '#342540', trim: '#55406a', slab: '#1a1222', lobby: '#45334f' },
  { wall: '#432f2b', wall2: '#3b2926', trim: '#634640', slab: '#1d1412', lobby: '#4d3833' },
] as const;

export interface Pop {
  text: string;
  color: string;
  x: number;
  floor: number;
  at: number;
}
export const POP_MS = 900;

/** The camera: the top of the view, in units, eased toward the fox. */
export interface Camera {
  y: number;
}

/** Where a floor's surface is, in units from the top of the sky over the roof. */
export const floorY = (f: number) => (f + 1) * FLOOR_H;

/** Where the camera wants to be: the fox a little above the middle. */
export function cameraTarget(g: Game, viewH: number): number {
  const focus = floorY(g.fox.floor) - 1.2;
  const max = floorY(street(g)) + 1 - viewH;
  return Math.max(0, Math.min(max, focus - viewH * 0.55));
}

/** Units the canvas shows top to bottom. */
export const viewHeight = (w: number, h: number) => (h / w) * VIEW_W;

const shotLift: Record<Height, number> = { high: 1.05, low: 0.45, top: 1.95 };

export function drawGame(ctx: CanvasRenderingContext2D, g: Game, w: number, h: number, now: number, cam: Camera, pops: Pop[], banner: { text: string; until: number } | null) {
  const s = w / VIEW_W;
  const pal = PALETTES[g.plan.palette % PALETTES.length]!;
  const X = (x: number) => (x + 0.5) * s;
  const Y = (y: number) => (y - cam.y) * s;
  const last = street(g);
  const viewH = h / s;
  const firstFloor = Math.max(0, Math.floor(cam.y / FLOOR_H) - 1);
  const lastFloor = Math.min(last, Math.ceil((cam.y + viewH) / FLOOR_H));

  // The night sky and the city behind.
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0a0e2a');
  sky.addColorStop(1, '#202a5c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  skyline(ctx, w, h, s, cam.y, g.plan.seed);

  // The tower's body.
  const roofY = Y(floorY(0));
  ctx.fillStyle = pal.slab;
  ctx.fillRect(0, roofY, w, Y(floorY(last) + 2) - roofY);

  for (let f = Math.max(1, firstFloor); f <= lastFloor; f++) room(ctx, g, f, pal, X, Y, s, w, f === last);
  if (firstFloor === 0) roof(ctx, g, X, Y, s, w, now);

  // Shafts: dark, with rails; the floors are cut where they run through.
  g.plan.shafts.forEach((sh, i) => {
    const top = sh.top === 0 ? floorY(0) - 2.7 : floorY(sh.top - 1) + SLAB;
    const bottom = floorY(sh.bottom);
    if (Y(bottom) < 0 || Y(top) > h) return;
    ctx.fillStyle = '#090b14';
    ctx.fillRect(X(sh.x - SHAFT_HALF), Y(top), 2 * SHAFT_HALF * s, (bottom - top) * s);
    ctx.fillStyle = '#1d2133';
    ctx.fillRect(X(sh.x - SHAFT_HALF) + s * 0.08, Y(top), s * 0.06, (bottom - top) * s);
    ctx.fillRect(X(sh.x + SHAFT_HALF) - s * 0.14, Y(top), s * 0.06, (bottom - top) * s);
    const car = g.cars[i]!;
    const carTop = floorY(car.pos) - 2.3;
    // The cable.
    ctx.strokeStyle = '#4b5068';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath();
    ctx.moveTo(X(sh.x), Y(top));
    ctx.lineTo(X(sh.x), Y(carTop));
    ctx.stroke();
    if (sh.top === 0) {
      // The machine room on the roof.
      ctx.fillStyle = '#3b4060';
      ctx.fillRect(X(sh.x - SHAFT_HALF - 0.2), Y(floorY(0) - 2.9), (2 * SHAFT_HALF + 0.4) * s, 0.35 * s);
    }
    // Floors where the car isn't: a striped lip at each edge.
    const level = carLevel(car);
    for (let f = Math.max(sh.top, firstFloor); f <= Math.min(sh.bottom, lastFloor); f++) {
      if (level === f) continue;
      for (const edge of [sh.x - SHAFT_HALF, sh.x + SHAFT_HALF]) {
        ctx.fillStyle = '#f2c14e';
        ctx.fillRect(X(edge) - s * 0.06, Y(floorY(f)) - s * 0.05, s * 0.12, s * 0.35);
      }
    }
  });

  // Slabs between floors, cut by the shafts.
  for (let f = firstFloor; f <= lastFloor; f++) slab(ctx, g, f, pal, X, Y, s, w);

  // Lamps and their light.
  for (const lamp of g.lamps) {
    if (lamp.floor < firstFloor || lamp.floor > lastFloor || lamp.state === 'gone') continue;
    const ceil = floorY(lamp.floor - 1) + SLAB;
    const hang = floorY(lamp.floor) - 2.15 + lamp.fall * 1.95;
    if (lamp.state === 'on') {
      ctx.fillStyle = g.dark > 0 ? 'rgba(0,0,0,0)' : 'rgba(255,226,150,0.09)';
      ctx.beginPath();
      ctx.moveTo(X(lamp.x - 0.25), Y(hang + 0.2));
      ctx.lineTo(X(lamp.x + 0.25), Y(hang + 0.2));
      ctx.lineTo(X(lamp.x + 1.3), Y(floorY(lamp.floor)));
      ctx.lineTo(X(lamp.x - 1.3), Y(floorY(lamp.floor)));
      ctx.fill();
      ctx.strokeStyle = '#11131f';
      ctx.lineWidth = Math.max(1, s * 0.04);
      ctx.beginPath();
      ctx.moveTo(X(lamp.x), Y(ceil));
      ctx.lineTo(X(lamp.x), Y(hang));
      ctx.stroke();
    }
    ctx.fillStyle = '#c9cfe0';
    ctx.beginPath();
    ctx.moveTo(X(lamp.x - 0.12), Y(hang));
    ctx.lineTo(X(lamp.x + 0.12), Y(hang));
    ctx.lineTo(X(lamp.x + 0.3), Y(hang + 0.22));
    ctx.lineTo(X(lamp.x - 0.3), Y(hang + 0.22));
    ctx.fill();
    ctx.fillStyle = lamp.state === 'on' && g.dark === 0 ? '#fff2b8' : '#7d7a6a';
    ctx.beginPath();
    ctx.arc(X(lamp.x), Y(hang + 0.24), s * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }

  // Doors.
  g.doors.forEach((d) => {
    if (d.floor < firstFloor || d.floor > lastFloor) return;
    door(ctx, d.x, floorY(d.floor), d.file, d.done, d.opening > 0, X, Y, s);
  });
  if (lastFloor === last) exitDoor(ctx, g, X, Y, s, now);

  // Cars, then who's in them and on the floors.
  g.plan.shafts.forEach((sh, i) => {
    const car = g.cars[i]!;
    const base = floorY(car.pos);
    if (Y(base) < -3 * s || Y(base - 2.4) > h) return;
    ctx.fillStyle = '#7c849c';
    ctx.fillRect(X(sh.x - SHAFT_HALF), Y(base - 2.3), 2 * SHAFT_HALF * s, 2.3 * s);
    ctx.fillStyle = '#b8bfd6';
    ctx.fillRect(X(sh.x - SHAFT_HALF + 0.08), Y(base - 2.15), (2 * SHAFT_HALF - 0.16) * s, 2.05 * s);
    ctx.fillStyle = '#fff5c9';
    ctx.fillRect(X(sh.x - 0.25), Y(base - 2.12), 0.5 * s, 0.08 * s);
    ctx.fillStyle = '#5a6178';
    ctx.fillRect(X(sh.x - SHAFT_HALF), Y(base - 0.12), 2 * SHAFT_HALF * s, 0.12 * s);
  });

  for (const bot of g.bots) if (bot.floor >= firstFloor && bot.floor <= lastFloor) drawBot(ctx, bot, X(bot.x), Y(floorY(bot.floor)), s, now, g.dark > 0);

  const fox = g.fox;
  if (!fox.inDoor) {
    const blink = fox.safe > 0 && Math.floor(now / 90) % 2 === 0;
    if (!blink) {
      const lift = fox.stance === 'jump' ? Math.sin((1 - fox.air / JUMP_TIME) * Math.PI) * 0.85 : 0;
      drawFox(ctx, X(fox.x), Y(floorY(fox.floor) - lift), s, fox.stance, fox.facing, now, g.phase === 'hurt', fox.x);
    }
  }

  // Shots.
  for (const shot of g.shots) {
    const y = Y(floorY(shot.floor) - shotLift[shot.height]);
    ctx.strokeStyle = shot.from === 'fox' ? COLORS.foxShot : COLORS.botShot;
    ctx.lineWidth = Math.max(2, s * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(X(shot.x), y);
    ctx.lineTo(X(shot.x - Math.sign(shot.vx) * 0.45), y);
    ctx.stroke();
  }

  // The lights out: dark everywhere but a little round the fox.
  if (g.dark > 0) {
    const fade = Math.min(1, g.dark / 0.6);
    const fx = X(fox.x);
    const fy = Y(floorY(fox.floor) - 0.8);
    const grad = ctx.createRadialGradient(fx, fy, s * 0.8, fx, fy, s * 3.2);
    grad.addColorStop(0, 'rgba(4,5,14,0)');
    grad.addColorStop(1, `rgba(4,5,14,${0.82 * fade})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // What still glows in the dark: lit doors, and bots' visors.
    for (const d of g.doors) {
      if (!d.file || d.done || d.floor < firstFloor || d.floor > lastFloor) continue;
      ctx.fillStyle = 'rgba(54,226,199,0.8)';
      ctx.fillRect(X(d.x - 0.5), Y(floorY(d.floor) - 2.05), s, s * 0.08);
    }
    for (const bot of g.bots) {
      if (bot.down !== 0 || bot.floor < firstFloor || bot.floor > lastFloor) continue;
      const tall = bot.duck > 0 ? 0.65 : 1;
      ctx.fillStyle = COLORS.visor;
      ctx.fillRect(X(bot.x + bot.facing * 0.05) - s * 0.12, Y(floorY(bot.floor) - 1.18 * tall), s * 0.24, s * 0.08);
    }
  }

  // Points popping up.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const p of pops) {
    const t = (now - p.at) / POP_MS;
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.font = `800 ${Math.max(12, s * 0.55)}px "Space Grotesk", system-ui, sans-serif`;
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, X(p.x), Y(floorY(p.floor) - 2 - t * 0.8));
  }
  ctx.globalAlpha = 1;

  minimap(ctx, g, w, h, now);

  if (banner && now < banner.until) {
    const bw = Math.min(w * 0.9, 340);
    ctx.fillStyle = 'rgba(10,12,30,0.8)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - bw / 2, h * 0.12, bw, 44, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.min(17, w * 0.045)}px Inter, system-ui, sans-serif`;
    ctx.fillText(banner.text, w / 2, h * 0.12 + 22);
  }
}

/** A few rows of far-off buildings with lit windows, drifting slower than the tower. */
function skyline(ctx: CanvasRenderingContext2D, w: number, h: number, s: number, camY: number, seed: number) {
  let a = seed >>> 0;
  const r = () => {
    a = (Math.imul(a ^ (a >>> 15), 2246822507) + 0x9e3779b9) >>> 0;
    return a / 4294967296;
  };
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 40; i++) ctx.fillRect(r() * w, ((r() * h * 2 - camY * s * 0.1) % h + h) % h, 1.5, 1.5);
  const base = h - (camY * s * 0.25) % (h * 0.5);
  for (let x = 0; x < w; ) {
    const bw = s * (1 + r() * 1.6);
    const bh = s * (3 + r() * 7);
    ctx.fillStyle = '#151b3d';
    ctx.fillRect(x, base - bh, bw, h + bh);
    ctx.fillStyle = 'rgba(255,214,120,0.35)';
    for (let wy = base - bh + s * 0.4; wy < h; wy += s * 0.7) for (let wx = x + s * 0.2; wx < x + bw - s * 0.3; wx += s * 0.5) if (r() < 0.3) ctx.fillRect(wx, wy, s * 0.15, s * 0.2);
    x += bw + s * 0.15;
  }
}

function room(ctx: CanvasRenderingContext2D, g: Game, f: number, pal: (typeof PALETTES)[number], X: (x: number) => number, Y: (y: number) => number, s: number, w: number, lobby: boolean) {
  const top = floorY(f - 1) + SLAB;
  const bottom = floorY(f);
  ctx.fillStyle = lobby ? pal.lobby : f % 2 ? pal.wall : pal.wall2;
  ctx.fillRect(X(0), Y(top), WIDTH * s, (bottom - top) * s);
  // A rail along the wall, and the floor's number.
  ctx.fillStyle = pal.trim;
  ctx.fillRect(X(0), Y(bottom - 0.85), WIDTH * s, 0.08 * s);
  ctx.fillRect(X(0), Y(bottom - 0.2), WIDTH * s, 0.2 * s);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.font = `700 ${Math.max(10, s * 0.42)}px "Space Grotesk", system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(lobby ? 'L' : String(street(g) - f), X(0.15), Y(top + 0.15));
  // Outside the walls.
  ctx.fillStyle = '#10132a';
  ctx.fillRect(0, Y(top), X(0), (bottom - top + SLAB) * s);
  ctx.fillRect(X(WIDTH), Y(top), w - X(WIDTH), (bottom - top + SLAB) * s);
}

function slab(ctx: CanvasRenderingContext2D, g: Game, f: number, pal: (typeof PALETTES)[number], X: (x: number) => number, Y: (y: number) => number, s: number, w: number) {
  const y = floorY(f);
  const cuts = g.plan.shafts.filter((sh) => sh.top <= f && sh.bottom > f).map((sh) => sh.x);
  let from = f === street(g) ? -0.5 : 0;
  const to = f === street(g) ? WIDTH + 0.5 : WIDTH;
  ctx.fillStyle = f === street(g) ? '#4a4e63' : pal.slab;
  for (const c of [...cuts].sort((a, b) => a - b)) {
    ctx.fillRect(X(from), Y(y), (c - SHAFT_HALF - from) * s, SLAB * s);
    from = c + SHAFT_HALF;
  }
  ctx.fillRect(X(from), Y(y), (to - from) * s, SLAB * s);
  if (f === street(g)) {
    ctx.fillStyle = '#2a2d3d';
    ctx.fillRect(0, Y(y + SLAB), w, 3 * s);
  }
}

function roof(ctx: CanvasRenderingContext2D, g: Game, X: (x: number) => number, Y: (y: number) => number, s: number, w: number, now: number) {
  const y = floorY(0);
  // Parapet, an aerial with a blinking light, a water tank.
  ctx.fillStyle = '#2a2f4d';
  ctx.fillRect(X(-0.5), Y(y - 0.45), 0.5 * s, 0.45 * s);
  ctx.fillRect(X(WIDTH), Y(y - 0.45), 0.5 * s, 0.45 * s);
  ctx.strokeStyle = '#6d7391';
  ctx.lineWidth = Math.max(1, s * 0.06);
  ctx.beginPath();
  const ax = g.plan.startX < WIDTH / 2 ? WIDTH - 0.8 : 0.8;
  ctx.moveTo(X(ax), Y(y));
  ctx.lineTo(X(ax), Y(y - 2.6));
  ctx.stroke();
  ctx.fillStyle = Math.floor(now / 700) % 2 ? '#ff4d5e' : '#5a1f28';
  ctx.beginPath();
  ctx.arc(X(ax), Y(y - 2.65), s * 0.12, 0, Math.PI * 2);
  ctx.fill();
  void w;
}

function door(ctx: CanvasRenderingContext2D, x: number, floor: number, file: boolean, done: boolean, open: boolean, X: (x: number) => number, Y: (y: number) => number, s: number) {
  const top = floor - 1.95;
  ctx.fillStyle = file && !done ? COLORS.teal : '#1a1d2e';
  ctx.fillRect(X(x - 0.5), Y(top - 0.08), s, (1.95 + 0.08) * s);
  ctx.fillStyle = open ? '#05060c' : file ? (done ? '#2b3340' : '#17685f') : '#4a5072';
  ctx.fillRect(X(x - 0.42), Y(top), 0.84 * s, 1.95 * s);
  if (!open) {
    ctx.fillStyle = file && !done ? '#9ff5e6' : '#c9a54a';
    ctx.beginPath();
    ctx.arc(X(x + 0.27), Y(floor - 0.95), s * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  if (file && !done) {
    // A rolled blueprint on the door.
    ctx.fillStyle = '#7fb8ff';
    ctx.fillRect(X(x - 0.24), Y(top + 0.45), 0.48 * s, 0.34 * s);
    ctx.strokeStyle = '#e6f3ff';
    ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.strokeRect(X(x - 0.17), Y(top + 0.52), 0.34 * s, 0.2 * s);
  } else if (file && done) {
    ctx.strokeStyle = '#6fd08c';
    ctx.lineWidth = Math.max(1.5, s * 0.07);
    ctx.beginPath();
    ctx.moveTo(X(x - 0.15), Y(top + 0.6));
    ctx.lineTo(X(x - 0.03), Y(top + 0.72));
    ctx.lineTo(X(x + 0.18), Y(top + 0.45));
    ctx.stroke();
  }
}

function exitDoor(ctx: CanvasRenderingContext2D, g: Game, X: (x: number) => number, Y: (y: number) => number, s: number, now: number) {
  const floor = floorY(street(g));
  const x = g.plan.exitX;
  const open = filesLeft(g) === 0;
  ctx.fillStyle = '#1a1d2e';
  ctx.fillRect(X(x - 0.6), Y(floor - 2.2), 1.2 * s, 2.2 * s);
  ctx.fillStyle = open ? '#2a6a8a' : '#24304a';
  ctx.fillRect(X(x - 0.52), Y(floor - 2.1), 1.04 * s, 2.1 * s);
  ctx.fillStyle = 'rgba(180,230,255,0.25)';
  ctx.fillRect(X(x - 0.45), Y(floor - 2.0), 0.4 * s, 1.9 * s);
  ctx.fillRect(X(x + 0.05), Y(floor - 2.0), 0.4 * s, 1.9 * s);
  const on = open ? '#4ade80' : Math.floor(now / 500) % 2 ? '#ef4444' : '#7f1d1d';
  ctx.fillStyle = on;
  ctx.beginPath();
  ctx.arc(X(x), Y(floor - 2.45), s * 0.14, 0, Math.PI * 2);
  ctx.fill();
}

/** The fox burglar: orange, a black mask, a navy coat, a bushy tail. footY is where its feet are. */
export function drawFox(ctx: CanvasRenderingContext2D, cx: number, footY: number, s: number, stance: 'stand' | 'duck' | 'jump', facing: 1 | -1, now: number, hurt: boolean, worldX: number) {
  ctx.save();
  ctx.translate(cx, footY);
  if (hurt) {
    ctx.rotate(-facing * Math.min(1.4, ((now % 100000) / 200) % 1.4));
    ctx.globalAlpha = 0.85;
  }
  ctx.scale(facing * s, s);
  const sq = stance === 'duck' ? 0.65 : 1;
  ctx.scale(1, sq);
  // Tail, behind.
  ctx.fillStyle = COLORS.fox;
  ctx.beginPath();
  ctx.ellipse(-0.42, -0.55, 0.32, 0.16, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3e4';
  ctx.beginPath();
  ctx.ellipse(-0.66, -0.75, 0.1, 0.08, -0.6, 0, Math.PI * 2);
  ctx.fill();
  // Legs, stepping with where it is.
  const stepPhase = stance === 'stand' ? Math.sin(worldX * 5) * 0.08 : 0;
  ctx.fillStyle = COLORS.mask;
  ctx.fillRect(-0.16 + stepPhase, -0.38, 0.12, 0.38);
  ctx.fillRect(0.04 - stepPhase, -0.38, 0.12, 0.38);
  // Coat.
  ctx.fillStyle = COLORS.coat;
  ctx.beginPath();
  ctx.roundRect(-0.27, -1.02, 0.54, 0.7, 0.12);
  ctx.fill();
  ctx.fillStyle = '#3e4f78';
  ctx.fillRect(-0.04, -0.98, 0.06, 0.6);
  // Arm and gadget.
  ctx.fillStyle = COLORS.coat;
  ctx.fillRect(0.05, -0.86, 0.32, 0.12);
  ctx.fillStyle = '#9aa3b5';
  ctx.fillRect(0.34, -0.9, 0.16, 0.1);
  // Head, ears, muzzle, mask.
  ctx.fillStyle = COLORS.fox;
  ctx.beginPath();
  ctx.arc(0.02, -1.2, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-0.2, -1.32);
  ctx.lineTo(-0.14, -1.6);
  ctx.lineTo(-0.02, -1.4);
  ctx.moveTo(0.04, -1.42);
  ctx.lineTo(0.16, -1.62);
  ctx.lineTo(0.22, -1.32);
  ctx.fill();
  ctx.fillStyle = '#fff3e4';
  ctx.beginPath();
  ctx.moveTo(0.06, -1.18);
  ctx.lineTo(0.4, -1.12);
  ctx.lineTo(0.06, -1.02);
  ctx.fill();
  ctx.fillStyle = COLORS.mask;
  ctx.fillRect(-0.1, -1.3, 0.38, 0.1);
  ctx.beginPath();
  ctx.arc(0.41, -1.12, 0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0.14, -1.28, 0.06, 0.05);
  ctx.restore();
  void now;
}

/** A watchbot: a round steel body, one red visor, an antenna. */
export function drawBot(ctx: CanvasRenderingContext2D, bot: Bot, cx: number, footY: number, s: number, now: number, dark: boolean) {
  ctx.save();
  ctx.translate(cx, footY);
  if (bot.down > 0) {
    ctx.globalAlpha = Math.min(1, bot.down * 2.2);
    ctx.rotate(-bot.facing * (1 - bot.down / 0.5) * 1.3);
  } else if (bot.out > 0) {
    ctx.globalAlpha = 1 - bot.out / 0.9;
  }
  ctx.scale(bot.facing * s, s * (bot.duck > 0 ? 0.65 : 1));
  // Treads.
  ctx.fillStyle = '#2b2f3d';
  ctx.beginPath();
  ctx.roundRect(-0.3, -0.24, 0.6, 0.24, 0.1);
  ctx.fill();
  // Body and dome.
  ctx.fillStyle = COLORS.bot;
  ctx.beginPath();
  ctx.roundRect(-0.3, -1.05, 0.6, 0.85, 0.16);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -1.1, 0.28, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = COLORS.botDark;
  ctx.fillRect(-0.18, -0.75, 0.36, 0.3);
  // Visor.
  ctx.fillStyle = dark ? '#3a0b12' : '#41101a';
  ctx.beginPath();
  ctx.roundRect(-0.05, -1.28, 0.34, 0.16, 0.06);
  ctx.fill();
  ctx.fillStyle = COLORS.visor;
  ctx.fillRect(0.12, -1.25, 0.12, 0.1);
  // Arm with its blaster.
  ctx.fillStyle = COLORS.botDark;
  ctx.fillRect(0.15, -0.72, 0.36, 0.1);
  // Antenna.
  ctx.strokeStyle = COLORS.botDark;
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  ctx.moveTo(-0.05, -1.36);
  ctx.lineTo(-0.12, -1.6);
  ctx.stroke();
  ctx.fillStyle = Math.floor(now / 400 + bot.id) % 2 ? '#ffd166' : '#7a5d1d';
  ctx.beginPath();
  ctx.arc(-0.12, -1.62, 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A thin map of the tower at the right edge: blueprints left (teal), the fox (orange), the street door. */
function minimap(ctx: CanvasRenderingContext2D, g: Game, w: number, h: number, now: number) {
  const floors = g.plan.floors;
  const top = h * 0.16;
  const height = h * 0.68;
  const x = w - 12;
  const per = height / floors;
  ctx.fillStyle = 'rgba(10,12,30,0.65)';
  ctx.beginPath();
  ctx.roundRect(x - 6, top - 8, 14, height + 16, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  for (let f = 0; f < floors; f++) ctx.fillRect(x - 2, top + f * per + per / 2, 6, 1);
  ctx.fillStyle = COLORS.teal;
  for (const f of fileFloors(g)) {
    ctx.beginPath();
    ctx.arc(x + 1, top + f * per + per / 2, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = filesLeft(g) === 0 ? '#4ade80' : '#ef4444';
  ctx.fillRect(x - 3, top + (floors - 1) * per + per / 2 + 2, 8, 3);
  const pulse = 3.5 + Math.sin(now / 180);
  ctx.fillStyle = COLORS.fox;
  ctx.beginPath();
  ctx.arc(x + 1, top + g.fox.floor * per + per / 2, pulse, 0, Math.PI * 2);
  ctx.fill();
}
