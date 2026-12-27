/**
 * The speed duel kit (docs/quest.md, "Minigames"): a turn-based table game with a short
 * clock on every move. Run out and a quick computer move is played for you, so nobody
 * waits on anyone.
 *
 * A game brings its table rules (shared/table/rules.ts, the same ones its own page plays)
 * and the options to play them with; the kit does the rest. As a duel it's one board, the
 * two goats' players. As a round's minigame everyone pairs off at once (a computer takes
 * the odd one out), and the winners share first place, then the draws, then the rest.
 *
 * Half against half (`halves`: the words for it), each board is red against blue (pairs.ts). A
 * computer plays the odd one out's board for the smaller side, and finishes the board of
 * anyone who leaves; red and blue take turns to move first from board to board. Every board
 * plays to its end, even once a side can't be caught.
 *
 * It knows no game. No React.
 */
import type { AnyRules, BotLevel } from '../../table/rules';
import { asHalves, rankBy, sidePlaces, type HalvesWords, type Minigame } from '../minigame';
import { decide, leavePairs, pairOff, pairsView, settleMatch, sideGone, type Pairs, type PairsView, type Side } from './pairs';

/** Before the first move, so everyone sees the board. */
export const DUEL_START_MS = 2_000;
/** How long a computer player in a round takes over its move. */
export const DUEL_BOT_MS = 900;
/** After the last board ends, before the places: the winning line stays up. */
export const DUEL_SHOWN_MS = 3_500;

export interface DuelTable {
  /** Each seat's player, or null for a computer player. */
  seats: (string | null)[];
  state: unknown;
  /** When the move now due is played for whoever's to move. */
  due: number;
  /** Half against half: each seat's side. */
  sides?: [Side, Side];
}

export interface DuelData {
  players: string[];
  tables: DuelTable[];
  phase: 'play' | 'shown' | 'done';
  /** In 'play', when every board stops (unfinished ones count as draws); then when 'shown' ends. */
  until: number;
  /** Half against half: a match for each table, in order. */
  pairs?: Pairs;
}

export interface DuelTableView {
  seats: (string | null)[];
  /** The board as its game shows it, from the seat of the person looking (or nobody's). */
  view: unknown;
  /** Your seat at this board, or null. */
  you: number | null;
  /** Who's to move (seats), empty once it's over. */
  toAct: number[];
  /** ms left for the move due, or null once it's over. */
  moveEndsIn: number | null;
  /** Its places, by seat (0 is first), once it's over. */
  places: number[] | null;
  /** Half against half: each seat's side. */
  sides?: [Side, Side];
}

export interface DuelView {
  phase: DuelData['phase'];
  tables: DuelTableView[];
  /** Which table is yours, or null for someone watching. */
  mine: number | null;
  moveMs: number;
  /** Half against half: the sides, and the matches each has won. */
  pairs?: PairsView;
}

export interface SpeedDuel {
  id: string;
  name: string;
  how: string;
  controls: string;
  tips?: string[];
  rules: AnyRules;
  /** The game's options for Quest: its own clock off (the kit keeps the clock). */
  options: unknown;
  /** The clock on each move (3 seconds, as docs/quest.md says). */
  moveMs?: number;
  /** The longest a board plays before it's called a draw. */
  maxMs: number;
  /** A computer player in a round (the odd one out) plays at this level. */
  bot?: BotLevel;
  /** It can be played half against half too, with these words. */
  halves?: HalvesWords;
}

const tableOf = (d: DuelData, seat: string) => d.tables.findIndex((t) => t.seats.includes(seat));
const live = (rules: AnyRules, t: DuelTable) => rules.result(t.state) === null;

