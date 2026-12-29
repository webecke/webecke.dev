/**
 * Round-Up (docs/quest.md, "Two sides"): one or two sheepdogs against a herd of goats in a
 * hedge maze, live on the TV (the live kit, ../kits/live.ts). No React.
 *
 * - **Dogs** pen every goat they touch. They win the moment enough goats are in the pen at
 *   once (`goatsToPen`). At time up the goats win.
 * - **Goats** in the pen wait there. A free goat who stands at either gate for four seconds
 *   or more (`holdFor`) lets everyone out, and nobody can be caught for a moment after. A dog
 *   near the gate stops it giving way.
 * - **Running** (`walk`): everyone keeps to the middle of the paths, so a stick only says which
 *   way. Pushing toward a gap that isn't here yet takes it when it comes, even if the stick has
 *   gone back a moment before (`KEEP_TURN`); a push just after a gap goes back and takes it
 *   (`LATE`); and pushing into a bend goes round it. Dogs slow a little for
 *   corners. Everyone's button is a short sprint.
 * - **The maze** (`makeMaze`) comes from the seed: bigger for a bigger herd, loops everywhere,
 *   no dead ends, with the pen in the middle.
 *
 * tests/quest-roundup.test.ts plays it with simple computer players and holds each side's
 * chances near even.
 */
import { LIVE_HZ, liveGame, liveRandom, spotsOf, type LiveSim, type PadInput } from '../kits/live';

export const ROUNDUP_RUN_MS = 60_000;
/** From the middle of one cell of the maze to the next, in the maze's own units. */
export const CELL = 10;
/** Units a second. */
export const GOAT_SPEED = 25;
/** A dog this near catches a goat. */
export const CATCH = 5.5;
/** A goat this near the middle of a gate's cell is at the gate: anywhere in the cell, so nobody has to stop on a dot. */
const AT_GATE = CELL / 2;
/** Seconds nobody can be caught: at GO (or when a TV takes over), and for goats just let out. */
export const SAFE = 2;
/** A dog this near a gate (units) stops it giving way. */
export const GUARD = 1.5 * CELL;
/** A sprint: how much faster, for how long, and how long till the next, in seconds. */
export const GOAT_SPRINT = { by: 1.45, for: 0.8, rest: 5 };
export const DOG_SPRINT = { by: 1.35, for: 0.6, rest: 5 };
/** A dog's speed just after a corner, and for how many seconds. */
const CORNER = { by: 0.8, for: 0.12 };
/** Seconds a push toward a side way is kept once the stick's gone back, so a quick flick still takes the next gap. */
export const KEEP_TURN = 0.35;
/** Units past the middle of a cell that a push toward its side way still takes it, going back to it first. */
export const LATE = 5;

/** Right, down, left, up. */
export const DX = [1, 0, -1, 0] as const;
export const DY = [0, 1, 0, -1] as const;
const back = (dir: number) => (dir + 2) % 4;

export interface Maze {
  /** Cells across and down. */
  w: number;
  h: number;
  /** For each cell, row by row, the ways out of it: a bit for each of right, down, left and up. 0 in the pen. */
  open: number[];
  /** The pen's cells: its left, top, width and height. */
  pen: { x: number; y: number; w: number; h: number };
  /** The cells beside the pen's two gates, left and right. */
  gates: [number, number];
}

/** Goats for each dog. */
const each = (dogs: number, goats: number) => goats / Math.max(1, dogs);

/** How many goats in the pen at once win it for the dogs: all of two each, down to over half of a herd of seven each, and more for a big pack of dogs. */
export const goatsToPen = (dogs: number, goats: number): number => Math.max(1, Math.ceil(goats * Math.max(0.57, Math.min(1, 1.4 - 0.2 * each(dogs, goats) + 0.04 * Math.max(0, dogs - 3)) - 1e-9)));

/** Seconds at a gate to open it: longer when there are a lot of goats for each dog. */
export const holdFor = (dogs: number, goats: number): number => 4 + 0.6 * Math.max(0, Math.min(4, each(dogs, goats) - 3));

