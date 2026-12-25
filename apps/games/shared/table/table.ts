/**
 * One table: the seats, the lobby, the game in play, rematches and records, for any table
 * game (shared/table/games.ts). No React. The same code runs in the table's Durable Object
 * (worker/table/) and in the page for games against the computer or on one phone, so
 * every rule here holds both ways.
 *
 * Everything is a pure function of the table's data and returns new data:
 *
 * - `createTable`: a new table in its lobby, with its host in the first seat.
 * - `applyMessage`: someone (signed in, or null) sent a message. The answer is the new
 *   data, or an error to show them.
 * - `timeout`: the game's clock ran out.
 * - `view`: the table as one person may see it.
 *
 * Seats hold people (an account id, first name and picture) or computer players. Nobody's
 * account id ever leaves this file in a view: the page knows seats by number.
 */
import type { Emote } from '../emotes';
import { BOT_LEVELS, type BotLevel, type Ctx } from './rules';
import { rulesFor, type TableGameId } from './games';
import type { ClientMessage, SeatView, TableView } from './online';

import type { Person } from '../venue';

export type { Person };

export type Seat = { kind: 'person'; person: Person } | { kind: 'bot'; name: string; level: BotLevel };

export type Phase = 'lobby' | 'playing' | 'over' | 'cancelled';

/** One person's result in one finished game, waiting to be written to the database. */
export interface RecordRow {
  /** '<code>:<created at>:<round>': written twice, recorded once. */
  key: string;
  game: TableGameId;
  userId: string;
  place: number;
  seats: number;
  /** How many of the other seats were computer players. */
  bots: number;
  finishedAt: string;
}

export interface TableData {
  code: string;
  game: TableGameId;
  host: Person;
  seats: Seat[];
  options: unknown;
  phase: Phase;
  /** The game's own state while it's played and after it ends; null in the lobby. */
  state: unknown;
  /** Games played at this table, counting this one. */
  round: number;
  /** The people who asked for another game after this one. */
  again: string[];
  /** Each person's last emote since the game ended, by account id. Absent in tables from before emotes. */
  emotes?: Record<string, Emote>;
  /** Seats given up this game, and who sat there: they finish last. */
  resigned: { seat: number; userId: string | null }[];
  /** Each seat's place once the game is over (1 the best), else null. */
  places: number[] | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  /** When to try the database again after a failed write, or null. */
  retryAt: number | null;
  unreported: RecordRow[];
}

export type Change = { data: TableData } | { error: string };

/** Names for computer players, so a table of bots reads like a table of characters. */
export const BOT_NAMES: Record<BotLevel, string[]> = {
  easy: ['Pip', 'Moss', 'Tinker', 'Bramble'],
  medium: ['Sage', 'Wren', 'Cobble', 'Fennel'],
  hard: ['Vex', 'Onyx', 'Raven', 'Ember'],
};

export function botName(seats: Seat[], level: BotLevel): string {
  const used = new Set(seats.map((s) => (s.kind === 'bot' ? s.name : '')));
  return BOT_NAMES[level].find((n) => !used.has(n)) ?? `${BOT_NAMES[level][0]} ${seats.length + 1}`;
}

/**
 * A new table. With `invite`, the people invited sit first and the host after them, and the
 * game starts at once, the first person invited to move (worker/invite.ts).
 */
export function createTable(input: { code: string; game: TableGameId; host: Person; ctx: Ctx; options?: unknown; invite?: Person[] }): TableData {
  const rules = rulesFor(input.game);
  const at = new Date(input.ctx.now).toISOString();
  const invite = input.invite ?? [];
  const options = input.options ?? rules.defaultOptions;
  const d: TableData = {
    code: input.code,
    game: input.game,
    host: input.host,
    seats: [...invite, input.host].map((person): Seat => ({ kind: 'person', person })),
    options: invite.length && rules.inviteFirst ? rules.inviteFirst(options) : options,
    phase: 'lobby',
    state: null,
    round: 0,
    again: [],
    resigned: [],
    places: null,
    version: 1,
    createdAt: at,
    updatedAt: at,
    retryAt: null,
    unreported: [],
  };
  if (!invite.length) return d;
  if (d.seats.length > rules.maxSeats || (d.seats.length < rules.minSeats && !rules.fill)) throw new Error(`Table ${input.game}: ${d.seats.length} seats can't start`);
  return settle(begin(fill(d), input.ctx), input.ctx);
}

