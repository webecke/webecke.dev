/**
 * One Webecke Party room (docs/party.md): its rules as plain functions on its saved data.
 * The venue (worker/party/) keeps the data and the WebSockets and runs these; tests drive
 * whole evenings without Cloudflare.
 *
 * A room has seats (guests with a typed name, or people signed in with their own name and
 * goat), a host, and at most one game at a time: an activity (activity.ts) started from
 * the room's lobby. When a game ends by its own rules, its winners each get a win, and it
 * stays on screen until the host plays it again or goes back to the lobby.
 *
 * Every function takes `ctx` (the time, randomness, who's online and how many TVs are
 * here) and returns the changed room or why not. Nothing here sends.
 */
import type { Person } from '../venue';
import { ACTIVITIES, ACTIVITY_IDS, type ActivityId } from './activities';
import type { ActivityChange, ActivitySeat } from './activity';
import {
  HISTORY_MAX,
  HOST_AWAY_MS,
  MAX_SEATS,
  parseClientMessage,
  tidyName,
  type ClientMessage,
  type PastGame,
  type RoomView,
  type WhoPlays,
} from './online';

export interface PartySeat {
  key: string;
  /** The phones' own ids for this seat (a few, for someone on more than one device). Never sent to pages. */
  secrets: string[];
  /** Their account id, signed in; null for a guest. Never sent to pages. */
  userId: string | null;
  name: string;
  picture: string | null;
  wins: number;
  played: number;
}

/** The game being played, or just finished. */
export interface NowPlaying {
  id: ActivityId;
  game: number;
  players: string[];
  settings: unknown;
  data: unknown;
  /** Set once it's over: its winners, whose wins are already counted. */
  winners: string[] | null;
}

export interface RoomData {
  code: string;
  /** Who opened the room (an account id): it counts toward their open rooms. */
  opener: string;
  /** The host's seat key. */
  host: string;
  whoPlays: WhoPlays;
  seats: PartySeat[];
  /** Phones and accounts the host removed during the game being played ('u:' + account id). Cleared when it ends. */
  kicked: string[];
  now: NowPlaying | null;
  /** Games started in this room. */
  game: number;
  shelf: Partial<Record<ActivityId, unknown>>;
  history: PastGame[];
  /** Since when the host has had no page open (ms since 1970), or null while they do. */
  hostAwaySince: number | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  /** A room keeps no records, so nothing ever waits to be written. */
  unreported: never[];
  retryAt: number | null;
}

/** Who a page is: its phone's id, who's signed in on it, and whether it's a TV. */
export interface Who {
  secret: string | null;
  user: Person | null;
  tv: boolean;
}

export interface RoomCtx {
  now: Date;
  rand: () => number;
  /** Seats with a page open. */
  online: Set<string>;
  /** TVs open. */
  tvs: number;
}

export type RoomChange = { data: RoomData } | { error: string };

const KEY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function changed(d: RoomData, ctx: RoomCtx, patch: Partial<RoomData>): RoomChange {
  return { data: { ...d, ...patch, version: d.version + 1, updatedAt: ctx.now.toISOString() } };
}

function newKey(d: RoomData, rand: () => number): string {
  for (;;) {
    let k = '';
    for (let i = 0; i < 6; i++) k += KEY_ALPHABET[Math.floor(rand() * KEY_ALPHABET.length)];
    if (!d.seats.some((s) => s.key === k)) return k;
  }
}

const userMark = (id: string) => `u:${id}`;

/** This page's seat, if it has one (by the phone's id, or by the account signed in). */
export function seatOf(d: RoomData, who: Who): PartySeat | undefined {
  if (who.tv) return undefined;
  if (isKicked(d, who)) return undefined;
  return d.seats.find((s) => (who.secret && s.secrets.includes(who.secret)) || (who.user && s.userId === who.user.id));
}

const isKicked = (d: RoomData, who: Who) =>
  (!!who.secret && d.kicked.includes(who.secret)) || (!!who.user && d.kicked.includes(userMark(who.user.id)));

