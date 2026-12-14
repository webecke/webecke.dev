/**
 * Skyfleet's rules (no React): two fleets of airships hunting each other through cloud and
 * fog on a COLS × ROWS sky.
 *
 * Each side has a Flagship, a Frigate and a Scout (SHIPS: health, speed, gun range, sight).
 * You see only what your ships see: enemy ships within a ship's sight, except inside a
 * cloud, where only a ship right next to it spots them. Players take turns. A turn is up
 * to two things, in order: move one ship (up to its speed, any direction, diagonals
 * included; never onto another of your own ships) and fire one ship's guns at a cell in
 * its range, seen or not. A shot hits every enemy ship in that cell for 1. Everyone hears
 * every shot (where it landed and what it hit), and the gun smoke shows where it was fired
 * from. Sink the whole enemy fleet to win; after MAX_TURNS turns each, the most health
 * left wins (the same: a draw). Airships fly at different heights, so enemies can share a
 * cell. Online tables may have a turn clock: run out and the turn is skipped.
 *
 * Cells are numbered row by row from the top left: cell = row * COLS + col. Seat 0 starts
 * at the bottom, seat 1 at the top.
 */
import type { BotLevel, Ctx, TableRules } from './table/rules';

export const COLS = 8;
export const ROWS = 10;
export const MAX_TURNS = 30;
export const CLOCKS = [0, 60, 300] as const;

export type Kind = 'flagship' | 'frigate' | 'scout';
export const KINDS: Kind[] = ['flagship', 'frigate', 'scout'];
export const SHIPS: Record<Kind, { name: string; hp: number; speed: number; range: number; sight: number }> = {
  flagship: { name: 'Flagship', hp: 3, speed: 1, range: 3, sight: 2 },
  frigate: { name: 'Frigate', hp: 2, speed: 2, range: 3, sight: 2 },
  scout: { name: 'Scout', hp: 1, speed: 3, range: 2, sight: 3 },
};
export const FLEET_HP = KINDS.reduce((a, k) => a + SHIPS[k].hp, 0);

export interface Options {
  clock: (typeof CLOCKS)[number];
}

export interface Ship {
  id: number;
  seat: 0 | 1;
  kind: Kind;
  hp: number;
  cell: number;
}

/** A turn: move one ship, then fire one ship's guns; either may be left out. */
export interface Orders {
  move: { ship: number; to: number } | null;
  fire: { ship: number; at: number } | null;
}

/** What everyone hears about a turn. */
export interface TurnLog {
  seat: 0 | 1;
  /** The turn was skipped: the clock ran out. */
  skipped: boolean;
  /** Where the shot came from (the gun smoke) and where it landed; null: held fire. */
  from: number | null;
  at: number | null;
  /** What it hit, and whether each sank. */
  hits: { kind: Kind; sunk: boolean }[];
}

export interface State {
  clouds: number[];
  ships: Ship[];
  turn: 0 | 1;
  log: TurnLog[];
  deadline: number | null;
  clock: Options['clock'];
  places: number[] | null;
}

export interface View {
  clouds: number[];
  /** Your own ships, and the enemy ships you can see (every ship once it's over). */
  ships: Ship[];
  /** Cells your fleet can see into (empty for someone watching). */
  sight: number[];
  /** Each side's health left: every hit is heard, so this is no secret. */
  health: [number, number];
  /** Each side's ships still flying, by kind. */
  afloat: [Kind[], Kind[]];
  turn: 0 | 1;
  log: TurnLog[];
  timeLeft: number | null;
  places: number[] | null;
}

export const colOf = (c: number) => c % COLS;
export const rowOf = (c: number) => Math.floor(c / COLS);
export const cellOf = (col: number, row: number) => row * COLS + col;
export const onSky = (col: number, row: number) => col >= 0 && col < COLS && row >= 0 && row < ROWS;
/** Steps between two cells, diagonals counting one. */
export const dist = (a: number, b: number) => Math.max(Math.abs(colOf(a) - colOf(b)), Math.abs(rowOf(a) - rowOf(b)));
export const mirror = (c: number) => COLS * ROWS - 1 - c;
/** A cell's name, as players read it: column letter, row number from the top. */
export const cellName = (c: number) => `${String.fromCharCode(65 + colOf(c))}${rowOf(c) + 1}`;

/** Where each side's ships start: seat 0 along the bottom, seat 1 mirrored at the top. */
const START: Record<Kind, number> = { flagship: cellOf(3, 9), frigate: cellOf(5, 9), scout: cellOf(1, 8) };

