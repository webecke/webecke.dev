/**
 * One Webecke Party room (docs/party.md): its rules as plain functions on its saved data.
 * The venue (worker/party/) keeps the data and the WebSockets and runs these; tests drive
 * whole evenings without Cloudflare.
 *
 * A room has seats (guests with a typed name, or people signed in with their own name and
 * goat), a host, and at most one game at a time: an activity (activity.ts) started from
 * the room's lobby. The host first chooses a game (`choice`; a new room has none), so every
 * page and TV shows what's next, then starts it. A game that opens early (Quest) opens as
 * soon as it's chosen instead, so people gather in its first step as they arrive, and it
 * starts itself at the host's word. When a game ends by its own rules, its
 * winners each get a win, and it stays on screen until the host plays it again or picks a
 * different one, which takes the room back to no game chosen.
 *
 * Every function takes `ctx` (the time, randomness, who's online and how many TVs are
 * here) and returns the changed room or why not. Nothing here sends.
 */
import type { Person } from '../venue';
import { ACTIVITIES, ACTIVITY_IDS, type ActivityId } from './activities';
import { runsOnNow, type ActivityChange, type ActivitySeat } from './activity';
import { ACT_MAX, AUDIO_KEYS, DEFAULT_AUDIO, HISTORY_MAX, HOST_AWAY_MS, MAX_SEATS, RESUME_MS, parseClientMessage, tidyLevel, tidyName, type AudioLevels, type ClientMessage, type PastGame, type RoomView } from './online';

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
  /** A game that runs on the TV or a page: the accounts whose pages ran it, as its results are taken on their word. Never sent to pages. */
  ranBy?: string[];
  /** When the host paused it (ms since 1970), or null. Missing in games from before pausing. */
  pausedAt?: number | null;
  /** After a Resume, when it carries on (the 3, 2, 1), or null. */
  resumeAt?: number | null;
  /** How long it has stood paused in all, before this pause. Its clock is real time less this (`gameNow`). */
  pausedMs?: number;
}

/** A row waiting to be written (an activity's `records`, the account id bound first). */
export interface PendingRecord {
  sql: string;
  values: (string | number | null)[];
}

/** Opting in to a game with fewer spots than people here: who's in, first come. */
export interface Signup {
  id: ActivityId;
  settings: unknown;
  in: string[];
}