const byKey = (d: RoomData, key: string) => d.seats.find((s) => s.key === key);
const isHost = (d: RoomData, who: Who) => seatOf(d, who)?.key === d.host;
const playing = (d: RoomData) => !!d.now && d.now.winners === null;
const asActivitySeat = (s: PartySeat): ActivitySeat => ({ key: s.key, name: s.name, picture: s.picture });

/** A name nobody else in the room has: "Sam", then "Sam 2", "Sam 3"… */
function uniqueName(d: RoomData, name: string, except?: string): string {
  const taken = new Set(d.seats.filter((s) => s.key !== except).map((s) => s.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) {
    const tail = ` ${n}`;
    const tried = [...name].slice(0, 20 - tail.length).join('') + tail;
    if (!taken.has(tried.toLowerCase())) return tried;
  }
}

/** A new room, its opener seated as the host. */
export function createRoom(input: { code: string; opener: Person; secret: string; whoPlays: WhoPlays }, ctx: Pick<RoomCtx, 'now' | 'rand'>): RoomData {
  const stamp = ctx.now.toISOString();
  const d: RoomData = {
    code: input.code,
    opener: input.opener.id,
    host: '',
    whoPlays: input.whoPlays,
    seats: [],
    kicked: [],
    now: null,
    game: 0,
    shelf: {},
    history: [],
    hostAwaySince: null,
    version: 1,
    createdAt: stamp,
    updatedAt: stamp,
    unreported: [],
    retryAt: null,
  };
  const key = newKey(d, ctx.rand);
  d.seats = [{ key, secrets: [input.secret], userId: input.opener.id, name: input.opener.name, picture: input.opener.picture, wins: 0, played: 0 }];
  d.host = key;
  return d;
}

// ---------- Seats ----------

/**
 * Takes a seat. Someone signed in gets their own name and goat; a guest gives a name. A
 * phone that already has a seat (or an account that does) gets that one back. Mid-game,
 * a game that takes newcomers seats them in it; otherwise they watch until the next one.
 */
export function join(d: RoomData, who: Who, typed: string, ctx: RoomCtx): RoomChange {
  if (who.tv) return { error: 'A TV can’t take a seat.' };
  if (!who.secret) return { error: 'This page can’t take a seat. Reload it and try again.' };
  if (isKicked(d, who)) return { error: 'The host removed you from this game. You can join again once it’s over.' };
  const mine = seatOf(d, who);
  if (mine) {
    if (mine.secrets.includes(who.secret)) return { data: d };
    const seats = d.seats.map((s) => (s === mine ? { ...s, secrets: [...s.secrets, who.secret!].slice(-5) } : s));
    return changed(d, ctx, { seats });
  }
  if (d.seats.length >= MAX_SEATS) return { error: `This room is full (${MAX_SEATS} people).` };
  const name = who.user ? who.user.name : tidyName(typed);
  if (!name) return { error: 'Type your name to join.' };
  const seat: PartySeat = {
    key: newKey(d, ctx.rand),
    secrets: [who.secret],
    userId: who.user?.id ?? null,
    name: uniqueName(d, name),
    picture: who.user?.picture ?? null,
    wins: 0,
    played: 0,
  };
  let n: RoomData = { ...d, seats: [...d.seats, seat] };
  // A room whose host left has none until someone sits down.
  if (!byKey(n, n.host)) n = { ...n, host: seat.key, hostAwaySince: null };
  const now = n.now;
  if (now && now.winners === null) {
    const activity = ACTIVITIES[now.id];
    if (activity.joinMidway && now.players.length < activity.players.max) {
      const c = activity.join(now.data, asActivitySeat(seat), ctx);
      if ('data' in c) n = { ...n, now: { ...now, data: c.data, players: [...now.players, seat.key] } };
    }
  }
  return changed(n, ctx, {});
}

export function rename(d: RoomData, who: Who, typed: string, ctx: RoomCtx): RoomChange {
  const me = seatOf(d, who);
  if (!me) return { error: 'Take a seat first.' };
  const name = tidyName(typed);
  if (!name) return { error: 'Type a name.' };
  return changed(d, ctx, { seats: d.seats.map((s) => (s === me ? { ...s, name: uniqueName(d, name, s.key) } : s)) });
}

export function leave(d: RoomData, who: Who, ctx: RoomCtx): RoomChange {
  const me = seatOf(d, who);
  if (!me) return { data: d };
  return without(d, me, ctx);
}

/** The host takes someone out. Mid-game, that phone can't come back until the game is over. */
export function kick(d: RoomData, who: Who, key: string, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can do that.' };
  const seat = byKey(d, key);
  if (!seat) return { data: d };
  if (seat.key === d.host) return { error: 'You can’t remove yourself. Hand host to someone first.' };
  const c = without(d, seat, ctx);
  if ('error' in c || !playing(d)) return c;
  const marks = [...seat.secrets, ...(seat.userId ? [userMark(seat.userId)] : [])];
  return { data: { ...c.data, kicked: [...c.data.kicked, ...marks] } };
}

/** The room without a seat: out of the game being played, and the host moves on if it was them. */
function without(d: RoomData, seat: PartySeat, ctx: RoomCtx): RoomChange {
  let n: RoomData = { ...d, seats: d.seats.filter((s) => s !== seat) };
  if (n.host === seat.key) {
    const next = n.seats.find((s) => ctx.online.has(s.key)) ?? n.seats[0];
    n = { ...n, host: next?.key ?? '', hostAwaySince: next && !ctx.online.has(next.key) ? ctx.now.getTime() : null };
  }
  const now = n.now;
  if (now?.players.includes(seat.key)) {
    const players = now.players.filter((k) => k !== seat.key);
    if (now.winners === null) {
      const c = ACTIVITIES[now.id].leave(now.data, seat.key, ctx);
      n = { ...n, now: { ...now, players, data: 'data' in c ? c.data : now.data } };
      n = settle(n, ctx);
    } else n = { ...n, now: { ...now, players } };
  }
  return changed(n, ctx, {});
}

export function handHost(d: RoomData, who: Who, key: string, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can do that.' };
  if (!byKey(d, key)) return { error: 'They’re not in the room.' };
  return changed(d, ctx, { host: key, hostAwaySince: ctx.online.has(key) ? null : ctx.now.getTime() });
}

/** Whether this seat may take host now: the host's phone has been away for a while. */
export function canTakeHost(d: RoomData, seat: string | undefined, ctx: Pick<RoomCtx, 'now' | 'online'>): boolean {
  if (!seat || seat === d.host) return false;
  if (!byKey(d, d.host)) return true;
  return !ctx.online.has(d.host) && d.hostAwaySince !== null && ctx.now.getTime() - d.hostAwaySince >= HOST_AWAY_MS;
}

export function takeHost(d: RoomData, who: Who, ctx: RoomCtx): RoomChange {
  const me = seatOf(d, who);
  if (!me) return { error: 'Take a seat first.' };
  if (me.key === d.host) return { data: d };
  if (!canTakeHost(d, me.key, ctx)) return { error: 'The host is still here. Ask them to hand it over.' };
  return changed(d, ctx, { host: me.key, hostAwaySince: null });
}

/** Keeps track of when the host's phone went away, as pages come and go. Null when nothing changed. */
export function presence(d: RoomData, ctx: Pick<RoomCtx, 'now' | 'online'>): RoomData | null {
  const here = ctx.online.has(d.host);
  if (here && d.hostAwaySince !== null) return { ...d, hostAwaySince: null };
  if (!here && d.hostAwaySince === null) return { ...d, hostAwaySince: ctx.now.getTime() };
  return null;
}

export function setWhoPlays(d: RoomData, who: Who, whoPlays: WhoPlays, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can change that.' };
  return changed(d, ctx, { whoPlays });
}

// ---------- Games ----------

/**
 * Who plays next when the room picks: people here, those who've played least tonight
 * first, then in the order they sat down.
 */
export function nextPlayers(d: RoomData, max: number, online: Set<string>): string[] {
  return d.seats
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => online.has(s.key))
    .sort((a, b) => a.s.played - b.s.played || a.i - b.i)
    .slice(0, max)
    .map(({ s }) => s.key);
}

