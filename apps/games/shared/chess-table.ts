/**
 * Chess as a table game (shared/table/): two seats, one plays white. chess.js checks every
 * move and spots the game's end (mate, stalemate, three times the same position, not
 * enough pieces to mate, fifty moves without a capture or pawn move). No React.
 *
 * The host's setting says which side they play in the first game (White, Black or
 * Random); after that the table moves the seats round, so the sides swap each game.
 *
 * The clock (optional): each side has minutes for the whole game, plus seconds added after
 * each of their moves. No clock runs before white's first move; after that, a move stops
 * the mover's clock and starts the other's. A side whose time runs out loses, unless the
 * other side has too little left to mate (just a king, or a king and one bishop or
 * knight), which is a draw.
 *
 * The computer players look one move ahead (easy, and it slips), two (medium), or two
 * and then at what's left hanging (hard): quick enough to run on a phone.
 */
import { Chess, type Move as ChessMove, type PieceSymbol } from 'chess.js';
import { START_FEN, TIME_CONTROLS, type Color, type TimeControl } from './chess';
import type { BotLevel, Ctx, TableRules } from './table/rules';

export { START_FEN, TIME_CONTROLS };
export type { Color, TimeControl };

/** Longest game, in moves by either side; past this it's a draw. */
export const MAX_PLY = 600;

export type Side = 'white' | 'black' | 'random';
export const SIDES: Side[] = ['white', 'random', 'black'];

export interface Options {
  /** Which side the host (the first seat) plays in the first game. */
  side: Side;
  /** The chess clock, or null for none. One of TIME_CONTROLS. */
  clock: TimeControl | null;
}

export type Reason = 'checkmate' | 'stalemate' | 'repetition' | 'insufficient' | 'fifty-moves' | 'time' | 'length';

export interface Clock extends TimeControl {
  /** Milliseconds each side had left when `since` was set. */
  white: number;
  black: number;
  /** When the side to move's clock started, or null before white's first move. */
  since: number | null;
}

export interface State {
  /** Every move so far, in UCI ("e2e4", "e7e8q"). */
  moves: string[];
  fen: string;
  /** The seat playing white (the other plays black). */
  white: 0 | 1;
  clock: Clock | null;
  result: { places: number[]; reason: Reason } | null;
}

/** Nothing is hidden in chess: the view is the state, with the clock as it stands now. */
export interface View {
  moves: string[];
  fen: string;
  white: 0 | 1;
  turn: Color;
  clock: (TimeControl & { white: number; black: number; running: Color | null }) | null;
  result: { places: number[]; reason: Reason } | null;
}

const turnOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'b' : 'w');
export const seatOfColor = (s: Pick<State, 'white'>, c: Color): number => (c === 'w' ? s.white : 1 - s.white);
export const colorOfSeat = (s: Pick<State, 'white'>, seat: number): Color => (seat === s.white ? 'w' : 'b');

/** A game with every move so far played out, so chess.js can spot repeated positions. */
function replay(moves: string[]): Chess {
  const c = new Chess();
  for (const m of moves) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  return c;
}

export function newGame(options: Options, rand: () => number): State {
  const white: 0 | 1 = options.side === 'white' ? 0 : options.side === 'black' ? 1 : rand() < 0.5 ? 0 : 1;
  const ms = options.clock ? options.clock.minutes * 60_000 : 0;
  return {
    moves: [],
    fen: START_FEN,
    white,
    clock: options.clock ? { ...options.clock, white: ms, black: ms, since: null } : null,
    result: null,
  };
}

/** Each side's time left at `now`: the side to move's clock keeps running. */
export function clockAt(s: State, now: number): View['clock'] {
  if (!s.clock) return null;
  const running = !s.result && s.clock.since !== null ? turnOf(s.fen) : null;
  let { white, black } = s.clock;
  if (running) {
    const spent = Math.max(0, now - s.clock.since!);
    if (running === 'w') white -= spent;
    else black -= spent;
  }
  return { minutes: s.clock.minutes, increment: s.clock.increment, white: Math.max(0, white), black: Math.max(0, black), running };
}

/** Only a king, or a king and one bishop or knight: not enough to mate with. */
function cantMate(fen: string, side: Color): boolean {
  const board = fen.split(' ')[0]!;
  const mine = [...board].filter((ch) => /[a-z]/i.test(ch) && (ch === ch.toUpperCase()) === (side === 'w')).map((ch) => ch.toLowerCase());
  const rest = mine.filter((p) => p !== 'k');
  return rest.length === 0 || (rest.length === 1 && (rest[0] === 'b' || rest[0] === 'n'));
}

