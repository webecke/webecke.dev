/**
 * Four Crowns' rules (no React): 2 to 4 kingdoms on a SIZE × SIZE realm, every army's
 * orders written in secret and carried out at once.
 *
 * The realm has lakes (no one crosses), towns (1 crown each), the four castles in the
 * corners (1 crown each; a kingdom raises new armies at its own) and the throne in the
 * middle (2 crowns). A town, castle or throne belongs to whoever's army last stood on it.
 *
 * Each round every kingdom gives each of its armies an order: **hold**, **move** to a land
 * next door (not diagonally), or **support** a land next door (adding 1 to its own army
 * moving into it or holding it). When all orders are in:
 *
 * - An army's strength is 1 plus its supports. A support is cut when an enemy army moves
 *   on the supporter's own land (unless from the land it supports).
 * - The strongest army moving into a land takes it if it's stronger than every other
 *   army moving there and than whoever holds it; ties bounce, and everyone stays.
 *   Armies swapping places fight: the stronger wins, a tie bounces both. Nobody dislodges
 *   their own army.
 * - An army whose land is taken is destroyed.
 *
 * Every HARVEST rounds each kingdom that holds its own castle raises armies (2 at most, at
 * its castle, then its lands nearest it) until it has SPARE more armies than crowns. With
 * three kingdoms, the one between the other two starts with an extra army. After ROUNDS
 * rounds, or when one kingdom is left, the most crowns wins (then the most armies; ties
 * share). Online tables may have a clock: anyone not in by then holds.
 */
import type { BotLevel, Ctx, TableRules } from './table/rules';

export const SIZE = 7;
export const ROUNDS = 12;
export const HARVEST = 2;
/** A kingdom keeps up to its crowns plus this many armies. */
export const SPARE = 3;
export const CLOCKS = [0, 120, 86_400] as const;

export interface Options {
  clock: (typeof CLOCKS)[number];
}

export type Land = 'field' | 'lake' | 'town' | 'castle' | 'throne';

export const cellOf = (col: number, row: number) => row * SIZE + col;
export const colOf = (c: number) => c % SIZE;
export const rowOf = (c: number) => Math.floor(c / SIZE);
const inside = (col: number, row: number) => col >= 0 && col < SIZE && row >= 0 && row < SIZE;

export const CASTLES = [cellOf(0, SIZE - 1), cellOf(SIZE - 1, 0), cellOf(0, 0), cellOf(SIZE - 1, SIZE - 1)];
const LAKES = [cellOf(3, 1), cellOf(3, 5), cellOf(1, 3), cellOf(5, 3)];
const TOWNS = [cellOf(3, 0), cellOf(0, 3), cellOf(6, 3), cellOf(3, 6), cellOf(2, 2), cellOf(4, 2), cellOf(2, 4), cellOf(4, 4)];
export const THRONE = cellOf(3, 3);

export const LANDS: Land[] = Array.from({ length: SIZE * SIZE }, (_, c) =>
  LAKES.includes(c) ? 'lake' : TOWNS.includes(c) ? 'town' : CASTLES.includes(c) ? 'castle' : c === THRONE ? 'throne' : 'field',
);
export const crownsOf = (c: number) => (LANDS[c] === 'throne' ? 2 : LANDS[c] === 'town' || LANDS[c] === 'castle' ? 1 : 0);

/** The lands next door (not diagonal, not lakes). */
export const NEXT: number[][] = LANDS.map((_, c) =>
  [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].flatMap(([dc, dr]) => {
    const col = colOf(c) + dc!;
    const row = rowOf(c) + dr!;
    return inside(col, row) && LANDS[cellOf(col, row)] !== 'lake' ? [cellOf(col, row)] : [];
  }),
);
export const touches = (a: number, b: number) => NEXT[a]!.includes(b);

export interface Army {
  id: number;
  seat: number;
  cell: number;
}

export type Order = { army: number; kind: 'hold' } | { army: number; kind: 'move' | 'support'; to: number };

export interface RoundLog {
  round: number;
  /** Every order given, filled in with hold for armies left without one. */
  orders: (Order & { seat: number; from: number; ok: boolean })[];
  destroyed: { seat: number; cell: number }[];
  /** Crowns that changed hands, and from whom (null: nobody held it). */
  took: { seat: number; cell: number; from: number | null }[];
  raised: { seat: number; cell: number }[];
}

export interface State {
  seats: number;
  armies: Army[];
  nextId: number;
  /** Who holds each town, castle and throne (by cell), or nobody. */
  owner: (number | null)[];
  orders: (Order[] | null)[];
  round: number;
  log: RoundLog[];
  deadline: number | null;
  clock: Options['clock'];
  places: number[] | null;
}