/** The dogs' speed against the goats', all else even: they take corners well and a gate takes a while to open, so most run a little slower than goats. */
const DOG_PACE = 0.78;

/** How fast the dogs run, before corners: faster with more goats each, a little slower when they can work together. */
export function dogSpeed(dogs: number, goats: number): number {
  const n = each(dogs, goats);
  return GOAT_SPEED * DOG_PACE * (1.14 + 0.06 * Math.max(0, Math.min(1, n - 2)) + 0.028 * Math.max(0, Math.min(4, n - 3)) - 0.075 * Math.min(2, dogs - 1) - 0.07 * Math.max(0, dogs - 2));
}

export const isOpen = (m: Maze, cell: number, dir: number): boolean => !!(m.open[cell]! & (1 << dir));
export const nextCell = (m: Maze, cell: number, dir: number): number => cell + DX[dir]! + DY[dir]! * m.w;
export const spotOf = (m: Maze, cell: number) => ({ x: ((cell % m.w) + 0.5) * CELL, y: (Math.floor(cell / m.w) + 0.5) * CELL });
const inPen = (p: Maze['pen'], x: number, y: number) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h;

/** A maze for this many goats: every path joined up, none a dead end, and a way all round the pen. */
export function makeMaze(goats: number, rand: () => number): Maze {
  const [w, h, penW] = goats <= 4 ? [13, 7, 3] : goats <= 9 ? [15, 7, 3] : goats <= 14 ? [17, 7, 5] : [19, 9, 5];
  const pen = { x: (w - penW) / 2, y: (h - 1) / 2, w: penW, h: 1 };
  const m: Maze = { w, h, open: Array(w * h).fill(0), pen, gates: [pen.y * w + pen.x - 1, pen.y * w + pen.x + penW] };
  const paths = m.open.map((_, i) => i).filter((i) => !inPen(pen, i % w, Math.floor(i / w)));
  /** The ways from a cell to another path cell, open or not. */
  const ways = (cell: number) =>
    [0, 1, 2, 3].filter((d) => {
      const [x, y] = [(cell % w) + DX[d]!, Math.floor(cell / w) + DY[d]!];
      return x >= 0 && y >= 0 && x < w && y < h && !inPen(pen, x, y);
    });
  const dig = (cell: number, dir: number) => {
    m.open[cell]! |= 1 << dir;
    m.open[nextCell(m, cell, dir)]! |= 1 << back(dir);
  };
  const pick = (all: number[]) => all[Math.floor(rand() * all.length)]!;

  // Wander, digging into cells not reached yet, and go back when there are none.
  const seen = new Set([paths[0]!]);
  const trail = [paths[0]!];
  while (trail.length) {
    const cell = trail.at(-1)!;
    const fresh = ways(cell).filter((d) => !seen.has(nextCell(m, cell, d)));
    if (!fresh.length) {
      trail.pop();
      continue;
    }
    const dir = pick(fresh);
    dig(cell, dir);
    seen.add(nextCell(m, cell, dir));
    trail.push(nextCell(m, cell, dir));
  }
  // A path all round the pen.
  const [l, t, r, b] = [pen.x - 1, pen.y - 1, pen.x + pen.w, pen.y + pen.h];
  for (let x = l; x < r; x++) (dig(t * w + x, 0), dig(b * w + x, 0));
  for (let y = t; y < b; y++) (dig(y * w + l, 1), dig(y * w + r, 1));
  // No dead ends, and some more gaps besides, so there's always a way round.
  for (const cell of paths) {
    const shut = ways(cell).filter((d) => !isOpen(m, cell, d));
    if (shut.length && (exits(m, cell).length < 2 || rand() < 0.14)) dig(cell, pick(shut));
  }
  return m;
}

/** The ways out of a cell. */
export const exits = (m: Maze, cell: number): number[] => [0, 1, 2, 3].filter((d) => isOpen(m, cell, d));

