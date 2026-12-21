/**
 * Rang Riot's rules (no React): 2 to 6 critters in a top-down arena, each with a
 * boomerang, in real time. One hit and you're out of the round; the last critter standing
 * scores a point, and the first to the target wins the match.
 *
 * - The stick runs (on ice you slide). The critter faces the way it runs.
 * - The RANG button: a quick tap swipes with the boomerang in your hand (it hits up
 *   close, and knocks away throws and shots coming at you). Hold it to wind up (you slow
 *   down), and let go to throw the way you face: the longer the wind-up, the further and
 *   faster. A boomerang flies out, then comes back to you; catch it to throw again. If it
 *   hits a wall on its way out it bounces and turns back. Tap again while it's out to call
 *   it back early. One stuck on a wall drops; walk over it to pick it up (or tap to call it).
 * - DASH: a quick burst the way you face, which also hops over pits and traps.
 * - FIRE: shoots whatever ranged power-up you're carrying (a sling, spark bolts, traps).
 * - Portals take critters, boomerangs and shots to their partner, keeping their speed.
 * - Power-ups turn up on the floor (and in broken crates): a triple, giant or seeking
 *   boomerang for the rest of the round, a sling, spark bolts or traps for FIRE, a
 *   shield that takes one hit, and quick feet.
 * - From SUDDEN_AFTER seconds in, the floor falls away from the edges inward.
 *
 * `step` moves the world on by `dt` seconds with each critter's input, changing the
 * state it's given, and lists what happened in `events` for the page's sounds and sparks.
 * World units: a tile is TILE (32) wide; the map's top left corner is 0,0.
 */
import { ARENA_IDS, TILE, gridOf, isFloor, isIce, isPit, isPortal, isWall, portalsOf, ringOf, type ArenaId, type Grid } from './maps';

export { TILE };

export const MAX_CRITTERS = 6;
export const R = 12;
export const WALK = 165;
export const SWIFT_WALK = 240;
export const CHARGE_SLOW = 0.5;
export const ACCEL = 1700;
export const ICE_ACCEL = 240;
export const DASH_SPEED = 560;
export const DASH_FOR = 0.17;
export const DASH_COOLDOWN = 1.1;
/** A press shorter than this is a swipe, not a throw. */
export const TAP = 0.16;
/** Seconds of winding up (after TAP) to a full throw. */
export const CHARGE_TIME = 0.55;
export const SWIPE_FOR = 0.13;
export const SWIPE_COOLDOWN = 0.32;
export const SWIPE_REACH = 36;
export const SWIPE_HALF_ARC = 1.1;
export const RANG_R = 8;
export const GIANT_R = 17;
export const RANG_SPEED_MIN = 380;
export const RANG_SPEED_MAX = 640;
export const OUT_MIN = 0.3;
export const OUT_MAX = 0.72;
export const BACK_ACCEL = 2200;
export const BACK_MAX = 600;
/** A boomerang lying on the floor flies back to its owner's hand after this long. */
export const DOWN_FOR = 6;
export const PELLET_SPEED = 680;
export const PELLET_R = 4;
export const BOLT_SPEED = 760;
export const BOLT_R = 5;
export const BOLT_BOUNCES = 4;
export const TRAP_R = 13;
export const TRAP_ARM = 0.7;
export const POWER_R = 11;
export const POWER_FIRST = 2.5;
export const POWER_EVERY = 5;
export const POWER_MAX = 3;
export const SWIFT_FOR = 8;
export const SUDDEN_AFTER = 45;
export const SUDDEN_EVERY = 1.6;
export const ROUND_CAP = 120;
export const COUNTDOWN = 2.4;
export const ROUND_END = 2.8;
export const FALL_FOR = 0.6;
export const PORTAL_COOLDOWN = 0.45;
export const TARGETS = [3, 5, 7] as const;

export type BotLevel = 'easy' | 'medium' | 'hard';
export type Mod = 'triple' | 'giant' | 'seeker';
export type AmmoKind = 'sling' | 'bolt' | 'trap';
export type PowerKind = Mod | AmmoKind | 'shield' | 'swift';
export const POWER_KINDS: PowerKind[] = ['triple', 'giant', 'seeker', 'sling', 'bolt', 'trap', 'shield', 'swift'];
export const AMMO: Record<AmmoKind, number> = { sling: 5, bolt: 3, trap: 2 };
export const POWER_NAMES: Record<PowerKind, string> = {
  triple: 'Triple rang',
  giant: 'Giant rang',
  seeker: 'Seeker rang',
  sling: 'Pebble sling',
  bolt: 'Spark bolts',
  trap: 'Bramble traps',
  shield: 'Bubble shield',
  swift: 'Quick feet',
};

/** What a player is doing: the stick (each −1 to 1) and which buttons are held. */
export interface Input {
  x: number;
  y: number;
  rang: boolean;
  dash: boolean;
  fire: boolean;
}
export const IDLE: Input = { x: 0, y: 0, rang: false, dash: false, fire: false };