export interface View {
  seats: number;
  armies: Army[];
  owner: (number | null)[];
  crowns: number[];
  /** Kingdoms that have sent their orders this round. */
  ready: boolean[];
  out: boolean[];
  yourOrders: Order[] | null;
  round: number;
  log: RoundLog[];
  timeLeft: number | null;
  places: number[] | null;
}

/** Each seat's castle: opposite corners for 2, three corners for 3, all four for 4. */
export const castleOf = (seat: number) => CASTLES[seat]!;

export function newGame(seats: number, options: Options = { clock: 0 }, now = 0): State {
  const owner: (number | null)[] = LANDS.map(() => null);
  const armies: Army[] = [];
  for (let seat = 0; seat < seats; seat++) {
    const home = castleOf(seat);
    owner[home] = seat;
    for (const cell of [home, ...NEXT[home]!]) armies.push({ id: armies.length, seat, cell });
  }
  // With three, the kingdom between the other two starts with one more army.
  if (seats === 3) armies.push({ id: armies.length, seat: 2, cell: cellOf(1, 1) });
  return { seats, armies, nextId: armies.length, owner, orders: Array.from({ length: seats }, () => null), round: 1, log: [], deadline: options.clock ? now + options.clock * 1000 : null, clock: options.clock, places: null };
}

export const crownsHeld = (s: Pick<State, 'owner' | 'seats'>) => Array.from({ length: s.seats }, (_, seat) => s.owner.reduce<number>((a, o, c) => a + (o === seat ? crownsOf(c) : 0), 0));
/** A kingdom is out once it has no armies and holds no crowns. */
export const isOut = (s: Pick<State, 'armies' | 'owner'>, seat: number) => !s.armies.some((a) => a.seat === seat) && !s.owner.includes(seat);
const alive = (s: State) => Array.from({ length: s.seats }, (_, i) => i).filter((i) => !isOut(s, i) && s.armies.some((a) => a.seat === i));

export function checkOrders(s: State, seat: number, orders: Order[]): string | null {
  if (s.places) return 'The war is over.';
  if (seat < 0 || seat >= s.seats) return 'You have no kingdom here.';
  if (s.orders[seat]) return 'Your orders are already in.';
  if (!s.armies.some((a) => a.seat === seat)) return 'You have no armies left.';
  const seen = new Set<number>();
  for (const o of orders) {
    const a = s.armies.find((x) => x.id === o.army);
    if (!a || a.seat !== seat) return 'Order your own armies.';
    if (seen.has(o.army)) return 'One order per army.';
    seen.add(o.army);
    if (o.kind !== 'hold' && !touches(a.cell, o.to)) return 'Armies only reach the lands next door.';
  }
  return null;
}

export function giveOrders(s: State, seat: number, orders: Order[], now = 0): State | { error: string } {
  const err = checkOrders(s, seat, orders);
  if (err) return { error: err };
  const next = { ...s, orders: s.orders.map((o, i) => (i === seat ? orders : o)) };
  return waiting(next).length ? next : resolve(next, now);
}

export const waiting = (s: State) => alive(s).filter((i) => !s.orders[i]);

