/**
 * Heist Night's rules (no React): a crew of 2 to 4 thieves (people and computer crewmates)
 * creeping through a museum at night to crack the vault and get out before the alarm goes.
 * Everyone wins or loses together.
 *
 * The museum is COLS × ROWS rooms, some of them walls. The crew starts at the door (the
 * exit). What's in the dark is split between four **roles**, dealt round the crew (with
 * fewer than four, some thieves hold two):
 *
 * - The **Lookout** sees every guard, where it's looking, and the next steps of its round.
 * - The **Hacker** sees the cameras; ending a round next to one loops it for LOOP rounds.
 * - The **Safecracker** knows where the vault is; ending rounds in it cracks it (CRACK
 *   rounds), and they then carry the gem.
 * - The **Fixer** sees the pressure plates; ending a round next to one disarms it.
 *
 * Everyone sees the walls, the crew, and a guard right next to any thief. To share the
 * rest, each thief may drop a **ping** each round (danger, or go) that the whole crew
 * sees; around one phone, you can also just talk.
 *
 * Each round every thief picks a step (to a room next door, or stay) and a ping, in
 * secret; when the last is in, it all happens: the crew moves, plates go off under anyone
 * who stepped on one, the roles' tricks happen, the guards take a step, and every thief a
 * guard or a live camera can see raises the alarm: one a round, however many were seen,
 * and one for every plate that goes off. The alarm reaching its limit ends the heist. Once the gem is out of the vault, a thief standing at the door slips out. The
 * crew wins the moment the gem is out of the door; dawn (MAX_ROUNDS) ends it too.
 *
 * Cells are numbered row by row from the top left: cell = row * COLS + col.
 */
import type { BotLevel, Ctx, TableRules } from './table/rules';

export const COLS = 7;
export const ROWS = 9;
export const MAX_ROUNDS = 30;
export const CRACK = 2;
export const LOOP = 5;
/** How many rooms on a guard and a camera can see. */
export const GUARD_SIGHT = 1;
export const CAMERA_SIGHT = 2;
export const CLOCKS = [0, 45, 90] as const;

export type Role = 'lookout' | 'hacker' | 'safecracker' | 'fixer';
export const ROLES: Role[] = ['lookout', 'hacker', 'safecracker', 'fixer'];
export const ROLE_INFO: Record<Role, { name: string; sees: string; does: string }> = {
  lookout: { name: 'Lookout', sees: 'every guard, where it’s looking and where it’s going', does: 'Warn the crew with danger pings.' },
  hacker: { name: 'Hacker', sees: 'the cameras and what they watch', does: `End a round next to a camera to loop it for ${LOOP} rounds.` },
  safecracker: { name: 'Safecracker', sees: 'where the vault is', does: `End ${CRACK} rounds in the vault to crack it and take the gem.` },
  fixer: { name: 'Fixer', sees: 'the pressure plates', does: 'End a round next to a plate to disarm it.' },
};

export interface Options {
  clock: (typeof CLOCKS)[number];
}

export type PingKind = 'danger' | 'go';
export interface Ping {
  seat: number;
  cell: number;
  kind: PingKind;
}

/** A thief's round: where they step (their own cell to stay) and an optional ping. */
export interface Plan {
  to: number;
  ping: { cell: number; kind: PingKind } | null;
}

export interface Guard {
  route: number[];
  /** Where on its route it is, and which way it's walking it. */
  at: number;
  dir: 1 | -1;
}

export interface Camera {
  cell: number;
  /** Which way it looks: 0 east, 1 south, 2 west, 3 north. */
  facing: number;
  /** The round it comes back on, if looped. */
  loopedUntil: number;
}

export interface Thief {
  cell: number;
  out: boolean;
}

export interface RoundLog {
  round: number;
  spotted: { seat: number; by: 'guard' | 'camera' | 'plate' }[];
  looped: number;
  disarmed: number;
  /** The vault's progress after the round (CRACK: cracked). */
  crack: number;
  out: number[];
}

