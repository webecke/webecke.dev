/**
 * Mahjong for four, Hong Kong rules, as a table game (shared/table/): online by a join code,
 * against computer players, or passing one phone. No React.
 *
 * The tiles (144): three suits, Characters, Dots and Bamboo, 1 to 9, four of each; the four
 * winds and three dragons, four of each (the honors); and eight bonus tiles, four flowers
 * and four seasons, set aside when drawn for a tile from the back of the wall. Tiles are
 * kinds by number (`TILE_NAMES`): 0-8 Characters, 9-17 Dots, 18-26 Bamboo, 27-30 East,
 * South, West, North, 31-33 Red, Green and White dragon, 34-37 flowers, 38-41 seasons.
 *
 * A hand: everyone holds 13 and the dealer 14. On your turn you draw, then throw one away.
 * Anyone can claim a thrown tile to finish a set of three of a kind (a pung) or four (a
 * kong), or to win; only the next player can claim it for a run of three in one suit (a
 * chow). A win is four sets and a pair (or seven pairs, or thirteen orphans), scored in
 * faan (`FAAN`); a hand needs the table's minimum faan to win. The thrower pays double; a
 * self-drawn win is paid by all three. Ties to claim go win, then pung or kong, then chow;
 * two wins on one tile go to the first after the thrower.
 *
 * A game is one hand, the East round, or East and South: the dealer stays on after winning
 * or a drawn hand, else the deal moves on; a round ends when every seat has dealt. The most
 * points at the end wins.
 *
 * Seats are table seats; seat 0 deals first. Every function is pure.
 */
import type { BotLevel, Ctx, TableRules } from './table/rules';

// ---------------------------------------------------------------------------------------
// Tiles.

export const KINDS = 34;
export const BONUS = 8;
const EAST = 27;
const RED = 31;

export const SUIT_NAMES = ['Characters', 'Dots', 'Bamboo'] as const;
export const WIND_NAMES = ['East', 'South', 'West', 'North'] as const;
export const DRAGON_NAMES = ['Red dragon', 'Green dragon', 'White dragon'] as const;
export const FLOWER_NAMES = ['Plum', 'Orchid', 'Chrysanthemum', 'Bamboo flower', 'Spring', 'Summer', 'Autumn', 'Winter'] as const;

export const isSuited = (k: number) => k < 27;
export const isHonor = (k: number) => k >= 27 && k < KINDS;
export const isBonus = (k: number) => k >= KINDS;
export const suitOf = (k: number) => (k < 27 ? Math.floor(k / 9) : -1);
export const rankOf = (k: number) => (k < 27 ? (k % 9) + 1 : 0);
export const isTerminal = (k: number) => k < 27 && (k % 9 === 0 || k % 9 === 8);
export const isOrphan = (k: number) => isTerminal(k) || isHonor(k);

export function tileName(k: number): string {
  if (k < 27) return `${rankOf(k)} ${SUIT_NAMES[suitOf(k)]}`;
  if (k < 31) return `${WIND_NAMES[k - EAST]} wind`;
  if (k < 34) return DRAGON_NAMES[k - RED]!;
  return FLOWER_NAMES[k - KINDS]!;
}

/** A fresh, shuffled wall. */
export function newWall(rand: () => number, flowers = true): number[] {
  const tiles: number[] = [];
  for (let k = 0; k < KINDS; k++) for (let i = 0; i < 4; i++) tiles.push(k);
  if (flowers) for (let k = KINDS; k < KINDS + BONUS; k++) tiles.push(k);
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j]!, tiles[i]!];
  }
  return tiles;
}

export const sortTiles = (t: number[]) => [...t].sort((a, b) => a - b);

function counts(tiles: number[]): number[] {
  const c = new Array<number>(KINDS).fill(0);
  for (const t of tiles) if (t < KINDS) c[t]!++;
  return c;
}

function without(tiles: number[], k: number, n = 1): number[] {
  const out = [...tiles];
  for (let i = 0; i < n; i++) {
    const at = out.indexOf(k);
    if (at >= 0) out.splice(at, 1);
  }
  return out;
}

// ---------------------------------------------------------------------------------------
// Settings.

export type Length = 'one' | 'east' | 'full';
export type Clock = 'off' | 'relaxed' | 'quick';

export interface Options {
  length: Length;
  /** The fewest faan a hand needs to win: 0 lets a plain hand (a chicken hand) win. */
  minFaan: 0 | 1 | 3;
  /** Flowers and seasons in the wall. */
  flowers: boolean;
  clock: Clock;
}

export const LENGTHS: { value: Length; label: string; blurb: string }[] = [
  { value: 'one', label: 'One hand', blurb: 'A single hand.' },
  { value: 'east', label: 'East round', blurb: 'Everyone deals at least once.' },
  { value: 'full', label: 'East and South', blurb: 'Two rounds: the full game.' },
];
export const CLOCKS: { value: Clock; label: string }[] = [
  { value: 'off', label: 'No clock' },
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'quick', label: 'Quick' },
];
/** Seconds for a turn, a claim and the end of a hand, by clock. */
export const CLOCK_SECONDS: Record<Exclude<Clock, 'off'>, { turn: number; claim: number; next: number }> = {
  relaxed: { turn: 60, claim: 20, next: 45 },
  quick: { turn: 20, claim: 8, next: 15 },
};
/** The most hands a game can run to, so a dealer on a streak can't keep it going for ever. */
export const MAX_HANDS: Record<Length, number> = { one: 1, east: 12, full: 24 };

const DEFAULTS: Options = { length: 'east', minFaan: 1, flowers: true, clock: 'off' };

