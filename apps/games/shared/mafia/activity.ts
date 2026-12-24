/**
 * Mafia as a Webecke Party activity (shared/party/activity.ts): the same rules as a game of
 * its own (game.ts), with the room doing the joining, the lobby, Play again and ending.
 * Players are known by their room seat key, which Mafia uses as both its id and the key
 * pages see. The room's host is the game's host: they hurry the game on and remove
 * someone who had to go.
 *
 * The setup is the one Mafia's lobby has, with one more choice: the suggested roles for
 * however many play (`suggested`), since who plays is only known when the game starts.
 * A fixed setup that doesn't fit them falls back to the suggested one, and every page is
 * told so (`fellBack` in the view).
 *
 * With `hostPlays` off, the room's host when the game starts narrates, if they're in it:
 * no role, and they see everything. They stay the narrator for the whole game, even if
 * host moves on.
 *
 * Its result: everyone on the winning side (the town, or the Mafia), or the Jester alone,
 * or the Serial Killer alone. Each signed-in player gets a row in mafia_records, keyed
 * `party:<code>:<game>`, so Mafia's record page counts party games too.
 */
import type { Activity, ActivityChange, ActivitySeat } from '../party/activity';
import { parseClientMessage, type ClientMessage, type GameView } from './online';
import { applyMessage, createGame, leave, start, timeout, view, type Ctx, type GameData, type Player, type Seat } from './game';
import { DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS, ROLES, parseSettings, setupProblem, suggestRoles, type Settings } from './roles';

/** The host's setup in a room: Mafia's own, and whether to use the suggested roles for however many play. */
export interface PartySettings extends Settings {
  suggested: boolean;
}

export interface MafiaParty {
  game: GameData;
  /** The seat narrating (no role, sees everything), or null when the host plays. */
  narrator: string | null;
  /** The host's own role counts didn't fit who played, so the suggested ones are in use. */
  fellBack: boolean;
}

/** What a page sees: Mafia's own view of the game, and whether the setup fell back. */
export type PartyMafiaView = GameView & { fellBack: boolean };

export const DEFAULT_PARTY_SETTINGS: PartySettings = { ...DEFAULT_SETTINGS, roles: { ...DEFAULT_SETTINGS.roles }, suggested: true };

export function parsePartySettings(raw: unknown): PartySettings | null {
  const s = parseSettings(raw);
  const suggested = (raw as { suggested?: unknown } | null)?.suggested;
  return s && typeof suggested === 'boolean' ? { ...s, suggested } : null;
}

/** The messages a room passes on: the game's own. Joining, the setup, Play again and ending are the room's. */
const GAME_MESSAGES = new Set<ClientMessage['t']>(['ready', 'act', 'chat', 'vote', 'reveal', 'shoot', 'advance', 'remove', 'leave']);

/** Nobody: the rules' host checks are the room's to answer, message by message. */
const NOBODY: Seat = { id: '', name: '', picture: null };

const asPlayer = (s: ActivitySeat): Player => ({ id: s.key, key: s.key, name: s.name, picture: s.picture, role: null, alive: true, died: null, ready: false });

/** The game's records stay out of the room's data: the room writes its own (`records`). */
const tidy = (g: GameData): GameData => (g.unreported.length || g.retryAt !== null ? { ...g, unreported: [], retryAt: null } : g);

/** The rules' change, as the room's: the same object when nothing changed. */
function wrap(d: MafiaParty, before: GameData, c: { data: GameData } | { error: string }): ActivityChange<MafiaParty> {
  if ('error' in c) return c;
  if (c.data === before) return { data: d };
  return { data: { ...d, game: tidy({ ...c.data, host: d.game.host }) } };
}