/** How many cells it is from this one to every other, by the paths (-1: no way). */
export function stepsFrom(m: Maze, cell: number): number[] {
  const far = Array<number>(m.open.length).fill(-1);
  far[cell] = 0;
  const queue = [cell];
  for (const at of queue)
    for (const d of exits(m, at)) {
      const to = nextCell(m, at, d);
      if (far[to] !== -1) continue;
      far[to] = far[at]! + 1;
      queue.push(to);
    }
  return far;
}

export interface Runner {
  seat: string;
  /** The cell it left last, the way it's heading and how far along it is (0 up to CELL). */
  cell: number;
  dir: number;
  along: number;
  going: boolean;
  /** Where that is. */
  x: number;
  y: number;
  /** Which way it looks: 1 right, -1 left. */
  face: 1 | -1;
  /** Seconds left of a sprint, and till the next one. */
  sprint: number;
  rest: number;
  /** Seconds still slow from a corner (dogs). */
  slow: number;
  /** A side way the stick asked for a moment ago, and seconds it's kept for (`KEEP_TURN`). */
  wish?: number | null;
  wishFor?: number;
  /** Presses heard. */
  heard: number;
  /** Left the room. */
  gone: boolean;
}

export interface MazeGoat extends Runner {
  penned: boolean;
  /** Seconds it can't be caught. */
  safe: number;
}

export interface RoundupHud {
  /** Who's in the pen, first in first. */
  pen: string[];
  /** How many in the pen at once win it for the dogs: set at GO, and never more than there are goats. */
  need: number;
  /** How many goats began: the maze is sized by it, whoever leaves (missing in games from before). */
  herd?: number;
}

export interface RoundupState {
  herd: number;
  /** Steps since GO. */
  at: number;
  maze: Maze;
  goats: MazeGoat[];
  dogs: Runner[];
  pen: string[];
  need: number;
  /** Seconds a goat has stood at each gate. */
  held: [number, number];
  /** The last catches and openings, for the TV to draw (`at`: the step). */
  caught: { seat: string; x: number; y: number; at: number }[];
  opened: { gate: number; by: string; at: number } | null;
  /** What this step did, for its sounds. */
  did: { catches: number; opens: number; sprints: number };
}

const herd = (s: RoundupState) => s.goats.filter((g) => !g.gone);
/** The goats still running. */
export const loose = (s: RoundupState) => herd(s).filter((g) => !g.penned);
const pack = (s: RoundupState) => s.dogs.filter((d) => !d.gone);

function settle(m: Maze, r: Runner): void {
  const { x, y } = spotOf(m, r.cell);
  r.x = x + DX[r.dir]! * r.along;
  r.y = y + DY[r.dir]! * r.along;
}

/** The ways a stick asks for: the way it's pushed most, then the other if it's pushed that way much too. */
export function waysOf(i: Pick<PadInput, 'x' | 'y'> | null): number[] {
  if (!i || Math.hypot(i.x, i.y) < 0.3) return [];
  const [ax, ay] = [Math.abs(i.x), Math.abs(i.y)];
  const across = i.x > 0 ? 0 : 2;
  const down = i.y > 0 ? 1 : 3;
  if (ax >= ay) return ay > ax * 0.45 ? [across, down] : [across];
  return ax > ay * 0.45 ? [down, across] : [down];
}

/** Where to go from the middle of a cell, or null to stop. */
function turnAt(m: Maze, r: Runner, want: number[]): number | null {
  if (r.going && r.wish != null && r.wish !== back(r.dir) && isOpen(m, r.cell, r.wish)) return r.wish;
  for (const d of want) if (isOpen(m, r.cell, d)) return d;
  if (!r.going) return null;
  // On past, till the gap it's pushing for.
  if (isOpen(m, r.cell, r.dir) && want[0] !== back(r.dir)) return r.dir;
  // Round a bend.
  const on = exits(m, r.cell).filter((d) => d !== back(r.dir));
  return want[0] === r.dir && on.length === 1 ? on[0]! : null;
}