export function speedDuel(game: SpeedDuel): Minigame<DuelData, unknown> {
  const { rules, options } = game;
  const moveMs = game.moveMs ?? 3_000;

  /** When the move now due in this board is played for whoever's to move. */
  function dueFor(t: DuelTable, now: number): number {
    const who = rules.toAct(t.state)[0];
    if (who === undefined) return now;
    return now + (t.seats[who] === null ? DUEL_BOT_MS : moveMs);
  }

  function settle(d: DuelData, now: number, rand: () => number): DuelData {
    if (d.phase !== 'play') return d;
    const gone = !!d.pairs && sideGone(d.pairs);
    if (!gone && now < d.until && d.tables.some((t) => live(rules, t))) return d;
    return { ...d, phase: 'shown', until: now + DUEL_SHOWN_MS, ...(d.pairs && { pairs: decide(d.pairs, rand) }) };
  }

  /** Half against half, a board that's just ended is a match won by one side, or a draw. */
  function matched(pairs: Pairs, t: DuelTable, i: number, now: number): Pairs {
    const places = rules.result(t.state);
    if (!places) return pairs;
    return settleMatch(pairs, i, places[0] === places[1] ? 'draw' : t.sides![places[0]! < places[1]! ? 0 : 1], now);
  }

  function board(seats: (string | null)[], now: number, rand: () => number): DuelTable {
    const t: DuelTable = { seats, state: rules.start(2, options, { now, rand }), due: 0 };
    return { ...t, due: dueFor(t, now + DUEL_START_MS) };
  }

  /** Plays one move at a board, from a seat; the clock starts again for the next. */
  function moveAt(d: DuelData, i: number, seat: number, move: unknown, now: number, rand: () => number): DuelData | { error: string } {
    const t = d.tables[i]!;
    const next = rules.move(t.state, seat, move, { now, rand });
    if ('error' in (next as object)) return next as { error: string };
    const tables = d.tables.map((x, j) => (j === i ? { ...x, state: next } : x));
    tables[i] = { ...tables[i]!, due: dueFor(tables[i]!, now) };
    return settle({ ...d, tables, ...(d.pairs && { pairs: matched(d.pairs, tables[i]!, i, now) }) }, now, rand);
  }

  const kit: Minigame<DuelData, unknown> = {
    id: game.id,
    name: game.name,
    how: game.how,
    controls: game.controls,
    tips: game.tips,
    // One is enough (The Library): a computer plays them, as it does the odd one out.
    players: { min: 1, max: 24 },
    round: true,
    duel: rules.minSeats <= 2 && rules.maxSeats >= 2,
    runsOn: 'server',

    start(players, ctx, teams) {
      const now = ctx.now.getTime();
      const keys = players.map((p) => p.key);
      const until = now + DUEL_START_MS + game.maxMs;
      if (teams) {
        const pairs = pairOff(teams, ctx.rand);
        // Moving first can help, so each side does on every other board.
        const first = ctx.rand() < 0.5 ? 0 : 1;
        const tables = pairs.matches.map((m, i): DuelTable => {
          const sides: [Side, Side] = i % 2 === first ? ['a', 'b'] : ['b', 'a'];
          return { ...board(sides.map((s) => m[s]), now, ctx.rand), sides };
        });
        return { players: keys, tables, phase: 'play', until, pairs };
      }
      // Shuffle, so who meets whom (and who moves first) is down to chance.
      for (let i = keys.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.rand() * (i + 1));
        [keys[i], keys[j]] = [keys[j]!, keys[i]!];
      }
      const tables: DuelTable[] = [];
      for (let i = 0; i < keys.length; i += 2) {
        const pair: (string | null)[] = [keys[i]!, keys[i + 1] ?? null];
        if (pair[1] === null && ctx.rand() < 0.5) pair.reverse();
        tables.push(board(pair, now, ctx.rand));
      }
      return { players: keys, tables, phase: 'play', until };
    },

    parse: (raw) => rules.parseMove(raw),

    apply(d, seat, move, ctx) {
      const now = ctx.now.getTime();
      if (d.phase !== 'play') return { data: d };
      const i = tableOf(d, seat);
      if (i < 0) return { error: 'You’re not in this one.' };
      const t = d.tables[i]!;
      const me = t.seats.indexOf(seat);
      // Not your move: most often a tap that just missed the clock (the move was played for
      // you a moment before it came) or a second tap before the board came back. Normal in a
      // 3-second game, so it's let go quietly rather than shown as an error.
      if (!rules.toAct(t.state).includes(me)) return { data: d };
      const next = moveAt(d, i, me, move, now, ctx.rand);
      return 'error' in next ? next : { data: next };
    },

    leave(d, seat, ctx) {
      // A computer finishes their board, so the other player isn't left with nobody.
      const tables = d.tables.map((t) => (t.seats.includes(seat) ? { ...t, seats: t.seats.map((s) => (s === seat ? null : s)) } : t));
      const pairs = d.pairs && leavePairs(d.pairs, seat);
      return settle({ ...d, players: d.players.filter((k) => k !== seat), tables, ...(pairs && { pairs }) }, ctx.now.getTime(), ctx.rand);
    },

    deadline(d) {
      if (d.phase === 'done') return null;
      if (d.phase === 'shown') return d.until;
      const dues = d.tables.filter((t) => live(rules, t)).map((t) => t.due);
      return Math.min(d.until, ...dues);
    },

    timeout(d, ctx) {
      const now = ctx.now.getTime();
      if (d.phase === 'done') return null;
      if (d.phase === 'shown') return now >= d.until ? { ...d, phase: 'done' } : null;
      if (now >= d.until) return settle(d, now, ctx.rand);
      let next = d;
      for (let i = 0; i < next.tables.length; i++) {
        const t = next.tables[i]!;
        if (!live(rules, t) || now < t.due) continue;
        const seat = rules.toAct(t.state)[0];
        if (seat === undefined) continue;
        // Out of time: a careless move for a person, a proper one for a computer player.
        const level: BotLevel = t.seats[seat] === null ? (game.bot ?? 'medium') : 'easy';
        const moved = moveAt(next, i, seat, rules.bot(t.state, seat, level, ctx.rand), now, ctx.rand);
        if (!('error' in moved)) next = moved;
      }
      return next === d ? null : next;
    },

    view(d, looking): DuelView {
      const now = looking.now;
      const mine = looking.seat === null ? -1 : tableOf(d, looking.seat);
      return {
        phase: d.phase,
        mine: mine >= 0 ? mine : null,
        moveMs,
        ...(d.pairs && { pairs: pairsView(d.pairs) }),
        tables: d.tables.map((t) => {
          const you = looking.seat === null ? -1 : t.seats.indexOf(looking.seat);
          const over = !live(rules, t);
          return {
            seats: t.seats,
            view: rules.view(t.state, you >= 0 ? you : null, now),
            you: you >= 0 ? you : null,
            toAct: over || d.phase !== 'play' ? [] : rules.toAct(t.state),
            moveEndsIn: over || d.phase !== 'play' ? null : Math.max(0, t.due - now),
            places: rules.result(t.state),
            ...(t.sides && { sides: t.sides }),
          };
        }),
      };
    },

    result(d) {
      if (d.phase !== 'done') return null;
      if (d.pairs) return sidePlaces(d.pairs, d.pairs.won!.side);
      // A win is 2, a draw (or a board stopped by the clock) 1, a loss 0.
      const score = (k: string) => {
        const t = d.tables.find((x) => x.seats.includes(k));
        const places = t ? rules.result(t.state) : null;
        if (!t || !places) return 1;
        const me = places[t.seats.indexOf(k)]!;
        const best = Math.min(...places);
        const shared = places.filter((p) => p === best).length > 1;
        return me !== best ? 0 : shared ? 1 : 2;
      };
      const places = rankBy(d.players, (a, b) => score(b) - score(a));
      return { winners: d.players.filter((k) => score(k) === 2), places };
    },
  };
  return game.halves ? { ...kit, halves: asHalves(kit, game.halves) } : kit;
}
