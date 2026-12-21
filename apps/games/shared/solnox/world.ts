/**
 * Sol & Nox's shared world (no React): what every player sees the same, whoever's page it
 * is. Switches (levers and plates), the gates and lifts they move, gems, each team's
 * checkpoint, and who's through the doors.
 *
 * Online, the game's venue (worker/solnox/) holds this and is the only one that changes
 * it; each page moves its own character (physics.ts) and tells the venue where it is, and
 * the venue presses plates from where everyone stands. On one keyboard the page runs the
 * same functions itself.
 *
 * Time is "world time": milliseconds since the level started. Anything that moves is
 * worked out from it, so every page draws a gate or a drifting platform in the same
 * place without being told where it is: a gate or lift remembers only when it was last
 * switched and how far along it was then.
 */
import { overlaps, type CrawlerDef, type Level, type MoverDef, type Rect, type Role } from './level';

/** Up to four teams of two play one level. */
export const TEAMS = 4;

export interface DeviceState {
  /** Switched on (a gate open, a lift at its far end, or getting there). */
  on: boolean;
  /** When it last switched, in world time. */
  at: number;
  /** How far along it was then, 0 to 1. */
  p0: number;
}

export interface WorldState {
  levers: Record<string, boolean>;
  plates: Record<string, boolean>;
  /** Each gate and lift, in the level's order. */
  devices: DeviceState[];
  /** Each gem: the team that took it, or -1. */
  gems: number[];
  /** Each team's furthest checkpoint flag, or -1 for none yet. */
  flags: number[];
  /** When each team got both of its players through their doors (world time), or null. */
  done: (number | null)[];
  /** How many times each team's players have died. */
  deaths: number[];
}

export function newWorld(level: Level): WorldState {
  return {
    levers: Object.fromEntries(level.levers.map((l) => [l.id, false])),
    plates: Object.fromEntries(level.plates.map((p) => [p.id, false])),
    devices: level.devices.map(() => ({ on: false, at: 0, p0: 0 })),
    gems: level.gems.map(() => -1),
    flags: Array.from({ length: TEAMS }, () => -1),
    done: Array.from({ length: TEAMS }, () => null),
    deaths: Array.from({ length: TEAMS }, () => 0),
  };
}

/** A gate opens in this long; a lift moves this many tiles a second. */
export const GATE_SECONDS = 0.6;
export const LIFT_SPEED = 3;
/** Lifts and drifting platforms are this thick. */
export const PLATFORM_H = 0.5;

function deviceSeconds(level: Level, i: number): number {
  const d = level.devices[i]!;
  return d.kind === 'gate' ? GATE_SECONDS : Math.max(0.3, Math.hypot(d.to[0], d.to[1]) / LIFT_SPEED);
}

/** How far along a gate or lift is at world time `t`: 0 closed or home, 1 open or at its far end. */
export function deviceProgress(level: Level, world: WorldState, i: number, t: number): number {
  const s = world.devices[i]!;
  const moved = Math.max(0, t - s.at) / 1000 / deviceSeconds(level, i);
  return Math.min(1, Math.max(0, s.p0 + (s.on ? moved : -moved)));
}

/** Where a gate's solid part or a lift's platform is at world time `t`. A fully open gate has no height. */
export function deviceRect(level: Level, world: WorldState, i: number, t: number): Rect {
  const d = level.devices[i]!;
  const p = deviceProgress(level, world, i, t);
  if (d.kind === 'gate') return { x: d.x, y: d.y, w: d.w, h: d.h * (1 - p) };
  return { x: d.x + d.to[0] * p, y: d.y + d.to[1] * p, w: d.w, h: PLATFORM_H };
}

/** Where a drifting platform is at world time `t`: it eases out and back once each period. */
export function moverRect(m: MoverDef, t: number): Rect {
  const k = (1 - Math.cos((2 * Math.PI * t) / 1000 / m.period)) / 2;
  return { x: m.x + m.to[0] * k, y: m.y + m.to[1] * k, w: m.w, h: PLATFORM_H };
}

export const CRAWLER_W = 0.8;
export const CRAWLER_H = 0.55;

/** Where a thorn beetle is at world time `t`, and which way it's walking. */
export function crawlerAt(c: CrawlerDef, t: number): Rect & { face: 1 | -1 } {
  const phase = ((t / 1000 / c.period) % 1 + 1) % 1;
  const k = phase < 0.5 ? phase * 2 : 2 - phase * 2;
  return { x: c.x + c.to * k + (1 - CRAWLER_W) / 2, y: c.y + 1 - CRAWLER_H, w: CRAWLER_W, h: CRAWLER_H, face: (phase < 0.5) === c.to > 0 ? 1 : -1 };
}

/** Whether a switch (a lever or a plate) is on. */
export const switchOn = (world: WorldState, id: string) => !!(world.levers[id] ?? world.plates[id]);

/**
 * Whether a gate or lift's switches have it on. Its plates hold it on while anyone stands
 * on one. Its levers work like the two switches of a stairwell light: each one flips it,
 * so a lift with a lever at the bottom and one at the top can be called from either end.
 */