export interface State {
  walls: number[];
  exit: number;
  vault: number;
  /** Whether a thief has found the vault (then everyone knows where it is). */
  vaultFound: boolean;
  crack: number;
  /** Who has the gem, once it's out of the vault. */
  carrier: number | null;
  gemOut: boolean;
  guards: Guard[];
  cameras: Camera[];
  plates: number[];
  /** Plates that went off: everyone knows those. */
  sprung: number[];
  roles: Role[][];
  crew: Thief[];
  plans: (Plan | null)[];
  pings: Ping[];
  alarm: number;
  maxAlarm: number;
  round: number;
  log: RoundLog[];
  deadline: number | null;
  clock: Options['clock'];
  /** Won (true) or caught (false), once it's over. */
  won: boolean | null;
  places: number[] | null;
}

export interface GuardView {
  cell: number;
  /** The rooms it can see now. */
  sight: number[];
  /** Its next steps, and the rooms it will see after its next step: the Lookout's alone. */
  next: number[];
  watch: number[];
}

export interface View {
  walls: number[];
  exit: number;
  /** The vault, if you know where it is. */
  vault: number | null;
  crack: number;
  carrier: number | null;
  gemOut: boolean;
  roles: Role[][];
  yourRoles: Role[];
  crew: (Thief & { ready: boolean })[];
  guards: GuardView[];
  cameras: { cell: number; sight: number[]; looped: boolean }[];
  plates: number[];
  pings: Ping[];
  yourPlan: Plan | null;
  alarm: number;
  maxAlarm: number;
  round: number;
  log: RoundLog[];
  timeLeft: number | null;
  won: boolean | null;
  places: number[] | null;
}

export const colOf = (c: number) => c % COLS;
export const rowOf = (c: number) => Math.floor(c / COLS);
export const cellOf = (col: number, row: number) => row * COLS + col;
const inside = (col: number, row: number) => col >= 0 && col < COLS && row >= 0 && row < ROWS;
/** East, south, west, north. */
const STEPS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;
export const near = (a: number, b: number) => Math.max(Math.abs(colOf(a) - colOf(b)), Math.abs(rowOf(a) - rowOf(b))) <= 1;

/** The open rooms next door (not diagonal). */
export function doors(walls: Set<number>, c: number): number[] {
  const out: number[] = [];
  for (const [dc, dr] of STEPS) {
    const col = colOf(c) + dc;
    const row = rowOf(c) + dr;
    if (inside(col, row) && !walls.has(cellOf(col, row))) out.push(cellOf(col, row));
  }
  return out;
}

/** Shortest routes from a room to every room, through open rooms. */
export function distances(walls: Set<number>, from: number): Map<number, number> {
  const d = new Map([[from, 0]]);
  const queue = [from];
  while (queue.length) {
    const c = queue.shift()!;
    for (const n of doors(walls, c)) if (!d.has(n)) (d.set(n, d.get(c)! + 1), queue.push(n));
  }
  return d;
}

function pathBetween(walls: Set<number>, a: number, b: number): number[] {
  const back = new Map<number, number>([[a, -1]]);
  const queue = [a];
  while (queue.length) {
    const c = queue.shift()!;
    if (c === b) break;
    for (const n of doors(walls, c)) if (!back.has(n)) (back.set(n, c), queue.push(n));
  }
  const path = [b];
  while (path[0] !== a) path.unshift(back.get(path[0]!)!);
  return path;
}

/** The rooms seen from a cell looking one way: itself and up to `reach` rooms on, until a wall. */
export function lineOfSight(walls: Set<number>, c: number, facing: number, reach: number): number[] {
  const out = [c];
  const [dc, dr] = STEPS[facing]!;
  let col = colOf(c);
  let row = rowOf(c);
  for (let i = 0; i < reach; i++) {
    col += dc;
    row += dr;
    if (!inside(col, row) || walls.has(cellOf(col, row))) break;
    out.push(cellOf(col, row));
  }
  return out;
}

