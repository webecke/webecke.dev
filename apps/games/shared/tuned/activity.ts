/**
 * Tuned In as a Webecke Party activity (shared/party/activity.ts): the same rules as a
 * game of its own (game.ts), with the room doing the joining, the lobby, the setup, Play
 * again and ending. Players are known by their room seat key, which Tuned In uses as both
 * its id and the key pages see.
 *
 * Its result: with three or more, whoever scored most (a tie shares it). Two play
 * together, so both win when they finish "Crystal clear" or better, and neither otherwise.
 */
import type { Activity, ActivityChange, ActivitySeat } from '../party/activity';
import { MAX_PLAYERS, MIN_PLAYERS, TOP_CLUE_POINTS, parseClientMessage, parseSettings, DEFAULT_SETTINGS, type ClientMessage, type Settings } from './online';
import { applyMessage, createGame, join, leave, start, timeout, view, type GameData, type Seat } from './game';

/** The share of the most two could score that wins them both a win: "Crystal clear" (`rating`). */
export const TOGETHER_WINS = 0.6;

/** The messages a room passes on: the round's own. Joining, the setup and ending are the room's. */
const ROUND_MESSAGES = new Set<ClientMessage['t']>(['play', 'clue', 'switch', 'tune', 'unlock', 'reveal', 'pass', 'next']);

/** Nobody: the rules' own host checks are the room's to answer, message by message. */
const NOBODY: Seat = { id: '', name: '', picture: null };

const asSeat = (s: ActivitySeat): Seat => ({ id: s.key, key: s.key, name: s.name, picture: s.picture });

export const tunedActivity: Activity<GameData, Settings, ClientMessage> = {
  id: 'tuned',
  name: 'Tuned In',
  players: { min: MIN_PLAYERS, max: MAX_PLAYERS },
  needsTv: false,
  joinMidway: true,
  runsOn: 'server',
  settings: { initial: DEFAULT_SETTINGS, parse: parseSettings },

  start({ code, players, settings }, ctx) {
    if (players.length < MIN_PLAYERS) return { error: `Tuned In needs at least ${MIN_PLAYERS} players.` };
    if (players.length > MAX_PLAYERS) return { error: `Tuned In takes at most ${MAX_PLAYERS} players.` };
    const first = asSeat(players[0]!);
    let d = createGame({ code, host: first, ctx });
    for (const p of players.slice(1)) {
      const c = join(d, asSeat(p), ctx);
      if ('error' in c) return c;
      d = c.data;
    }
    return start({ ...d, settings }, first, ctx);
  },

  parse(raw) {
    const m = parseClientMessage(JSON.stringify(raw ?? null));
    return m && ROUND_MESSAGES.has(m.t) ? m : null;
  },

  apply(d, from, msg, ctx) {
    const who = d.players.find((p) => p.id === from.seat);
    const sender: Seat = who ? { id: who.id, name: who.name, picture: who.picture } : { id: from.seat, name: '', picture: null };
    // The host, to the rules, is whoever is the room's host when they send.
    return applyMessage({ ...d, host: from.host ? sender : NOBODY }, sender, msg, ctx);
  },

  join: (d, seat, ctx) => join(d, asSeat(seat), ctx),

  leave(d, seat, ctx): ActivityChange<GameData> {
    const c = leave({ ...d, host: NOBODY }, { id: seat, name: '', picture: null }, ctx);
    return 'error' in c ? { data: d } : c;
  },

  deadline: (d) => d.deadline,
  timeout: (d, ctx) => timeout(d, ctx),

  view: (d, looking) => view({ ...d, host: { id: looking.host.key, name: looking.host.name, picture: null } }, looking.seat, looking.online, 0, looking.now),

  result(d) {
    if (d.phase === 'cancelled') return { winners: [] };
    if (d.phase !== 'over') return null;
    if (d.players.length === 2) {
      const together = d.history.reduce((n, r) => n + r.giverPoints, 0);
      const best = d.history.length * TOP_CLUE_POINTS;
      return { winners: best > 0 && together / best >= TOGETHER_WINS ? d.players.map((p) => p.key) : [] };
    }
    const top = Math.max(0, ...d.players.map((p) => p.score));
    return { winners: top > 0 ? d.players.filter((p) => p.score === top).map((p) => p.key) : [] };
  },
};