/** Cloud banks: a few clumps in the middle rows, mirrored so both sides get the same sky. */
export function makeClouds(rand: () => number): number[] {
  const out = new Set<number>();
  const clumps = 3 + Math.floor(rand() * 2);
  for (let k = 0; k < clumps; k++) {
    const col = Math.floor(rand() * COLS);
    const row = 2 + Math.floor(rand() * 3); // Rows 3 to 5; their mirrors fill rows 6 to 8.
    const size = 2 + Math.floor(rand() * 3);
    let c = cellOf(col, row);
    for (let i = 0; i < size; i++) {
      out.add(c);
      out.add(mirror(c));
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const;
      const [dc, dr] = dirs[Math.floor(rand() * 4)]!;
      const nc = colOf(c) + dc;
      const nr = rowOf(c) + dr;
      if (onSky(nc, nr) && nr >= 2 && nr <= ROWS - 3) c = cellOf(nc, nr);
    }
  }
  return [...out].sort((a, b) => a - b);
}

export function newGame(options: Options = { clock: 0 }, rand: () => number = Math.random, now = 0): State {
  const ships: Ship[] = [];
  for (const seat of [0, 1] as const)
    for (const kind of KINDS) ships.push({ id: ships.length, seat, kind, hp: SHIPS[kind].hp, cell: seat === 0 ? START[kind] : mirror(START[kind]) });
  return { clouds: makeClouds(rand), ships, turn: 0, log: [], deadline: options.clock ? now + options.clock * 1000 : null, clock: options.clock, places: null };
}

/** The cells a seat's fleet can see into (a cloud cell counts only from right next to it). */
export function sightOf(ships: Ship[], clouds: number[], seat: number): Set<number> {
  const cloud = new Set(clouds);
  const out = new Set<number>();
  for (const s of ships) {
    if (s.seat !== seat || s.hp <= 0) continue;
    const r = SHIPS[s.kind].sight;
    for (let dr = -r; dr <= r; dr++)
      for (let dc = -r; dc <= r; dc++) {
        const col = colOf(s.cell) + dc;
        const row = rowOf(s.cell) + dr;
        if (!onSky(col, row)) continue;
        const c = cellOf(col, row);
        if (!cloud.has(c) || Math.max(Math.abs(dc), Math.abs(dr)) <= 1) out.add(c);
      }
  }
  return out;
}

const afloat = (s: Pick<State, 'ships'>, seat: number) => s.ships.filter((x) => x.seat === seat && x.hp > 0);
export const healthOf = (s: Pick<State, 'ships'>): [number, number] => [0, 1].map((seat) => afloat(s, seat).reduce((a, x) => a + x.hp, 0)) as [number, number];

export function checkOrders(s: State, seat: number, o: Orders): string | null {
  if (s.places) return 'The battle is over.';
  if (seat !== s.turn) return 'It’s not your turn.';
  let ships = s.ships;
  if (o.move) {
    const ship = ships.find((x) => x.id === o.move!.ship);
    if (!ship || ship.seat !== seat || ship.hp <= 0) return 'Move one of your own ships.';
    const { to } = o.move;
    if (!Number.isInteger(to) || to < 0 || to >= COLS * ROWS) return 'That’s off the map.';
    if (to === ship.cell) return 'Pick somewhere new to go.';
    if (dist(ship.cell, to) > SHIPS[ship.kind].speed) return `The ${SHIPS[ship.kind].name} can only go ${SHIPS[ship.kind].speed} ${SHIPS[ship.kind].speed === 1 ? 'step' : 'steps'}.`;
    if (afloat(s, seat).some((x) => x.cell === to)) return 'One of your ships is already there.';
    ships = ships.map((x) => (x.id === ship.id ? { ...x, cell: to } : x));
  }
  if (o.fire) {
    const ship = ships.find((x) => x.id === o.fire!.ship);
    if (!ship || ship.seat !== seat || ship.hp <= 0) return 'Fire with one of your own ships.';
    const { at } = o.fire;
    if (!Number.isInteger(at) || at < 0 || at >= COLS * ROWS) return 'That’s off the map.';
    if (dist(ship.cell, at) > SHIPS[ship.kind].range) return `That’s out of the ${SHIPS[ship.kind].name}’s range.`;
    if (at === ship.cell) return 'Don’t fire on yourself.';
  }
  return null;
}