export interface RoomData {
  code: string;
  /** Who opened the room (an account id): it counts toward their open rooms. */
  opener: string;
  /** The host's seat key. */
  host: string;
  seats: PartySeat[];
  /** Phones and accounts the host removed during the game being played ('u:' + account id). Cleared when it ends. */
  kicked: string[];
  now: NowPlaying | null;
  /** A game the host picked with fewer spots than people here, while people opt in. Missing in rooms from before it. */
  signup?: Signup | null;
  /** The game the host has chosen to play next, or null for none yet. Missing in rooms from before it. */
  choice?: ActivityId | null;
  /** Games started in this room. */
  game: number;
  shelf: Partial<Record<ActivityId, unknown>>;
  history: PastGame[];
  /** Since when the host has had no page open (ms since 1970), or null while they do. */
  hostAwaySince: number | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  /** Records from games that ended (an activity's `records`), waiting to be written. */
  unreported: PendingRecord[];
  retryAt: number | null;
  /** When the host ended the party, or null while it's going. Missing in rooms from before it. */
  endedAt?: string | null;
  /** The room's sound levels, as the host set them. Missing in rooms from before it (and new ones): `DEFAULT_AUDIO`. */
  audio?: AudioLevels;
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

function changed(d: RoomData, ctx: Pick<RoomCtx, 'now'>, patch: Partial<RoomData>): RoomChange {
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

const isKicked = (d: RoomData, who: Who) => (!!who.secret && d.kicked.includes(who.secret)) || (!!who.user && d.kicked.includes(userMark(who.user.id)));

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

/** A new room, its opener seated as the host, with a game picked if it was opened from that game's page. */
export function createRoom(input: { code: string; opener: Person; secret: string; game?: ActivityId | null }, ctx: Pick<RoomCtx, 'now' | 'rand'>): RoomData {
  const stamp = ctx.now.toISOString();
  const d: RoomData = {
    code: input.code,
    opener: input.opener.id,
    host: '',
    seats: [],
    kicked: [],
    now: null,
    signup: null,
    choice: input.game ?? null,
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
  // A game that opens early is open from the start, with the opener in it.
  const open = input.game ? openEarly(d, input.game, [key], ctx) : null;
  return open && 'data' in open ? open.data : d;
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
    let n = mine.secrets.includes(who.secret) ? d : { ...d, seats: d.seats.map((s) => (s === mine ? { ...s, secrets: [...s.secrets, who.secret!].slice(-5) } : s)) };
    // A game that opened early takes a seat that was away when it opened.
    if (d.now && ACTIVITIES[d.now.id].opensEarly) n = intoGame(n, mine, ctx);
    return n === d ? { data: d } : changed(n, ctx, {});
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
  return changed(intoGame(n, seat, ctx), ctx, {});
}

/** A seat into the game being played, if it takes newcomers and has room; else they watch until the next one. */
function intoGame(d: RoomData, seat: PartySeat, ctx: RoomCtx): RoomData {
  const now = d.now;
  if (!now || now.winners !== null || now.players.includes(seat.key)) return d;
  const activity = ACTIVITIES[now.id];
  if (!activity.joinMidway || now.players.length >= activity.players.max) return d;
  const c = activity.join(now.data, asActivitySeat(seat), gameCtx(now, ctx));
  return 'data' in c ? { ...d, now: { ...now, data: c.data, players: [...now.players, seat.key] } } : d;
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
  if (n.signup?.in.includes(seat.key)) n = { ...n, signup: { ...n.signup, in: n.signup.in.filter((k) => k !== seat.key) } };
  if (n.host === seat.key) {
    const next = n.seats.find((s) => ctx.online.has(s.key)) ?? n.seats[0];
    n = { ...n, host: next?.key ?? '', hostAwaySince: next && !ctx.online.has(next.key) ? ctx.now.getTime() : null };
  }
  const now = n.now;
  if (now?.players.includes(seat.key)) {
    const players = now.players.filter((k) => k !== seat.key);
    if (now.winners === null) {
      const c = ACTIVITIES[now.id].leave(now.data, seat.key, gameCtx(now, ctx));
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

// ---------- Games ----------

/**
 * The host chooses the next game, or none (`id` null), so everyone sees what's coming. Its
 * settings, when given, are kept for it, as Play again and the shelf keep them. Not while a
 * game is on or people are opting in; after a game, choosing one leaves that game.
 */
export function choose(d: RoomData, who: Who, id: ActivityId | null, rawSettings: unknown, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host picks the game.' };
  if (playing(d)) return { error: 'A game is on. End it first.' };
  if (d.signup) return { error: 'People are saying if they’re in. Pick another game first.' };
  if (id === null) return d.choice || d.now ? changed(d, ctx, { choice: null, now: null, kicked: [] }) : { data: d };
  const activity = ACTIVITIES[id];
  if (!activity) return { error: 'There’s no such game.' };
  const settings = rawSettings === undefined ? undefined : activity.settings.parse(rawSettings);
  if (rawSettings !== undefined && settings === null) return { error: 'Those settings didn’t make sense.' };
  const already = d.choice === id && !d.now && settings === undefined;
  if (already && !activity.opensEarly) return { data: d };
  const chosen: RoomData = { ...d, choice: id, now: null, kicked: [], ...(settings !== undefined ? { shelf: { ...d.shelf, [id]: settings } } : {}) };
  // A game that opens early opens now, with everyone here; one that can't yet just waits, chosen.
  const open = openEarly(
    chosen,
    id,
    d.seats.filter((s) => ctx.online.has(s.key)).map((s) => s.key),
    ctx,
  );
  if (open && 'data' in open) return open;
  return already ? { data: d } : changed(chosen, ctx, {});
}

/**
 * A game that opens early (`opensEarly`) opens with these seats, its settings the room's
 * last ones: no TV or minimum needed, since its own first step is where people gather.
 * Null for any other game, or when it can't open: more here than it takes (they opt in
 * instead), or its own rules refuse.
 */
function openEarly(d: RoomData, id: ActivityId, players: string[], ctx: Pick<RoomCtx, 'now' | 'rand'>): RoomChange | null {
  const activity = ACTIVITIES[id];
  if (!activity.opensEarly || players.length > activity.players.max) return null;
  const settings = activity.settings.parse(d.shelf[id]) ?? activity.settings.initial;
  const c = startGame(d, id, settings, players, ctx, true);
  return 'data' in c ? c : null;
}

/**
 * The host picks a game. When everyone here fits, everyone here plays and it starts. With
 * more here than it takes, people opt in instead (`signup`), and the host starts it.
 */
export function pick(d: RoomData, who: Who, id: ActivityId, rawSettings: unknown, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host picks the game.' };
  if (playing(d)) return { error: 'A game is on. End it first.' };
  const activity = ACTIVITIES[id];
  if (!activity) return { error: 'There’s no such game.' };
  if (activity.needsTv && ctx.tvs === 0) return { error: `${activity.name} needs a TV. Open this room on one first.` };
  const settings = activity.settings.parse(rawSettings) ?? activity.settings.parse(d.shelf[id]) ?? activity.settings.initial;
  const here = d.seats.filter((s) => ctx.online.has(s.key)).map((s) => s.key);
  if (here.length > activity.players.max) return changed(d, ctx, { signup: { id, settings, in: [] }, choice: id, shelf: { ...d.shelf, [id]: settings } });
  return startGame({ ...d, now: null }, id, settings, here, ctx);
}

/** Opting in to (or out of) the game the host picked. First come; nobody past its spots. */
export function optIn(d: RoomData, who: Who, wants: boolean, ctx: RoomCtx): RoomChange {
  const me = seatOf(d, who);
  if (!me) return { error: 'Take a seat first.' };
  const signup = d.signup;
  if (!signup) return { error: 'No game is waiting for players.' };
  const isIn = signup.in.includes(me.key);
  if (wants === isIn) return { data: d };
  if (wants && signup.in.length >= ACTIVITIES[signup.id].players.max) return { error: 'It’s full. Maybe next game.' };
  return changed(d, ctx, { signup: { ...signup, in: wants ? [...signup.in, me.key] : signup.in.filter((k) => k !== me.key) } });
}

/** The host starts the game people opted in to. */
export function go(d: RoomData, who: Who, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can start it.' };
  const signup = d.signup;
  if (!signup) return { error: 'No game is waiting for players.' };
  return startGame(
    d,
    signup.id,
    signup.settings,
    signup.in.filter((k) => byKey(d, k)),
    ctx,
  );
}

function startGame(d: RoomData, id: ActivityId, settings: unknown, players: string[], ctx: Pick<RoomCtx, 'now' | 'rand'>, early = false): RoomChange {
  const activity = ACTIVITIES[id];
  const { min, max } = activity.players;
  if (players.length < min && !early) return { error: `${activity.name} needs at least ${min} players.` };
  if (players.length > max) return { error: `${activity.name} takes at most ${max} players.` };
  const seats = players.map((k) => asActivitySeat(byKey(d, k)!));
  const game = d.game + 1;
  const started = activity.start({ code: d.code, game, players: seats, host: d.host, settings }, ctx);
  if ('error' in started) return started;
  return changed(d, ctx, {
    now: { id, game, players, settings, data: started.data, winners: null },
    signup: null,
    choice: id,
    game,
    seats: d.seats.map((s) => (players.includes(s.key) ? { ...s, played: s.played + 1 } : s)),
    shelf: { ...d.shelf, [id]: settings },
    kicked: [],
  });
}

/** The same game again, with the same settings and the same players (those still here). */
export function again(d: RoomData, who: Who, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can do that.' };
  const now = d.now;
  if (!now || now.winners === null) return { error: 'The game isn’t over.' };
  return startGame(
    { ...d, now: null },
    now.id,
    now.settings,
    now.players.filter((k) => byKey(d, k)),
    ctx,
  );
}

/** The host ends the game being played: back to the lobby, and nobody wins it. */
export function end(d: RoomData, who: Who, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can end the game.' };
  if (!d.now) return { data: d };
  return changed(d, ctx, { now: null, kicked: [] });
}

/**
 * The host ends the whole party. A game still going ends with nobody winning; wins and
 * records already counted stay. Every page is then told it's gone (worker/party/host.ts),
 * and the code and the opener's room count are free at once.
 */
export function endParty(d: RoomData, who: Who, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can end the party.' };
  return changed(d, ctx, { endedAt: ctx.now.toISOString(), now: null, signup: null, kicked: [], hostAwaySince: null });
}

export const isEnded = (d: RoomData): boolean => !!d.endedAt;

/**
 * While people opt in: back to the lobby with the same game chosen. After a game: a
 * different game, so back to the lobby with none chosen.
 */
export function lobby(d: RoomData, who: Who, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can do that.' };
  if (d.signup) return changed(d, ctx, { signup: null });
  if (!d.now) return { data: d };
  if (d.now.winners === null) return { error: 'A game is on. End it first.' };
  return changed(d, ctx, { now: null, choice: null, kicked: [] });
}

/** A message for the game being played, from someone seated. */
export function act(d: RoomData, who: Who, raw: unknown, ctx: RoomCtx): RoomChange {
  const me = seatOf(d, who);
  if (!me) return { error: 'Take a seat first.' };
  const now = d.now;
  if (!now) return { error: 'No game is on.' };
  if (now.winners !== null) return { error: 'This game is over.' };
  const activity = ACTIVITIES[now.id];
  if (!activity.bigActs && JSON.stringify(raw).length > ACT_MAX) return { error: 'That message didn’t make sense.' };
  const msg = activity.parse(raw);
  if (msg === null) return { error: 'That message didn’t make sense.' };
  if (isPaused(now)) return { error: PAUSED };
  const c = activity.apply(now.data, { seat: me.key, host: me.key === d.host, tvs: ctx.tvs }, msg, gameCtx(now, ctx));
  // A game whose host changed its settings inside it: the room keeps them, for Play again.
  const settings = 'data' in c ? activity.settingsNow?.(c.data) : undefined;
  if (settings !== undefined && JSON.stringify(settings) !== JSON.stringify(now.settings)) d = { ...d, now: { ...now, settings }, shelf: { ...d.shelf, [now.id]: settings } };
  return activityChanged(d, c, ctx);
}

/**
 * A message from the page running the game (a game that runs on the TV or a page). The
 * venue says which page that is; its account is kept with the game, since the result is
 * taken on its word.
 */
export function fromRunner(d: RoomData, who: Who, raw: unknown, ctx: RoomCtx): RoomChange {
  const now = d.now;
  if (!now || now.winners !== null) return { error: 'No game is on.' };
  const activity = ACTIVITIES[now.id];
  if (runsOnNow(activity, now.data) === 'server' || !activity.runner) return { error: 'This game runs itself.' };
  if (isPaused(now)) return { error: PAUSED };
  const c = activity.runner(now.data, raw, gameCtx(now, ctx));
  if ('error' in c || c.data === now.data) return activityChanged(d, c, ctx);
  const id = who.user?.id;
  const ranBy = id && !now.ranBy?.includes(id) ? [...(now.ranBy ?? []), id] : now.ranBy;
  return activityChanged({ ...d, now: { ...now, ranBy } }, c, ctx);
}

/** The game's own data changed (from a stream message or its clock): saved, and its end settled. */
export function activityData(d: RoomData, data: unknown, ctx: RoomCtx): RoomChange {
  if (!d.now || d.now.winners !== null) return { data: d };
  return activityChanged(d, { data }, ctx);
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
  const activity = ACTIVITIES[now.id];
  const result = activity.result(now.data);
  if (!result) return d;
  const winners = result.winners.filter((k) => now.players.includes(k) && byKey(d, k));
  const at = ctx.now.toISOString();
  const past: PastGame = { id: now.id, winners: winners.map((k) => byKey(d, k)!.name), at };
  // Records only for people signed in: a guest has no account to keep them in.
  const records = (activity.records?.(now.data, { code: d.code, game: now.game, at }) ?? []).flatMap((r) => {
    const userId = byKey(d, r.seat)?.userId;
    return userId ? [{ sql: r.sql, values: [userId, ...r.values] }] : [];
  });
  return {
    ...d,
    now: { ...now, winners },
    seats: d.seats.map((s) => (winners.includes(s.key) ? { ...s, wins: s.wins + 1 } : s)),
    history: [...d.history, past].slice(-HISTORY_MAX),
    unreported: [...d.unreported, ...records],
  };
}

/** The game's clock ran out, or a Resume's 3, 2, 1 did: what changes, if anything. */
export function timeout(d: RoomData, ctx: RoomCtx): RoomChange | null {
  const now = d.now;
  if (!now || now.winners !== null) return null;
  if (isPaused(now)) {
    const at = now.resumeAt ?? null;
    if (at === null || ctx.now.getTime() < at) return null;
    // It carries on: its clock skips the time it stood still.
    return changed(d, ctx, { now: { ...now, pausedAt: null, resumeAt: null, pausedMs: (now.pausedMs ?? 0) + (at - now.pausedAt!) } });
  }
  const c = ACTIVITIES[now.id].timeout(now.data, gameCtx(now, ctx));
  return c ? activityChanged(d, c, ctx) : null;
}

/** When the game's clock runs out (or a paused game carries on), in real time, or null. */
export function deadline(d: RoomData): number | null {
  const now = d.now;
  if (!now || now.winners !== null) return null;
  if (isPaused(now)) return now.resumeAt ?? null;
  const t = ACTIVITIES[now.id].deadline(now.data);
  return t === null ? null : t + (now.pausedMs ?? 0);
}

// ---------- Pausing ----------

const PAUSED = 'The host paused the game.';

export const isPaused = (now: NowPlaying): boolean => (now.pausedAt ?? null) !== null;

/**
 * The game's own clock: real time less the time it has stood paused, and standing still
 * while it's paused. A game only ever sees this time (`gameCtx`), so every deadline and
 * timestamp it keeps is on it, and a pause moves nothing in its data.
 */
export function gameNow(now: NowPlaying, real: number): number {
  return (now.pausedAt ?? real) - (now.pausedMs ?? 0);
}

/** The room's context with the game's own clock, for anything the game's rules run. */
export function gameCtx<C extends { now: Date }>(now: NowPlaying, ctx: C): C {
  return now.pausedMs || isPaused(now) ? { ...ctx, now: new Date(gameNow(now, ctx.now.getTime())) } : ctx;
}

/** The host stops the game for a moment. Pausing during a Resume's 3, 2, 1 stops that too. */
export function pause(d: RoomData, who: Who, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can do that.' };
  const now = d.now;
  if (!now || now.winners !== null) return { error: 'No game is on.' };
  if (isPaused(now)) return now.resumeAt ? changed(d, ctx, { now: { ...now, resumeAt: null } }) : { data: d };
  return changed(d, ctx, { now: { ...now, pausedAt: ctx.now.getTime(), resumeAt: null } });
}

/** The host starts it again: it carries on after a 3, 2, 1 (the alarm's `timeout`). */
export function resume(d: RoomData, who: Who, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can do that.' };
  const now = d.now;
  if (!now || now.winners !== null || !isPaused(now) || now.resumeAt) return { data: d };
  return changed(d, ctx, { now: { ...now, resumeAt: ctx.now.getTime() + RESUME_MS } });
}

/** The room's sound levels now. */
export const audioOf = (d: RoomData): AudioLevels => d.audio ?? DEFAULT_AUDIO;

/** The host sets the room's sound: whichever levels the message has, each kept to 0 to 100. Any time, with a game on or not. */
export function setAudio(d: RoomData, who: Who, levels: Partial<AudioLevels>, ctx: RoomCtx): RoomChange {
  if (!isHost(d, who)) return { error: 'Only the host can change the sound.' };
  const was = audioOf(d);
  const next = { ...was };
  for (const k of AUDIO_KEYS) {
    if (levels[k] === undefined) continue;
    const v = tidyLevel(levels[k]);
    if (v === null) return { error: 'That isn’t a sound level.' };
    next[k] = v;
  }
  if (AUDIO_KEYS.every((k) => next[k] === was[k])) return { data: d };
  return changed(d, ctx, { audio: next });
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
    case 'choose':
      return choose(d, who, msg.activity, msg.settings, ctx);
    case 'pick':
      return pick(d, who, msg.activity, msg.settings, ctx);
    case 'in':
    case 'out':
      return optIn(d, who, msg.t === 'in', ctx);
    case 'go':
      return go(d, who, ctx);
    case 'again':
      return again(d, who, ctx);
    case 'end':
      return end(d, who, ctx);
    case 'end-party':
      return endParty(d, who, ctx);
    case 'lobby':
      return lobby(d, who, ctx);
    case 'pause':
      return pause(d, who, ctx);
    case 'resume':
      return resume(d, who, ctx);
    case 'audio':
      return setAudio(d, who, msg, ctx);
    case 'act':
      return act(d, who, msg.m, ctx);
    case 'run':
    case 's':
    case 'emote':
      // The venue knows which page runs the game, and passes stream messages and emotes on itself.
      return { error: 'That message is for the venue.' };
  }
}

// ---------- What each page sees ----------

/** The room as this page may see it: no phone ids or account ids, and the game as its rules show it to them. */
export function view(
  d: RoomData,
  who: Who,
  ctx: Pick<RoomCtx, 'now' | 'online' | 'tvs'> & {
    watching: number;
    /** This page runs the game being played. */
    runner?: boolean;
    /** Some page runs it (true for a game the server runs). */
    runnerHere?: boolean;
  },
): RoomView {
  const me = seatOf(d, who);
  const host = byKey(d, d.host);
  const now = d.now;
  return {
    code: d.code,
    host: d.host,
    hostName: host?.name ?? '',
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
    runner: !!ctx.runner,
    tvs: ctx.tvs,
    watching: ctx.watching,
    activity: now
      ? {
          id: now.id,
          game: now.game,
          players: now.players,
          winners: now.winners,
          runnerHere: ctx.runnerHere ?? true,
          runsOn: runsOnNow(ACTIVITIES[now.id], now.data),
          paused: isPaused(now) ? { resumesIn: now.resumeAt ? Math.max(0, now.resumeAt - ctx.now.getTime()) : null } : null,
          view: ACTIVITIES[now.id].view(now.data, {
            seat: me?.key ?? null,
            host: { key: d.host, name: host?.name ?? '' },
            online: ctx.online,
            tv: who.tv,
            runner: !!ctx.runner,
            now: gameNow(now, ctx.now.getTime()),
          }),
        }
      : null,
    signup: d.signup ? { id: d.signup.id, in: d.signup.in, ...ACTIVITIES[d.signup.id].players } : null,
    choice: d.choice ?? null,
    shelf: d.shelf,
    history: d.history,
    canTakeHost: canTakeHost(d, me?.key, ctx),
    audio: audioOf(d),
    kicked: !who.tv && isKicked(d, who),
  };
}