/** Moves a runner `far` units along the paths, the way its stick says. */
export function walk(m: Maze, r: Runner, stick: Pick<PadInput, 'x' | 'y'> | null, far: number): void {
  const want = waysOf(stick);
  if (!want.length) {
    r.going = false;
    r.wish = null;
    return;
  }
  // Just past a gap it's pushing for: back to it, to take it.
  const side = r.wish ?? (want[0]! % 2 !== r.dir % 2 ? want[0]! : null);
  if (r.going && r.along > 0 && r.along <= LATE && side !== null && side % 2 !== r.dir % 2 && isOpen(m, r.cell, side)) {
    r.along = 0;
    r.wish = side;
  }
  while (far > 1e-9) {
    if (r.along === 0) {
      const dir = turnAt(m, r, want);
      if (dir === null) {
        r.going = false;
        break;
      }
      if (r.going && dir !== r.dir && dir !== back(r.dir)) r.slow = CORNER.for;
      if (dir === r.wish) r.wish = null;
      r.dir = dir;
    } else {
      // Between two cells: only on or back. Pushing across from a standstill heads for the nearer gap that way.
      const along = want.find((d) => d % 2 === r.dir % 2);
      let turn = along === back(r.dir);
      if (along === undefined && !r.going) {
        const [here, there] = [isOpen(m, r.cell, want[0]!), isOpen(m, nextCell(m, r.cell, r.dir), want[0]!)];
        turn = here && (!there || r.along < CELL / 2);
      }
      if (turn) {
        r.cell = nextCell(m, r.cell, r.dir);
        r.dir = back(r.dir);
        r.along = CELL - r.along;
      }
    }
    r.going = true;
    const step = Math.min(far, CELL - r.along);
    r.along += step;
    far -= step;
    if (r.along >= CELL - 1e-9) {
      r.cell = nextCell(m, r.cell, r.dir);
      r.along = 0;
    }
  }
  if (DX[r.dir]) r.face = DX[r.dir] as 1 | -1;
  settle(m, r);
}

/** Keeps a push toward a side way for a moment (`KEEP_TURN`), so it's taken at the next gap. */
function wishing(r: Runner, i: PadInput | null, dt: number): void {
  const want = waysOf(i);
  const side = want.find((d) => d % 2 !== r.dir % 2);
  if (!want.length) r.wish = null;
  else if (side !== undefined && want[0] === side) (r.wish = side), (r.wishFor = KEEP_TURN);
  else if ((r.wishFor = (r.wishFor ?? 0) - dt) <= 0) r.wish = null;
}

/** Puts a runner on the path nearest here. */
function putAt(m: Maze, r: Runner, x: number, y: number): void {
  const cx = Math.max(0, Math.min(m.w - 1, Math.floor(x / CELL)));
  const cy = Math.max(0, Math.min(m.h - 1, Math.floor(y / CELL)));
  const cell = cy * m.w + cx;
  if (!m.open[cell]) return;
  const mid = spotOf(m, cell);
  const [dx, dy] = [x - mid.x, y - mid.y];
  const dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3;
  r.cell = cell;
  if (isOpen(m, cell, dir)) {
    r.dir = dir;
    r.along = Math.min(CELL - 0.01, Math.max(Math.abs(dx), Math.abs(dy)));
  } else r.along = 0;
  settle(m, r);
}

function letOut(s: RoundupState, gate: number, by: string): void {
  s.goats.filter((g) => g.penned).forEach((g, i) => {
    g.penned = false;
    g.safe = SAFE;
    g.cell = s.maze.gates[i % 2]!;
    g.along = 0;
    g.going = false;
    g.sprint = 0;
    settle(s.maze, g);
  });
  s.pen = [];
  s.held = [0, 0];
  s.opened = { gate, by, at: s.at };
  s.did.opens++;
}

/** A press starts a sprint, if it's ready. */
function sprinting(r: Runner, i: PadInput | null, how: typeof GOAT_SPRINT, dt: number, s: RoundupState): number {
  r.sprint = Math.max(0, r.sprint - dt);
  r.rest = Math.max(0, r.rest - dt);
  const n = i?.n ?? r.heard;
  if (n > r.heard && r.rest <= 0) {
    r.sprint = how.for;
    r.rest = how.rest;
    s.did.sprints++;
  }
  r.heard = Math.max(r.heard, n);
  return r.sprint > 0 ? how.by : 1;
}