/** Works out who ends up where, from everyone's orders. */
export function adjudicate(armies: Army[], given: Order[]): { moved: Map<number, number>; destroyed: Set<number>; ok: Map<number, boolean> } {
  const byId = new Map(armies.map((a) => [a.id, a]));
  const order = new Map<number, Order>();
  for (const a of armies) order.set(a.id, { army: a.id, kind: 'hold' });
  for (const o of given) if (byId.has(o.army)) order.set(o.army, o);
  const at = new Map(armies.map((a) => [a.cell, a]));
  const movers = armies.filter((a) => order.get(a.id)!.kind === 'move');
  const target = (a: Army) => (order.get(a.id) as { to: number }).to;
  // Supports, and which are cut.
  const supports = armies.filter((a) => order.get(a.id)!.kind === 'support');
  const cut = new Set<number>();
  for (const s of supports) {
    const into = target(s);
    if (movers.some((m) => m.seat !== s.seat && target(m) === s.cell && m.cell !== into)) cut.add(s.id);
  }
  const help = (seat: number, land: number) => supports.filter((s) => !cut.has(s.id) && s.seat === seat && target(s) === land).length;
  const moveStrength = (m: Army) => 1 + help(m.seat, target(m));
  const holdStrength = (a: Army) => 1 + help(a.seat, a.cell);

  let going = new Set(movers.map((m) => m.id));
  for (let pass = 0; pass < 30; pass++) {
    const next = new Set<number>();
    for (const m of movers) {
      const land = target(m);
      const rivals = movers.filter((x) => x.id !== m.id && target(x) === land);
      const mine = moveStrength(m);
      if (rivals.some((r) => moveStrength(r) >= mine)) continue;
      const there = at.get(land);
      if (there) {
        const leaving = order.get(there.id)!.kind === 'move' && going.has(there.id);
        const swap = leaving && target(there) === m.cell;
        if (!leaving || swap) {
          if (there.seat === m.seat) continue;
          const defence = swap ? moveStrength(there) : holdStrength(there);
          if (defence >= mine) continue;
        }
      }
      next.add(m.id);
    }
    // In a swap only one side can win.
    for (const m of movers) {
      if (!next.has(m.id)) continue;
      const there = at.get(target(m));
      if (there && next.has(there.id) && target(there) === m.cell) {
        next.delete(m.id);
        next.delete(there.id);
      }
    }
    const same = next.size === going.size && [...next].every((x) => going.has(x));
    going = next;
    if (same) break;
  }
  const moved = new Map<number, number>();
  for (const m of movers) if (going.has(m.id)) moved.set(m.id, target(m));
  const destroyed = new Set<number>();
  for (const a of armies) {
    if (moved.has(a.id)) continue;
    if (movers.some((m) => going.has(m.id) && target(m) === a.cell)) destroyed.add(a.id);
  }
  const ok = new Map<number, boolean>();
  for (const a of armies) {
    const o = order.get(a.id)!;
    ok.set(a.id, o.kind === 'move' ? going.has(a.id) : o.kind === 'support' ? !cut.has(a.id) && !destroyed.has(a.id) : !destroyed.has(a.id));
  }
  return { moved, destroyed, ok };
}

/** The round happens: every order at once, then a harvest every HARVEST rounds. */
export function resolve(s: State, now = 0): State {
  const given = s.orders.flatMap((o) => o ?? []);
  const { moved, destroyed, ok } = adjudicate(s.armies, given);
  const entry: RoundLog = { round: s.round, orders: [], destroyed: [], took: [], raised: [] };
  for (const a of s.armies) {
    const o = given.find((x) => x.army === a.id) ?? { army: a.id, kind: 'hold' as const };
    entry.orders.push({ ...o, seat: a.seat, from: a.cell, ok: ok.get(a.id)! });
  }
  let armies = s.armies.flatMap((a) => {
    if (destroyed.has(a.id)) {
      entry.destroyed.push({ seat: a.seat, cell: a.cell });
      return [];
    }
    return [{ ...a, cell: moved.get(a.id) ?? a.cell }];
  });
  const owner = [...s.owner];
  for (const a of armies)
    if (crownsOf(a.cell) && owner[a.cell] !== a.seat) {
      entry.took.push({ seat: a.seat, cell: a.cell, from: owner[a.cell] ?? null });
      owner[a.cell] = a.seat;
    }
  let nextId = s.nextId;
  if (s.round % HARVEST === 0) {
    const crowns = crownsHeld({ owner, seats: s.seats });
    for (let seat = 0; seat < s.seats; seat++) {
      if (owner[castleOf(seat)] !== seat) continue;
      let want = Math.min(2, crowns[seat]! + SPARE - armies.filter((a) => a.seat === seat).length);
      const home = castleOf(seat);
      const far = (c: number) => Math.abs(colOf(c) - colOf(home)) + Math.abs(rowOf(c) - rowOf(home));
      const spots = [home, ...owner.flatMap((o, c) => (o === seat && c !== home ? [c] : [])).sort((x, y) => far(x) - far(y))];
      for (const cell of spots) {
        if (want <= 0) break;
        if (armies.some((a) => a.cell === cell)) continue;
        armies = [...armies, { id: nextId++, seat, cell }];
        entry.raised.push({ seat, cell });
        want--;
      }
    }
  }
  const next: State = { ...s, armies, owner, nextId, orders: s.orders.map(() => null), round: s.round + 1, log: [...s.log, entry], deadline: s.clock ? now + s.clock * 1000 : null };
  return { ...next, places: placesOf(next) };
}

function placesOf(s: State): number[] | null {
  const standing = alive(s);
  if (s.round <= ROUNDS && standing.length > 1) return null;
  const crowns = crownsHeld(s);
  // Out kingdoms rank below everyone still standing.
  const score = crowns.map((c, i) => (isOut(s, i) ? -1 : c * 100 + s.armies.filter((a) => a.seat === i).length));
  const rank = score.map((x) => (x < 0 ? -1 : x));
  return rank.map((x) => 1 + rank.filter((y) => y > x).length);
}