function places(s: State, winner: Color | null): number[] {
  if (!winner) return [1, 1];
  const w = seatOfColor(s, winner);
  return [0, 1].map((seat) => (seat === w ? 1 : 2));
}

/** The game's end by the rules, if it's over. */
function endOf(c: Chess, s: State, ply: number): State['result'] {
  if (c.isCheckmate()) return { places: places(s, c.turn() === 'w' ? 'b' : 'w'), reason: 'checkmate' };
  if (c.isStalemate()) return { places: places(s, null), reason: 'stalemate' };
  if (c.isThreefoldRepetition()) return { places: places(s, null), reason: 'repetition' };
  if (c.isInsufficientMaterial()) return { places: places(s, null), reason: 'insufficient' };
  if (c.isDrawByFiftyMoves()) return { places: places(s, null), reason: 'fifty-moves' };
  if (ply >= MAX_PLY) return { places: places(s, null), reason: 'length' };
  return null;
}

/** The clock ran out for the side to move. */
function flag(s: State, now: number): State {
  const loser = turnOf(s.fen);
  const winner: Color = loser === 'w' ? 'b' : 'w';
  const left = clockAt(s, now)!;
  const clock: Clock = { ...s.clock!, white: loser === 'w' ? 0 : left.white, black: loser === 'b' ? 0 : left.black, since: null };
  const draw = cantMate(s.fen, winner);
  return { ...s, clock, result: { places: places(s, draw ? null : winner), reason: 'time' } };
}

export function play(s: State, seat: number, uci: string, now: number): State | { error: string } {
  if (s.result) return { error: 'The game is over.' };
  if (colorOfSeat(s, seat) !== turnOf(s.fen)) return { error: 'It’s not your move.' };
  // Out of time before this move arrived: the clock decides it, not the move.
  const before = clockAt(s, now);
  if (before?.running && before[before.running === 'w' ? 'white' : 'black'] <= 0) return flag(s, now);
  const c = replay(s.moves);
  let made: ChessMove;
  try {
    made = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return { error: 'That move isn’t allowed.' };
  }
  const moves = [...s.moves, `${made.from}${made.to}${made.promotion ?? ''}`];
  let clock = s.clock;
  if (clock && before) {
    const mover = made.color === 'w' ? 'white' : 'black';
    // The first move starts the clocks; after that, the mover gets their increment.
    const left = clock.since === null ? clock[mover] : before[mover] + clock.increment * 1000;
    clock = { ...clock, [mover]: left, since: now };
  }
  const next: State = { ...s, moves, fen: c.fen(), clock };
  const result = endOf(c, next, moves.length);
  if (result) return { ...next, clock: clock && { ...clock, since: null }, result };
  return next;
}

export function viewOf(s: State, _seat: number | null, now: number): View {
  return { moves: s.moves, fen: s.fen, white: s.white, turn: turnOf(s.fen), clock: clockAt(s, now), result: s.result };
}

/** When the running clock runs out, or null with no clock running. */
export function deadlineOf(s: State): number | null {
  if (s.result || !s.clock || s.clock.since === null) return null;
  const left = s.clock[turnOf(s.fen) === 'w' ? 'white' : 'black'];
  return s.clock.since + left;
}

// ---------------------------------------------------------------------------------------
// The computer players.

const VALUE: Record<PieceSymbol, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const MATE = 100_000;

/** How good the position is for the side to move: material, and a little for pawns pushed and pieces in the middle. */
function evaluate(c: Chess): number {
  let v = 0;
  const board = c.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r]![f];
      if (!p) continue;
      let x = VALUE[p.type];
      const centre = 3.5 - Math.max(Math.abs(3.5 - r), Math.abs(3.5 - f));
      if (p.type === 'n' || p.type === 'b') x += centre * 8;
      // Pawns: pushing the middle ones is good; the edge ones, much less so.
      if (p.type === 'p') x += (p.color === 'w' ? 6 - r : r - 1) * (f === 3 || f === 4 ? 9 : f === 2 || f === 5 ? 5 : 2);
      if (p.type === 'q') x += centre * 2;
      v += p.color === 'w' ? x : -x;
    }
  }
  return c.turn() === 'w' ? v : -v;
}