function facingOf(from: number, to: number): number {
  const dc = colOf(to) - colOf(from);
  const dr = rowOf(to) - rowOf(from);
  return STEPS.findIndex(([c, r]) => c === dc && r === dr);
}

/** A guard's next position on its round: back and forth along its route. */
function stepGuard(g: Guard): Guard {
  if (g.route.length < 2) return g;
  let dir = g.dir;
  if (g.at + dir < 0 || g.at + dir >= g.route.length) dir = -dir as 1 | -1;
  return { ...g, at: g.at + dir, dir };
}

export const guardCell = (g: Guard) => g.route[g.at]!;

/** Where a guard is looking: the way it's about to walk. */
export function guardSight(walls: Set<number>, g: Guard): number[] {
  const next = stepGuard(g);
  const here = guardCell(g);
  const facing = next.at === g.at ? 1 : facingOf(here, guardCell(next));
  return lineOfSight(walls, here, facing, GUARD_SIGHT);
}

export function nextSteps(g: Guard, n: number): number[] {
  const out: number[] = [];
  let x = g;
  for (let i = 0; i < n; i++) {
    x = stepGuard(x);
    out.push(guardCell(x));
  }
  return out;
}

const cameraSight = (walls: Set<number>, c: Camera) => lineOfSight(walls, c.cell, c.facing, CAMERA_SIGHT);

/** Deals the roles round the crew: everyone gets one, and with fewer than four, the first seats take another. */
export function dealRoles(seats: number, rand: () => number): Role[][] {
  const shuffled = [...ROLES];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  const out: Role[][] = Array.from({ length: seats }, () => []);
  shuffled.forEach((r, i) => out[i % seats]!.push(r));
  return out;
}

/** Builds a museum: walls that keep every room reachable, the vault far from the door, guards, cameras and plates. */
export function newGame(seats: number, options: Options = { clock: 0 }, rand: () => number = Math.random, now = 0): State {
  const exit = cellOf(Math.floor(COLS / 2), ROWS - 1);
  const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)]!;
  for (let tries = 0; ; tries++) {
    const walls = new Set<number>();
    const wallCount = 10 + Math.floor(rand() * 5);
    while (walls.size < wallCount) {
      const c = Math.floor(rand() * COLS * ROWS);
      if (near(c, exit)) continue;
      walls.add(c);
    }
    const dist = distances(walls, exit);
    const floor = [...dist.keys()];
    if (floor.length !== COLS * ROWS - walls.size) continue; // Something is walled off.
    const far = floor.filter((c) => rowOf(c) <= 2 && dist.get(c)! >= 7);
    if (!far.length) continue;
    const vault = pick(far);
    // Guards: back and forth between two rooms well apart, starting away from the door.
    const guardCount = 2;
    const guards: Guard[] = [];
    for (let g = 0; g < guardCount * 20 && guards.length < guardCount; g++) {
      const a = pick(floor.filter((c) => dist.get(c)! >= 4));
      const b = pick(floor.filter((c) => c !== a));
      const route = pathBetween(walls, a, b);
      if (route.length < 4 || route.length > 9) continue;
      const guard: Guard = { route, at: 0, dir: 1 };
      if (guardSight(walls, guard).some((c) => dist.get(c)! <= 2)) continue;
      guards.push(guard);
    }
    if (guards.length < guardCount) continue;
    const taken = new Set([exit, vault, ...guards.map(guardCell)]);
    const cameras: Camera[] = [];
    const cameraCount = 2;
    for (let k = 0; k < 40 && cameras.length < cameraCount; k++) {
      const cell = pick(floor.filter((c) => !taken.has(c) && dist.get(c)! >= 3));
      const facing = Math.floor(rand() * 4);
      const cam = { cell, facing, loopedUntil: 0 };
      if (cameraSight(walls, cam).length < 2 || cameraSight(walls, cam).some((c) => dist.get(c)! <= 1)) continue;
      cameras.push(cam);
      taken.add(cell);
    }
    const plates: number[] = [];
    for (let k = 0; k < 40 && plates.length < 3; k++) {
      const c = pick(floor.filter((x) => !taken.has(x) && dist.get(x)! >= 2));
      plates.push(c);
      taken.add(c);
    }
    if (cameras.length < cameraCount || plates.length < 3) continue;
    return {
      walls: [...walls].sort((a, b) => a - b),
      exit,
      vault,
      vaultFound: false,
      crack: 0,
      carrier: null,
      gemOut: false,
      guards,
      cameras,
      plates: plates.sort((a, b) => a - b),
      sprung: [],
      roles: dealRoles(seats, rand),
      crew: Array.from({ length: seats }, () => ({ cell: exit, out: false })),
      plans: Array.from({ length: seats }, () => null),
      pings: [],
      alarm: 0,
      maxAlarm: 5,
      round: 1,
      log: [],
      deadline: options.clock ? now + options.clock * 1000 : null,
      clock: options.clock,
      won: null,
      places: null,
    };
  }
}

