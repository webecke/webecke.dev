/**
 * Undertow as a Webecke Party activity (shared/party/activity.ts): the same rules as a game
 * of its own (game.ts), on the server, with the room doing the joining, the setup, Play
 * again and ending. Players are known by their room seat key, which Undertow uses as both
 * its id and the key pages see. The room's host is the game's host.
 *
 * Undertow's rules change the game in place, and the room needs a new object for each
 * change, so every change is made on a copy:
 * - **Walking** is a stream message (`{ t: 'm', x, y }`, ten a second) that only the rules
 *   hear. A step the rules take is kept quietly, in memory; a refused one moves the
 *   walker back, said to their seat alone (`{ t: 'warp', x, y, warp }`).
 * - **The clock** runs every `TICK_MS` while the game is in the reveal, play or a meeting.
 *   Undertow's `tick` moves the game along (saved), and each seat is sent where the people
 *   its lamp can see are (`{ t: 'pos', p }`), only when that changed (the last sent is
 *   kept per seat in the data, quietly). Watchers get what watchers see. A TV never gets
 *   anyone's position: the room would see the Mimics at work.
 * - A page that has just arrived or reconnected asks (`{ t: 'where' }`) and gets where
 *   everyone it can see is now, since nothing is sent while nobody moves.
 * - **Everything else** (jobs, ambushes, reports, the bell, sabotage, pipes, votes, chat)
 *   goes through `apply` as the room's `act` messages, and is saved.
 *
 * Its result: the winning side's players. Signed-in players get a row in
 * `undertow_records`, keyed `party:<code>:<game>`, so it counts in their Undertow record.
 */
import type { Activity, ActivityCtx, ActivitySeat, Heard, Outgoing } from '../party/activity';
import { DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS, parseClientMessage, parseSettings, type ClientMessage, type Pos, type Settings } from './online';
import { apply, createGame, nextDeadline, positions, tick, tvView, view, type Ctx, type GameData, type Seat } from './game';

/** How often the clock runs: ten times a second, so walking and the reveal's and meetings' clocks feel live. */
export const TICK_MS = 100;

/** The game, plus what each seat was last sent of where people are ('*' for watchers). */
export type PartyUndertow = GameData & { sent: Record<string, string> };

/** What a page sends on the stream. */
export type UndertowStream = { t: 'm'; x: number; y: number } | { t: 'where' };
/** What the rules send a page on the stream. */
export type UndertowStreamOut = { t: 'pos'; p: Pos[] } | { t: 'warp'; x: number; y: number; warp: number };

/**
 * The messages a room passes on as `act`: the dive's own. Joining, the setup, walking and ending are the room's.
 * `leave` is leaving the dive (you count as gone and watch the rest); leaving the room is the room's.
 */
const DIVE_MESSAGES = new Set<ClientMessage['t']>(['kill', 'report', 'bell', 'open', 'done', 'sabotage', 'pipe', 'vote', 'chat', 'leave']);

/** Nobody: the rules' own host checks are for messages the room answers itself. */
const NOBODY: Seat = { id: '', name: '', picture: null };
/** Who watchers are, in `sent`. Seat keys never have a '*'. */
const WATCHERS = '*';

const asSeat = (s: ActivitySeat): Seat => ({ id: s.key, name: s.name, picture: s.picture });
const at = (ctx: ActivityCtx): Ctx => ({ now: ctx.now.getTime(), rand: ctx.rand });
/** On in the reveal, play and meetings: when the clock has work to do. */
const diving = (d: GameData) => d.phase === 'reveal' || d.phase === 'play' || d.phase === 'meeting';

/** The rules' records are the room's to write (`records` below): a copy keeps none. */
const tidy = (d: PartyUndertow): PartyUndertow => (d.unreported.length ? Object.assign(d, { unreported: [] }) : d);

/** A step: checked as Undertow's own page's are, on a copy of just the walker (that's all `move` changes). */
function step(d: PartyUndertow, seat: string, x: number, y: number, ctx: ActivityCtx): Heard<PartyUndertow> | null {
  const i = d.players.findIndex((p) => p.id === seat);
  const me = d.players[i];
  if (!me || me.left || me.pipe || d.phase !== 'play') return null;
  const players = d.players.slice();
  const walker = { ...me };
  players[i] = walker;
  const n: PartyUndertow = { ...d, players };
  const out = apply(n, seat, { t: 'm', x, y }, at(ctx));
  if ('error' in out) return null;
  // Refused: back where the game has them, said to them alone.
  const send: Outgoing[] = out.me ? [{ to: { seat }, m: { t: 'warp', x: walker.x, y: walker.y, warp: walker.warp } satisfies UndertowStreamOut }] : [];
  return { data: n, quiet: true, send };
}