/** The host starts a game: which one, its settings, and who plays (the host's pick, or the room's). */
export function pick(d: RoomData, who: Who, id: ActivityId, rawSettings: unknown, chosen: string[] | null, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host picks the game.' };
  if (playing(d)) return { error: 'A game is on. End it first.' };
  const activity = ACTIVITIES[id];
  if (!activity) return { error: 'There’s no such game.' };
  if (activity.needsTv && ctx.tvs === 0) return { error: `${activity.name} needs a TV. Open this room on one first.` };
  const settings = activity.settings.parse(rawSettings) ?? activity.settings.parse(d.shelf[id]) ?? activity.settings.initial;
  const { min, max } = activity.players;
  let players: string[];
  if (d.whoPlays === 'host' && chosen) {
    if (new Set(chosen).size !== chosen.length || !chosen.every((k) => byKey(d, k))) return { error: 'Someone you picked isn’t in the room.' };
    players = chosen;
  } else players = nextPlayers(d, max, ctx.online);
  if (players.length < min) return { error: `${activity.name} needs at least ${min} players.` };
  if (players.length > max) return { error: `${activity.name} takes at most ${max} players.` };
  const seats = players.map((k) => asActivitySeat(byKey(d, k)!));
  const started = activity.start({ code: d.code, players: seats, host: d.host, settings }, ctx);
  if ('error' in started) return started;
  const game = d.game + 1;
  return changed(d, ctx, {
    now: { id, game, players, settings, data: started.data, winners: null },
    game,
    seats: d.seats.map((s) => (players.includes(s.key) ? { ...s, played: s.played + 1 } : s)),
    shelf: { ...d.shelf, [id]: settings },
    kicked: [],
  });
}