export const has = (s: Pick<State, 'roles'>, seat: number, role: Role) => !!s.roles[seat]?.includes(role);

export function checkPlan(s: State, seat: number, p: Plan): string | null {
  if (s.places) return 'The heist is over.';
  const me = s.crew[seat];
  if (!me) return 'You’re not on this crew.';
  if (me.out) return 'You’re already out. Wait for the others.';
  if (s.plans[seat]) return 'You’ve made your move this round.';
  const walls = new Set(s.walls);
  if (p.to !== me.cell && !doors(walls, me.cell).includes(p.to)) return 'Step to a room next door, or stay.';
  if (p.ping && (!Number.isInteger(p.ping.cell) || p.ping.cell < 0 || p.ping.cell >= COLS * ROWS)) return 'That ping is off the map.';
  return null;
}

export function plan(s: State, seat: number, p: Plan, now = 0): State | { error: string } {
  const err = checkPlan(s, seat, p);
  if (err) return { error: err };
  const plans = s.plans.map((x, i) => (i === seat ? p : x));
  const next = { ...s, plans };
  return waiting(next).length ? next : resolve(next, now);
}

/** The thieves still to make their move this round. */
export const waiting = (s: State) => s.crew.flatMap((t, i) => (!t.out && !s.plans[i] ? [i] : []));