export function viewFor(s: State, seat: number | null, now: number): View {
  const over = !!s.places;
  return {
    seats: s.seats,
    armies: s.armies,
    owner: s.owner,
    crowns: crownsHeld(s),
    ready: s.orders.map((o) => !!o),
    out: Array.from({ length: s.seats }, (_, i) => isOut(s, i)),
    yourOrders: seat !== null && !over ? (s.orders[seat] ?? null) : null,
    round: s.round,
    log: s.log,
    timeLeft: s.deadline !== null && !over ? Math.max(0, s.deadline - now) : null,
    places: s.places,
  };
}

// ---------------------------------------------------------------------------------------
// Computer kingdoms: greedy, from what everyone can see (armies and lands are no secret).

export function botOrders(s: State, seat: number, level: BotLevel, rand: () => number): Order[] {
  return level === 'hard' ? lookahead(s, seat, rand) : greedy(s, seat, level, rand);
}

/** How good the realm looks for a kingdom: crowns, then armies, then being near crowns. */
function score(s: Pick<State, 'armies' | 'owner' | 'seats'>, seat: number): number {
  const crowns = crownsHeld(s);
  const mine = s.armies.filter((a) => a.seat === seat);
  const best = Math.max(0, ...crowns.filter((_, i) => i !== seat));
  let near = 0;
  for (const a of mine) if (NEXT[a.cell]!.some((n) => crownsOf(n) && s.owner[n] !== seat)) near += 0.3;
  return crowns[seat]! * 10 - best * 3 + mine.length * 4 + near;
}

/** Hard: tries several plans against a few guesses at what everyone else will do. */
function lookahead(s: State, seat: number, rand: () => number): Order[] {
  const mine = s.armies.filter((a) => a.seat === seat);
  // Lands worth a fight: enemy armies, and crowns not ours, with two of ours next door.
  const targets = LANDS.flatMap((_, c) => {
    const enemy = s.armies.some((a) => a.cell === c && a.seat !== seat);
    return (enemy || (crownsOf(c) && s.owner[c] !== seat)) && mine.filter((a) => touches(a.cell, c)).length >= 2 ? [c] : [];
  });
  const plans = [
    ...Array.from({ length: 8 }, (_, i) => greedy(s, seat, i === 0 ? 'hard' : 'medium', rand)),
    ...targets.flatMap((t) => [greedy(s, seat, 'hard', rand, t), greedy(s, seat, 'medium', rand, t)]),
  ];
  const others = alive(s).filter((i) => i !== seat);
  const guesses = Array.from({ length: 4 }, () => others.flatMap((o) => greedy(s, o, 'medium', rand)));
  let best = plans[0]!;
  let bestScore = -Infinity;
  for (const plan of plans) {
    let total = 0;
    for (const guess of guesses) {
      const { moved, destroyed } = adjudicate(s.armies, [...plan, ...guess]);
      const armies = s.armies.filter((a) => !destroyed.has(a.id)).map((a) => ({ ...a, cell: moved.get(a.id) ?? a.cell }));
      const owner = [...s.owner];
      for (const a of armies) if (crownsOf(a.cell)) owner[a.cell] = a.seat;
      total += score({ armies, owner, seats: s.seats }, seat);
    }
    if (total > bestScore) (bestScore = total), (best = plan);
  }
  return best;
}