/**
 * A person opened the table: their seat takes their own first name and picture, in place of
 * what an invite said (worker/invite.ts). Null when nothing changed. Not a new version: seats
 * in the database hold ids, not names.
 */
export function refreshSeat(d: TableData, person: Person): TableData | null {
  const i = d.seats.findIndex((s) => s.kind === 'person' && s.person.id === person.id);
  const seat = d.seats[i];
  if (!seat || seat.kind !== 'person' || (seat.person.name === person.name && seat.person.picture === person.picture)) return null;
  return { ...d, seats: d.seats.map((s, j) => (j === i ? { kind: 'person', person } : s)) };
}

export function seatOf(d: TableData, userId: string | null | undefined): number | null {
  if (!userId) return null;
  const i = d.seats.findIndex((s) => s.kind === 'person' && s.person.id === userId);
  return i < 0 ? null : i;
}

function touch(d: TableData, ctx: Ctx): TableData {
  return { ...d, version: d.version + 1, updatedAt: new Date(ctx.now).toISOString() };
}

const no = (error: string): Change => ({ error });

/** Everyone who can still move for themselves: people, and seats nobody has given up. */
function humans(d: TableData): number {
  return d.seats.filter((s) => s.kind === 'person').length;
}

export function applyMessage(d: TableData, user: Person | null, msg: ClientMessage, ctx: Ctx): Change {
  const rules = rulesFor(d.game);
  const seat = seatOf(d, user?.id);
  const isHost = !!user && user.id === d.host.id;
  if (d.phase === 'cancelled') return no('This table was closed.');

  switch (msg.t) {
    case 'join': {
      if (!user) return no('Sign in to take a seat.');
      if (seat !== null) return { data: d };
      if (d.phase !== 'lobby') return no('This game has started. You can watch.');
      // A seat held by a computer player gives way to a person.
      const bot = d.seats.findIndex((s) => s.kind === 'bot');
      if (d.seats.length >= rules.maxSeats && bot < 0) return no('The table is full.');
      const seats = [...d.seats];
      if (d.seats.length >= rules.maxSeats) seats[bot] = { kind: 'person', person: user };
      else seats.push({ kind: 'person', person: user });
      return { data: touch({ ...d, seats }, ctx) };
    }
    case 'leave': {
      if (seat === null) return { data: d };
      if (d.phase === 'playing') return no('Give up first, or finish the game.');
      if (isHost) return no('You’re hosting. Close the table instead.');
      return { data: touch({ ...d, seats: d.seats.filter((_, i) => i !== seat), again: d.again.filter((id) => id !== user!.id) }, ctx) };
    }
    case 'bot': {
      if (!isHost) return no('Only the host can add computer players.');
      if (d.phase !== 'lobby') return no('Add players before the game starts.');
      if (d.seats.length >= rules.maxSeats) return no('The table is full.');
      return { data: touch({ ...d, seats: [...d.seats, { kind: 'bot', name: botName(d.seats, msg.level), level: msg.level }] }, ctx) };
    }
    case 'remove': {
      if (!isHost) return no('Only the host can do that.');
      if (d.phase === 'playing') return no('Wait until the game is over.');
      if (msg.seat <= 0 || msg.seat >= d.seats.length) return no('There’s nobody in that seat.');
      const gone = d.seats[msg.seat]!;
      return {
        data: touch(
          { ...d, seats: d.seats.filter((_, i) => i !== msg.seat), again: gone.kind === 'person' ? d.again.filter((id) => id !== gone.person.id) : d.again },
          ctx,
        ),
      };
    }
    case 'options': {
      if (!isHost) return no('Only the host can change the settings.');
      if (d.phase !== 'lobby') return no('The game has started.');
      const options = rules.parseOptions(msg.options);
      if (!options) return no('Those settings aren’t valid.');
      return { data: touch({ ...d, options }, ctx) };
    }
    case 'start': {
      if (!isHost) return no('Only the host can start the game.');
      if (d.phase !== 'lobby') return no('The game has started.');
      if (d.seats.length < rules.minSeats && !rules.fill) return no(`This game needs at least ${rules.minSeats} players. Add a computer player, or wait for someone to join.`);
      return { data: settle(begin(fill(d), ctx), ctx) };
    }
    case 'move': {
      if (d.phase !== 'playing') return no('The game isn’t on.');
      if (seat === null) return no('You’re watching this game.');
      const move = rules.parseMove(msg.move);
      if (move === null) return no('That move didn’t make sense.');
      if (!rules.toAct(d.state).includes(seat)) return no('It’s not your move.');
      const next = rules.move(d.state, seat, move, ctx);
      if (next && typeof next === 'object' && 'error' in next) return no((next as { error: string }).error);
      return { data: settle(touch({ ...d, state: next }, ctx), ctx) };
    }
    case 'resign': {
      if (d.phase !== 'playing') return no('The game isn’t on.');
      if (seat === null) return no('You’re watching this game.');
      return { data: settle(resign(d, seat, ctx), ctx) };
    }
    case 'again': {
      if (d.phase !== 'over') return no('The game isn’t over yet.');
      if (seat === null) return no('Only players can ask for another game.');
      const again = d.again.includes(user!.id) ? d.again : [...d.again, user!.id];
      const next = touch({ ...d, again }, ctx);
      // Everyone at the table wants another: deal it.
      return { data: again.length >= humans(d) ? settle(begin(next, ctx), ctx) : next };
    }
    case 'emote': {
      // Late, or from a watcher: nothing to tell them. It isn't a new version: the database doesn't hold emotes.
      if (d.phase !== 'over' || seat === null || d.emotes?.[user!.id] === msg.emote) return { data: d };
      return { data: { ...d, emotes: { ...d.emotes, [user!.id]: msg.emote } } };
    }
    case 'lobby': {
      if (!isHost) return no('Only the host can do that.');
      if (d.phase !== 'over') return no('Finish this game first.');
      return { data: touch({ ...d, phase: 'lobby', state: null, again: [], emotes: {}, resigned: [], places: null }, ctx) };
    }
    case 'cancel': {
      if (!isHost) return no('Only the host can close the table.');
      if (d.phase === 'playing') return no('Give up first, or finish the game.');
      return { data: touch({ ...d, phase: 'cancelled' }, ctx) };
    }
  }
}