/** Carries out a turn's orders, or with null skips the turn. */
export function play(s: State, seat: number, o: Orders | null, now = 0): State | { error: string } {
  if (o) {
    const err = checkOrders(s, seat, o);
    if (err) return { error: err };
  } else if (s.places || seat !== s.turn) return { error: 'It’s not your turn.' };
  let ships = s.ships;
  const entry: TurnLog = { seat: s.turn, skipped: !o, from: null, at: null, hits: [] };
  if (o?.move) ships = ships.map((x) => (x.id === o.move!.ship ? { ...x, cell: o.move!.to } : x));
  if (o?.fire) {
    const shooter = ships.find((x) => x.id === o.fire!.ship)!;
    entry.from = shooter.cell;
    entry.at = o.fire.at;
    ships = ships.map((x) => {
      if (x.seat === seat || x.hp <= 0 || x.cell !== o.fire!.at) return x;
      entry.hits.push({ kind: x.kind, sunk: x.hp === 1 });
      return { ...x, hp: x.hp - 1 };
    });
  }
  const next: State = { ...s, ships, turn: (1 - s.turn) as 0 | 1, log: [...s.log, entry], deadline: s.clock ? now + s.clock * 1000 : null };
  return { ...next, places: placesOf(next) };
}

function placesOf(s: State): number[] | null {
  const h = healthOf(s);
  if (h[0] > 0 && h[1] > 0 && s.log.length < MAX_TURNS * 2) return null;
  if (h[0] === h[1]) return [1, 1];
  return h[0] > h[1] ? [1, 2] : [2, 1];
}

export function viewFor(s: State, seat: number | null, now: number): View {
  const over = !!s.places;
  const sight = seat === null ? new Set<number>() : sightOf(s.ships, s.clouds, seat);
  const ships = s.ships.filter((x) => x.hp > 0 && (over || x.seat === seat || sight.has(x.cell)));
  return {
    clouds: s.clouds,
    ships,
    sight: [...sight].sort((a, b) => a - b),
    health: healthOf(s),
    afloat: [afloat(s, 0).map((x) => x.kind), afloat(s, 1).map((x) => x.kind)],
    turn: s.turn,
    log: s.log,
    timeLeft: s.deadline !== null && !over ? Math.max(0, s.deadline - now) : null,
    places: s.places,
  };
}

// ---------------------------------------------------------------------------------------
// The computer captains. They play from their own view: they never peek through the fog.

/** Where an enemy ship might be, as this seat knows it: seen now, or heard firing or being hit lately. */
function leads(v: View, seat: number): Map<number, number> {
  const out = new Map<number, number>();
  for (const x of v.ships) if (x.seat !== seat) out.set(x.cell, 10 + (SHIPS[x.kind].hp - x.hp) * 2 + (x.hp === 1 ? 6 : 0));
  // The last few turns: enemy gun smoke, and our own hits.
  const recent = v.log.slice(-4);
  recent.forEach((e, i) => {
    const fresh = i + 1;
    if (e.seat !== seat && e.from !== null) out.set(e.from, Math.max(out.get(e.from) ?? 0, 3 + fresh));
    if (e.seat === seat && e.at !== null && e.hits.some((h) => !h.sunk)) out.set(e.at, Math.max(out.get(e.at) ?? 0, 4 + fresh));
  });
  return out;
}

function cellsWithin(c: number, r: number): number[] {
  const out: number[] = [];
  for (let dr = -r; dr <= r; dr++)
    for (let dc = -r; dc <= r; dc++) {
      const col = colOf(c) + dc;
      const row = rowOf(c) + dr;
      if (onSky(col, row)) out.push(cellOf(col, row));
    }
  return out;
}