function greedy(s: State, seat: number, level: BotLevel, rand: () => number, focus: number | null = null): Order[] {
  const mine = s.armies.filter((a) => a.seat === seat);
  const enemyAt = new Map(s.armies.filter((a) => a.seat !== seat).map((a) => [a.cell, a]));
  const mineAt = new Map(mine.map((a) => [a.cell, a]));
  const threat = (c: number) => NEXT[c]!.filter((n) => enemyAt.has(n)).length;
  const orders = new Map<number, Order>();
  const claimed = new Set<number>();
  // What a land is worth to take.
  const worth = (c: number) => {
    let w = crownsOf(c) * (s.owner[c] === seat ? 0 : s.owner[c] === null ? 3 : 4);
    if (c === castleOf(seat) && s.owner[c] !== seat) w += 6;
    if (level !== 'easy' && enemyAt.has(c)) w += 1.5;
    // Get closer to crowns not held.
    const near = Math.min(...LANDS.map((_, x) => (crownsOf(x) && s.owner[x] !== seat ? Math.abs(colOf(x) - colOf(c)) + Math.abs(rowOf(x) - rowOf(c)) : 99)));
    return w + Math.max(0, 3 - near) * 0.4;
  };
  const shuffled = [...mine];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  // A planned attack: one army moves in, every other one next door supports it.
  if (focus !== null) {
    const near = shuffled.filter((a) => touches(a.cell, focus));
    near.forEach((a, i) => orders.set(a.id, i === 0 ? { army: a.id, kind: 'move', to: focus } : { army: a.id, kind: 'support', to: focus }));
    claimed.add(focus);
  }
  // Defend crowns under threat first (hard and medium).
  if (level !== 'easy')
    for (const a of shuffled) {
      if (!orders.has(a.id) && crownsOf(a.cell) && threat(a.cell) > 0 && (level === 'hard' || rand() < 0.6)) {
        orders.set(a.id, { army: a.id, kind: 'hold' });
        claimed.add(a.cell);
      }
    }
  for (const a of shuffled) {
    if (orders.has(a.id)) continue;
    if (level === 'easy' && rand() < 0.3) {
      const n = NEXT[a.cell]![Math.floor(rand() * NEXT[a.cell]!.length)]!;
      orders.set(a.id, { army: a.id, kind: 'move', to: n });
      continue;
    }
    let best: number | null = null;
    let bestW = crownsOf(a.cell) && s.owner[a.cell] === seat ? 0.5 + threat(a.cell) : 0;
    for (const n of NEXT[a.cell]!) {
      if (claimed.has(n) || (mineAt.has(n) && !orders.has(mineAt.get(n)!.id))) continue;
      const w = worth(n) + rand() * (level === 'hard' ? 0.2 : 1);
      if (w > bestW) (best = n), (bestW = w);
    }
    if (best === null) {
      orders.set(a.id, { army: a.id, kind: 'hold' });
      continue;
    }
    orders.set(a.id, { army: a.id, kind: 'move', to: best });
    claimed.add(best);
    // Bring a friend: another free army next to the target supports the attack on a defended land.
    if (level !== 'easy' && enemyAt.has(best)) {
      const helper = shuffled.find((h) => h.id !== a.id && !orders.has(h.id) && touches(h.cell, best!));
      if (helper) orders.set(helper.id, { army: helper.id, kind: 'support', to: best });
    }
  }
  return [...orders.values()];
}

// ---------------------------------------------------------------------------------------
// As a table game.

export function parseOptions(raw: unknown): Options | null {
  if (!raw || typeof raw !== 'object') return null;
  const clock = (raw as { clock?: unknown }).clock;
  return CLOCKS.includes(clock as Options['clock']) ? { clock: clock as Options['clock'] } : null;
}

export function parseOrders(raw: unknown): Order[] | null {
  if (!Array.isArray(raw) || raw.length > 60) return null;
  const out: Order[] = [];
  for (const o of raw) {
    if (!o || typeof o !== 'object') return null;
    const { army, kind, to } = o as Record<string, unknown>;
    if (!Number.isInteger(army)) return null;
    if (kind === 'hold') out.push({ army: army as number, kind });
    else if ((kind === 'move' || kind === 'support') && Number.isInteger(to)) out.push({ army: army as number, kind, to: to as number });
    else return null;
  }
  return out;
}

export const crowns: TableRules<State, Order[], View, Options> = {
  id: 'crowns',
  minSeats: 2,
  maxSeats: 4,
  defaultOptions: { clock: 0 },
  parseOptions,
  parseMove: parseOrders,
  start: (seats, options, ctx: Ctx) => newGame(seats, options, ctx.now),
  move: (s, seat, o, ctx) => giveOrders(s, seat, o, ctx.now),
  view: viewFor,
  toAct: (s) => (s.places ? [] : waiting(s)),
  result: (s) => s.places,
  deadline: (s) => (s.places ? null : s.deadline),
  timeout: (s, ctx) => (s.places || s.deadline === null || ctx.now < s.deadline ? null : resolve(s, ctx.now)),
  bot: botOrders,
  resign: (s, seat, ctx) => {
    // The kingdom falls: its armies scatter and its lands go unclaimed.
    const next: State = { ...s, armies: s.armies.filter((a) => a.seat !== seat), owner: s.owner.map((o) => (o === seat ? null : o)), orders: s.orders.map((o, i) => (i === seat ? null : o)) };
    const done = { ...next, places: placesOf({ ...next, round: alive(next).length > 1 ? next.round : ROUNDS + 1 }) };
    if (done.places) return done;
    return waiting(next).length ? next : resolve(next, ctx.now);
  },
};