export interface Critter {
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  alive: boolean;
  /** Seconds since it fell into a pit (for the drawing), or null. */
  falling: number | null;
  /** Holding its boomerang. */
  has: boolean;
  /** Seconds the RANG button has been held, or null. */
  press: number | null;
  /** 0 to 1 while winding up. */
  charge: number;
  swipe: number;
  swipeCd: number;
  dash: number;
  dashCd: number;
  shield: boolean;
  /** Seconds it can't be hit, just after its shield popped. */
  guard: number;
  swift: number;
  mod: Mod | null;
  ammo: { kind: AmmoKind; n: number } | null;
  fireCd: number;
  portalCd: number;
  /** Knock-outs this match. */
  kos: number;
  /** The buttons last step, to see presses. */
  was: { rang: boolean; dash: boolean; fire: boolean };
}

export interface Rang {
  id: number;
  owner: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: 'out' | 'back' | 'down';
  /** Seconds in this phase. */
  t: number;
  /** How long it flies out before turning back. */
  out: number;
  r: number;
  seek: boolean;
  /** An extra one from a triple: it vanishes when it gets back or drops. */
  ghost: boolean;
  portalCd: number;
  /** Seconds it has barely moved on its way back. */
  stuck: number;
  spin: number;
}

export interface Shot {
  id: number;
  kind: 'pellet' | 'bolt';
  owner: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  bounces: number;
  portalCd: number;
}

export interface Trap {
  id: number;
  owner: number;
  x: number;
  y: number;
  t: number;
}

export interface Power {
  id: number;
  kind: PowerKind;
  x: number;
  y: number;
  t: number;
}

export type RiotEvent =
  | { k: 'throw'; who: number; power: number }
  | { k: 'catch'; who: number }
  | { k: 'swipe'; who: number }
  | { k: 'deflect'; who: number; x: number; y: number }
  | { k: 'clash'; x: number; y: number }
  | { k: 'bounce'; x: number; y: number }
  | { k: 'ko'; who: number; by: number | null; x: number; y: number; how: 'rang' | 'swipe' | 'pellet' | 'bolt' | 'trap' | 'fall' }
  | { k: 'shield'; who: number; x: number; y: number }
  | { k: 'dash'; who: number }
  | { k: 'portal'; x: number; y: number; tx: number; ty: number }
  | { k: 'power'; who: number; kind: PowerKind }
  | { k: 'crate'; x: number; y: number }
  | { k: 'fire'; who: number; kind: AmmoKind }
  | { k: 'drop'; who: number }
  | { k: 'crumble'; level: number }
  | { k: 'go' }
  | { k: 'round'; winner: number | null }
  | { k: 'over'; champ: number };

export type Phase = 'countdown' | 'fight' | 'roundEnd' | 'over';

export interface RiotState {
  phase: Phase;
  /** Seconds into this phase. */
  t: number;
  /** Seconds into the fight this round. */
  clock: number;
  round: number;
  target: number;
  scores: number[];
  /** Arenas to play: one, or several to take turns with, round by round. */
  arenas: ArenaId[];
  arena: ArenaId;
  grid: Grid;
  portals: Map<number, number>;
  critters: Critter[];
  rangs: Rang[];
  shots: Shot[];
  traps: Trap[];
  powers: Power[];
  powerIn: number;
  /** Rings of floor fallen in sudden death. */
  fallen: number;
  fallIn: number;
  roundWinner: number | null;
  champ: number | null;
  nextId: number;
  rng: number;
  events: RiotEvent[];
}

// ---------- Random numbers (seeded, so a match can be replayed in tests) ----------

export function random(s: { rng: number }): number {
  // mulberry32
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------- Setting up ----------

export interface RiotOptions {
  players: number;
  target?: number;
  /** One arena, a list to take turns with, or 'all' (a different one each round). */
  arenas?: ArenaId | ArenaId[] | 'all';
  seed?: number;
}

export function newRiot(o: RiotOptions): RiotState {
  const players = Math.max(2, Math.min(MAX_CRITTERS, Math.floor(o.players)));
  const seed = o.seed ?? 1;
  const rngState = { rng: seed | 0 };
  let arenas: ArenaId[];
  if (o.arenas === undefined || o.arenas === 'all') {
    arenas = [...ARENA_IDS];
    for (let i = arenas.length - 1; i > 0; i--) {
      const j = Math.floor(random(rngState) * (i + 1));
      [arenas[i], arenas[j]] = [arenas[j]!, arenas[i]!];
    }
  } else arenas = Array.isArray(o.arenas) ? (o.arenas.length ? [...o.arenas] : ['court']) : [o.arenas];
  const s: RiotState = {
    phase: 'countdown',
    t: 0,
    clock: 0,
    round: 0,
    target: o.target ?? 5,
    scores: Array.from({ length: players }, () => 0),
    arenas,
    arena: arenas[0]!,
    grid: gridOf(arenas[0]!),
    portals: new Map(),
    critters: Array.from({ length: players }, () => newCritter(0, 0)),
    rangs: [],
    shots: [],
    traps: [],
    powers: [],
    powerIn: POWER_FIRST,
    fallen: 0,
    fallIn: SUDDEN_EVERY,
    roundWinner: null,
    champ: null,
    nextId: 1,
    rng: rngState.rng,
    events: [],
  };
  startRound(s);
  return s;
}

function newCritter(x: number, y: number): Critter {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    face: 0,
    alive: true,
    falling: null,
    has: true,
    press: null,
    charge: 0,
    swipe: 0,
    swipeCd: 0,
    dash: 0,
    dashCd: 0,
    shield: false,
    guard: 0,
    swift: 0,
    mod: null,
    ammo: null,
    fireCd: 0,
    portalCd: 0,
    kos: 0,
    was: { rang: false, dash: false, fire: false },
  };
}

