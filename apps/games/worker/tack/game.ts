/**
 * One online Tack game: its rules for joining, moving, resigning, rematches and
 * cancelling, as plain functions on its saved data. The Durable Object
 * (worker/tack/object.ts) keeps the data and the WebSockets; host.ts does the
 * rest, so tests can drive it without Cloudflare.
 *
 * Players are kept in seats: seat 0 is whoever started the game, seat 1 whoever joined.
 * `xSeat` says which seat plays X this round; it swaps on each rematch, so the players
 * take turns going first.
 */
import type { Emote } from '../../shared/emotes';
import { replay, type Mark, type Variant } from '../../shared/tack/rules';
import type { Ending, GameView, Status } from '../../shared/tack/online';

export interface Seat {
  /** The person's account id. Never sent to pages. */
  id: string;
  /** First name only. */
  name: string;
  picture: string | null;
}

export interface GameData {
  id: string;
  variant: Variant;
  status: Status;
  seats: [Seat] | [Seat, Seat];
  xSeat: 0 | 1;
  round: number;
  moves: number[];
  ending: Ending | null;
  /** Seats that asked for a rematch since the round ended. */
  rematch: (0 | 1)[];
  /** Each seat's last emote since the round ended. Absent in games from before emotes. */
  emotes?: [Emote | null, Emote | null];
  /** Rounds won by seat 0 and seat 1, and draws. */
  tally: [number, number, number];
  /** Counts every change, so the lobby's copy is never overwritten by an older one. */
  version: number;
  createdAt: string;
  updatedAt: string;
  /** Finished rounds whose records haven't reached the database yet. */
  unreported: RecordRow[];
}

/** A row for tack_records: one person's result in one finished round. */
export interface RecordRow {
  game: string;
  userId: string;
  variant: Variant;
  opponentId: string;
  outcome: 'win' | 'loss' | 'draw';
  mark: Mark;
  moves: number;
  finishedAt: string;
}

/** A change, or why it isn't allowed. */
export type Change = { data: GameData } | { error: string };

/** A new game, waiting for someone to join. `xSeat` 0 means the host plays X first. */
/**
 * A new game. With a `guest` (invited: worker/invite.ts) it starts at once, the guest
 * playing X so they move first; otherwise it waits for someone to open its link.
 */
export function createGame(input: { id: string; variant: Variant; host: Seat; hostPlaysX: boolean; now: Date; guest?: Seat }): GameData {
  const stamp = input.now.toISOString();
  return {
    id: input.id,
    variant: input.variant,
    status: input.guest ? 'active' : 'waiting',
    seats: input.guest ? [input.host, input.guest] : [input.host],
    xSeat: input.guest ? 1 : input.hostPlaysX ? 0 : 1,
    round: 1,
    moves: [],
    ending: null,
    rematch: [],
    tally: [0, 0, 0],
    version: 1,
    createdAt: stamp,
    updatedAt: stamp,
    unreported: [],
  };
}

const seatOf = (d: GameData, userId: string | undefined): 0 | 1 | null =>
  !userId ? null : d.seats[0].id === userId ? 0 : d.seats[1]?.id === userId ? 1 : null;
const markOf = (d: GameData, seat: 0 | 1): Mark => (seat === d.xSeat ? 'X' : 'O');
const seatPlaying = (d: GameData, mark: Mark): 0 | 1 => (mark === 'X' ? d.xSeat : ((1 - d.xSeat) as 0 | 1));

function changed(d: GameData, now: Date, patch: Partial<GameData>): Change {
  return { data: { ...d, ...patch, version: d.version + 1, updatedAt: now.toISOString() } };
}

/** The round is over: count it, and queue both players' records. */
function finish(d: GameData, ending: Ending, moves: number[], now: Date): Change {
  const tally: [number, number, number] = [...d.tally];
  const winnerSeat = ending.winner === 'draw' ? null : seatPlaying(d, ending.winner);
  if (winnerSeat === null) tally[2]++;
  else tally[winnerSeat]++;
  const stamp = now.toISOString();
  const records: RecordRow[] = ([0, 1] as const).map((seat) => ({
    game: `online:${d.id}:${d.round}`,
    userId: d.seats[seat]!.id,
    variant: d.variant,
    opponentId: d.seats[1 - seat]!.id,
    outcome: winnerSeat === null ? 'draw' : winnerSeat === seat ? 'win' : 'loss',
    mark: markOf(d, seat),
    moves: moves.length,
    finishedAt: stamp,
  }));
  return changed(d, now, { status: 'finished', moves, ending, tally, rematch: [], unreported: [...d.unreported, ...records] });
}

/** Someone opened the game: their seat takes their own name and picture, in place of what an invite said. Null when nothing changed. */
export function refreshSeat(d: GameData, who: Seat): GameData | null {
  const i = d.seats.findIndex((s) => s.id === who.id);
  const seat = d.seats[i];
  if (!seat || (seat.name === who.name && seat.picture === who.picture)) return null;
  return { ...d, seats: d.seats.map((s, j) => (j === i ? who : s)) as GameData['seats'] };
}