export const roundupSim: LiveSim<RoundupState, PadInput, RoundupHud> = {
  create({ a, b, seed, hud }, at) {
    const began = hud.herd ?? b.length;
    const rand = liveRandom(seed);
    const maze = makeMaze(began, rand);
    const { pen } = maze;
    const runner = (seat: string, cell: number): Runner => {
      const { x, y } = spotOf(maze, cell);
      return { seat, cell, dir: 0, along: 0, going: false, x, y, face: x > (maze.w * CELL) / 2 ? -1 : 1, sprint: 0, rest: 0, slow: 0, heard: 0, gone: false };
    };
    // Dogs start by the pen, above it and below in turn; goats far from them, and apart.
    const mid = pen.x + (pen.w - 1) / 2;
    const kennels = a.map((_, i) => (pen.y + (i % 2 ? pen.h : -1)) * maze.w + Math.round(Math.min(pen.x + pen.w, Math.max(pen.x - 1, mid + (i >> 1) * (i & 2 ? 1 : -1)))));
    const fromDogs = kennels.map((k) => stepsFrom(maze, k));
    const taken: { x: number; y: number }[] = [];
    const goats = b.map((seat): MazeGoat => {
      let best = 0;
      let most = -1;
      for (let i = 0; i < maze.open.length; i++) {
        if (!maze.open[i]) continue;
        const p = spotOf(maze, i);
        const apart = Math.min(60, ...taken.map((o) => Math.hypot(o.x - p.x, o.y - p.y)));
        const score = Math.min(60, CELL * Math.min(...fromDogs.map((f) => f[i]!))) + apart + rand() * 12;
        if (score > most) (most = score), (best = i);
      }
      const g = runner(seat, best);
      taken.push(g);
      return { ...g, penned: hud.pen.includes(seat), safe: SAFE };
    });
    return { at, herd: began, maze, goats, dogs: a.map((seat, i) => runner(seat, kennels[i]!)), pen: hud.pen.filter((k) => b.includes(k)), need: Math.min(hud.need, b.length), held: [0, 0], caught: [], opened: null, did: { catches: 0, opens: 0, sprints: 0 } };
  },

  step(s, input) {
    s.at++;
    const dt = 1 / LIVE_HZ;
    s.did = { catches: 0, opens: 0, sprints: 0 };
    for (const g of herd(s)) {
      const i = input(g.seat);
      if (g.penned) {
        g.heard = Math.max(g.heard, i?.n ?? 0);
        continue;
      }
      g.safe = Math.max(0, g.safe - dt);
      wishing(g, i, dt);
      walk(s.maze, g, i, GOAT_SPEED * sprinting(g, i, GOAT_SPRINT, dt, s) * dt);
    }
    const dogs = pack(s);
    const speed = dogSpeed(dogs.length, herd(s).length);
    for (const d of dogs) {
      const i = input(d.seat);
      const by = sprinting(d, i, DOG_SPRINT, dt, s) * (d.slow > 0 ? CORNER.by : 1);
      d.slow = Math.max(0, d.slow - dt);
      wishing(d, i, dt);
      walk(s.maze, d, i, speed * by * dt);
    }

    for (const g of loose(s)) {
      if (g.safe > 0 || !dogs.some((d) => Math.hypot(d.x - g.x, d.y - g.y) < CATCH)) continue;
      g.penned = true;
      s.pen.push(g.seat);
      s.caught.push({ seat: g.seat, x: g.x, y: g.y, at: s.at });
      s.did.catches++;
    }
    s.caught = s.caught.filter((c) => s.at - c.at < 3 * LIVE_HZ);

    for (const gate of [0, 1]) {
      const { x, y } = spotOf(s.maze, s.maze.gates[gate]!);
      const by = s.pen.length ? loose(s).find((g) => Math.hypot(g.x - x, g.y - y) <= AT_GATE) : undefined;
      // A dog close by keeps it shut, and it gives way only while someone stands at it.
      const guarded = dogs.some((d) => Math.hypot(d.x - x, d.y - y) <= GUARD);
      s.held[gate] = by && !guarded ? s.held[gate]! + dt : by ? s.held[gate]! : Math.max(0, s.held[gate]! - 3 * dt);
      if (by && s.held[gate]! >= holdFor(dogs.length, herd(s).length)) letOut(s, gate, by.seat);
    }
  },

  drop(s, seat) {
    for (const r of [...s.goats, ...s.dogs]) if (r.seat === seat) r.gone = true;
    s.pen = s.pen.filter((k) => k !== seat);
    s.need = Math.min(s.need, herd(s).length);
  },

  hud: (s) => ({ pen: [...s.pen], need: s.need, herd: s.herd }),

  // A TV that isn't running it: who's in the pen is what the running one says.
  sync(s, hud) {
    s.pen = hud.pen.filter((k) => s.goats.some((g) => g.seat === k && !g.gone));
    for (const [i, g] of s.goats.entries()) {
      const penned = s.pen.includes(g.seat);
      if (g.penned && !penned) {
        g.cell = s.maze.gates[i % 2]!;
        g.along = 0;
        g.safe = SAFE;
        settle(s.maze, g);
      }
      g.penned = penned;
    }
  },

  spots: (s) => spotsOf([...herd(s), ...pack(s)]),
  place(s, spots) {
    const all: Runner[] = [...herd(s), ...pack(s)];
    if (spots.length !== all.length * 2) return false;
    all.forEach((r, i) => {
      const [x, y] = [spots[i * 2]!, spots[i * 2 + 1]!];
      // Nearer than this is only the stream's delay.
      if (Math.hypot(r.x - x, r.y - y) > 7) putAt(s.maze, r, x, y);
    });
    return true;
  },

  winner(s) {
    if (herd(s).length && s.pen.length >= s.need) return 'a';
    if (!pack(s).length || s.at >= (ROUNDUP_RUN_MS / 1000) * LIVE_HZ) return 'b';
    return null;
  },
};