export const mafiaActivity: Activity<MafiaParty, PartySettings, ClientMessage> = {
  id: 'mafia',
  name: 'Mafia',
  players: { min: MIN_PLAYERS, max: MAX_PLAYERS },
  needsTv: false,
  joinMidway: false,
  runsOn: 'server',
  settings: { initial: DEFAULT_PARTY_SETTINGS, parse: parsePartySettings },

  start({ code, game, players, host, settings }, ctx) {
    // Only a host who's in the game can narrate it: someone who opted out just watches.
    const hostSeat = !settings.hostPlays ? players.find((p) => p.key === host) : undefined;
    const narrator = hostSeat?.key ?? null;
    const playing = players.filter((p) => p.key !== narrator);
    const counted = narrator ? ', not counting the narrator' : '';
    if (playing.length < MIN_PLAYERS) return { error: `Mafia needs at least ${MIN_PLAYERS} players${counted}.` };
    if (playing.length > MAX_PLAYERS) return { error: `Mafia takes at most ${MAX_PLAYERS} players${counted}.` };
    const { suggested, ...own } = settings;
    let rules: Settings = { ...own, hostPlays: !narrator, roles: suggested ? suggestRoles(playing.length) : own.roles };
    const fellBack = !suggested && setupProblem(rules, playing.length) !== null;
    if (fellBack) rules = { ...rules, roles: suggestRoles(playing.length) };
    const first = playing[0]!;
    const g0 = createGame({ code, host: { id: first.key, name: first.name, picture: first.picture }, ctx: ctx as Ctx });
    const lobby: GameData = { ...g0, round: game, settings: rules, players: playing.map(asPlayer) };
    const dealt = start(lobby, lobby.host, ctx);
    if ('error' in dealt) return dealt;
    // The rules' host is the narrator, who sees everything, or nobody: the room's host acts as host message by message.
    const rulesHost = hostSeat ? { id: hostSeat.key, name: hostSeat.name, picture: hostSeat.picture } : NOBODY;
    return { data: { game: { ...dealt.data, host: rulesHost }, narrator, fellBack } };
  },

  parse(raw) {
    const m = parseClientMessage(JSON.stringify(raw ?? null));
    return m && GAME_MESSAGES.has(m.t) ? m : null;
  },

  apply(d, from, msg, ctx) {
    const g = d.game;
    const who = g.players.find((p) => p.id === from.seat);
    const sender: Seat = who ? { id: who.id, name: who.name, picture: who.picture } : { id: from.seat, name: '', picture: null };
    // The host, to the rules, is whoever is the room's host when they send.
    const asked = { ...g, host: from.host ? sender : NOBODY };
    return wrap(d, asked, applyMessage(asked, sender, msg, ctx));
  },

  join: () => ({ error: 'This game has started. You can watch.' }),

  leave(d, seat, ctx) {
    // In a game, they die as Mafia's own Leave does. Not in it (a watcher, the narrator) or over: nothing changes.
    const c = leave(d.game, { id: seat, name: '', picture: null }, ctx);
    return 'error' in c ? { data: d } : wrap(d, d.game, c);
  },

  deadline: (d) => d.game.deadline,
  timeout(d, ctx) {
    const c = timeout(d.game, ctx);
    return c ? wrap(d, d.game, c) : null;
  },

  view(d, looking): PartyMafiaView {
    const g = d.game;
    // A TV sees what someone watching does, as Mafia's TV mode does.
    const seat = looking.tv ? null : looking.seat;
    const watching = [...looking.online].filter((k) => k !== d.narrator && !g.players.some((p) => p.key === k)).length;
    // The rules' host is the narrator or nobody, so only the narrator sees everything.
    const v = view(g, seat, looking.online, watching, looking.now);
    const roomHost = looking.host.key;
    return {
      ...v,
      host: seat !== null && seat === roomHost,
      hostName: d.narrator ? g.host.name : looking.host.name,
      players: v.players.map((p) => ({ ...p, host: p.key === roomHost })),
      fellBack: d.fellBack,
    };
  },

  result(d) {
    const g = d.game;
    if (g.phase === 'cancelled') return { winners: [] };
    if (g.phase !== 'over' || !g.winner) return null;
    return { winners: g.winner.keys };
  },

  records(d, { code, game, at }) {
    const g = d.game;
    if (g.phase !== 'over' || !g.winner) return [];
    const won = new Set(g.winner.keys);
    return g.players.flatMap((p) =>
      p.role
        ? [
            {
              seat: p.key,
              sql: `insert or ignore into mafia_records (user_id, game, role, team, won, survived, finished_at) values (?, ?, ?, ?, ?, ?, ?)`,
              values: [`party:${code}:${game}`, p.role, ROLES[p.role].team, won.has(p.key) ? 1 : 0, p.alive ? 1 : 0, at],
            },
          ]
        : [],
    );
  },
};