export function parseOptions(raw: unknown): Options | null {
  if (raw === undefined || raw === null) return { ...DEFAULTS };
  if (typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const length = o.length ?? DEFAULTS.length;
  const minFaan = o.minFaan ?? DEFAULTS.minFaan;
  const flowers = o.flowers ?? DEFAULTS.flowers;
  const clock = o.clock ?? DEFAULTS.clock;
  if (length !== 'one' && length !== 'east' && length !== 'full') return null;
  if (minFaan !== 0 && minFaan !== 1 && minFaan !== 3) return null;
  if (typeof flowers !== 'boolean') return null;
  if (clock !== 'off' && clock !== 'relaxed' && clock !== 'quick') return null;
  return { length, minFaan, flowers, clock };
}

// ---------------------------------------------------------------------------------------
// State.

export interface Meld {
  kind: 'chow' | 'pung' | 'kong';
  /** The tiles, lowest first. */
  tiles: number[];
  /** A kong made from four in hand: it still counts as concealed. */
  concealed: boolean;
  /** The seat whose discard made it, or null. */
  from: number | null;
}

export interface Player {
  /** The tiles in hand (concealed), unsorted: the last one is the one just drawn. */
  hand: number[];
  melds: Meld[];
  flowers: number[];
  /** Thrown tiles in order; `taken` once someone claimed it. */
  discards: { t: number; taken: boolean }[];
}

/** One line of what happened, for the table's log. */
export type LogEntry =
  | { t: 'deal'; hand: number; dealer: number }
  | { t: 'discard'; seat: number; tile: number }
  | { t: 'claim'; seat: number; kind: 'chow' | 'pung' | 'kong'; tile: number; from: number }
  | { t: 'kong'; seat: number; tile: number; added: boolean }
  | { t: 'flower'; seat: number; tile: number }
  | { t: 'win'; seat: number; from: number | null }
  | { t: 'draw' };

export type Move =
  | { t: 'discard'; tile: number }
  | { t: 'win' }
  | { t: 'kong'; tile?: number }
  | { t: 'pung' }
  | { t: 'chow'; low: number }
  | { t: 'pass' }
  | { t: 'next' };

export type ClaimChoice = Exclude<Move, { t: 'discard' } | { t: 'next' }>;

/** What a seat may do about a thrown tile (or a kong it could rob). */
export interface ClaimOptions {
  win: boolean;
  pung: boolean;
  kong: boolean;
  /** The lowest tile of each chow the tile could finish. */
  chows: number[];
}

export interface Faan {
  name: string;
  faan: number;
}

export interface HandResult {
  hand: number;
  /** null: nobody won (the wall ran out). */
  winner: number | null;
  /** The thrower of the winning tile, or null for a self-drawn win. */
  from: number | null;
  tile: number | null;
  faan: Faan[];
  total: number;
  /** Points each seat gained or lost. */
  delta: number[];
  /** Everyone's hand at the end, sorted, and the winner's melds. */
  hands: number[][];
  dealer: number;
  prevailing: number;
}

export type Phase = 'turn' | 'claim' | 'rob' | 'scored' | 'done';

export interface State {
  opts: Options;
  scores: number[];
  /** The hand being played, from 1. */
  hand: number;
  dealer: number;
  /** 0 East, 1 South. */
  prevailing: number;
  /** How many times the deal has moved on in this round of winds. */
  passes: number;
  wall: number[];
  players: Player[];
  phase: Phase;
  /** Whose turn it is. */
  turn: number;
  /** The tile the seat whose turn it is just drew, or null (after a claim). */
  drawn: number | null;
  /** The tile drawn came from the back of the wall after a kong. */
  afterKong: boolean;
  /** Tiles thrown this hand: for the first-turn hands. */
  thrown: number;
  /** The tile waiting for claims (phase 'claim'), or a kong that could be robbed ('rob'). */
  offer: { seat: number; tile: number } | null;
  /** Each seat's claim options while a tile is offered, and their answers. */
  asks: { seat: number; options: ClaimOptions; answer: ClaimChoice | null }[];
  /** Seats that have pressed Next after a hand. */
  ready: number[];
  result: HandResult | null;
  history: { hand: number; winner: number | null; total: number; delta: number[] }[];
  log: LogEntry[];
  /** Log entries trimmed away between hands: `logBase + log.length` only ever goes up. */
  logBase: number;
  deadline: number | null;
  /** Each seat's place once the game is over. */
  final: number[] | null;
}

export const SEATS = 4;
/** A seat's wind this hand: 0 East (the dealer), 1 South, 2 West, 3 North. */
export const seatWind = (s: State | { dealer: number }, seat: number) => (seat - s.dealer + SEATS) % SEATS;

// ---------------------------------------------------------------------------------------
// Winning hands.

/** One way to read a finished hand: its sets (melded and concealed) and pair. */
interface Reading {
  sets: { kind: 'chow' | 'pung' | 'kong'; low: number; concealed: boolean }[];
  pair: number;
  special: null | 'pairs' | 'orphans';
}

const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

/** Every way the concealed tiles (with these melds) make a winning hand. */
function readings(concealed: number[], melds: Meld[]): Reading[] {
  const c = counts(concealed);
  const total = concealed.filter((t) => t < KINDS).length;
  if (total + melds.length * 3 !== 14) return [];
  const out: Reading[] = [];
  const meldSets = melds.map((m) => ({ kind: m.kind, low: m.tiles[0]!, concealed: m.concealed }));
  if (melds.length === 0) {
    if (c.every((n) => n === 0 || n === 2)) out.push({ sets: [], pair: -1, special: 'pairs' });
    if (ORPHANS.every((k) => c[k]! >= 1) && c.every((n, k) => n === 0 || ORPHANS.includes(k))) out.push({ sets: [], pair: -1, special: 'orphans' });
  }
  const need = 4 - melds.length;
  for (let p = 0; p < KINDS; p++) {
    if (c[p]! < 2) continue;
    c[p]! -= 2;
    const found: Reading['sets'][] = [];
    split(c, 0, need, [], found);
    c[p]! += 2;
    for (const sets of found) out.push({ sets: [...meldSets, ...sets], pair: p, special: null });
  }
  return out;
}

function split(c: number[], from: number, need: number, sets: Reading['sets'], out: Reading['sets'][]) {
  let i = from;
  while (i < KINDS && c[i] === 0) i++;
  if (i >= KINDS) {
    if (need === 0) out.push(sets);
    return;
  }
  if (need === 0) return;
  if (c[i]! >= 3) {
    c[i]! -= 3;
    split(c, i, need - 1, [...sets, { kind: 'pung', low: i, concealed: true }], out);
    c[i]! += 3;
  }
  if (i < 27 && i % 9 <= 6 && c[i + 1]! > 0 && c[i + 2]! > 0) {
    c[i]!--;
    c[i + 1]!--;
    c[i + 2]!--;
    split(c, i, need - 1, [...sets, { kind: 'chow', low: i, concealed: true }], out);
    c[i]!++;
    c[i + 1]!++;
    c[i + 2]!++;
  }
}

export interface WinContext {
  selfDrawn: boolean;
  seatWind: number;
  prevailing: number;
  flowers: number[];
  flowersOn: boolean;
  /** The winning tile was the last in the wall. */
  lastTile: boolean;
  afterKong: boolean;
  robbing: boolean;
  /** The dealer's first draw (heavenly) or a win on the dealer's first throw (earthly). */
  heavenly: boolean;
  earthly: boolean;
}

/** The faan list, in the order it's shown. Limit hands score the most, `LIMIT`. */
export const LIMIT = 10;
export const FAAN: Faan[] = [
  { name: 'Thirteen orphans', faan: LIMIT },
  { name: 'Heavenly hand', faan: LIMIT },
  { name: 'Earthly hand', faan: LIMIT },
  { name: 'All honors', faan: LIMIT },
  { name: 'All terminals', faan: LIMIT },
  { name: 'Big four winds', faan: LIMIT },
  { name: 'Four kongs', faan: LIMIT },
  { name: 'Big three dragons', faan: 8 },
  { name: 'Pure one suit', faan: 7 },
  { name: 'Small four winds', faan: 6 },
  { name: 'Small three dragons', faan: 5 },
  { name: 'Seven pairs', faan: 4 },
  { name: 'All pungs', faan: 3 },
  { name: 'Mixed one suit', faan: 3 },
  { name: 'Dragon pung', faan: 1 },
  { name: 'Seat wind pung', faan: 1 },
  { name: 'Round wind pung', faan: 1 },
  { name: 'All chows', faan: 1 },
  { name: 'Concealed hand', faan: 1 },
  { name: 'Self-drawn', faan: 1 },
  { name: 'No flowers', faan: 1 },
  { name: 'Own flower', faan: 1 },
  { name: 'Full set of flowers', faan: 2 },
  { name: 'Last tile', faan: 1 },
  { name: 'Win on a kong', faan: 1 },
  { name: 'Robbing a kong', faan: 1 },
];

/** Points for a hand's faan: what each payer pays (doubled for the thrower). */
export function basePoints(faan: number): number {
  const table = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128];
  return table[Math.min(faan, LIMIT)]!;
}