/** Sets up the next round: its arena, everyone back at a start, nothing on the floor. */
function startRound(s: RiotState) {
  s.arena = s.arenas[s.round % s.arenas.length]!;
  s.grid = gridOf(s.arena);
  s.portals = portalsOf(s.grid);
  const spawns = [...'123456'].map((c) => s.grid.tiles.indexOf(c));
  // A different start for each critter each round.
  for (let i = spawns.length - 1; i > 0; i--) {
    const j = Math.floor(random(s) * (i + 1));
    [spawns[i], spawns[j]] = [spawns[j]!, spawns[i]!];
  }
  const { w, h } = s.grid;
  s.critters = s.critters.map((c, i) => {
    const at = spawns[i]!;
    const n = newCritter((at % w) * TILE + TILE / 2, Math.floor(at / w) * TILE + TILE / 2);
    n.kos = c.kos;
    // Face the middle.
    n.face = Math.atan2(h * TILE * 0.5 - n.y, w * TILE * 0.5 - n.x);
    return n;
  });
  s.rangs = [];
  s.shots = [];
  s.traps = [];
  s.powers = [];
  s.powerIn = POWER_FIRST;
  s.fallen = 0;
  s.fallIn = SUDDEN_EVERY;
  s.clock = 0;
  s.roundWinner = null;
  s.phase = 'countdown';
  s.t = 0;
}

// ---------- The grid ----------

export const tileAt = (g: Grid, x: number, y: number): string | undefined => {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < 0 || ty < 0 || tx >= g.w || ty >= g.h) return undefined;
  return g.tiles[ty * g.w + tx];
};
export const indexAt = (g: Grid, x: number, y: number) => Math.floor(y / TILE) * g.w + Math.floor(x / TILE);
export const centerOf = (g: Grid, i: number) => ({ x: (i % g.w) * TILE + TILE / 2, y: Math.floor(i / g.w) * TILE + TILE / 2 });

/** Pushes a circle out of any wall or crate it overlaps. Returns the tile index it hit, or -1. */
function pushOut(g: Grid, p: { x: number; y: number }, r: number): number {
  let hit = -1;
  for (let pass = 0; pass < 2; pass++) {
    const x0 = Math.floor((p.x - r) / TILE);
    const x1 = Math.floor((p.x + r) / TILE);
    const y0 = Math.floor((p.y - r) / TILE);
    const y1 = Math.floor((p.y + r) / TILE);
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        const out = tx < 0 || ty < 0 || tx >= g.w || ty >= g.h;
        if (!out && !isWall(g.tiles[ty * g.w + tx])) continue;
        const cx = Math.max(tx * TILE, Math.min(p.x, tx * TILE + TILE));
        const cy = Math.max(ty * TILE, Math.min(p.y, ty * TILE + TILE));
        let dx = p.x - cx;
        let dy = p.y - cy;
        let d = Math.hypot(dx, dy);
        if (d >= r) continue;
        if (d < 1e-6) {
          // The middle is inside the tile: push out the nearest side.
          const left = p.x - tx * TILE;
          const right = tx * TILE + TILE - p.x;
          const up = p.y - ty * TILE;
          const down = ty * TILE + TILE - p.y;
          const m = Math.min(left, right, up, down);
          (dx = m === left ? -1 : m === right ? 1 : 0), (dy = m === up ? -1 : m === down ? 1 : 0);
          d = 0;
          p.x += dx * (m + r);
          p.y += dy * (m + r);
        } else {
          p.x += (dx / d) * (r - d);
          p.y += (dy / d) * (r - d);
        }
        if (!out) hit = ty * g.w + tx;
      }
  }
  return hit;
}

/** Whether a straight line between two points is clear of walls and crates (pits don't block). */
export function clearLine(g: Grid, ax: number, ay: number, bx: number, by: number): boolean {
  const d = Math.hypot(bx - ax, by - ay);
  const n = Math.ceil(d / (TILE / 4));
  for (let i = 1; i < n; i++) if (isWall(tileAt(g, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n))) return false;
  return true;
}

