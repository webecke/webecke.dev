/**
 * How Sol and Nox move (no React): running, jumping, landing on ground, ledges, bridges,
 * lifts and drifting platforms, springs, and what kills them. Each page runs this for its
 * own character only, at a fixed step (`STEP`), so a jump never waits on the network;
 * everyone else's characters are drawn from where their pages say they are.
 *
 * Units are tiles and seconds; y runs down.
 */
import { tileAt, overlaps, type Level, type Rect, type Role } from './level';
import { crawlerAt, deviceRect, moverRect, type WorldState } from './world';

export const STEP = 1 / 120;
/** A character's size. */
export const BODY_W = 0.7;
export const BODY_H = 1.3;

export const RUN = 7.5;
export const GRAVITY = 52;
export const JUMP = 17.5;
/** Letting go of jump while rising cuts the jump to this speed, for small hops. */
export const JUMP_CUT = 7;
export const SPRING = 25;
export const MAX_FALL = 24;
const GROUND_ACCEL = 90;
const AIR_ACCEL = 55;
const COYOTE = 0.09;
const BUFFER = 0.12;

export interface Input {
  left: boolean;
  right: boolean;
  /** Jump is held down. */
  jump: boolean;
}

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  ground: boolean;
  /** The platform it's standing on (`d3` a lift, `m1` a drifting platform), which carries it. */
  ride: string | null;
  /** Seconds left to jump after walking off an edge. */
  coyote: number;
  /** Seconds a jump pressed just before landing still counts. */
  buffer: number;
  /** Jump was held last step (so holding it doesn't jump again). */
  held: boolean;
  /** This jump can be cut short by letting go (not a spring's). */
  cuttable: boolean;
}

export function newBody(x: number, y: number): Body {
  return { x, y, vx: 0, vy: 0, face: 1, ground: false, ride: null, coyote: 0, buffer: 0, held: false, cuttable: false };
}

export const bodyRect = (b: { x: number; y: number }): Rect => ({ x: b.x, y: b.y, w: BODY_W, h: BODY_H });

export type Death = 'bramble' | 'sun' | 'shadow' | 'beetle' | 'fall';

export interface StepResult {
  died: Death | null;
  jumped: boolean;
  sprang: boolean;
  landed: boolean;
}

/** Whether a tile is solid on every side. */
export const solidFor = (c: string) => c === '#';
/** Whether a tile holds this role up from above (and lets it jump up through from below): ledges, and its own bridges. */
export const ledgeFor = (c: string, role: Role) => c === '=' || (c === 'L' && role === 0) || (c === 'N' && role === 1);

/** Where a platform (a lift or a drifting one) is at world time `t`. */
function platformRect(level: Level, world: WorldState, key: string, t: number): Rect | null {
  const i = Number(key.slice(1));
  if (key[0] === 'd') return level.devices[i]?.kind === 'lift' ? deviceRect(level, world, i, t) : null;
  const m = level.movers[i];
  return m ? moverRect(m, t) : null;
}

function platformKeys(level: Level): string[] {
  return [...level.devices.flatMap((d, i) => (d.kind === 'lift' ? [`d${i}`] : [])), ...level.movers.map((_, i) => `m${i}`)];
}

/** Everything solid on every side near a box: ground tiles and gates. */
function solidsNear(level: Level, world: WorldState, box: Rect, t: number): Rect[] {
  const out: Rect[] = [];
  for (let y = Math.floor(box.y); y <= Math.floor(box.y + box.h - 1e-6); y++)
    for (let x = Math.floor(box.x); x <= Math.floor(box.x + box.w - 1e-6); x++) if (solidFor(tileAt(level, x, y))) out.push({ x, y, w: 1, h: 1 });
  level.devices.forEach((d, i) => {
    if (d.kind !== 'gate') return;
    const r = deviceRect(level, world, i, t);
    if (r.h > 0.01 && overlaps(r, box)) out.push(r);
  });
  return out;
}