export function join(d: GameData, who: Seat | null, now: Date): Change {
  if (!who) return { error: 'Sign in to play.' };
  if (d.status !== 'waiting') return { error: seatOf(d, who.id) !== null ? 'You’re already in this game.' : 'Someone else already joined, or the game ended.' };
  if (d.seats[0].id === who.id) return { error: 'You started this game. Wait for someone else to join.' };
  return changed(d, now, { status: 'active', seats: [d.seats[0], who] });
}

export function move(d: GameData, who: Seat | null, cell: number, ply: number, now: Date): Change {
  const seat = seatOf(d, who?.id);
  if (seat === null) return { error: 'You’re not playing in this game.' };
  if (d.status !== 'active') return { error: 'This game isn’t being played.' };
  if (ply !== d.moves.length) return { error: 'The board changed. Here’s the latest.' };
  const game = replay(d.variant, d.moves)!;
  if (game.turn !== markOf(d, seat)) return { error: 'It’s not your turn.' };
  const after = replay(d.variant, [...d.moves, cell]);
  if (!after) return { error: 'That move isn’t allowed.' };
  if (after.result) {
    const ending: Ending = after.result.winner === 'draw' ? { winner: 'draw', reason: 'full' } : { winner: after.result.winner, reason: 'line' };
    return finish(d, ending, after.moves, now);
  }
  return changed(d, now, { moves: after.moves });
}

export function resign(d: GameData, who: Seat | null, now: Date): Change {
  const seat = seatOf(d, who?.id);
  if (seat === null) return { error: 'You’re not playing in this game.' };
  if (d.status !== 'active') return { error: 'This game isn’t being played.' };
  const loser = markOf(d, seat);
  return finish(d, { winner: loser === 'X' ? 'O' : 'X', reason: 'resigned' }, d.moves, now);
}

/** Asks for another round; once both players have, it starts, with the marks swapped. */
export function rematch(d: GameData, who: Seat | null, now: Date): Change {
  const seat = seatOf(d, who?.id);
  if (seat === null) return { error: 'You’re not playing in this game.' };
  if (d.status !== 'finished') return { error: 'The round isn’t over yet.' };
  if (d.rematch.includes(seat)) return { data: d };
  const asked = [...d.rematch, seat];
  if (asked.length < 2) return changed(d, now, { rematch: asked });
  return changed(d, now, { status: 'active', round: d.round + 1, xSeat: (1 - d.xSeat) as 0 | 1, moves: [], ending: null, rematch: [], emotes: [null, null] });
}

/** A player's reaction to the round that just ended: the mark it's from, and the game keeping it as their last. Null when it isn't theirs to send now. */
export function react(d: GameData, who: Seat | null, emote: Emote): { from: Mark; data: GameData } | null {
  const seat = seatOf(d, who?.id);
  if (seat === null || d.status !== 'finished') return null;
  const [a, b] = d.emotes ?? [null, null];
  // Not a new version: the database doesn't hold emotes.
  return { from: markOf(d, seat), data: (seat === 0 ? a : b) === emote ? d : { ...d, emotes: seat === 0 ? [emote, b] : [a, emote] } };
}

export function cancel(d: GameData, who: Seat | null, now: Date): Change {
  if (!who || d.seats[0].id !== who.id) return { error: 'Only the person who started a game can cancel it.' };
  if (d.status !== 'waiting') return { error: 'Someone already joined, so it can’t be cancelled. You can resign instead.' };
  return changed(d, now, { status: 'cancelled' });
}

/** The game as `userId` sees it (null for someone not signed in). */
export function view(d: GameData, userId: string | null, watching: number): GameView {
  const show = (seat: 0 | 1) => {
    const s = d.seats[seat];
    return s ? { name: s.name, picture: s.picture } : null;
  };
  const seat = seatOf(d, userId ?? undefined);
  // Before anyone joins, the host's seat already has its mark.
  const xs = d.xSeat;
  const os = (1 - d.xSeat) as 0 | 1;
  return {
    id: d.id,
    variant: d.variant,
    status: d.status,
    players: { X: show(xs), O: show(os) },
    you: seat === null || (seat === 1 && !d.seats[1]) ? null : markOf(d, seat),
    host: seat === 0,
    moves: d.moves,
    ending: d.ending,
    round: d.round,
    series: { X: d.tally[xs], O: d.tally[os], draws: d.tally[2] },
    rematch: d.rematch.map((s) => markOf(d, s)),
    emotes: d.status === 'finished' ? { X: d.emotes?.[xs] ?? null, O: d.emotes?.[os] ?? null } : { X: null, O: null },
    watching,
    updatedAt: d.updatedAt,
  };
}

/** Whose turn it is, while the game is on. */
export function turnOf(d: GameData): Mark | null {
  if (d.status !== 'active') return null;
  return d.moves.length % 2 === 0 ? 'X' : 'O';
}