/** The round happens: anyone who didn't move stays put. */
export function resolve(s: State, now = 0): State {
  const walls = new Set(s.walls);
  const entry: RoundLog = { round: s.round, spotted: [], looped: 0, disarmed: 0, crack: s.crack, out: [] };
  // Pings: each thief's newest replaces their last.
  let pings = s.pings;
  s.plans.forEach((p, seat) => {
    if (p?.ping) pings = [...pings.filter((x) => x.seat !== seat), { seat, ...p.ping }];
  });
  // The crew moves.
  const crew = s.crew.map((t, i) => (t.out ? t : { ...t, cell: s.plans[i]?.to ?? t.cell }));
  let alarm = s.alarm;
  const spotted = new Set<number>();
  // Plates under anyone who stepped onto one.
  let plates = s.plates;
  const sprung = new Set(s.sprung);
  crew.forEach((t, i) => {
    if (t.out || t.cell === s.crew[i]!.cell || !plates.includes(t.cell)) return;
    alarm++;
    spotted.add(i);
    sprung.add(t.cell);
    entry.spotted.push({ seat: i, by: 'plate' });
  });
  // The roles' tricks.
  let cameras = s.cameras;
  let crack = s.crack;
  let carrier = s.carrier;
  let vaultFound = s.vaultFound;
  crew.forEach((t, i) => {
    if (t.out) return;
    if (t.cell === s.vault) vaultFound = true;
    if (has(s, i, 'hacker'))
      cameras = cameras.map((c) => {
        if (!near(c.cell, t.cell) || c.loopedUntil > s.round) return c;
        entry.looped++;
        return { ...c, loopedUntil: s.round + LOOP };
      });
    if (has(s, i, 'fixer')) {
      const before = plates.length;
      plates = plates.filter((p) => !near(p, t.cell));
      entry.disarmed += before - plates.length;
    }
    if (has(s, i, 'safecracker') && t.cell === s.vault && crack < CRACK) {
      crack++;
      if (crack === CRACK) carrier = i;
    }
  });
  entry.crack = crack;
  // The guards step, then everyone seen raises the alarm (once per thief).
  const guards = s.guards.map(stepGuard);
  const seen = new Map<number, 'guard' | 'camera'>();
  for (const g of guards) for (const c of guardSight(walls, g)) seen.set(c, 'guard');
  for (const cam of cameras) if (cam.loopedUntil <= s.round) for (const c of cameraSight(walls, cam)) if (!seen.has(c)) seen.set(c, 'camera');
  // Being seen raises the alarm one a round, however many were seen.
  let seenThisRound = false;
  crew.forEach((t, i) => {
    if (t.out || spotted.has(i) || !seen.has(t.cell)) return;
    seenThisRound = true;
    entry.spotted.push({ seat: i, by: seen.get(t.cell)! });
  });
  if (seenThisRound) alarm++;
  // With the gem free, anyone at the door slips out (the carrier takes the gem).
  let gemOut = s.gemOut;
  const out = crew.map((t, i) => {
    if (t.out || carrier === null || t.cell !== s.exit) return t;
    entry.out.push(i);
    if (i === carrier) gemOut = true;
    return { ...t, out: true };
  });
  const next: State = {
    ...s,
    crew: out,
    plans: s.plans.map(() => null),
    pings,
    plates,
    sprung: [...sprung].sort((a, b) => a - b),
    cameras,
    guards,
    crack,
    carrier,
    gemOut,
    vaultFound,
    alarm,
    round: s.round + 1,
    log: [...s.log, entry],
    deadline: s.clock ? now + s.clock * 1000 : null,
  };
  return finish(next);
}

function finish(s: State): State {
  const n = s.crew.length;
  if (s.gemOut) return { ...s, won: true, places: Array.from({ length: n }, () => 1) };
  if (s.alarm >= s.maxAlarm || s.round > MAX_ROUNDS) return { ...s, won: false, places: Array.from({ length: n }, () => n) };
  return s;
}

export function viewFor(s: State, seat: number | null, now: number): View {
  const walls = new Set(s.walls);
  const over = !!s.places;
  const mine = (role: Role) => over || (seat !== null && has(s, seat, role));
  const crewCells = s.crew.filter((t) => !t.out).map((t) => t.cell);
  const guards = s.guards.flatMap((g): GuardView[] => {
    const cell = guardCell(g);
    const close = crewCells.some((c) => Math.max(Math.abs(colOf(c) - colOf(cell)), Math.abs(rowOf(c) - rowOf(cell))) <= 2);
    if (!mine('lookout') && !close) return [];
    const lookout = mine('lookout');
    return [{ cell, sight: guardSight(walls, g), next: lookout ? nextSteps(g, 3) : [], watch: lookout ? guardSight(walls, stepGuard(g)) : [] }];
  });
  return {
    walls: s.walls,
    exit: s.exit,
    vault: mine('safecracker') || s.vaultFound ? s.vault : null,
    crack: s.crack,
    carrier: s.carrier,
    gemOut: s.gemOut,
    roles: s.roles,
    yourRoles: seat !== null ? (s.roles[seat] ?? []) : [],
    crew: s.crew.map((t, i) => ({ ...t, ready: !!s.plans[i] })),
    guards,
    cameras: mine('hacker') ? s.cameras.map((c) => ({ cell: c.cell, sight: cameraSight(walls, c), looped: c.loopedUntil > s.round })) : [],
    plates: mine('fixer') ? [...new Set([...s.plates, ...s.sprung])].sort((a, b) => a - b) : s.sprung,
    pings: s.pings,
    yourPlan: seat !== null && !over ? (s.plans[seat] ?? null) : null,
    alarm: s.alarm,
    maxAlarm: s.maxAlarm,
    round: s.round,
    log: s.log,
    timeLeft: s.deadline !== null && !over ? Math.max(0, s.deadline - now) : null,
    won: s.won,
    places: s.places,
  };
}