export const roundup = liveGame<RoundupHud>({
  id: 'roundup',
  name: 'Round-Up',
  how: 'Dogs, catch the goats and fill the pen. Goats, run, and stand at a gate to let everyone out.',
  controls: 'Stick to run. Tap to sprint',
  tips: [
    'Goats: stand at either gate of the pen for about four seconds and everyone in it gets out. Not while a dog is close!',
    'The dogs win as soon as enough goats are in the pen at once. The TV says how many.',
    'Dogs slow a little for corners. Goats, keep turning!',
    'Push toward a gap just before you get to it and you’ll take it when you do.',
    'Dogs: a full pen is worth guarding. It has two gates!',
  ],
  sides: {
    shape: 'few',
    a: { one: 'Sheepdog', many: 'Sheepdogs', how: 'Touch a goat to send it to the pen. Fill the pen before the minute is up.' },
    b: { one: 'Goat', many: 'Goats', how: 'Don’t get caught! Stand at a gate of the pen to let your friends out.' },
  },
  min: 3,
  runMs: ROUNDUP_RUN_MS,
  onTime: 'b',
  hud: (a, b) => ({ pen: [], need: goatsToPen(a.length, b.length), herd: b.length }),
  parseHud(raw, d) {
    const { pen, need, herd } = (raw ?? {}) as { pen?: unknown; need?: unknown; herd?: unknown };
    if (!Number.isInteger(herd) || (herd as number) < d.b.length || (herd as number) > 24) return null;
    if (!Number.isInteger(need) || (need as number) < 1 || (need as number) > 24 || !Array.isArray(pen) || !pen.every((k) => typeof k === 'string')) return null;
    // Someone who has just left may still be on the TV's list.
    return { pen: [...new Set(pen as string[])].filter((k) => d.b.includes(k)), need: Math.min(need as number, Math.max(1, d.b.length)), herd: herd as number };
  },
});