function scoreReading(r: Reading, ctx: WinContext, all: number[], melds: Meld[]): Faan[] {
  const f: Faan[] = [];
  const add = (name: string, n = 1) => f.push({ name, faan: n });
  const concealedHand = melds.every((m) => m.concealed);
  const limit = (name: string) => [{ name, faan: LIMIT }];
  if (r.special === 'orphans') return limit('Thirteen orphans');
  if (ctx.heavenly) return limit('Heavenly hand');
  if (ctx.earthly) return limit('Earthly hand');
  const tiles = all.filter((t) => t < KINDS);
  if (tiles.every(isHonor)) return limit('All honors');
  if (r.special === null && tiles.every(isTerminal)) return limit('All terminals');
  const pungs = r.sets.filter((s) => s.kind !== 'chow').map((s) => s.low);
  const winds = pungs.filter((k) => k >= EAST && k < RED).length;
  const dragons = pungs.filter((k) => k >= RED).length;
  if (winds === 4) return limit('Big four winds');
  if (r.sets.filter((s) => s.kind === 'kong').length === 4) return limit('Four kongs');

  const pairIs = (lo: number, hi: number) => r.pair >= lo && r.pair < hi;
  if (dragons === 3) add('Big three dragons', 8);
  else if (dragons === 2 && pairIs(RED, KINDS)) add('Small three dragons', 5);
  else for (let i = 0; i < dragons; i++) add('Dragon pung');
  if (winds === 3 && pairIs(EAST, RED)) add('Small four winds', 6);
  else {
    if (pungs.includes(EAST + ctx.seatWind)) add('Seat wind pung');
    if (pungs.includes(EAST + ctx.prevailing)) add('Round wind pung');
  }
  const suits = new Set(tiles.filter(isSuited).map(suitOf));
  const honors = tiles.some(isHonor);
  if (suits.size === 1 && !honors) add('Pure one suit', 7);
  else if (suits.size === 1 && honors) add('Mixed one suit', 3);
  if (r.special === 'pairs') add('Seven pairs', 4);
  else if (r.sets.every((s) => s.kind !== 'chow')) add('All pungs', 3);
  else if (r.sets.every((s) => s.kind === 'chow')) add('All chows');
  if (concealedHand) add('Concealed hand');
  if (ctx.selfDrawn) add('Self-drawn');
  if (ctx.flowersOn) {
    if (ctx.flowers.length === 0) add('No flowers');
    for (const group of [0, 4]) {
      const set = ctx.flowers.filter((t) => t - KINDS >= group && t - KINDS < group + 4);
      if (set.length === 4) add('Full set of flowers', 2);
      else if (set.includes(KINDS + group + ctx.seatWind)) add('Own flower');
    }
  }
  if (ctx.lastTile) add('Last tile');
  if (ctx.afterKong) add('Win on a kong');
  if (ctx.robbing) add('Robbing a kong');
  return f;
}

const sumFaan = (f: Faan[]) => Math.min(LIMIT, f.reduce((a, b) => a + b.faan, 0));

/**
 * The best score for this hand as a win, or null if it isn't one. `concealed` includes the
 * winning tile.
 */
export function bestWin(concealed: number[], melds: Meld[], ctx: WinContext): { faan: Faan[]; total: number } | null {
  const rs = readings(concealed, melds);
  if (!rs.length) return null;
  const all = [...concealed, ...melds.flatMap((m) => m.tiles)];
  let best: { faan: Faan[]; total: number } | null = null;
  for (const r of rs) {
    const faan = scoreReading(r, ctx, all, melds);
    const total = sumFaan(faan);
    if (!best || total > best.total) best = { faan, total };
  }
  return best;
}

export const isWinningShape = (concealed: number[], melds: Meld[]) => readings(concealed, melds).length > 0;

// ---------------------------------------------------------------------------------------
// Dealing and drawing.

type Carried = Pick<State, 'opts' | 'scores' | 'hand' | 'dealer' | 'prevailing' | 'passes' | 'result' | 'history' | 'log' | 'logBase' | 'final'>;

function dealHand(s: Carried, ctx: Ctx): State {
  const wall = newWall(ctx.rand, s.opts.flowers);
  const players: Player[] = Array.from({ length: SEATS }, () => ({ hand: [], melds: [], flowers: [], discards: [] }));
  for (let round = 0; round < 13; round++) for (let i = 0; i < SEATS; i++) players[(s.dealer + i) % SEATS]!.hand.push(wall.shift()!);
  players[s.dealer]!.hand.push(wall.shift()!);
  let st: State = {
    ...s,
    wall,
    players,
    phase: 'turn',
    turn: s.dealer,
    drawn: null,
    afterKong: false,
    thrown: 0,
    offer: null,
    asks: [],
    ready: [],
    deadline: null,
    log: [...s.log, { t: 'deal', hand: s.hand, dealer: s.dealer }],
  };
  // Bonus tiles in the deal are set aside and replaced from the back, dealer first.
  for (let i = 0; i < SEATS; i++) st = replaceBonus(st, (s.dealer + i) % SEATS);
  const dealer = st.players[st.dealer]!;
  st = { ...st, drawn: dealer.hand[dealer.hand.length - 1] ?? null };
  return withDeadline(st, ctx.now);
}