export function wantsOn(world: WorldState, by: string[]): boolean {
  const levers = by.filter((id) => id in world.levers && world.levers[id]).length;
  return levers % 2 === 1 || by.some((id) => world.plates[id]);
}

/** Brings every gate and lift in line with its switches, from world time `t`. True if any changed. */
export function syncDevices(level: Level, world: WorldState, t: number): boolean {
  let changed = false;
  level.devices.forEach((d, i) => {
    const on = wantsOn(world, d.by);
    const s = world.devices[i]!;
    if (s.on === on) return;
    world.devices[i] = { on, at: t, p0: deviceProgress(level, world, i, t) };
    changed = true;
  });
  return changed;
}

/** The part of a plate that feet press. */
export function plateRect(p: { x: number; y: number; w?: number }): Rect {
  return { x: p.x + 0.05, y: p.y + 0.7, w: (p.w ?? 1) - 0.1, h: 0.35 };
}

/**
 * Presses the plates under these bodies (everyone still in the level and alive) and lets
 * go of the rest, moving gates and lifts to match. True if anything changed.
 */
export function pressPlates(level: Level, world: WorldState, bodies: Rect[], t: number): boolean {
  let changed = false;
  for (const p of level.plates) {
    const r = plateRect(p);
    const down = bodies.some((b) => overlaps(b, r));
    if (world.plates[p.id] !== down) {
      world.plates[p.id] = down;
      changed = true;
    }
  }
  return syncDevices(level, world, t) || changed;
}

const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Whether a body is close enough to a lever to pull it. */
export function nearLever(lever: { x: number; y: number }, body: Rect): boolean {
  const c = center(body);
  return Math.abs(c.x - (lever.x + 0.5)) < 1.1 && Math.abs(c.y - (lever.y + 0.5)) < 1.4;
}

/** Pulls a lever if the body is at it. True if it moved. */
export function pullLever(level: Level, world: WorldState, id: string, body: Rect, t: number): boolean {
  const lever = level.levers.find((l) => l.id === id);
  if (!lever || !nearLever(lever, body)) return false;
  world.levers[id] = !world.levers[id];
  syncDevices(level, world, t);
  return true;
}

/** The square a gem can be picked up in. */
export const gemRect = (g: { x: number; y: number }): Rect => ({ x: g.x + 0.2, y: g.y + 0.2, w: 0.6, h: 0.6 });

/** Gives a gem to a team, if it's still there, it's this role's and the body is touching it. */
export function takeGem(level: Level, world: WorldState, i: number, team: number, role: Role, body: Rect): boolean {
  const gem = level.gems[i];
  if (!gem || gem.role !== role || world.gems[i] !== -1) return false;
  const reach = { x: body.x - 0.3, y: body.y - 0.3, w: body.w + 0.6, h: body.h + 0.6 };
  if (!overlaps(reach, gemRect(gem))) return false;
  world.gems[i] = team;
  return true;
}

/** Where a flag can be touched: its pole and a little round it. */
export const flagRect = (f: { x: number; y: number }): Rect => ({ x: f.x, y: f.y - 1, w: 1, h: 2 });

/** Moves a team's checkpoint to a flag the body is touching, if it's further on. */
export function reachFlag(level: Level, world: WorldState, i: number, team: number, body: Rect): boolean {
  const f = level.flags[i];
  if (!f || i <= world.flags[team]! || !overlaps(body, flagRect(f))) return false;
  world.flags[team] = i;
  return true;
}

/** Whether a body is standing in its own door. */
export function inDoor(level: Level, role: Role, body: Rect): boolean {
  const d = level.doors[role];
  const c = center(body);
  return c.x > d.x - 0.1 && c.x < d.x + 1.1 && body.y + body.h > d.y + 0.4 && body.y + body.h < d.y + 1.2;
}

/** Marks a team done if both of its players stand in their doors. True if it just finished. */
export function checkDone(level: Level, world: WorldState, team: number, sol: Rect | null, nox: Rect | null, t: number): boolean {
  if (world.done[team] !== null || !sol || !nox) return false;
  if (!inDoor(level, 0, sol) || !inDoor(level, 1, nox)) return false;
  world.done[team] = t;
  return true;
}

/** Where a role on a team comes back after dying, or starts: its team's last flag, or the start. A body's top-left corner. */
export function spawnPoint(level: Level, world: WorldState, team: number, role: Role, h: number): { x: number; y: number } {
  const nudge = team * 0.12;
  const f = world.flags[team]! >= 0 ? level.flags[world.flags[team]!] : null;
  if (f) return { x: f.x + (role === 0 ? -0.55 : 0.85) + nudge, y: f.y + 1 - h };
  const s = level.starts[role];
  return { x: s.x + 0.15 + nudge, y: s.y + 1 - h };
}

/** How many gems of each team's, and how many of each role the level has. */
export function gemsOf(world: WorldState, team: number): number {
  return world.gems.filter((g) => g === team).length;
}