/** A game that fills its empty seats (`fill` in its rules): computer players up to the fewest it takes. */
function fill(d: TableData): TableData {
  const level = rulesFor(d.game).fill;
  if (!level) return d;
  const seats = [...d.seats];
  while (seats.length < rulesFor(d.game).minSeats) seats.push({ kind: 'bot', name: botName(seats, level), level });
  return seats.length === d.seats.length ? d : { ...d, seats };
}

/** Deals a new game for the seats as they are, the seats taking turns at going first. */
function begin(d: TableData, ctx: Ctx): TableData {
  const rules = rulesFor(d.game);
  // After the first game, the seats move round one, so someone else goes first.
  const seats = d.round === 0 ? d.seats : [...d.seats.slice(1), d.seats[0]!];
  return touch({ ...d, seats, phase: 'playing', state: rules.start(seats.length, d.options, ctx), round: d.round + 1, again: [], emotes: {}, resigned: [], places: null }, ctx);
}

function resign(d: TableData, seat: number, ctx: Ctx): TableData {
  const rules = rulesFor(d.game);
  const s = d.seats[seat]!;
  const resigned = [...d.resigned, { seat, userId: s.kind === 'person' ? s.person.id : null }];
  if (rules.resign) return touch({ ...d, resigned, state: rules.resign(d.state, seat, ctx) }, ctx);
  // Two players: the other wins. More: a computer player takes the seat, and the person
  // who left still finishes last.
  if (d.seats.length === 2) return finish(touch({ ...d, resigned }, ctx), d.seats.map((_, i) => (i === seat ? 2 : 1)), ctx);
  const seats = d.seats.map((s, i): Seat => (i === seat ? { kind: 'bot', name: botName(d.seats, 'medium'), level: 'medium' } : s));
  const next = touch({ ...d, seats, resigned }, ctx);
  // Nobody left but computer players: no need to watch them finish it.
  if (!seats.some((x) => x.kind === 'person')) return finish(next, seats.map(() => 1), ctx);
  return next;
}

/**
 * After every change: computer players move while it's their turn, and a finished game is
 * scored. Bots move at once; the page shows their moves as they land.
 */