/** Breaks a crate: it turns to floor and maybe leaves a power-up. */
function breakCrate(s: RiotState, i: number) {
  if (s.grid.tiles[i] !== 'x') return;
  s.grid.tiles[i] = '.';
  const c = centerOf(s.grid, i);
  s.events.push({ k: 'crate', x: c.x, y: c.y });
  if (random(s) < 0.4) s.powers.push({ id: s.nextId++, kind: POWER_KINDS[Math.floor(random(s) * POWER_KINDS.length)]!, x: c.x, y: c.y, t: 0 });
}

/** Moves something along its velocity through portals: true if it went through one. */
function portal(s: RiotState, p: { x: number; y: number; vx: number; vy: number; portalCd: number }, fallback = 0): boolean {
  if (p.portalCd > 0) return false;
  const i = indexAt(s.grid, p.x, p.y);
  const to = s.portals.get(i);
  if (to === undefined || !isPortal(s.grid.tiles[i] ?? '') || !isPortal(s.grid.tiles[to] ?? '')) return false;
  const c = centerOf(s.grid, to);
  const sp = Math.hypot(p.vx, p.vy);
  const a = sp > 1 ? Math.atan2(p.vy, p.vx) : fallback;
  const from = { x: p.x, y: p.y };
  // Come out on the far side of the partner, the same way it went in.
  p.x = c.x + Math.cos(a) * TILE * 0.5;
  p.y = c.y + Math.sin(a) * TILE * 0.5;
  p.portalCd = PORTAL_COOLDOWN;
  s.events.push({ k: 'portal', x: from.x, y: from.y, tx: p.x, ty: p.y });
  return true;
}

// ---------- The step ----------

const angleDiff = (a: number, b: number) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export function alive(s: RiotState): number[] {
  return s.critters.flatMap((c, i) => (c.alive ? [i] : []));
}

export function step(s: RiotState, inputs: Input[], dt: number) {
  s.t += dt;
  if (s.phase === 'over') return;
  if (s.phase === 'countdown') {
    if (s.t >= COUNTDOWN) {
      s.phase = 'fight';
      s.t = 0;
      s.events.push({ k: 'go' });
    }
    // Turning on the spot is fine while waiting.
    s.critters.forEach((c, i) => {
      const inp = inputs[i] ?? IDLE;
      if (Math.hypot(inp.x, inp.y) > 0.2) c.face = Math.atan2(inp.y, inp.x);
      c.was = { rang: inp.rang, dash: inp.dash, fire: inp.fire };
    });
    return;
  }
  if (s.phase === 'roundEnd') {
    // Things finish flying, but nobody can be hit any more.
    moveCritters(s, inputs, dt, false);
    moveRangs(s, dt);
    moveShots(s, dt);
    if (s.t >= ROUND_END) {
      const champ = s.scores.findIndex((p) => p >= s.target);
      if (champ >= 0) {
        s.phase = 'over';
        s.t = 0;
        s.champ = champ;
        s.events.push({ k: 'over', champ });
      } else {
        s.round++;
        startRound(s);
      }
    }
    return;
  }
  s.clock += dt;
  moveCritters(s, inputs, dt, true);
  moveRangs(s, dt);
  moveShots(s, dt);
  traps(s, dt);
  powers(s, dt);
  sudden(s, dt);
  const left = alive(s);
  if (left.length <= 1 || s.clock >= ROUND_CAP) {
    const winner = left.length === 1 ? left[0]! : null;
    if (winner !== null) s.scores[winner]!++;
    s.roundWinner = winner;
    s.phase = 'roundEnd';
    s.t = 0;
    s.events.push({ k: 'round', winner });
  }
}

function ko(s: RiotState, who: number, by: number | null, how: Extract<RiotEvent, { k: 'ko' }>['how']): boolean {
  const c = s.critters[who]!;
  if (!c.alive || s.phase !== 'fight') return false;
  if (c.guard > 0 && how !== 'fall') return false;
  if (c.shield && how !== 'fall') {
    c.shield = false;
    c.guard = 0.5;
    s.events.push({ k: 'shield', who, x: c.x, y: c.y });
    return false;
  }
  c.alive = false;
  if (how === 'fall') c.falling = 0;
  if (by !== null && by !== who) s.critters[by]!.kos++;
  s.events.push({ k: 'ko', who, by, x: c.x, y: c.y, how });
  // Its boomerang drops where it is.
  for (const r of s.rangs) if (r.owner === who && r.phase !== 'down') (r.phase = 'down'), (r.t = 0);
  return true;
}