/** Moves a body one step for a role. `t` is the world time at the end of the step, in ms. */
export function step(level: Level, world: WorldState, body: Body, role: Role, input: Input, t: number, dt = STEP): StepResult {
  const res: StepResult = { died: null, jumped: false, sprang: false, landed: false };
  const t0 = t - dt * 1000;

  // Ride whatever it stood on.
  if (body.ride) {
    const was = platformRect(level, world, body.ride, t0);
    const now = platformRect(level, world, body.ride, t);
    if (was && now) {
      body.x += now.x - was.x;
      body.y += now.y - was.y;
    }
  }

  // Running.
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir) body.face = dir as 1 | -1;
  const target = dir * RUN;
  const accel = (body.ground ? GROUND_ACCEL : AIR_ACCEL) * dt;
  body.vx = body.vx < target ? Math.min(target, body.vx + accel) : Math.max(target, body.vx - accel);
  body.x += body.vx * dt;
  for (const s of solidsNear(level, world, bodyRect(body), t)) {
    if (!overlaps(bodyRect(body), s)) continue;
    if (body.vx > 0) body.x = s.x - BODY_W;
    else if (body.vx < 0) body.x = s.x + s.w;
    body.vx = 0;
  }

  // Jumping.
  const pressed = input.jump && !body.held;
  body.held = input.jump;
  body.buffer = pressed ? BUFFER : Math.max(0, body.buffer - dt);
  body.coyote = body.ground ? COYOTE : Math.max(0, body.coyote - dt);
  if (body.buffer > 0 && body.coyote > 0) {
    body.vy = -JUMP;
    body.buffer = 0;
    body.coyote = 0;
    body.ground = false;
    body.ride = null;
    body.cuttable = true;
    res.jumped = true;
  }
  if (body.cuttable && !input.jump && body.vy < -JUMP_CUT) body.vy = -JUMP_CUT;
  if (body.vy >= 0) body.cuttable = false;

  // Falling and landing.
  body.vy = Math.min(MAX_FALL, body.vy + GRAVITY * dt);
  const bottomBefore = body.y + BODY_H;
  body.y += body.vy * dt;
  const wasGround = body.ground;
  body.ground = false;
  body.ride = null;
  const land = (top: number, ride: string | null) => {
    body.y = top - BODY_H;
    body.vy = 0;
    body.ground = true;
    body.ride = ride;
  };
  for (const s of solidsNear(level, world, bodyRect(body), t)) {
    if (!overlaps(bodyRect(body), s)) continue;
    if (body.vy > 0) land(s.y, null);
    else if (body.vy < 0) {
      body.y = s.y + s.h;
      body.vy = 0;
    }
  }
  if (body.vy >= 0) {
    const bottom = body.y + BODY_H;
    // Ledges, its own bridges and springs: solid from above only.
    for (let y = Math.floor(bottomBefore - 0.05); y <= Math.floor(bottom); y++)
      for (let x = Math.floor(body.x); x <= Math.floor(body.x + BODY_W - 1e-6); x++) {
        const c = tileAt(level, x, y);
        const top = ledgeFor(c, role) ? y : c === 'j' ? y + 0.55 : null;
        if (top === null || bottomBefore > top + 0.05 || bottom < top) continue;
        if (c === 'j') {
          body.y = top - BODY_H;
          body.vy = -SPRING;
          body.cuttable = false;
          res.sprang = true;
        } else land(top, null);
      }
    // Lifts and drifting platforms: also from above, measured against where they were.
    if (!res.sprang)
      for (const key of platformKeys(level)) {
        const was = platformRect(level, world, key, t0)!;
        const now = platformRect(level, world, key, t)!;
        if (body.x + BODY_W <= now.x || body.x >= now.x + now.w) continue;
        if (bottomBefore > was.y + 0.1 || body.y + BODY_H < now.y) continue;
        land(now.y, key);
      }
  }
  res.landed = body.ground && !wasGround;

  // A closing gate pushes a body out of its way, the shortest way.
  for (const s of solidsNear(level, world, bodyRect(body), t)) {
    const b = bodyRect(body);
    if (!overlaps(b, s)) continue;
    const pushes = [
      { dx: s.x - (b.x + b.w), dy: 0 },
      { dx: s.x + s.w - b.x, dy: 0 },
      { dx: 0, dy: s.y + s.h - b.y },
    ].sort((p, q) => Math.abs(p.dx) + Math.abs(p.dy) - (Math.abs(q.dx) + Math.abs(q.dy)));
    body.x += pushes[0]!.dx;
    body.y += pushes[0]!.dy;
  }

  res.died = hazard(level, role, bodyRect(body), t);
  return res;
}

/** What kills a body standing here, if anything. */
export function hazard(level: Level, role: Role, b: Rect, t: number): Death | null {
  if (b.y > level.h + 1) return 'fall';
  const inner = { x: b.x + 0.1, y: b.y + 0.1, w: b.w - 0.2, h: b.h - 0.15 };
  for (let y = Math.floor(inner.y); y <= Math.floor(inner.y + inner.h); y++)
    for (let x = Math.floor(inner.x); x <= Math.floor(inner.x + inner.w); x++) {
      const c = tileAt(level, x, y);
      if (c !== 'x' && c !== 's' && c !== 'n') continue;
      if (!overlaps(inner, { x, y: y + 0.45, w: 1, h: 0.55 })) continue;
      if (c === 'x') return 'bramble';
      if (c === 's' && role === 1) return 'sun';
      if (c === 'n' && role === 0) return 'shadow';
    }
  for (const c of level.crawlers) if (overlaps(inner, crawlerAt(c, t))) return 'beetle';
  return null;
}