function settle(d: TableData, ctx: Ctx): TableData {
  const rules = rulesFor(d.game);
  let out = d;
  for (let guard = 0; guard < 400 && out.phase === 'playing'; guard++) {
    const places = rules.result(out.state);
    if (places) return finish(out, places, ctx);
    const bot = rules.toAct(out.state).find((i) => out.seats[i]?.kind === 'bot');
    if (bot === undefined) break;
    const seat = out.seats[bot] as Extract<Seat, { kind: 'bot' }>;
    const move = rules.bot(out.state, bot, seat.level, ctx.rand);
    const next = rules.move(out.state, bot, move, ctx);
    if (next && typeof next === 'object' && 'error' in next) {
      // A computer player that can't find a legal move gives up rather than stall the table.
      console.error(`Table ${d.game}: a computer player's move was refused`, (next as { error: string }).error);
      out = resign(out, bot, ctx);
      continue;
    }
    out = { ...out, state: next };
  }
  return out;
}

/** Ends the game with these places; anyone who gave up drops below everyone who didn't. */
function finish(d: TableData, places: number[], ctx: Ctx): TableData {
  const gaveUp = new Set(d.resigned.map((r) => r.seat));
  const final = places.map((p, i) => (gaveUp.has(i) ? d.seats.length : p));
  const at = new Date(ctx.now).toISOString();
  const key = `${d.code}:${d.createdAt}:${d.round}`;
  // Who each seat belongs to for the record: a person who gave up keeps theirs, though a
  // computer player finished it for them.
  const owner = (i: number): string | null => {
    const r = d.resigned.find((x) => x.seat === i);
    if (r) return r.userId;
    const s = d.seats[i]!;
    return s.kind === 'person' ? s.person.id : null;
  };
  const owners = d.seats.map((_, i) => owner(i));
  const bots = owners.filter((o) => o === null).length;
  const records: RecordRow[] = owners.flatMap((userId, i) =>
    userId ? [{ key, game: d.game, userId, place: final[i]!, seats: d.seats.length, bots, finishedAt: at }] : [],
  );
  return touch({ ...d, phase: 'over', places: final, unreported: [...d.unreported, ...records] }, ctx);
}

/** The game's clock ran out: what happens next, or null if nothing does. */
export function timeout(d: TableData, ctx: Ctx): Change | null {
  const rules = rulesFor(d.game);
  if (d.phase !== 'playing' || !rules.timeout) return null;
  const at = rules.deadline?.(d.state);
  if (at == null || ctx.now < at) return null;
  const next = rules.timeout(d.state, ctx);
  if (!next) return null;
  return { data: settle(touch({ ...d, state: next }, ctx), ctx) };
}

/** When the table next needs its alarm: the game's clock, or a database retry. */
export function nextAlarm(d: TableData): number | null {
  const rules = rulesFor(d.game);
  const times = [d.phase === 'playing' ? (rules.deadline?.(d.state) ?? null) : null, d.retryAt].filter((t): t is number => t !== null);
  return times.length ? Math.min(...times) : null;
}

/** The table as one person sees it. `online`: the account ids with the table open. */
export function view(d: TableData, userId: string | null, online: Set<string>, watching: number, now: number): TableView {
  const rules = rulesFor(d.game);
  const you = seatOf(d, userId);
  const toAct = d.phase === 'playing' ? rules.toAct(d.state) : [];
  const places = d.places;
  const gaveUp = new Set(d.resigned.map((r) => r.seat));
  const seats: SeatView[] = d.seats.map((s, i) => ({
    name: s.kind === 'person' ? s.person.name : s.name,
    picture: s.kind === 'person' ? s.person.picture : null,
    bot: s.kind === 'bot' ? s.level : null,
    online: s.kind === 'bot' || online.has(s.person.id),
    host: s.kind === 'person' && s.person.id === d.host.id,
    toAct: toAct.includes(i),
    again: s.kind === 'person' && d.again.includes(s.person.id),
    place: d.phase === 'over' && places ? (places[i] ?? null) : null,
    resigned: gaveUp.has(i),
    emote: d.phase === 'over' && s.kind === 'person' ? (d.emotes?.[s.person.id] ?? null) : null,
  }));
  return {
    code: d.code,
    game: d.game,
    phase: d.phase,
    round: d.round,
    host: !!userId && userId === d.host.id,
    hostName: d.host.name,
    seats,
    you,
    options: d.options,
    state: d.phase === 'playing' || d.phase === 'over' ? rules.view(d.state, you, now) : null,
    canJoin: d.phase === 'lobby' && you === null && (d.seats.length < rules.maxSeats || d.seats.some((s) => s.kind === 'bot')),
    minSeats: rules.minSeats,
    maxSeats: rules.maxSeats,
    fill: !!rules.fill,
    watching,
  };
}

export { BOT_LEVELS };