function moveCritters(s: RiotState, inputs: Input[], dt: number, live: boolean) {
  const g = s.grid;
  s.critters.forEach((c, i) => {
    if (c.falling !== null) c.falling += dt;
    if (!c.alive) return;
    const inp = live ? (inputs[i] ?? IDLE) : IDLE;
    const pressed = (b: 'rang' | 'dash' | 'fire') => inp[b] && !c.was[b];
    for (const k of ['swipe', 'swipeCd', 'dash', 'dashCd', 'swift', 'fireCd', 'portalCd', 'guard'] as const) c[k] = Math.max(0, c[k] - dt);

    let mx = inp.x;
    let my = inp.y;
    const m = Math.hypot(mx, my);
    if (m > 1) (mx /= m), (my /= m);
    if (m > 0.2) c.face = Math.atan2(my, mx);

    // The RANG button.
    if (live) {
      if (c.has) {
        if (pressed('rang')) c.press = 0;
        if (c.press !== null) {
          if (inp.rang) {
            c.press += dt;
            c.charge = Math.min(1, Math.max(0, (c.press - TAP) / CHARGE_TIME));
          } else {
            if (c.press < TAP) swipe(s, i);
            else throwRang(s, i, c.charge);
            c.press = null;
            c.charge = 0;
          }
        }
      } else {
        c.press = null;
        c.charge = 0;
        if (pressed('rang')) {
          for (const r of s.rangs)
            if (r.owner === i && !r.ghost && (r.phase === 'out' || r.phase === 'down')) {
              r.phase = 'back';
              r.t = 0;
              r.stuck = 0;
            }
        }
      }
      if (pressed('dash') && c.dashCd <= 0) {
        c.dash = DASH_FOR;
        c.dashCd = DASH_COOLDOWN;
        s.events.push({ k: 'dash', who: i });
      }
      if (inp.fire && c.ammo && c.fireCd <= 0 && (pressed('fire') || c.ammo.kind === 'sling')) fire(s, i);
    }

    // Moving.
    const winding = c.press !== null && c.press >= TAP;
    const speed = (c.swift > 0 ? SWIFT_WALK : WALK) * (winding ? CHARGE_SLOW : 1);
    if (c.dash > 0) {
      c.vx = Math.cos(c.face) * DASH_SPEED;
      c.vy = Math.sin(c.face) * DASH_SPEED;
    } else {
      const accel = isIce(tileAt(g, c.x, c.y)) ? ICE_ACCEL : ACCEL;
      const tx = mx * speed;
      const ty = my * speed;
      const dx = tx - c.vx;
      const dy = ty - c.vy;
      const d = Math.hypot(dx, dy);
      const most = accel * dt;
      if (d <= most) (c.vx = tx), (c.vy = ty);
      else (c.vx += (dx / d) * most), (c.vy += (dy / d) * most);
    }
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    if (pushOut(g, c, R) >= 0 && c.dash > 0) c.dash = 0;
    portal(s, c, c.face);
    pushOut(g, c, R);
    c.was = { rang: inp.rang, dash: inp.dash, fire: inp.fire };
  });

  // Critters shove each other apart.
  const cs = s.critters;
  for (let a = 0; a < cs.length; a++)
    for (let b = a + 1; b < cs.length; b++) {
      const p = cs[a]!;
      const q = cs[b]!;
      if (!p.alive || !q.alive) continue;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d >= R * 2 || d < 1e-6) continue;
      const push = (R * 2 - d) / 2;
      p.x -= (dx / d) * push;
      p.y -= (dy / d) * push;
      q.x += (dx / d) * push;
      q.y += (dy / d) * push;
      pushOut(g, p, R);
      pushOut(g, q, R);
    }

  // Pits, and picking things up.
  cs.forEach((c, i) => {
    if (!c.alive) return;
    if (c.dash <= 0 && isPit(tileAt(g, c.x, c.y))) {
      ko(s, i, null, 'fall');
      if (s.phase !== 'fight') {
        // Between rounds nobody falls for good: back onto the nearest floor.
        nudgeToFloor(s, c);
      }
      return;
    }
    for (const r of s.rangs)
      if (r.owner === i && r.phase === 'down' && Math.hypot(r.x - c.x, r.y - c.y) < R + r.r + 4) {
        r.phase = 'back';
        r.t = 0;
      }
    for (let k = s.powers.length - 1; k >= 0; k--) {
      const p = s.powers[k]!;
      if (Math.hypot(p.x - c.x, p.y - c.y) > R + POWER_R) continue;
      s.powers.splice(k, 1);
      take(c, p.kind);
      s.events.push({ k: 'power', who: i, kind: p.kind });
    }
  });
}

function nudgeToFloor(s: RiotState, c: Critter) {
  let best = -1;
  let bestD = Infinity;
  s.grid.tiles.forEach((t, i) => {
    if (!isFloor(t)) return;
    const p = centerOf(s.grid, i);
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d < bestD) (bestD = d), (best = i);
  });
  if (best >= 0) Object.assign(c, centerOf(s.grid, best));
}

function take(c: Critter, kind: PowerKind) {
  if (kind === 'triple' || kind === 'giant' || kind === 'seeker') c.mod = kind;
  else if (kind === 'sling' || kind === 'bolt' || kind === 'trap') c.ammo = { kind, n: AMMO[kind] };
  else if (kind === 'shield') c.shield = true;
  else c.swift = SWIFT_FOR;
}