/** Sets aside a seat's bonus tiles, drawing each a replacement from the back. */
function replaceBonus(s: State, seat: number): State {
  let st = s;
  for (let guard = 0; guard < 16; guard++) {
    const p = st.players[seat]!;
    const b = p.hand.find(isBonus);
    if (b === undefined || !st.wall.length) break;
    const wall = [...st.wall];
    const t = wall.pop()!;
    const players = st.players.map((x, i) => (i === seat ? { ...x, hand: [...without(x.hand, b), t], flowers: [...x.flowers, b] } : x));
    st = { ...st, wall, players, log: [...st.log, { t: 'flower', seat, tile: b }] };
  }
  return st;
}

/** `seat` draws (from the back after a kong), bonus tiles replaced; an empty wall ends the hand. */
function draw(s: State, seat: number, back: boolean, ctx: Ctx): State {
  if (!s.wall.length) return endDraw(s, ctx);
  const wall = [...s.wall];
  const t = back ? wall.pop()! : wall.shift()!;
  let st: State = { ...s, wall, players: s.players.map((p, i) => (i === seat ? { ...p, hand: [...p.hand, t] } : p)) };
  st = replaceBonus(st, seat);
  const p = st.players[seat]!;
  if (p.hand.some(isBonus)) return endDraw(st, ctx); // the wall ran out mid-replacement
  return withDeadline({ ...st, phase: 'turn', turn: seat, drawn: p.hand[p.hand.length - 1]!, afterKong: back, offer: null, asks: [] }, ctx.now);
}

function withDeadline(s: State, now: number): State {
  if (s.opts.clock === 'off' || s.phase === 'done') return { ...s, deadline: null };
  const secs = CLOCK_SECONDS[s.opts.clock];
  const n = s.phase === 'turn' ? secs.turn : s.phase === 'scored' ? secs.next : secs.claim;
  return { ...s, deadline: now + n * 1000 };
}

// ---------------------------------------------------------------------------------------
// What a seat may do.

function ctxFor(s: State, seat: number, extra: Partial<WinContext>): WinContext {
  return {
    selfDrawn: false,
    seatWind: seatWind(s, seat),
    prevailing: s.prevailing,
    flowers: s.players[seat]!.flowers,
    flowersOn: s.opts.flowers,
    lastTile: s.wall.length === 0,
    afterKong: false,
    robbing: false,
    heavenly: false,
    earthly: false,
    ...extra,
  };
}

const anyMelds = (s: State) => s.players.some((p) => p.melds.some((m) => m.from !== null));

/** The win `seat` would have on its turn, if any and if it scores enough. */
export function selfWin(s: State, seat: number): { faan: Faan[]; total: number } | null {
  if (s.phase !== 'turn' || s.turn !== seat || s.drawn === null) return null;
  const p = s.players[seat]!;
  const w = bestWin(p.hand, p.melds, ctxFor(s, seat, { selfDrawn: true, afterKong: s.afterKong, heavenly: seat === s.dealer && s.thrown === 0 && !anyMelds(s) && p.melds.length === 0 }));
  return w && (w.total >= s.opts.minFaan || w.total >= LIMIT) ? w : null;
}

function winOnTile(s: State, seat: number, tile: number, robbing: boolean): { faan: Faan[]; total: number } | null {
  const p = s.players[seat]!;
  const earthly = !robbing && s.thrown === 1 && s.offer?.seat === s.dealer && !anyMelds(s) && p.melds.length === 0;
  const w = bestWin([...p.hand, tile], p.melds, ctxFor(s, seat, { robbing, earthly }));
  return w && (w.total >= s.opts.minFaan || w.total >= LIMIT) ? w : null;
}

/** The kongs `seat` can declare on its turn: four in hand, or the fourth for a melded pung. */
export function kongsFor(s: State, seat: number): number[] {
  if (s.phase !== 'turn' || s.turn !== seat || s.drawn === null || !s.wall.length) return [];
  const p = s.players[seat]!;
  const c = counts(p.hand);
  const out = new Set<number>();
  c.forEach((n, k) => n === 4 && out.add(k));
  for (const m of p.melds) if (m.kind === 'pung' && c[m.tiles[0]!]! > 0) out.add(m.tiles[0]!);
  return [...out].sort((a, b) => a - b);
}

function claimOptions(s: State, seat: number, tile: number, from: number): ClaimOptions {
  const p = s.players[seat]!;
  const c = counts(p.hand);
  const lastTile = s.wall.length === 0;
  const win = !!winOnTile(s, seat, tile, false);
  // From the last tile in the wall only a win can be claimed.
  const pung = !lastTile && c[tile]! >= 2;
  const kong = !lastTile && c[tile]! >= 3;
  const chows: number[] = [];
  if (!lastTile && seat === (from + 1) % SEATS && isSuited(tile)) {
    const r = tile % 9;
    for (const low of [tile - 2, tile - 1, tile]) {
      if (low < tile - r || low % 9 > 6) continue;
      const need = [low, low + 1, low + 2].filter((x) => x !== tile);
      if (need.every((x) => c[x]! > 0)) chows.push(low);
    }
  }
  return { win, pung, kong, chows };
}

const hasAny = (o: ClaimOptions) => o.win || o.pung || o.kong || o.chows.length > 0;

// ---------------------------------------------------------------------------------------
// Moves.

export function start(_seats: number, options: Options, ctx: Ctx): State {
  return dealHand(
    { opts: options, scores: [0, 0, 0, 0], hand: 1, dealer: 0, prevailing: 0, passes: 0, result: null, history: [], log: [], logBase: 0, final: null },
    ctx,
  );
}

export function toAct(s: State): number[] {
  switch (s.phase) {
    case 'turn':
      return [s.turn];
    case 'claim':
    case 'rob':
      return s.asks.filter((a) => a.answer === null).map((a) => a.seat);
    case 'scored':
      return [0, 1, 2, 3].filter((i) => !s.ready.includes(i));
    case 'done':
      return [];
  }
}