export function botOrders(s: State, seat: number, level: BotLevel, rand: () => number): Orders {
  const v = viewFor(s, seat, 0);
  const mine = v.ships.filter((x) => x.seat === seat);
  if (!mine.length) return { move: null, fire: null };
  const known = leads(v, seat);
  const sight = new Set(v.sight);
  const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)]!;
  const sloppy = level === 'easy' ? 0.35 : level === 'medium' ? 0.1 : 0;

  // Every (move, then fire) plan for every ship, scored.
  let best: Orders = { move: null, fire: null };
  let bestScore = -Infinity;
  const threats = [...known.keys()];
  for (const mover of [null, ...mine]) {
    const dests = mover ? cellsWithin(mover.cell, SHIPS[mover.kind].speed).filter((c) => c !== mover.cell && !mine.some((m) => m.cell === c)) : [null];
    for (const to of dests) {
      const fleet = mine.map((m) => (mover && m.id === mover.id ? { ...m, cell: to! } : m));
      // How it leaves the fleet: close enough to shoot, but the Flagship kept out of reach.
      let shape = 0;
      if (mover && to !== null) {
        const near = threats.length ? Math.min(...threats.map((t) => dist(t, to))) : dist(to, mirror(START.flagship));
        const kind = mover.kind;
        if (kind === 'flagship') shape += level === 'hard' ? near * 0.6 : 0;
        else shape -= Math.abs(near - SHIPS[kind].range) * 0.8;
        // Scouts like clouds next door, and seeing new sky.
        if (kind === 'scout') shape += cellsWithin(to, SHIPS.scout.sight).filter((c) => !sight.has(c)).length * 0.15;
      }
      // The best shot from this layout.
      for (const gun of fleet) {
        for (const at of cellsWithin(gun.cell, SHIPS[gun.kind].range)) {
          if (at === gun.cell) continue;
          let value = known.get(at) ?? 0;
          if (!value) {
            // Blind fire: worthless into sky we can see is empty, a gamble into fog or cloud.
            const seen = sight.has(at) || fleet.some((f) => dist(f.cell, at) <= 1);
            value = seen ? -1 : 0.6 + (rowOf(at) < ROWS / 2 === (seat === 0) ? 0.4 : 0) + (v.clouds.includes(at) ? 0.4 : 0);
          }
          // Firing gives the gun's place away; worse for the Flagship.
          const exposure = gun.kind === 'flagship' && level === 'hard' ? 0.8 : 0.2;
          const score = value + shape - exposure + rand() * (level === 'hard' ? 0.3 : 1.2);
          if (score > bestScore) {
            bestScore = score;
            best = { move: mover && to !== null ? { ship: mover.id, to } : null, fire: value > 0 ? { ship: gun.id, at } : null };
          }
        }
      }
    }
  }
  if (rand() < sloppy) {
    const mover = pick(mine);
    const to = pick(cellsWithin(mover.cell, SHIPS[mover.kind].speed).filter((c) => c !== mover.cell && !mine.some((m) => m.cell === c)));
    const gun = pick(mine);
    const fleet = mine.map((m) => (m.id === mover.id && to !== undefined ? { ...m, cell: to } : m));
    const g = fleet.find((m) => m.id === gun.id)!;
    const at = pick(cellsWithin(g.cell, SHIPS[g.kind].range).filter((c) => c !== g.cell));
    const o: Orders = { move: to !== undefined ? { ship: mover.id, to } : null, fire: at !== undefined ? { ship: gun.id, at } : null };
    if (!checkOrders(s, seat, o)) return o;
  }
  return checkOrders(s, seat, best) ? { move: null, fire: null } : best;
}

// ---------------------------------------------------------------------------------------
// As a table game.

export function parseOptions(raw: unknown): Options | null {
  if (!raw || typeof raw !== 'object') return null;
  const clock = (raw as { clock?: unknown }).clock;
  return CLOCKS.includes(clock as Options['clock']) ? { clock: clock as Options['clock'] } : null;
}

export function parseOrders(raw: unknown): Orders | null {
  if (!raw || typeof raw !== 'object') return null;
  const { move, fire } = raw as Record<string, unknown>;
  const pair = (x: unknown, a: string, b: string) => {
    if (x === null) return null;
    if (!x || typeof x !== 'object') return undefined;
    const p = x as Record<string, unknown>;
    return Number.isInteger(p[a]) && Number.isInteger(p[b]) ? { [a]: p[a] as number, [b]: p[b] as number } : undefined;
  };
  const m = pair(move ?? null, 'ship', 'to');
  const f = pair(fire ?? null, 'ship', 'at');
  if (m === undefined || f === undefined) return null;
  return { move: m as Orders['move'], fire: f as Orders['fire'] };
}

export const skyfleet: TableRules<State, Orders, View, Options> = {
  id: 'skyfleet',
  minSeats: 2,
  maxSeats: 2,
  defaultOptions: { clock: 0 },
  parseOptions,
  parseMove: parseOrders,
  start: (_seats, options, ctx: Ctx) => newGame(options, ctx.rand, ctx.now),
  move: (s, seat, o, ctx) => play(s, seat, o, ctx.now),
  view: viewFor,
  toAct: (s) => (s.places ? [] : [s.turn]),
  result: (s) => s.places,
  deadline: (s) => (s.places ? null : s.deadline),
  timeout: (s, ctx) => {
    if (s.places || s.deadline === null || ctx.now < s.deadline) return null;
    const r = play(s, s.turn, null, ctx.now);
    return 'error' in r ? null : r;
  },
  bot: botOrders,
};