export const undertowActivity: Activity<PartyUndertow, Settings, ClientMessage> = {
  id: 'undertow',
  name: 'Undertow',
  players: { min: MIN_PLAYERS, max: MAX_PLAYERS },
  needsTv: false,
  joinMidway: false,
  runsOn: 'server',
  settings: { initial: DEFAULT_SETTINGS, parse: parseSettings },

  start({ code, players, settings }, ctx) {
    if (players.length < MIN_PLAYERS) return { error: `Undertow needs at least ${MIN_PLAYERS} players.` };
    if (players.length > MAX_PLAYERS) return { error: `Undertow takes at most ${MAX_PLAYERS} players.` };
    const c = at(ctx);
    const first = asSeat(players[0]!);
    const d = createGame({ code, host: first, ctx: c });
    for (const p of players.slice(1)) apply(d, p.key, { t: 'join' }, c, asSeat(p));
    // Pages know players by their seat key.
    for (const p of d.players) p.key = p.id;
    d.settings = settings;
    const out = apply(d, first.id, { t: 'start' }, c);
    if ('error' in out) return out;
    return { data: { ...d, host: NOBODY, sent: {} } };
  },

  parse(raw) {
    const m = parseClientMessage(JSON.stringify(raw ?? null));
    return m && DIVE_MESSAGES.has(m.t) ? m : null;
  },

  apply(d, from, msg, ctx) {
    const n = structuredClone(d);
    const out = apply(n, from.seat, msg, at(ctx));
    if ('error' in out) return out;
    // Even a change nobody hears of yet (a job opened) must be kept.
    if (!out.all && !out.me && JSON.stringify(n) === JSON.stringify(d)) return { data: d };
    return { data: tidy(n) };
  },

  join: () => ({ error: 'This dive has started. Wait for the next one.' }),

  leave(d, seat, ctx) {
    if (!d.players.some((p) => p.id === seat && !p.left)) return { data: d };
    const n = structuredClone(d);
    const out = apply(n, seat, { t: 'leave' }, at(ctx));
    return 'error' in out ? { data: d } : { data: tidy(n) };
  },

  // The clock below moves the game along; nothing else runs out.
  deadline: () => null,
  timeout: () => null,

  view(d, looking) {
    const g = { ...d, host: { id: looking.host.key, name: looking.host.name, picture: null } };
    return looking.tv ? tvView(g, looking.now, looking.online) : view(g, looking.seat, looking.now, looking.online);
  },

  result(d) {
    if (d.phase === 'cancelled') return { winners: [] };
    if (d.phase !== 'over' || !d.winner) return null;
    const side = d.winner.side;
    // Someone who left the dive is still the room's player, but didn't see it through.
    return { winners: d.players.filter((p) => p.role === side && !p.left).map((p) => p.id) };
  },

  stream: {
    player: {
      parse(raw): UndertowStream | null {
        if ((raw as { t?: unknown })?.t === 'where') return { t: 'where' };
        const m = parseClientMessage(JSON.stringify(raw ?? null));
        return m?.t === 'm' ? m : null;
      },
      to: null,
    },
    hear(d, seat, raw, ctx) {
      const m = raw as UndertowStream;
      if (m.t === 'm') return step(d, seat, m.x, m.y, ctx);
      if (d.phase !== 'play' && d.phase !== 'reveal') return null;
      return { send: [{ to: { seat }, m: { t: 'pos', p: positions(d, seat, ctx.now.getTime()) } satisfies UndertowStreamOut }] };
    },
  },

  clock: {
    ms: TICK_MS,
    running: diving,
    tick(d, ctx) {
      const now = ctx.now.getTime();
      let n = d;
      let saved = false;
      const due = nextDeadline(d);
      if (due !== null && now >= due) {
        const c = structuredClone(d);
        const out = tick(c, at(ctx));
        if (!('error' in out) && out.all) {
          n = tidy(c);
          saved = true;
        }
      }
      const send: Outgoing[] = [];
      if (n.phase === 'play' || n.phase === 'reveal') {
        let sent = n.sent;
        const tell = (key: string, viewer: string | null) => {
          const p = positions(n, viewer, now);
          const text = JSON.stringify(p);
          if (sent[key] === text) return;
          sent = { ...sent, [key]: text };
          send.push({ to: viewer === null ? 'watchers' : { seat: viewer }, m: { t: 'pos', p } satisfies UndertowStreamOut });
        };
        for (const p of n.players) if (!p.left) tell(p.id, p.id);
        tell(WATCHERS, null);
        if (sent !== n.sent) n = { ...n, sent };
      }
      if (n === d) return send.length ? { send } : null;
      return { data: n, quiet: !saved, send };
    },
  },

  records(d, game) {
    if (d.phase !== 'over' || !d.winner) return [];
    const side = d.winner.side;
    return d.players.flatMap((p) =>
      p.role
        ? [
            {
              seat: p.id,
              sql: 'insert or ignore into undertow_records (user_id, game, role, won, survived, finished_at) values (?, ?, ?, ?, ?, ?)',
              values: [`party:${game.code}:${game.game}`, p.role, p.role === side ? 1 : 0, p.alive ? 1 : 0, game.at],
            },
          ]
        : [],
    );
  },
};
