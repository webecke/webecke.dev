/**
 * Draws Rang Riot on a canvas from above: the arena's tiles in its own colors (walls,
 * pits, ice, crates, swirling portals, floor about to fall flashing red), power-ups,
 * traps, the critters in their colors with whatever they carry, boomerangs spinning,
 * shots, swipes and sparks.
 *
 * The camera follows the critters still in: it zooms in when they're close and out
 * (never past the whole arena) when they spread, easing as it goes. It shows the whole
 * arena during the countdown.
 */
import { TILE, isPortal, ringOf, type ArenaId } from '../../../shared/rangriot/maps';
import {
  BOLT_R,
  PELLET_R,
  POWER_R,
  R,
  SWIPE_FOR,
  SWIPE_HALF_ARC,
  SWIPE_REACH,
  TAP,
  TRAP_ARM,
  TRAP_R,
  nextRing,
  type Critter,
  type PowerKind,
  type RiotEvent,
  type RiotState,
} from '../../../shared/rangriot/rules';
import { CRITTERS, type CritterKind } from '../../../shared/rangriot/online';

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

export interface Cam {
  x: number;
  y: number;
  k: number;
  shake: number;
  /** Set once the camera has a first place, so it jumps there rather than easing. */
  ready: boolean;
}

export const newCam = (): Cam => ({ x: 0, y: 0, k: 1, shake: 0, ready: false });

interface Look {
  floor: [string, string];
  wall: string;
  wallTop: string;
  pit: string;
  backdrop: string;
  ice: string;
}

const LOOKS: Record<ArenaId, Look> = {
  court: { floor: ['#f1dcae', '#ead2a0'], wall: '#b0794a', wallTop: '#d39b65', pit: '#2d7fb8', backdrop: '#3b2a1c', ice: '#cfeaf7' },
  isles: { floor: ['#9bd067', '#91c75d'], wall: '#6b7a86', wallTop: '#97a6b1', pit: '#1f6e9e', backdrop: '#123a55', ice: '#d4eefb' },
  maze: { floor: ['#e3d6b4', '#dccda8'], wall: '#2f7a3c', wallTop: '#4ea85a', pit: '#20262e', backdrop: '#17301b', ice: '#d4eefb' },
  market: { floor: ['#5a4a6e', '#524366'], wall: '#7a3f2a', wallTop: '#a35a3c', pit: '#0e0b16', backdrop: '#120d1c', ice: '#8fb7d8' },
  frost: { floor: ['#f4f8fc', '#e9f1f8'], wall: '#7f93a8', wallTop: '#a9bccd', pit: '#123a5c', backdrop: '#0f2236', ice: '#bfe3f7' },
  works: { floor: ['#b8c0c9', '#aeb7c1'], wall: '#3c4652', wallTop: '#5b6876', pit: '#0b0d12', backdrop: '#0b0f16', ice: '#cfeaf7' },
};

const PORTAL_COLORS: Record<string, string> = { a: '#22d3ee', b: '#f472b6', c: '#a3e635', d: '#facc15', e: '#fb923c', f: '#c084fc' };

export const POWER_COLORS: Record<PowerKind, string> = {
  triple: '#f59f00',
  giant: '#e8590c',
  seeker: '#d6336c',
  sling: '#868e96',
  bolt: '#15aabf',
  trap: '#5c940d',
  shield: '#4dabf7',
  swift: '#51cf66',
};