/** The same game again, with the same settings: the same players if the host picks, the next ones if the room takes turns. */
export function again(d: RoomData, who: Who, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can do that.' };
  const now = d.now;
  if (!now || now.winners === null) return { error: 'The game isn’t over.' };
  const players = d.whoPlays === 'host' ? now.players.filter((k) => byKey(d, k)) : null;
  return pick({ ...d, now: null }, who, now.id, now.settings, players, ctx);
}

/** The host ends the game being played: back to the lobby, and nobody wins it. */
export function end(d: RoomData, who: Who, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can end the game.' };
  if (!d.now) return { data: d };
  return changed(d, ctx, { now: null, kicked: [] });
}

/** After a game: back to the lobby to pick the next. */
export function lobby(d: RoomData, who: Who, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can do that.' };
  if (!d.now) return { data: d };
  if (d.now.winners === null) return { error: 'A game is on. End it first.' };
  return changed(d, ctx, { now: null, kicked: [] });
}

/** A message for the game being played, from someone seated. */
export function act(d: RoomData, who: Who, raw: unknown, ctx: RoomCtx): RoomChange {
  const me = seatOf(d, who);
  if (!me) return { error: 'Take a seat first.' };
  const now = d.now;
  if (!now) return { error: 'No game is on.' };
  if (now.winners !== null) return { error: 'This game is over.' };
  const activity = ACTIVITIES[now.id];
  const msg = activity.parse(raw);
  if (msg === null) return { error: 'That message didn’t make sense.' };
  return activityChanged(d, activity.apply(now.data, { seat: me.key, host: me.key === d.host }, msg, ctx), ctx);
}

function activityChanged(d: RoomData, c: ActivityChange<unknown>, ctx: RoomCtx): RoomChange {
  if ('error' in c) return c;
  if (c.data === d.now!.data) return { data: d };
  return changed(settle({ ...d, now: { ...d.now!, data: c.data } }, ctx), ctx, {});
}