// ---------------------------------------------------------------------------------------
// Computer crewmates. They play from their own view, plus the crew's pings.

/** Rooms to keep out of this round, as a crewmate knows them. */
function dangers(v: View, level: BotLevel): Set<number> {
  const out = new Set<number>();
  const walls = new Set(v.walls);
  for (const g of v.guards) {
    // The Lookout knows just where it will look; anyone else fears every way it could turn.
    if (g.watch.length) for (const c of g.watch) out.add(c);
    else for (const c of [g.cell, ...g.sight, ...doors(walls, g.cell)]) out.add(c);
  }
  for (const c of v.cameras) if (!c.looped) for (const x of c.sight) out.add(x);
  for (const p of v.plates) out.add(p);
  if (level !== 'easy') for (const p of v.pings) if (p.kind === 'danger') out.add(p.cell);
  return out;
}

/** The next room on the cheapest way to a goal, where danger costs a lot. */
function stepToward(v: View, from: number, goal: number, danger: Set<number>): number {
  const walls = new Set(v.walls);
  const cost = new Map([[goal, 0]]);
  // Dijkstra from the goal (small map: a simple sort will do).
  const open = [goal];
  while (open.length) {
    open.sort((a, b) => cost.get(a)! - cost.get(b)!);
    const c = open.shift()!;
    for (const n of doors(walls, c)) {
      const w = cost.get(c)! + 1 + (danger.has(c) ? 12 : 0);
      if (w < (cost.get(n) ?? Infinity)) (cost.set(n, w), open.push(n));
    }
  }
  const options = [from, ...doors(walls, from)];
  let best = from;
  let bestCost = Infinity;
  for (const o of options) {
    const c = (cost.get(o) ?? 999) + (danger.has(o) ? 20 : 0) + (o === from ? 0.5 : 0);
    if (c < bestCost) (best = o, (bestCost = c));
  }
  return best;
}