/** Sparks and dust for what just happened, and a shake for knock-outs. */
export function effects(events: RiotEvent[], s: RiotState, sparks: Spark[], cam: Cam) {
  const burst = (x: number, y: number, n: number, speed: number, color: string, size = 2.2, life = 0.5) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.9);
      const l = life * (0.6 + Math.random() * 0.8);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: l, max: l, color, size });
    }
  };
  for (const e of events) {
    if (e.k === 'ko') {
      const look = CRITTERS[e.who]!;
      burst(e.x, e.y, 26, 220, look.color, 3.2, 0.7);
      burst(e.x, e.y, 12, 140, '#ffffff', 2.4, 0.5);
      cam.shake = Math.max(cam.shake, 7);
    } else if (e.k === 'crate') burst(e.x, e.y, 14, 160, '#a0703c', 3, 0.6);
    else if (e.k === 'portal') {
      burst(e.x, e.y, 8, 90, '#e0f2fe', 2, 0.35);
      burst(e.tx, e.ty, 8, 90, '#e0f2fe', 2, 0.35);
    } else if (e.k === 'deflect' || e.k === 'clash') burst(e.x, e.y, 12, 180, '#ffffff', 2.2, 0.35);
    else if (e.k === 'bounce') burst(e.x, e.y, 4, 90, '#fff3bf', 1.6, 0.25);
    else if (e.k === 'shield') burst(e.x, e.y, 18, 150, '#a5d8ff', 2.6, 0.5);
    else if (e.k === 'power') {
      const c = s.critters[e.who]!;
      burst(c.x, c.y, 14, 110, POWER_COLORS[e.kind], 2.4, 0.5);
    } else if (e.k === 'catch') {
      const c = s.critters[e.who]!;
      burst(c.x, c.y, 5, 60, '#fff9db', 1.6, 0.25);
    } else if (e.k === 'dash') {
      const c = s.critters[e.who]!;
      burst(c.x - Math.cos(c.face) * R, c.y - Math.sin(c.face) * R, 6, 60, '#e9ecef', 2, 0.3);
    } else if (e.k === 'crumble') cam.shake = Math.max(cam.shake, 3);
  }
}

/** The smallest a tile gets on screen, in CSS pixels: smaller and the critters are too small to play. */
const MIN_TILE = 22;

/**
 * Where the camera wants to be: around everyone still in, or the whole arena. Where that
 * would make the critters too small (a phone held upright, a big arena), it stays close
 * enough to play and keeps the `focus` critters (the people playing on this screen) in
 * view instead, the rest shown by pointers at the edge.
 */
function camTarget(s: RiotState, w: number, h: number, focus: number[] | null) {
  const mapW = s.grid.w * TILE;
  const mapH = s.grid.h * TILE;
  const whole = Math.min(w / mapW, h / mapH);
  const least = Math.max(whole, MIN_TILE / TILE);
  const fit = (pts: { x: number; y: number }[]) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const c of pts) (x0 = Math.min(x0, c.x)), (y0 = Math.min(y0, c.y)), (x1 = Math.max(x1, c.x)), (y1 = Math.max(y1, c.y));
    const pad = TILE * 4.5;
    const vw = Math.max(x1 - x0 + pad * 2, TILE * 15);
    const vh = Math.max(y1 - y0 + pad * 2, TILE * 10);
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.max(whole, Math.min(w / vw, h / vh)) };
  };
  const pts = s.critters.filter((c) => c.alive);
  if (pts.length === 0) return { x: mapW / 2, y: mapH / 2, k: whole };
  if (s.phase === 'countdown') {
    // The whole arena, unless that's too small: then around this screen's own critters.
    if (whole * TILE >= MIN_TILE || !focus?.length) return clampCam({ x: mapW / 2, y: mapH / 2, k: least }, mapW, mapH, w, h);
  }
  let want = fit(pts);
  if (want.k < least) {
    const mine = (focus ?? []).map((i) => s.critters[i]!).filter((c) => c?.alive);
    want = mine.length ? fit(mine) : want;
    want.k = Math.max(want.k, least);
  }
  return clampCam(want, mapW, mapH, w, h);
}

/** A small arrow at the edge of the screen for each critter off it, in its color. */
function drawPointers(ctx: CanvasRenderingContext2D, s: RiotState, cam: Cam, w: number, h: number) {
  const m = 14;
  s.critters.forEach((c, i) => {
    if (!c.alive) return;
    const sx = (c.x - cam.x) * cam.k + w / 2;
    const sy = (c.y - cam.y) * cam.k + h / 2;
    if (sx >= 0 && sx <= w && sy >= 0 && sy <= h) return;
    const px = Math.max(m, Math.min(w - m, sx));
    const py = Math.max(m, Math.min(h - m, sy));
    const a = Math.atan2(sy - h / 2, sx - w / 2);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a);
    ctx.fillStyle = CRITTERS[i]!.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-7, -7);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
}