export function move(s: State, seat: number, m: Move, ctx: Ctx): State | { error: string } {
  if (s.phase === 'done') return { error: 'The game is over.' };
  if (s.phase === 'scored') {
    if (m.t !== 'next') return { error: 'The hand is over.' };
    if (s.ready.includes(seat)) return s;
    const ready = [...s.ready, seat];
    return ready.length >= SEATS ? nextHand({ ...s, ready }, ctx) : { ...s, ready };
  }
  if (s.phase === 'claim' || s.phase === 'rob') {
    const ask = s.asks.find((a) => a.seat === seat);
    if (!ask || ask.answer) return { error: 'Nothing for you to claim.' };
    const o = ask.options;
    const ok =
      m.t === 'pass' ||
      (m.t === 'win' && o.win) ||
      (m.t === 'pung' && o.pung) ||
      (m.t === 'kong' && m.tile === undefined && o.kong) ||
      (m.t === 'chow' && o.chows.includes(m.low));
    if (!ok) return { error: 'You can’t claim that.' };
    const asks = s.asks.map((a) => (a.seat === seat ? { ...a, answer: m as ClaimChoice } : a));
    const next = { ...s, asks };
    return asks.every((a) => a.answer) ? resolveClaims(next, ctx) : next;
  }
  // Your turn.
  if (s.turn !== seat) return { error: 'It’s not your turn.' };
  const p = s.players[seat]!;
  if (m.t === 'win') {
    const w = selfWin(s, seat);
    if (!w) return { error: 'That isn’t a winning hand.' };
    return scoreWin(s, seat, null, s.drawn!, w, ctx);
  }
  if (m.t === 'kong') {
    if (m.tile === undefined || !kongsFor(s, seat).includes(m.tile)) return { error: 'You can’t make that kong.' };
    const tile = m.tile;
    const pungAt = p.melds.findIndex((x) => x.kind === 'pung' && x.tiles[0] === tile);
    if (pungAt >= 0) {
      // Adding to a melded pung: anyone who could win on that tile may rob it first.
      const melds = p.melds.map((x, i) => (i === pungAt ? { ...x, kind: 'kong' as const, tiles: [tile, tile, tile, tile] } : x));
      const st: State = { ...s, players: s.players.map((x, i) => (i === seat ? { ...x, hand: without(x.hand, tile), melds } : x)), log: [...s.log, { t: 'kong', seat, tile, added: true }] };
      const asks = [1, 2, 3]
        .map((d) => (seat + d) % SEATS)
        .filter((o) => winOnTile(st, o, tile, true))
        .map((o) => ({ seat: o, options: { win: true, pung: false, kong: false, chows: [] }, answer: null }));
      if (asks.length) return withDeadline({ ...st, phase: 'rob', offer: { seat, tile }, asks, drawn: null }, ctx.now);
      return draw(st, seat, true, ctx);
    }
    const st: State = {
      ...s,
      players: s.players.map((x, i) => (i === seat ? { ...x, hand: without(x.hand, tile, 4), melds: [...x.melds, { kind: 'kong', tiles: [tile, tile, tile, tile], concealed: true, from: null }] } : x)),
      log: [...s.log, { t: 'kong', seat, tile, added: false }],
    };
    return draw(st, seat, true, ctx);
  }
  if (m.t !== 'discard') return { error: 'Throw a tile away first.' };
  if (!p.hand.includes(m.tile)) return { error: 'That tile isn’t in your hand.' };
  const hand = without(p.hand, m.tile);
  const st: State = {
    ...s,
    players: s.players.map((x, i) => (i === seat ? { ...x, hand, discards: [...x.discards, { t: m.tile, taken: false }] } : x)),
    thrown: s.thrown + 1,
    drawn: null,
    afterKong: false,
    offer: { seat, tile: m.tile },
    log: [...s.log, { t: 'discard', seat, tile: m.tile }],
  };
  const asks = [1, 2, 3]
    .map((d) => (seat + d) % SEATS)
    .map((o) => ({ seat: o, options: claimOptions(st, o, m.tile, seat), answer: null }))
    .filter((a) => hasAny(a.options));
  if (asks.length) return withDeadline({ ...st, phase: 'claim', asks }, ctx.now);
  return draw({ ...st, offer: null }, (seat + 1) % SEATS, false, ctx);
}

/** Everyone asked has answered: the best claim takes the tile, or play moves on. */
function resolveClaims(s: State, ctx: Ctx): State {
  const offer = s.offer!;
  const order = (seat: number) => (seat - offer.seat + SEATS) % SEATS;
  const byOrder = [...s.asks].sort((a, b) => order(a.seat) - order(b.seat));
  const winner = byOrder.find((a) => a.answer?.t === 'win');
  if (s.phase === 'rob') {
    if (winner) {
      // The robbed kong goes back to a pung.
      const robbed = s.players.map((p, i) =>
        i === offer.seat ? { ...p, melds: p.melds.map((m) => (m.kind === 'kong' && m.tiles[0] === offer.tile && !m.concealed ? { ...m, kind: 'pung' as const, tiles: [offer.tile, offer.tile, offer.tile] } : m)) } : p,
      );
      const st = { ...s, players: robbed };
      return scoreWin(st, winner.seat, offer.seat, offer.tile, winOnTile(st, winner.seat, offer.tile, true)!, ctx);
    }
    return draw({ ...s, asks: [], offer: null }, offer.seat, true, ctx);
  }
  if (winner) return scoreWin(s, winner.seat, offer.seat, offer.tile, winOnTile(s, winner.seat, offer.tile, false)!, ctx);
  const big = byOrder.find((a) => a.answer?.t === 'pung' || a.answer?.t === 'kong');
  const chow = byOrder.find((a) => a.answer?.t === 'chow');
  const taker = big ?? chow;
  if (!taker) return draw({ ...s, asks: [], offer: null }, (offer.seat + 1) % SEATS, false, ctx);
  const a = taker.answer!;
  const kind: Meld['kind'] = a.t === 'chow' ? 'chow' : a.t === 'kong' ? 'kong' : 'pung';
  const tile = offer.tile;
  const used = kind === 'chow' ? [a.t === 'chow' ? a.low : 0, (a.t === 'chow' ? a.low : 0) + 1, (a.t === 'chow' ? a.low : 0) + 2].filter((x) => x !== tile) : new Array<number>(kind === 'kong' ? 3 : 2).fill(tile);
  const tiles = kind === 'chow' ? [used[0]!, used[1]!, tile].sort((x, y) => x - y) : new Array<number>(kind === 'kong' ? 4 : 3).fill(tile);
  const players = s.players.map((p, i) => {
    if (i === offer.seat) return { ...p, discards: p.discards.map((d, k) => (k === p.discards.length - 1 ? { ...d, taken: true } : d)) };
    if (i !== taker.seat) return p;
    let hand = p.hand;
    for (const u of used) hand = without(hand, u);
    return { ...p, hand, melds: [...p.melds, { kind, tiles, concealed: false, from: offer.seat }] };
  });
  const st: State = { ...s, players, asks: [], offer: null, log: [...s.log, { t: 'claim', seat: taker.seat, kind, tile, from: offer.seat }] };
  if (kind === 'kong') return draw(st, taker.seat, true, ctx);
  return withDeadline({ ...st, phase: 'turn', turn: taker.seat, drawn: null, afterKong: false }, ctx.now);
}