/** Captures first, the biggest first, then promotions. */
function ordered(moves: ChessMove[]): ChessMove[] {
  const key = (m: ChessMove) => (m.captured ? 10 * VALUE[m.captured] - VALUE[m.piece] + 10_000 : 0) + (m.promotion ? 5000 : 0);
  return moves.sort((a, b) => key(b) - key(a));
}

/**
 * What the side to move can win at once: the best piece of the other side's it attacks,
 * all of it if nothing guards it, or what it's worth over the cheapest attacker if
 * something does. A rough guess, but cheap, so the hard player doesn't leave pieces hanging.
 */
function threat(c: Chess): number {
  const us = c.turn();
  const them: Color = us === 'w' ? 'b' : 'w';
  let best = 0;
  for (const row of c.board()) {
    for (const p of row) {
      if (!p || p.color !== them || p.type === 'k') continue;
      const attackers = c.attackers(p.square, us);
      if (!attackers.length) continue;
      const cheapest = Math.min(...attackers.map((sq) => VALUE[c.get(sq)!.type] || 2000));
      const gain = c.isAttacked(p.square, them) ? VALUE[p.type] - cheapest : VALUE[p.type];
      if (gain > best) best = gain;
    }
  }
  return best;
}

function search(c: Chess, depth: number, alpha: number, beta: number, ply: number, deep: boolean): number {
  // The leaves are only scored: listing every move there just to spot a mate costs too much.
  if (depth === 0) return evaluate(c) + (deep ? Math.round(threat(c) * 0.8) : 0);
  const moves = c.moves({ verbose: true });
  if (!moves.length) return c.inCheck() ? -MATE + ply : 0;
  let best = -Infinity;
  for (const m of ordered(moves)) {
    c.move(m);
    const v = -search(c, depth - 1, -beta, -alpha, ply + 1, deep);
    c.undo();
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

export function botMove(s: State, _seat: number, level: BotLevel, rand: () => number): string {
  const c = new Chess(s.fen);
  const moves = c.moves({ verbose: true });
  if (!moves.length) return '';
  const uci = (m: ChessMove) => `${m.from}${m.to}${m.promotion ?? ''}`;
  if (level === 'easy' && rand() < 0.3) return uci(moves[Math.floor(rand() * moves.length)]!);
  const depth = level === 'easy' ? 1 : 2;
  const noise = level === 'easy' ? 120 : level === 'medium' ? 20 : 4;
  let best = moves[0]!;
  let bestV = -Infinity;
  for (const m of ordered(moves)) {
    c.move(m);
    const v = -search(c, depth - 1, -Infinity, Infinity, 1, level === 'hard') + rand() * noise;
    c.undo();
    if (v > bestV) {
      bestV = v;
      best = m;
    }
  }
  return uci(best);
}

// ---------------------------------------------------------------------------------------
// As a table game.

export function parseOptions(raw: unknown): Options | null {
  if (!raw || typeof raw !== 'object') return null;
  const { side, clock } = raw as Record<string, unknown>;
  if (!SIDES.includes(side as Side)) return null;
  if (clock === null) return { side: side as Side, clock: null };
  if (!clock || typeof clock !== 'object') return null;
  const { minutes, increment } = clock as Record<string, unknown>;
  const control = TIME_CONTROLS.find((t) => t.minutes === minutes && t.increment === increment);
  return control ? { side: side as Side, clock: { minutes: control.minutes, increment: control.increment } } : null;
}

export function parseMove(raw: unknown): string | null {
  return typeof raw === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(raw) ? raw : null;
}

export const chess: TableRules<State, string, View, Options> = {
  id: 'chess',
  minSeats: 2,
  maxSeats: 2,
  defaultOptions: { side: 'random', clock: null },
  // Started by invite, the first seat is the person invited: they play white.
  inviteFirst: (o) => ({ ...o, side: 'white' }),
  parseOptions,
  parseMove,
  start: (_seats, options, ctx: Ctx) => newGame(options, ctx.rand),
  move: (s, seat, m, ctx) => play(s, seat, m, ctx.now),
  view: viewOf,
  toAct: (s) => (s.result ? [] : [seatOfColor(s, turnOf(s.fen))]),
  result: (s) => s.result?.places ?? null,
  deadline: deadlineOf,
  timeout: (s, ctx) => {
    const at = deadlineOf(s);
    return at === null || ctx.now < at ? null : flag(s, ctx.now);
  },
  bot: botMove,
};