function clampCam(c: { x: number; y: number; k: number }, mapW: number, mapH: number, w: number, h: number) {
  const hw = w / c.k / 2;
  const hh = h / c.k / 2;
  const x = hw * 2 >= mapW ? mapW / 2 : Math.max(hw, Math.min(mapW - hw, c.x));
  const y = hh * 2 >= mapH ? mapH / 2 : Math.max(hh, Math.min(mapH - hh, c.y));
  return { x, y, k: c.k };
}

/** Sets the canvas to its size on screen (sharp on phones) and returns its context and size in CSS pixels. */
function size(c: HTMLCanvasElement) {
  const w = c.clientWidth;
  const h = c.clientHeight;
  if (!w || !h) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  return { ctx: c.getContext('2d')!, w, h, dpr };
}

export function draw(canvas: HTMLCanvasElement | null, s: RiotState, sparks: Spark[], cam: Cam, dt: number, names: string[], now: number, focus: number[] | null = null) {
  if (!canvas) return;
  const got = size(canvas);
  if (!got) return;
  const { ctx, w, h, dpr } = got;
  const look = LOOKS[s.arena];
  const g = s.grid;

  // The camera eases toward where it wants to be.
  const want = camTarget(s, w, h, focus);
  if (!cam.ready || s.phase === 'countdown') {
    if (!cam.ready || s.t < 0.05) Object.assign(cam, want, { ready: true });
  }
  const ease = 1 - Math.exp(-dt * 3.2);
  cam.k += (want.k - cam.k) * ease;
  cam.x += (want.x - cam.x) * ease;
  cam.y += (want.y - cam.y) * ease;
  Object.assign(cam, clampCam(cam, g.w * TILE, g.h * TILE, w, h));
  cam.shake = Math.max(0, cam.shake - dt * 20);
  const sx = cam.shake ? (Math.random() - 0.5) * cam.shake : 0;
  const sy = cam.shake ? (Math.random() - 0.5) * cam.shake : 0;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = look.backdrop;
  ctx.fillRect(0, 0, w, h);
  ctx.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * (w / 2 - cam.x * cam.k + sx), dpr * (h / 2 - cam.y * cam.k + sy));

  // Which tiles are on screen.
  const vx0 = Math.max(0, Math.floor((cam.x - w / 2 / cam.k) / TILE) - 1);
  const vy0 = Math.max(0, Math.floor((cam.y - h / 2 / cam.k) / TILE) - 1);
  const vx1 = Math.min(g.w - 1, Math.ceil((cam.x + w / 2 / cam.k) / TILE) + 1);
  const vy1 = Math.min(g.h - 1, Math.ceil((cam.y + h / 2 / cam.k) / TILE) + 1);
  const ring = nextRing(s);
  const flash = ring !== null && Math.sin(now * 12) > 0;

  // Floor, ice and pits first, then walls on top (so their shading falls on the floor).
  for (let ty = vy0; ty <= vy1; ty++)
    for (let tx = vx0; tx <= vx1; tx++) {
      const i = ty * g.w + tx;
      const t = g.tiles[i]!;
      const x = tx * TILE;
      const y = ty * TILE;
      if (t === '#') continue;
      if (t === '_') {
        ctx.fillStyle = look.pit;
        ctx.fillRect(x, y, TILE, TILE);
        // A darker lip under floor above it.
        const above = ty > 0 ? g.tiles[i - g.w] : '#';
        if (above !== '_') {
          ctx.fillStyle = 'rgb(0 0 0 / 0.35)';
          ctx.fillRect(x, y, TILE, TILE * 0.35);
        }
        continue;
      }
      ctx.fillStyle = t === '~' ? look.ice : look.floor[(tx + ty) % 2]!;
      ctx.fillRect(x, y, TILE + 0.5, TILE + 0.5);
      if (t === '~') {
        ctx.strokeStyle = 'rgb(255 255 255 / 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + 6 + ((tx * 7) % 9), y + 22);
        ctx.lineTo(x + 16 + ((tx * 7) % 9), y + 12);
        ctx.stroke();
      }
      if (t === '*') {
        ctx.strokeStyle = 'rgb(255 255 255 / 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x + TILE / 2, y + TILE / 2, 10, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (isPortal(t)) drawPortal(ctx, x + TILE / 2, y + TILE / 2, PORTAL_COLORS[t.toLowerCase()]!, now, t === t.toUpperCase());
      if (t === 'x') drawCrate(ctx, x, y);
      if (flash && ringOf(g, i) <= ring!) {
        ctx.fillStyle = 'rgb(240 62 62 / 0.45)';
        ctx.fillRect(x, y, TILE, TILE);
      }
    }
  for (let ty = vy0; ty <= vy1; ty++)
    for (let tx = vx0; tx <= vx1; tx++) {
      if (g.tiles[ty * g.w + tx] !== '#') continue;
      const x = tx * TILE;
      const y = ty * TILE;
      ctx.fillStyle = 'rgb(0 0 0 / 0.22)';
      ctx.fillRect(x + 3, y + 6, TILE, TILE);
      ctx.fillStyle = look.wall;
      ctx.fillRect(x, y, TILE + 0.5, TILE + 0.5);
      ctx.fillStyle = look.wallTop;
      ctx.fillRect(x, y, TILE + 0.5, TILE * 0.7);
      if (s.arena === 'maze') {
        ctx.fillStyle = 'rgb(255 255 255 / 0.12)';
        ctx.beginPath();
        ctx.arc(x + 9, y + 9, 4, 0, Math.PI * 2);
        ctx.arc(x + 22, y + 14, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

  // Power-ups bob, traps sit.
  for (const p of s.powers) drawPower(ctx, p.kind, p.x, p.y + Math.sin(now * 3 + p.id) * 2, Math.min(1, p.t * 4));
  for (const t of s.traps) {
    const armed = t.t >= TRAP_ARM;
    ctx.globalAlpha = armed ? 1 : 0.45;
    drawTrap(ctx, t.x, t.y, CRITTERS[t.owner]!.color);
    ctx.globalAlpha = 1;
  }

  // Boomerangs lying about.
  for (const r of s.rangs) if (r.phase === 'down') drawRang(ctx, r.x, r.y, r.r, 0.4, CRITTERS[r.owner]!.color, r.ghost ? 0.5 : 1);

  // The critters.
  s.critters.forEach((c, i) => drawCritter(ctx, c, i, names[i] ?? '', now, s.phase === 'fight'));

  // Things flying.
  for (const r of s.rangs) {
    if (r.phase === 'down') continue;
    ctx.globalAlpha = 0.25;
    drawRang(ctx, r.x - r.vx * 0.03, r.y - r.vy * 0.03, r.r, r.spin - 0.6, CRITTERS[r.owner]!.color, 1);
    ctx.globalAlpha = 1;
    drawRang(ctx, r.x, r.y, r.r, r.spin, CRITTERS[r.owner]!.color, r.ghost ? 0.6 : 1);
  }
  for (const sh of s.shots) {
    if (sh.kind === 'pellet') {
      ctx.fillStyle = '#343a40';
      ctx.beginPath();
      ctx.arc(sh.x, sh.y, PELLET_R + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#adb5bd';
      ctx.beginPath();
      ctx.arc(sh.x - 1, sh.y - 1, PELLET_R - 1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgb(102 217 232 / 0.5)';
      ctx.lineWidth = BOLT_R * 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sh.x - sh.vx * 0.035, sh.y - sh.vy * 0.035);
      ctx.lineTo(sh.x, sh.y);
      ctx.stroke();
      ctx.fillStyle = '#e3fafc';
      ctx.beginPath();
      ctx.arc(sh.x, sh.y, BOLT_R, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sparks.
  for (let k = sparks.length - 1; k >= 0; k--) {
    const p = sparks[k]!;
    p.life -= dt;
    if (p.life <= 0) {
      sparks.splice(k, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 3 * dt;
    p.vy *= 1 - 3 * dt;
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawPointers(ctx, s, cam, w, h);
}

function drawPortal(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, now: number, big: boolean) {
  const spin = now * (big ? 2.2 : -2.2);
  ctx.fillStyle = 'rgb(10 10 30 / 0.85)';
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.arc(x, y, 13 - k * 4, spin + k * 1.7, spin + k * 1.7 + Math.PI * 1.2);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.25 + 0.15 * Math.sin(now * 4);
  ctx.beginPath();
  ctx.arc(x, y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawCrate(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = 'rgb(0 0 0 / 0.2)';
  ctx.fillRect(x + 4, y + 6, TILE - 4, TILE - 4);
  ctx.fillStyle = '#c98b4b';
  ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
  ctx.beginPath();
  ctx.moveTo(x + 5, y + 5);
  ctx.lineTo(x + TILE - 5, y + TILE - 5);
  ctx.moveTo(x + TILE - 5, y + 5);
  ctx.lineTo(x + 5, y + TILE - 5);
  ctx.stroke();
}

function drawTrap(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.strokeStyle = '#5c3d1e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const r = k % 2 ? TRAP_R * 0.55 : TRAP_R;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (k) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#7a5230';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

/** A boomerang: a bent bar, spun by `spin`. */
export function drawRang(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, spin: number, color: string, alpha: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.55);
    ctx.quadraticCurveTo(-r * 0.1, r * 0.55, 0, r * 0.4);
    ctx.quadraticCurveTo(r * 0.1, r * 0.55, r, -r * 0.55);
  };
  path();
  ctx.strokeStyle = '#3b2412';
  ctx.lineWidth = r * 0.75;
  ctx.stroke();
  path();
  ctx.strokeStyle = color;
  ctx.lineWidth = r * 0.45;
  ctx.stroke();
  ctx.restore();
}

export function drawPower(ctx: CanvasRenderingContext2D, kind: PowerKind, x: number, y: number, grow = 1) {
  const r = POWER_R * grow;
  ctx.fillStyle = 'rgb(0 0 0 / 0.2)';
  ctx.beginPath();
  ctx.ellipse(x + 1, y + 9, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, r + 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = POWER_COLORS[kind];
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  const k = r / POWER_R;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  if (kind === 'triple') {
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.moveTo(dx - 2.5, -3);
      ctx.lineTo(dx, 2);
      ctx.lineTo(dx + 2.5, -3);
      ctx.stroke();
    }
  } else if (kind === 'giant' || kind === 'seeker') {
    ctx.lineWidth = kind === 'giant' ? 3.5 : 2.2;
    const s = kind === 'giant' ? 6 : 4;
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.5);
    ctx.lineTo(0, s * 0.6);
    ctx.lineTo(s, -s * 0.5);
    ctx.stroke();
    if (kind === 'seeker') {
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (kind === 'sling') {
    ctx.beginPath();
    ctx.arc(-3, 1, 2.6, 0, Math.PI * 2);
    ctx.arc(3, -2, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'bolt') {
    ctx.beginPath();
    ctx.moveTo(2, -7);
    ctx.lineTo(-3, 1);
    ctx.lineTo(1.5, 1);
    ctx.lineTo(-2, 7);
    ctx.stroke();
  } else if (kind === 'trap') {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = i % 2 ? 3 : 6.5;
      if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.stroke();
  } else if (kind === 'shield') {
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-2, -2, 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    for (const dy of [-3.5, 0, 3.5]) {
      ctx.beginPath();
      ctx.moveTo(-6 + Math.abs(dy) * 0.4, dy);
      ctx.lineTo(5, dy);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** A critter from above, with its features, facing `c.face`. Also used for the lobby's pictures. */
export function drawBody(ctx: CanvasRenderingContext2D, kind: CritterKind, look: (typeof CRITTERS)[number], face: number, r = R) {
  const fx = Math.cos(face);
  const fy = Math.sin(face);
  // Ears and other bits behind the head.
  ctx.save();
  ctx.rotate(face);
  ctx.fillStyle = look.dark;
  if (kind === 'fox') {
    for (const sy of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, sy * r * 0.55);
      ctx.lineTo(-r * 0.95, sy * r * 1.05);
      ctx.lineTo(-r * 0.75, sy * r * 0.2);
      ctx.fill();
    }
    // The tail.
    ctx.fillStyle = look.color;
    ctx.beginPath();
    ctx.ellipse(-r * 1.15, 0, r * 0.6, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-r * 1.6, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'bunny') {
    for (const sy of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-r * 0.85, sy * r * 0.4, r * 0.75, r * 0.24, sy * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'owl') {
    for (const sy of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(r * 0.1, sy * r * 0.6);
      ctx.lineTo(-r * 0.2, sy * r * 1.15);
      ctx.lineTo(-r * 0.5, sy * r * 0.55);
      ctx.fill();
    }
  } else if (kind === 'bee') {
    ctx.fillStyle = 'rgb(255 255 255 / 0.8)';
    for (const sy of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(-r * 0.4, sy * r * 0.95, r * 0.55, r * 0.3, sy * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'seal') {
    ctx.beginPath();
    ctx.ellipse(-r * 0.9, 0, r * 0.35, r * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // The body.
  ctx.fillStyle = look.color;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = look.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (kind === 'bee') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.rotate(face);
    ctx.fillStyle = '#2b2b2b';
    for (const off of [-0.45, 0.05]) ctx.fillRect(r * off - r * 0.12, -r, r * 0.24, r * 2);
    ctx.restore();
  }
  // A lighter muzzle, toward the front.
  ctx.fillStyle = look.light;
  ctx.beginPath();
  ctx.ellipse(fx * r * 0.45, fy * r * 0.45, r * 0.5, r * 0.42, face, 0, Math.PI * 2);
  ctx.fill();
  // Eyes.
  const ex = Math.cos(face + Math.PI / 2) * r * 0.38;
  const ey = Math.sin(face + Math.PI / 2) * r * 0.38;
  const big = kind === 'owl' || kind === 'frog' ? 1.45 : 1;
  for (const sgn of [-1, 1]) {
    const px = fx * r * 0.35 + ex * sgn;
    const py = fy * r * 0.35 + ey * sgn;
    if (big > 1) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, r * 0.24 * big, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath();
    ctx.arc(px + fx * 1.2, py + fy * 1.2, r * 0.15 * big, 0, Math.PI * 2);
    ctx.fill();
  }
  // A nose or beak at the front.
  ctx.fillStyle = kind === 'owl' || kind === 'bee' ? '#f59f00' : '#2b2b2b';
  ctx.beginPath();
  ctx.arc(fx * r * 0.88, fy * r * 0.88, r * 0.14, 0, Math.PI * 2);
  ctx.fill();
  if (kind === 'seal') {
    ctx.strokeStyle = 'rgb(0 0 0 / 0.5)';
    ctx.lineWidth = 1;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(fx * r * 0.8 + ex * sgn * 0.3, fy * r * 0.8 + ey * sgn * 0.3);
      ctx.lineTo(fx * r * 0.95 + ex * sgn * 1.1, fy * r * 0.95 + ey * sgn * 1.1);
      ctx.stroke();
    }
  }
}

function drawCritter(ctx: CanvasRenderingContext2D, c: Critter, i: number, name: string, now: number, fight: boolean) {
  const look = CRITTERS[i]!;
  if (!c.alive) {
    if (c.falling === null || c.falling > 0.6) return;
    // Shrinking into the pit.
    ctx.save();
    ctx.translate(c.x, c.y);
    const k = 1 - c.falling / 0.6;
    ctx.scale(k, k);
    ctx.rotate(c.falling * 10);
    ctx.globalAlpha = k;
    drawBody(ctx, look.kind, look, c.face);
    ctx.restore();
    return;
  }
  // Shadow.
  ctx.fillStyle = 'rgb(0 0 0 / 0.22)';
  ctx.beginPath();
  ctx.ellipse(c.x + 2, c.y + R * 0.9, R * 0.95, R * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Quick feet: speed lines.
  if (c.swift > 0 || c.dash > 0) {
    ctx.strokeStyle = c.dash > 0 ? 'rgb(255 255 255 / 0.8)' : 'rgb(81 207 102 / 0.8)';
    ctx.lineWidth = 2;
    for (const off of [-0.5, 0, 0.5]) {
      const a = c.face + Math.PI + off * 0.6;
      ctx.beginPath();
      ctx.moveTo(c.x + Math.cos(a) * (R + 2), c.y + Math.sin(a) * (R + 2));
      ctx.lineTo(c.x + Math.cos(a) * (R + 10), c.y + Math.sin(a) * (R + 10));
      ctx.stroke();
    }
  }
  // Winding up: the aim ahead, longer with more charge.
  if (c.press !== null && c.press >= TAP) {
    const len = 30 + c.charge * 90;
    ctx.strokeStyle = look.color;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(c.x + Math.cos(c.face) * (R + 4), c.y + Math.sin(c.face) * (R + 4));
    ctx.lineTo(c.x + Math.cos(c.face) * (R + len), c.y + Math.sin(c.face) * (R + len));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c.x, c.y, R + 5, -Math.PI / 2, -Math.PI / 2 + c.charge * Math.PI * 2);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(c.x, c.y);
  drawBody(ctx, look.kind, look, c.face);
  ctx.restore();
  // The boomerang in hand, at its side.
  if (c.has) {
    const a = c.face + (c.press !== null && c.press >= TAP ? 2.4 : 1.2);
    drawRang(ctx, c.x + Math.cos(a) * (R + 3), c.y + Math.sin(a) * (R + 3), c.mod === 'giant' ? 11 : 7, c.face + 0.4, look.color, 1);
  }
  // A swipe.
  if (c.swipe > 0) {
    const k = c.swipe / SWIPE_FOR;
    ctx.strokeStyle = `rgb(255 255 255 / ${0.4 + 0.6 * k})`;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(c.x, c.y, R + SWIPE_REACH * 0.75, c.face - SWIPE_HALF_ARC, c.face + SWIPE_HALF_ARC);
    ctx.stroke();
  }
  // Bubble shield.
  if (c.shield || c.guard > 0) {
    ctx.strokeStyle = c.guard > 0 ? 'rgb(165 216 255 / 0.5)' : 'rgb(165 216 255 / 0.95)';
    ctx.fillStyle = 'rgb(165 216 255 / 0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, R + 6 + Math.sin(now * 5) * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // What it carries for FIRE, as a little dot by its name.
  const label = name;
  ctx.font = '600 10px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const tw = ctx.measureText(label).width;
  const ly = c.y - R - 8;
  ctx.fillStyle = 'rgb(0 0 0 / 0.55)';
  ctx.beginPath();
  ctx.roundRect(c.x - tw / 2 - 5, ly - 12, tw + 10 + (c.ammo ? 14 : 0), 14, 7);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, c.x, ly);
  if (c.ammo) {
    ctx.fillStyle = POWER_COLORS[c.ammo.kind];
    ctx.beginPath();
    ctx.arc(c.x + tw / 2 + 7, ly - 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 7px Inter, system-ui, sans-serif';
    ctx.fillText(String(c.ammo.n), c.x + tw / 2 + 7, ly - 2);
  }
  void fight;
}