function swipe(s: RiotState, i: number) {
  const c = s.critters[i]!;
  if (c.swipeCd > 0) return;
  c.swipe = SWIPE_FOR;
  c.swipeCd = SWIPE_COOLDOWN;
  s.events.push({ k: 'swipe', who: i });
  const inArc = (x: number, y: number, r: number) => {
    const d = Math.hypot(x - c.x, y - c.y);
    return d < R + SWIPE_REACH + r && (d < R + r || Math.abs(angleDiff(Math.atan2(y - c.y, x - c.x), c.face)) < SWIPE_HALF_ARC);
  };
  // Swat throws and shots away.
  for (const r of s.rangs) {
    if (r.owner === i || r.phase === 'down' || !inArc(r.x, r.y, r.r)) continue;
    const sp = Math.max(RANG_SPEED_MIN, Math.hypot(r.vx, r.vy));
    r.vx = Math.cos(c.face) * sp;
    r.vy = Math.sin(c.face) * sp;
    r.phase = 'out';
    r.out = r.t + 0.25;
    s.events.push({ k: 'deflect', who: i, x: r.x, y: r.y });
  }
  for (const sh of s.shots) {
    if (sh.owner === i || !inArc(sh.x, sh.y, 4)) continue;
    const sp = Math.hypot(sh.vx, sh.vy);
    sh.vx = Math.cos(c.face) * sp;
    sh.vy = Math.sin(c.face) * sp;
    sh.owner = i;
    sh.t = 0;
    s.events.push({ k: 'deflect', who: i, x: sh.x, y: sh.y });
  }
  // Hit critters up close.
  s.critters.forEach((o, j) => {
    if (j !== i && o.alive && inArc(o.x, o.y, R)) ko(s, j, i, 'swipe');
  });
  // And crates.
  const fx = c.x + Math.cos(c.face) * (R + SWIPE_REACH * 0.6);
  const fy = c.y + Math.sin(c.face) * (R + SWIPE_REACH * 0.6);
  const t = indexAt(s.grid, fx, fy);
  if (tileAt(s.grid, fx, fy) === 'x') breakCrate(s, t);
}

function throwRang(s: RiotState, i: number, charge: number) {
  const c = s.critters[i]!;
  c.has = false;
  const power = 0.25 + 0.75 * charge;
  const giant = c.mod === 'giant';
  const speed = (RANG_SPEED_MIN + (RANG_SPEED_MAX - RANG_SPEED_MIN) * power) * (giant ? 0.85 : 1);
  const out = OUT_MIN + (OUT_MAX - OUT_MIN) * power;
  const angles = c.mod === 'triple' ? [0, -0.32, 0.32] : [0];
  angles.forEach((da, k) => {
    const a = c.face + da;
    s.rangs.push({
      id: s.nextId++,
      owner: i,
      x: c.x + Math.cos(a) * (R + 2),
      y: c.y + Math.sin(a) * (R + 2),
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      phase: 'out',
      t: 0,
      out,
      r: giant ? GIANT_R : RANG_R,
      seek: c.mod === 'seeker',
      ghost: k > 0,
      portalCd: 0,
      stuck: 0,
      spin: 0,
    });
  });
  s.events.push({ k: 'throw', who: i, power });
}

function fire(s: RiotState, i: number) {
  const c = s.critters[i]!;
  const ammo = c.ammo!;
  const kind = ammo.kind;
  if (kind === 'trap') {
    s.traps.push({ id: s.nextId++, owner: i, x: c.x - Math.cos(c.face) * (R + 6), y: c.y - Math.sin(c.face) * (R + 6), t: 0 });
    c.fireCd = 0.4;
  } else {
    const speed = kind === 'sling' ? PELLET_SPEED : BOLT_SPEED;
    const spread = kind === 'sling' ? (random(s) - 0.5) * 0.08 : 0;
    const a = c.face + spread;
    s.shots.push({ id: s.nextId++, kind: kind === 'sling' ? 'pellet' : 'bolt', owner: i, x: c.x + Math.cos(a) * (R + 4), y: c.y + Math.sin(a) * (R + 4), vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, t: 0, bounces: 0, portalCd: 0 });
    c.fireCd = kind === 'sling' ? 0.24 : 0.45;
  }
  s.events.push({ k: 'fire', who: i, kind });
  ammo.n--;
  if (ammo.n <= 0) c.ammo = null;
}

/** Where a boomerang heads to get home: straight to its owner, or into a portal when that's quicker. */
export function homeward(s: RiotState, r: { x: number; y: number }, to: { x: number; y: number }) {
  let best = { x: to.x, y: to.y };
  let bestD = Math.hypot(to.x - r.x, to.y - r.y);
  for (const [a, b] of s.portals) {
    if (!isPortal(s.grid.tiles[a] ?? '')) continue;
    const pa = centerOf(s.grid, a);
    const pb = centerOf(s.grid, b);
    const d = Math.hypot(pa.x - r.x, pa.y - r.y) + Math.hypot(to.x - pb.x, to.y - pb.y) + TILE;
    if (d < bestD) (bestD = d), (best = pa);
  }
  return best;
}