function scoreWin(s: State, seat: number, from: number | null, tile: number, w: { faan: Faan[]; total: number }, ctx: Ctx): State {
  const base = basePoints(w.total);
  const delta = [0, 0, 0, 0];
  if (from === null) {
    for (let i = 0; i < SEATS; i++) if (i !== seat) delta[i] = -base;
    delta[seat] = base * 3;
  } else {
    delta[from] = -base * 2;
    delta[seat] = base * 2;
  }
  const players = from === null ? s.players : s.players.map((p, i) => (i === seat ? { ...p, hand: [...p.hand, tile] } : i === from && s.phase === 'claim' ? { ...p, discards: p.discards.map((d, k) => (k === p.discards.length - 1 ? { ...d, taken: true } : d)) } : p));
  const result: HandResult = {
    hand: s.hand,
    winner: seat,
    from,
    tile,
    faan: w.faan,
    total: w.total,
    delta,
    hands: players.map((p) => sortTiles(p.hand)),
    dealer: s.dealer,
    prevailing: s.prevailing,
  };
  return endHand({ ...s, players, log: [...s.log, { t: 'win', seat, from }] }, result, ctx);
}

function endDraw(s: State, ctx: Ctx): State {
  const result: HandResult = {
    hand: s.hand,
    winner: null,
    from: null,
    tile: null,
    faan: [],
    total: 0,
    delta: [0, 0, 0, 0],
    hands: s.players.map((p) => sortTiles(p.hand.filter((t) => t < KINDS))),
    dealer: s.dealer,
    prevailing: s.prevailing,
  };
  return endHand({ ...s, log: [...s.log, { t: 'draw' }] }, result, ctx);
}

/** Where the deal goes after this hand, and whether the game is over. */
function after(s: State, result: HandResult): { dealer: number; prevailing: number; passes: number; over: boolean } {
  const stays = result.winner === null || result.winner === s.dealer;
  let { dealer, prevailing, passes } = s;
  if (!stays) {
    dealer = (dealer + 1) % SEATS;
    passes += 1;
    if (passes >= SEATS) {
      passes = 0;
      prevailing += 1;
    }
  }
  const rounds = s.opts.length === 'full' ? 2 : 1;
  const over = s.opts.length === 'one' || prevailing >= rounds || s.hand >= MAX_HANDS[s.opts.length];
  return { dealer, prevailing, passes, over };
}

function endHand(s: State, result: HandResult, ctx: Ctx): State {
  const scores = s.scores.map((x, i) => x + result.delta[i]!);
  const history = [...s.history, { hand: s.hand, winner: result.winner, total: result.total, delta: result.delta }];
  const a = after(s, result);
  const base: State = { ...s, scores, history, result, offer: null, asks: [], drawn: null, ready: [] };
  if (a.over) return { ...base, phase: 'done', deadline: null, final: places(scores) };
  return withDeadline({ ...base, phase: 'scored' }, ctx.now);
}

function nextHand(s: State, ctx: Ctx): State {
  const a = after(s, s.result!);
  const keep = s.log.slice(-60);
  const logBase = s.logBase + s.log.length - keep.length;
  return dealHand({ opts: s.opts, scores: s.scores, hand: s.hand + 1, dealer: a.dealer, prevailing: a.prevailing, passes: a.passes, result: s.result, history: s.history, log: keep, logBase, final: null }, ctx);
}

export function places(scores: number[]): number[] {
  return scores.map((x) => 1 + scores.filter((y) => y > x).length);
}

// ---------------------------------------------------------------------------------------
// The clock.

export function deadline(s: State): number | null {
  return s.deadline;
}