export function botPlan(s: State, seat: number, level: BotLevel, rand: () => number): Plan {
  const v = viewFor(s, seat, 0);
  const me = v.crew[seat]!;
  const roles = v.yourRoles;
  const danger = dangers(v, level);
  // Easy crewmates miss things.
  if (level === 'easy') for (const c of [...danger]) if (rand() < 0.4) danger.delete(c);
  const go = v.pings.find((p) => p.kind === 'go' && p.seat !== seat)?.cell ?? null;
  let goal: number;
  if (v.carrier !== null) goal = v.exit;
  else if (v.vault !== null) goal = v.vault;
  else {
    // Not knowing the vault: follow the Safecracker, or a go ping.
    const cracker = v.roles.findIndex((r) => r.includes('safecracker'));
    goal = go ?? (cracker >= 0 && cracker !== seat ? v.crew[cracker]!.cell : cellOf(3, 0));
  }
  // Non-safecrackers wait near the vault rather than crowding it once it's being cracked.
  if (v.carrier === null && v.vault !== null && !roles.includes('safecracker') && near(me.cell, v.vault)) goal = me.cell;
  // The Hacker heads for a live camera that watches the way, if one is close.
  if (roles.includes('hacker') && v.carrier === null) {
    const cam = v.cameras.filter((c) => !c.looped).sort((a, b) => manhattan(a.cell, me.cell) - manhattan(b.cell, me.cell))[0];
    if (cam && manhattan(cam.cell, me.cell) <= 3) goal = cam.cell;
  }
  const to = stepToward(v, me.cell, goal, danger);
  // A ping for the people: what this crewmate's roles show that the crew can't see.
  let ping: Plan['ping'] = null;
  const crewCells = v.crew.filter((t, i) => i !== seat && !t.out).map((t) => t.cell);
  const closest = (cells: number[]) => cells.sort((a, b) => Math.min(...crewCells.map((c) => manhattan(a, c))) - Math.min(...crewCells.map((c) => manhattan(b, c))))[0];
  if (roles.includes('safecracker') && v.vault !== null && v.carrier === null && !v.pings.some((p) => p.seat === seat && p.cell === v.vault)) ping = { cell: v.vault, kind: 'go' };
  else if (roles.includes('lookout') && v.guards.length && crewCells.length) {
    const c = closest(v.guards.flatMap((g) => g.next.slice(0, 1).concat(g.sight)));
    if (c !== undefined) ping = { cell: c, kind: 'danger' };
  } else if (roles.includes('fixer') && v.plates.length && crewCells.length) {
    const c = closest([...v.plates]);
    if (c !== undefined) ping = { cell: c, kind: 'danger' };
  } else if (roles.includes('hacker') && v.cameras.some((c) => !c.looped) && crewCells.length) {
    const c = closest(v.cameras.filter((x) => !x.looped).flatMap((x) => x.sight));
    if (c !== undefined) ping = { cell: c, kind: 'danger' };
  }
  if (ping && v.pings.some((p) => p.seat === seat && p.cell === ping!.cell && p.kind === ping!.kind)) ping = null;
  return { to, ping };
}

const manhattan = (a: number, b: number) => Math.abs(colOf(a) - colOf(b)) + Math.abs(rowOf(a) - rowOf(b));

// ---------------------------------------------------------------------------------------
// As a table game.

export function parseOptions(raw: unknown): Options | null {
  if (!raw || typeof raw !== 'object') return null;
  const clock = (raw as { clock?: unknown }).clock;
  return CLOCKS.includes(clock as Options['clock']) ? { clock: clock as Options['clock'] } : null;
}

export function parsePlan(raw: unknown): Plan | null {
  if (!raw || typeof raw !== 'object') return null;
  const { to, ping } = raw as Record<string, unknown>;
  if (!Number.isInteger(to)) return null;
  if (ping === null || ping === undefined) return { to: to as number, ping: null };
  if (typeof ping !== 'object') return null;
  const { cell, kind } = ping as Record<string, unknown>;
  if (!Number.isInteger(cell) || (kind !== 'danger' && kind !== 'go')) return null;
  return { to: to as number, ping: { cell: cell as number, kind } };
}

export const heist: TableRules<State, Plan, View, Options> = {
  id: 'heist',
  minSeats: 2,
  maxSeats: 4,
  defaultOptions: { clock: 0 },
  parseOptions,
  parseMove: parsePlan,
  start: (seats, options, ctx: Ctx) => newGame(seats, options, ctx.rand, ctx.now),
  move: (s, seat, p, ctx) => plan(s, seat, p, ctx.now),
  view: viewFor,
  toAct: (s) => (s.places ? [] : waiting(s)),
  result: (s) => s.places,
  deadline: (s) => (s.places ? null : s.deadline),
  timeout: (s, ctx) => (s.places || s.deadline === null || ctx.now < s.deadline ? null : resolve(s, ctx.now)),
  bot: botPlan,
  // Walking out on the crew calls the heist off for everyone.
  resign: (s) => ({ ...s, won: false, places: s.crew.map(() => s.crew.length) }),
};