function moveRangs(s: RiotState, dt: number) {
  const g = s.grid;
  for (let k = s.rangs.length - 1; k >= 0; k--) {
    const r = s.rangs[k]!;
    const owner = s.critters[r.owner]!;
    r.t += dt;
    r.portalCd = Math.max(0, r.portalCd - dt);
    if (r.phase === 'down') {
      r.spin = 0;
      if (r.ghost && r.t > 0.6) s.rangs.splice(k, 1);
      else if (owner.alive && r.t >= DOWN_FOR) {
        // Back in its owner's hand, however far away.
        s.rangs.splice(k, 1);
        owner.has = true;
        s.events.push({ k: 'catch', who: r.owner });
      } else if (owner.alive && isPit(tileAt(g, r.x, r.y))) (r.phase = 'back'), (r.t = 0), (r.stuck = 0);
      continue;
    }
    r.spin += dt * 18;
    if (r.phase === 'out') {
      if (r.seek) {
        let b: Critter | null = null;
        let bestD = 380;
        for (let j = 0; j < s.critters.length; j++) {
          const o = s.critters[j]!;
          if (j === r.owner || !o.alive) continue;
          const d = Math.hypot(o.x - r.x, o.y - r.y);
          const off = Math.abs(angleDiff(Math.atan2(o.y - r.y, o.x - r.x), Math.atan2(r.vy, r.vx)));
          if (d < bestD && off < 1.4) (bestD = d), (b = o);
        }
        if (b) {
          const a = Math.atan2(r.vy, r.vx);
          const want = Math.atan2(b.y - r.y, b.x - r.x);
          const turn = Math.max(-5 * dt, Math.min(5 * dt, angleDiff(want, a)));
          const sp = Math.hypot(r.vx, r.vy);
          r.vx = Math.cos(a + turn) * sp;
          r.vy = Math.sin(a + turn) * sp;
        }
      }
      if (r.t >= r.out) {
        r.phase = 'back';
        r.t = 0;
        r.stuck = 0;
      }
    } else {
      const home = owner.alive ? homeward(s, r, owner) : null;
      if (!home) {
        r.phase = 'down';
        r.t = 0;
        continue;
      }
      const dx = home.x - r.x;
      const dy = home.y - r.y;
      const d = Math.hypot(dx, dy) || 1;
      r.vx += (dx / d) * BACK_ACCEL * dt;
      r.vy += (dy / d) * BACK_ACCEL * dt;
      // Drag sideways so it curves in rather than orbiting.
      const along = (r.vx * dx + r.vy * dy) / d;
      const sx = r.vx - (dx / d) * along;
      const sy = r.vy - (dy / d) * along;
      r.vx -= sx * Math.min(1, 4 * dt);
      r.vy -= sy * Math.min(1, 4 * dt);
      const sp = Math.hypot(r.vx, r.vy);
      if (sp > BACK_MAX) (r.vx *= BACK_MAX / sp), (r.vy *= BACK_MAX / sp);
      if (Math.hypot(owner.x - r.x, owner.y - r.y) < R + r.r + 4) {
        s.rangs.splice(k, 1);
        if (!r.ghost) {
          owner.has = true;
          s.events.push({ k: 'catch', who: r.owner });
        }
        continue;
      }
    }
    // Move, an axis at a time, bouncing off walls (and breaking crates).
    const before = { x: r.x, y: r.y };
    let bounced = false;
    for (const axis of ['x', 'y'] as const) {
      const v = axis === 'x' ? r.vx : r.vy;
      r[axis] += v * dt;
      const edge = r[axis] + Math.sign(v) * r.r * 0.6;
      const t = axis === 'x' ? tileAt(g, edge, r.y) : tileAt(g, r.x, edge);
      if (isWall(t)) {
        const i = axis === 'x' ? indexAt(g, edge, r.y) : indexAt(g, r.x, edge);
        if (t === 'x') breakCrate(s, i);
        r[axis] -= v * dt;
        if (r.phase === 'out') {
          if (axis === 'x') r.vx = -r.vx;
          else r.vy = -r.vy;
          bounced = true;
        } else if (axis === 'x') r.vx *= -0.2;
        else r.vy *= -0.2;
      }
    }
    if (bounced) {
      s.events.push({ k: 'bounce', x: r.x, y: r.y });
      r.phase = 'back';
      r.t = 0;
      r.stuck = 0;
    }
    if (r.phase === 'back') {
      const moved = Math.hypot(r.x - before.x, r.y - before.y);
      r.stuck = moved < 60 * dt ? r.stuck + dt : Math.max(0, r.stuck - dt);
      if (r.stuck > 0.45 || r.t > 4) {
        r.phase = 'down';
        r.t = 0;
        r.vx = r.vy = 0;
        s.events.push({ k: 'drop', who: r.owner });
        continue;
      }
    }
    portal(s, r);
    // Hits.
    s.critters.forEach((o, j) => {
      if (j === r.owner || !o.alive) return;
      if (Math.hypot(o.x - r.x, o.y - r.y) < R + r.r) {
        if (!ko(s, j, r.owner, 'rang')) {
          // A shield sends it back.
          r.phase = 'back';
          r.t = 0;
          r.vx = -r.vx;
          r.vy = -r.vy;
        }
      }
    });
  }
  // Two boomerangs from different critters knock each other away.
  for (let a = 0; a < s.rangs.length; a++)
    for (let b = a + 1; b < s.rangs.length; b++) {
      const p = s.rangs[a]!;
      const q = s.rangs[b]!;
      if (p.owner === q.owner || p.phase === 'down' || q.phase === 'down') continue;
      if (Math.hypot(p.x - q.x, p.y - q.y) >= p.r + q.r) continue;
      [p.vx, q.vx] = [q.vx, p.vx];
      [p.vy, q.vy] = [q.vy, p.vy];
      for (const r of [p, q]) (r.phase = 'back'), (r.t = 0), (r.stuck = 0);
      s.events.push({ k: 'clash', x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
    }
}

function moveShots(s: RiotState, dt: number) {
  const g = s.grid;
  for (let k = s.shots.length - 1; k >= 0; k--) {
    const sh = s.shots[k]!;
    sh.t += dt;
    sh.portalCd = Math.max(0, sh.portalCd - dt);
    const life = sh.kind === 'pellet' ? 1.1 : 2.4;
    if (sh.t > life) {
      s.shots.splice(k, 1);
      continue;
    }
    let gone = false;
    for (const axis of ['x', 'y'] as const) {
      const v = axis === 'x' ? sh.vx : sh.vy;
      sh[axis] += v * dt;
      const t = tileAt(g, sh.x, sh.y);
      if (!isWall(t)) continue;
      const i = indexAt(g, sh.x, sh.y);
      if (t === 'x') breakCrate(s, i);
      if (sh.kind === 'pellet' || sh.bounces >= BOLT_BOUNCES) {
        gone = true;
        break;
      }
      sh[axis] -= v * dt;
      if (axis === 'x') sh.vx = -sh.vx;
      else sh.vy = -sh.vy;
      sh.bounces++;
      s.events.push({ k: 'bounce', x: sh.x, y: sh.y });
    }
    if (gone) {
      s.shots.splice(k, 1);
      continue;
    }
    portal(s, sh);
    const r = sh.kind === 'pellet' ? PELLET_R : BOLT_R;
    for (let j = 0; j < s.critters.length; j++) {
      const o = s.critters[j]!;
      if (!o.alive || Math.hypot(o.x - sh.x, o.y - sh.y) >= R + r) continue;
      // A bolt that has bounced can hit the one who fired it.
      if (j === sh.owner && (sh.kind === 'pellet' || sh.bounces === 0 || sh.t < 0.2)) continue;
      const out = ko(s, j, sh.owner, sh.kind);
      if (sh.kind === 'pellet' || !out) {
        s.shots.splice(k, 1);
        break;
      }
    }
  }
}

function traps(s: RiotState, dt: number) {
  for (let k = s.traps.length - 1; k >= 0; k--) {
    const tr = s.traps[k]!;
    tr.t += dt;
    if (tr.t < TRAP_ARM) continue;
    for (let j = 0; j < s.critters.length; j++) {
      const o = s.critters[j]!;
      if (!o.alive || o.dash > 0 || Math.hypot(o.x - tr.x, o.y - tr.y) >= R + TRAP_R * 0.7) continue;
      s.traps.splice(k, 1);
      ko(s, j, tr.owner, 'trap');
      break;
    }
  }
}

function powers(s: RiotState, dt: number) {
  for (const p of s.powers) p.t += dt;
  s.powerIn -= dt;
  if (s.powerIn > 0) return;
  s.powerIn = POWER_EVERY;
  if (s.powers.length >= POWER_MAX) return;
  const spots = s.grid.tiles.flatMap((t, i) => (t === '*' ? [i] : [])).filter((i) => {
    const c = centerOf(s.grid, i);
    return !s.powers.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < TILE);
  });
  if (!spots.length) return;
  const at = centerOf(s.grid, spots[Math.floor(random(s) * spots.length)]!);
  s.powers.push({ id: s.nextId++, kind: POWER_KINDS[Math.floor(random(s) * POWER_KINDS.length)]!, x: at.x, y: at.y, t: 0 });
}

/** The ring of floor that falls next in sudden death, or null before it starts. */
export function nextRing(s: RiotState): number | null {
  return s.clock >= SUDDEN_AFTER - SUDDEN_EVERY ? s.fallen + 1 : null;
}

function sudden(s: RiotState, dt: number) {
  if (s.clock < SUDDEN_AFTER) return;
  s.fallIn -= dt;
  if (s.fallIn > 0) return;
  s.fallIn = SUDDEN_EVERY;
  s.fallen++;
  const g = s.grid;
  g.tiles.forEach((t, i) => {
    if (t !== '#' && t !== '_' && ringOf(g, i) <= s.fallen) g.tiles[i] = '_';
  });
  s.powers = s.powers.filter((p) => !isPit(tileAt(g, p.x, p.y)));
  s.traps = s.traps.filter((p) => !isPit(tileAt(g, p.x, p.y)));
  s.events.push({ k: 'crumble', level: s.fallen });
}