export function timeout(s: State, ctx: Ctx): State | null {
  if (s.deadline === null || ctx.now < s.deadline) return null;
  switch (s.phase) {
    case 'turn': {
      // Out of time: throw the tile just drawn (or the least useful one).
      const tile = s.drawn ?? chooseDiscard(s, s.turn, 'easy', () => 0.5);
      const r = move(s, s.turn, { t: 'discard', tile }, ctx);
      return 'error' in r ? null : r;
    }
    case 'claim':
    case 'rob': {
      const asks = s.asks.map((a) => ({ ...a, answer: a.answer ?? ({ t: 'pass' } as const) }));
      return resolveClaims({ ...s, asks }, ctx);
    }
    case 'scored':
      return nextHand({ ...s, ready: [0, 1, 2, 3] }, ctx);
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------------------
// What each seat sees.

export interface MeldView {
  kind: Meld['kind'];
  /** -1 is a tile shown face down (the middle two of a concealed kong are shown). */
  tiles: number[];
  concealed: boolean;
  from: number | null;
}

export interface PlayerView {
  /** The tiles in hand, sorted: yours, or everyone's once the hand is over; else null. */
  hand: number[] | null;
  count: number;
  melds: MeldView[];
  flowers: number[];
  discards: { t: number; taken: boolean }[];
  wind: number;
  score: number;
}

export interface YourOptions {
  /** It's your turn and you must throw a tile. */
  discard: boolean;
  win: boolean;
  kongs: number[];
  /** A tile you could claim (or a kong you could rob), until you answer. */
  claim: ClaimOptions | null;
  /** The hand is over: press Next. */
  next: boolean;
}

export interface View {
  you: number | null;
  opts: Options;
  hand: number;
  dealer: number;
  prevailing: number;
  wall: number;
  phase: Phase;
  turn: number;
  players: PlayerView[];
  /** Your tile just drawn. */
  drawn: number | null;
  offer: { seat: number; tile: number } | null;
  /** How many seats are still deciding about the offered tile (not who). */
  deciding: number;
  options: YourOptions;
  /** Seats that pressed Next. */
  ready: number[];
  result: HandResult | null;
  history: State['history'];
  log: LogEntry[];
  /** How many things have happened in the game: only ever goes up (passing one phone uses it). */
  turns: number;
  deadline: number | null;
  final: number[] | null;
}

export function view(s: State, seat: number | null): View {
  const showAll = s.phase === 'scored' || s.phase === 'done';
  const players: PlayerView[] = s.players.map((p, i) => ({
    hand: i === seat ? sortTiles(p.hand) : showAll && s.result ? s.result.hands[i]! : null,
    count: p.hand.length,
    melds: p.melds.map((m) => ({ ...m, tiles: m.concealed && i !== seat && !showAll ? [-1, m.tiles[0]!, m.tiles[0]!, -1] : m.tiles })),
    flowers: p.flowers,
    discards: p.discards,
    wind: seatWind(s, i),
    score: s.scores[i]!,
  }));
  const ask = seat === null ? undefined : s.asks.find((a) => a.seat === seat && a.answer === null);
  const options: YourOptions = {
    discard: seat !== null && s.phase === 'turn' && s.turn === seat,
    win: seat !== null && !!selfWin(s, seat),
    kongs: seat === null ? [] : kongsFor(s, seat),
    claim: ask ? ask.options : null,
    next: seat !== null && s.phase === 'scored' && !s.ready.includes(seat),
  };
  return {
    you: seat,
    opts: s.opts,
    hand: s.hand,
    dealer: s.dealer,
    prevailing: s.prevailing,
    wall: s.wall.length,
    phase: s.phase,
    turn: s.turn,
    players,
    drawn: seat !== null && s.turn === seat && s.phase === 'turn' ? s.drawn : null,
    offer: s.offer,
    deciding: s.asks.filter((a) => a.answer === null).length,
    options,
    ready: s.ready,
    result: s.result,
    history: s.history,
    log: s.log.slice(-40),
    turns: s.logBase + s.log.length,
    deadline: s.deadline,
    final: s.final,
  };
}

// ---------------------------------------------------------------------------------------
// Computer players. They play from what their seat can see: their hand, and every tile on
// the table.

/**
 * How far a hand is from ready: 0 is one tile from winning (waiting), -1 is a win. Counts
 * the best of a standard hand and, with no melds, seven pairs.
 */
export function shanten(hand: number[], meldCount: number): number {
  const c = counts(hand);
  let best = standardShanten(c, meldCount);
  if (meldCount === 0) {
    const pairs = c.filter((n) => n >= 2).length;
    const kinds = c.filter((n) => n > 0).length;
    best = Math.min(best, 6 - pairs + Math.max(0, 7 - kinds));
  }
  return best;
}

function standardShanten(c: number[], melds: number): number {
  let best = 8;
  // Honors can only make pungs and pairs; count them once.
  let hSets = 0;
  let hPairs = 0;
  for (let k = 27; k < KINDS; k++) {
    if (c[k]! >= 3) hSets++;
    else if (c[k]! === 2) hPairs++;
  }
  const suited = c.slice(0, 27);
  const tryWith = (pair: number) => {
    const go = (i: number, sets: number, partials: number) => {
      while (i < 27 && suited[i] === 0) i++;
      if (i >= 27) {
        const allSets = sets + hSets + melds;
        const parts = Math.min(partials + hPairs - (pair === 2 ? 1 : 0), 4 - allSets);
        const sh = 8 - 2 * allSets - Math.max(0, parts) - (pair ? 1 : 0);
        if (sh < best) best = sh;
        return;
      }
      const r = i % 9;
      if (suited[i]! >= 3) {
        suited[i]! -= 3;
        go(i, sets + 1, partials);
        suited[i]! += 3;
      }
      if (r <= 6 && suited[i + 1]! > 0 && suited[i + 2]! > 0) {
        suited[i]!--;
        suited[i + 1]!--;
        suited[i + 2]!--;
        go(i, sets + 1, partials);
        suited[i]!++;
        suited[i + 1]!++;
        suited[i + 2]!++;
      }
      if (suited[i]! >= 2) {
        suited[i]! -= 2;
        go(i, sets, partials + 1);
        suited[i]! += 2;
      }
      if (r <= 7 && suited[i + 1]! > 0) {
        suited[i]!--;
        suited[i + 1]!--;
        go(i, sets, partials + 1);
        suited[i]!++;
        suited[i + 1]!++;
      }
      if (r <= 6 && suited[i + 2]! > 0) {
        suited[i]!--;
        suited[i + 2]!--;
        go(i, sets, partials + 1);
        suited[i]!++;
        suited[i + 2]!++;
      }
      suited[i]!--;
      go(i + 1, sets, partials);
      suited[i]!++;
    };
    go(0, 0, 0);
  };
  // No pair yet; a suited pair as the pair; an honor pair as the pair.
  tryWith(0);
  for (let i = 0; i < 27; i++) {
    if (suited[i]! >= 2) {
      suited[i]! -= 2;
      tryWith(1);
      suited[i]! += 2;
    }
  }
  if (hPairs > 0) tryWith(2);
  return best;
}

/** How many of each tile the seat hasn't seen: four, less its hand and every tile on the table. */
function unseen(s: State, seat: number): number[] {
  const left = new Array<number>(KINDS).fill(4);
  const see = (t: number) => {
    if (t >= 0 && t < KINDS) left[t] = Math.max(0, left[t]! - 1);
  };
  s.players[seat]!.hand.forEach(see);
  s.players.forEach((p, i) => {
    p.discards.forEach((d) => see(d.t));
    p.melds.forEach((m) => (m.concealed && i !== seat ? [m.tiles[0]!, m.tiles[0]!] : m.tiles).forEach(see));
  });
  return left;
}

/** Tiles near the hand's, the only draws that can bring it closer. */
function nearby(hand: number[]): number[] {
  const out = new Set<number>();
  for (const t of hand) {
    if (t >= KINDS) continue;
    out.add(t);
    if (t < 27) for (const d of [-2, -1, 1, 2]) if (suitOf(t + d) === suitOf(t) && t + d >= 0) out.add(t + d);
  }
  return [...out];
}

function acceptance(hand: number[], meldCount: number, base: number, left: number[]): number {
  let n = 0;
  for (const t of nearby(hand)) if (left[t]! > 0 && shanten([...hand, t], meldCount) < base) n += left[t]!;
  return n;
}

/** Points a computer player sees in keeping a tile: honors that could score, its main suit. */
function keepValue(s: State, seat: number, hand: number[], t: number): number {
  if (t >= RED) return counts(hand)[t]! >= 2 ? 3 : 0.5;
  if (t === EAST + seatWind(s, seat) || t === EAST + s.prevailing) return counts(hand)[t]! >= 2 ? 2 : 0.3;
  if (t >= EAST) return 0;
  const bySuit = [0, 0, 0];
  for (const x of hand) if (x < 27) bySuit[suitOf(x)]!++;
  const main = bySuit.indexOf(Math.max(...bySuit));
  return bySuit[main]! >= 8 && suitOf(t) === main ? 1 : 0;
}

/** Tiles that are safe to throw against the most dangerous player: ones they threw themselves. */
function danger(s: State, seat: number, t: number): number {
  let worst = 0;
  s.players.forEach((p, i) => {
    if (i === seat) return;
    const threat = p.melds.length >= 3 ? 3 : p.melds.length === 2 ? 1 : 0;
    if (!threat) return;
    if (p.discards.some((d) => d.t === t)) return;
    worst = Math.max(worst, threat * (isHonor(t) ? 0.6 : isTerminal(t) ? 0.8 : 1.2));
  });
  return worst;
}

export function chooseDiscard(s: State, seat: number, level: BotLevel, rand: () => number): number {
  const p = s.players[seat]!;
  const kinds = [...new Set(p.hand)];
  if (level === 'easy' && rand() < 0.35) {
    // Easy throws away whatever looks lonely.
    const c = counts(p.hand);
    const lonely = kinds.filter((t) => t < KINDS && c[t] === 1 && !p.hand.some((x) => x !== t && suitOf(x) === suitOf(t) && suitOf(t) >= 0 && Math.abs(x - t) <= 2));
    if (lonely.length) return lonely[Math.floor(rand() * lonely.length)]!;
  }
  const left = unseen(s, seat);
  const shs = new Map(kinds.map((t) => [t, shanten(without(p.hand, t), p.melds.length)]));
  const fewest = Math.min(...shs.values());
  let best = kinds[0]!;
  let bestScore = -Infinity;
  for (const t of kinds) {
    const sh = shs.get(t)!;
    // Only throws that keep the hand as close as it can be are worth a closer look.
    if (sh > fewest && !(level === 'hard' && sh === fewest + 1 && danger(s, seat, t) === 0)) continue;
    const rest = without(p.hand, t);
    let score = -sh * 100;
    if (level !== 'easy') score += acceptance(rest, p.melds.length, sh, left);
    else score += rand() * 5;
    if (level === 'hard') {
      score -= keepValue(s, seat, p.hand, t) * 4;
      if (sh >= 1) score -= danger(s, seat, t) * 6;
    } else score -= keepValue(s, seat, p.hand, t);
    if (isOrphan(t)) score += 0.5;
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

/** The hand still scores a faan however it wins: a scoring pung, a flower of its own, or none at all. */
function hasSureFaan(s: State, seat: number, extra: number[] = []): boolean {
  const p = s.players[seat]!;
  if (s.opts.minFaan === 0) return true;
  const pungs = [...p.melds.filter((m) => m.kind !== 'chow').map((m) => m.tiles[0]!), ...extra];
  if (pungs.some((k) => k >= RED || k === EAST + seatWind(s, seat) || k === EAST + s.prevailing)) return s.opts.minFaan <= 1 || pungs.length >= 3;
  if (s.opts.flowers && s.opts.minFaan <= 1 && (p.flowers.length === 0 || p.flowers.some((f) => (f - KINDS) % 4 === seatWind(s, seat)))) return true;
  return false;
}

export function botMove(s: State, seat: number, level: BotLevel, rand: () => number): Move {
  if (s.phase === 'scored') return { t: 'next' };
  if (s.phase === 'claim' || s.phase === 'rob') {
    const o = s.asks.find((a) => a.seat === seat)?.options;
    if (!o) return { t: 'pass' };
    if (o.win) return { t: 'win' };
    const tile = s.offer!.tile;
    const p = s.players[seat]!;
    const now = shanten(p.hand, p.melds.length);
    const valuable = tile >= RED || tile === EAST + seatWind(s, seat) || tile === EAST + s.prevailing;
    // A pung or chow is worth it when it brings the hand closer and it can still score.
    const better = (used: number[]) => {
      let hand = p.hand;
      for (const u of used) hand = without(hand, u);
      // After claiming you throw one: the best that leaves.
      let bestSh = 9;
      for (const t of new Set(hand)) bestSh = Math.min(bestSh, shanten(without(hand, t), p.melds.length + 1));
      return bestSh < now;
    };
    if (o.kong && (level !== 'easy' || rand() < 0.5) && (valuable || hasSureFaan(s, seat, [tile]))) return { t: 'kong' };
    if (o.pung && better([tile, tile])) {
      if (level === 'easy' ? rand() < 0.6 : valuable || hasSureFaan(s, seat, [tile])) return { t: 'pung' };
    }
    if (o.chows.length && level !== 'easy' && hasSureFaan(s, seat)) {
      for (const low of o.chows) {
        const used = [low, low + 1, low + 2].filter((x) => x !== tile);
        if (better(used) && (level === 'medium' || now <= 2)) return { t: 'chow', low };
      }
    }
    return { t: 'pass' };
  }
  // Its turn.
  if (selfWin(s, seat)) return { t: 'win' };
  const kongs = kongsFor(s, seat);
  if (kongs.length && level !== 'easy') {
    const p = s.players[seat]!;
    const k = kongs[0]!;
    const four = counts(p.hand)[k] === 4;
    // A kong is a free tile, unless the four were better spent on runs.
    const before = shanten(without(p.hand, k), p.melds.length);
    const after4 = shanten(without(p.hand, k, four ? 4 : 1), p.melds.length + (four ? 1 : 0));
    if (after4 <= before) return { t: 'kong', tile: k };
  }
  return { t: 'discard', tile: chooseDiscard(s, seat, level, rand) };
}

// ---------------------------------------------------------------------------------------
// The table's rules.

export function parseMove(raw: unknown): Move | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  const tile = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < KINDS + BONUS;
  switch (m.t) {
    case 'discard':
      return tile(m.tile) ? { t: 'discard', tile: m.tile as number } : null;
    case 'win':
    case 'pung':
    case 'pass':
    case 'next':
      return { t: m.t };
    case 'kong':
      if (m.tile === undefined) return { t: 'kong' };
      return tile(m.tile) ? { t: 'kong', tile: m.tile as number } : null;
    case 'chow':
      return tile(m.low) ? { t: 'chow', low: m.low as number } : null;
    default:
      return null;
  }
}

export const mahjong: TableRules<State, Move, View, Options> = {
  id: 'mahjong',
  minSeats: SEATS,
  maxSeats: SEATS,
  fill: 'medium',
  defaultOptions: DEFAULTS,
  parseOptions,
  parseMove,
  start,
  move,
  view: (s, seat) => view(s, seat),
  toAct,
  result: (s) => (s.phase === 'done' ? s.final : null),
  deadline,
  timeout,
  bot: botMove,
  // Seats get asked about claims, and to start the next hand, many times a hand: only
  // your own turn to draw and throw is worth a notification.
  notifyTurn: (s) => s.phase === 'turn',
};