/** Once the game is over, its winners each get a win (once), and it goes in the history. */
function settle(d: RoomData, ctx: Pick<RoomCtx, 'now'>): RoomData {
  const now = d.now;
  if (!now || now.winners !== null) return d;
  const result = ACTIVITIES[now.id].result(now.data);
  if (!result) return d;
  const winners = result.winners.filter((k) => now.players.includes(k) && byKey(d, k));
  const past: PastGame = { id: now.id, winners: winners.map((k) => byKey(d, k)!.name), at: ctx.now.toISOString() };
  return {
    ...d,
    now: { ...now, winners },
    seats: d.seats.map((s) => (winners.includes(s.key) ? { ...s, wins: s.wins + 1 } : s)),
    history: [...d.history, past].slice(-HISTORY_MAX),
  };
}

/** The game's clock ran out: what changes, if anything. */
export function timeout(d: RoomData, ctx: RoomCtx): RoomChange | null {
  const now = d.now;
  if (!now || now.winners !== null) return null;
  const c = ACTIVITIES[now.id].timeout(now.data, ctx);
  return c ? activityChanged(d, c, ctx) : null;
}

/** When the game's clock runs out, or null. */
export function deadline(d: RoomData): number | null {
  const now = d.now;
  return now && now.winners === null ? ACTIVITIES[now.id].deadline(now.data) : null;
}

export const parseMessage = (raw: string | null) => parseClientMessage(raw, ACTIVITY_IDS);

export function applyMessage(d: RoomData, who: Who, msg: ClientMessage, ctx: RoomCtx): RoomChange {
  switch (msg.t) {
    case 'join':
      return join(d, who, msg.name, ctx);
    case 'rename':
      return rename(d, who, msg.name, ctx);
    case 'leave':
      return leave(d, who, ctx);
    case 'kick':
      return kick(d, who, msg.seat, ctx);
    case 'host':
      return handHost(d, who, msg.seat, ctx);
    case 'take-host':
      return takeHost(d, who, ctx);
    case 'who-plays':
      return setWhoPlays(d, who, msg.whoPlays, ctx);
    case 'pick':
      return pick(d, who, msg.activity, msg.settings, msg.players, ctx);
    case 'again':
      return again(d, who, ctx);
    case 'end':
      return end(d, who, ctx);
    case 'lobby':
      return lobby(d, who, ctx);
    case 'act':
      return act(d, who, msg.m, ctx);
  }
}

// ---------- What each page sees ----------

/** The room as this page may see it: no phone ids or account ids, and the game as its rules show it to them. */
export function view(d: RoomData, who: Who, ctx: Pick<RoomCtx, 'now' | 'online' | 'tvs'> & { watching: number }): RoomView {
  const me = seatOf(d, who);
  const host = byKey(d, d.host);
  const now = d.now;
  return {
    code: d.code,
    host: d.host,
    hostName: host?.name ?? '',
    whoPlays: d.whoPlays,
    seats: d.seats.map((s) => ({
      key: s.key,
      name: s.name,
      picture: s.picture,
      online: ctx.online.has(s.key),
      host: s.key === d.host,
      guest: s.userId === null,
      wins: s.wins,
      played: s.played,
    })),
    you: me?.key ?? null,
    tv: who.tv,
    tvs: ctx.tvs,
    watching: ctx.watching,
    activity: now
      ? {
          id: now.id,
          game: now.game,
          players: now.players,
          winners: now.winners,
          view: ACTIVITIES[now.id].view(now.data, {
            seat: me?.key ?? null,
            host: { key: d.host, name: host?.name ?? '' },
            online: ctx.online,
            tv: who.tv,
            now: ctx.now.getTime(),
          }),
        }
      : null,
    shelf: d.shelf,
    history: d.history,
    canTakeHost: canTakeHost(d, me?.key, ctx),
    kicked: !who.tv && isKicked(d, who),
  };
}
