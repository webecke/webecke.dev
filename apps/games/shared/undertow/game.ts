/**
 * One Undertow game's rules, run in a Webecke Party room (activity.ts, in the room's
 * Durable Object) and by practice games in the page. No React.
 *
 * Unlike Mafia's, these change the game in place: people walk about ten times a second,
 * and copying the game each time would be waste. `apply` and `tick` say what changed, so
 * the caller knows whom to tell and whether to save.
 *
 * The dive:
 * - **Reveal** (5 seconds): everyone learns their role.
 * - **Play**: divers do their jobs. Mimics ambush divers (who leave an empty helmet behind),
 *   slip through the pipes, and sabotage: cut the lights (divers' lamps shrink until
 *   someone resets the fuse box) or crack the hull (both valves must be closed in 45
 *   seconds, or the Mimics win). Finding a helmet, or ringing the bell, calls a meeting.
 * - **Meeting**: talk, then vote. Most votes is sent up to the surface; a tie, or more
 *   skips, sends nobody. The dead are ghosts: they can't vote or be heard by the living,
 *   but they drift through walls and divers' ghosts can still do their jobs. Ghosts don't
 *   learn who the Mimics are until the game ends.
 * - The divers win when every Mimic is gone or every job is done; the Mimics when they're
 *   as many as the divers left, or when the hull gives way.
 */
import { GHOST_SPEED, RADIUS, SPEED, type FixId, type GameMap } from './map';
import { MAP_IDS, mapOf, type MapId } from './maps';
import {
  CHAT_MAX,
  DEFAULT_SETTINGS,
  FACING_LEFT,
  GHOST,
  MAX_PLAYERS,
  MIN_PLAYERS,
  SUITS,
  WALKING,
  maxMimics,
  type Body,
  type ChatLine,
  type ClientMessage,
  type GameView,
  type MeetingResult,
  type Phase,
  type Pos,
  type Role,
  type SabotageKind,
  type Settings,
  type StoryLine,
  type WinWhy,
} from './online';

export interface Seat {
  id: string;
  name: string;
  picture: string | null;
}

export interface Ctx {
  /** Milliseconds since 1970. */
  now: number;
  rand: () => number;
}

export interface Player {
  id: string;
  key: string;
  name: string;
  picture: string | null;
  suit: number;
  role: Role | null;
  alive: boolean;
  left: boolean;
  /** Everyone knows they're gone: found, voted out, or left. */
  known: boolean;
  x: number;
  y: number;
  facing: 1 | -1;
  /** When they last walked anywhere. */
  steppedAt: number;
  /** How far they may still walk (it fills up with time), and when that was worked out. */
  budget: number;
  movedAt: number;
  /** Where they stood until when, over the last `AMBUSH_LAG_MS`: [x, y, until]. */
  trail?: [number, number, number][];
  warp: number;
  tasks: { id: string; done: boolean }[];
  opened: { id: string; at: number } | null;
  killAt: number;
  bells: number;
  pipe: string | null;
  vote: string | null;
  chatAt: number;
}

export interface Meeting {
  by: string;
  body: string | null;
  stage: 'talk' | 'vote' | 'result';
  endsAt: number;
  chat: ChatLine[];
  result: MeetingResult | null;
}

export interface RecordRow {
  game: string;
  userId: string;
  role: Role;
  won: boolean;
  survived: boolean;
  finishedAt: string;
}

export interface GameData {
  code: string;
  /** The map this dive is on (none: it began before there was a choice). */
  map?: MapId;
  createdAt: string;
  updatedAt: string;
  version: number;
  round: number;
  host: Seat;
  phase: Phase;
  settings: Settings;
  players: Player[];
  bodies: Body[];
  startedAt: number;
  revealEndsAt: number;
  sabotage: { kind: SabotageKind; endsAt: number | null; fixed: FixId[] } | null;
  sabotageAt: number;
  bellAt: number;
  meeting: Meeting | null;
  winner: { side: Role; why: WinWhy } | null;
  story: StoryLine[];
  unreported: RecordRow[];
  retryAt: number | null;
}

/**
 * What a message or a tick changed: `all`, something everyone should hear about; `me`,
 * something only the sender's own view shows (a pipe, a correction).
 */
export type Outcome = { error: string } | { all: boolean; me: boolean };
const NOTHING: Outcome = { all: false, me: false };
const ALL: Outcome = { all: true, me: true };
const ME: Outcome = { all: false, me: true };
const no = (error: string): Outcome => ({ error });

export const REVEAL_MS = 5_000;
export const RESULT_MS = 7_000;
export const BREACH_MS = 45_000;
export const SABOTAGE_COOLDOWN_MS = 25_000;
export const BELL_COOLDOWN_MS = 15_000;
/** The quickest a job can be done. */
export const MIN_TASK_MS = 1_200;
export const CHAT_GAP_MS = 800;
const CHAT_KEEP = 80;

export const KILL_RANGE = 1.4;
export const REPORT_RANGE = 2.4;
export const USE_RANGE = 1.6;
export const BELL_RANGE = 1.8;
export const PIPE_RANGE = 1.2;
/** How far a lamp reaches. */
export const VISION = { diver: 5.5, mimic: 7.5, dark: 2.2 } as const;
/** Server slack on top of the ranges, for the half-second a phone's picture lags. */
const SLACK = 0.4;
/**
 * An ambush counts where the diver was this long ago too: the Mimic's phone shows
 * everyone a moment late, so a diver stepping away as the Mimic taps still counts.
 */
export const AMBUSH_LAG_MS = 400;

export const isFix = (id: string): id is FixId => id === 'fuse' || id === 'valve-west' || id === 'valve-east';
/** The map a dive is on. */
export const mapIn = (d: GameData): GameMap<MapId> => mapOf(d.map);

function newKey(rand: () => number, taken: Set<string>): string {
  for (;;) {
    let k = '';
    for (let i = 0; i < 6; i++) k += 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(rand() * 32)];
    if (!taken.has(k)) return k;
  }
}

function freeSuit(d: GameData): number {
  const used = new Set(d.players.map((p) => p.suit));
  return SUITS.findIndex((_, i) => !used.has(i));
}

function newPlayer(d: GameData, seat: Seat, ctx: Ctx): Player {
  return {
    id: seat.id,
    key: newKey(ctx.rand, new Set(d.players.map((p) => p.key))),
    name: seat.name,
    picture: seat.picture,
    suit: Math.max(0, freeSuit(d)),
    role: null,
    alive: true,
    left: false,
    known: false,
    x: 0,
    y: 0,
    facing: 1,
    steppedAt: 0,
    budget: 0,
    movedAt: ctx.now,
    warp: 0,
    tasks: [],
    opened: null,
    killAt: 0,
    bells: 0,
    pipe: null,
    vote: null,
    chatAt: 0,
  };
}

export function createGame({ code, host, ctx }: { code: string; host: Seat; ctx: Ctx }): GameData {
  const at = new Date(ctx.now).toISOString();
  const d: GameData = {
    code,
    createdAt: at,
    updatedAt: at,
    version: 1,
    round: 0,
    host,
    phase: 'lobby',
    settings: DEFAULT_SETTINGS,
    players: [],
    bodies: [],
    startedAt: 0,
    revealEndsAt: 0,
    sabotage: null,
    sabotageAt: 0,
    bellAt: 0,
    meeting: null,
    winner: null,
    story: [],
    unreported: [],
    retryAt: null,
  };
  d.players.push(newPlayer(d, host, ctx));
  return d;
}

const find = (d: GameData, id: string | null) => (id === null ? undefined : d.players.find((p) => p.id === id));
const byKey = (d: GameData, key: string) => d.players.find((p) => p.key === key);
const isHost = (d: GameData, id: string | null) => id !== null && d.host.id === id;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const inGame = (d: GameData) => d.phase === 'reveal' || d.phase === 'play' || d.phase === 'meeting';

/** Applies one message from `userId` (null: not signed in). Changes `d` in place. */
export function apply(d: GameData, userId: string | null, m: ClientMessage, ctx: Ctx, seat?: Seat): Outcome {
  const out = applyInner(d, userId, m, ctx, seat);
  if ('error' in out) return out;
  if (out.all) touch(d, ctx);
  return out;
}

function touch(d: GameData, ctx: Ctx) {
  d.version++;
  d.updatedAt = new Date(ctx.now).toISOString();
}

function applyInner(d: GameData, userId: string | null, m: ClientMessage, ctx: Ctx, seat?: Seat): Outcome {
  const now = ctx.now;
  if (m.t === 'join') {
    if (!userId || !seat) return no('Sign in to join.');
    if (find(d, userId)) return NOTHING;
    if (d.phase !== 'lobby') return no('This game has started. Wait for the next one.');
    if (d.players.length >= MAX_PLAYERS) return no(`The game is full: ${MAX_PLAYERS} players at most.`);
    d.players.push(newPlayer(d, seat, ctx));
    return ALL;
  }
  const me = find(d, userId);
  if (!me || me.left) {
    if (m.t === 'leave') return NOTHING;
    return no(d.phase === 'lobby' ? 'Join the game first.' : 'You’re not in this game.');
  }
  switch (m.t) {
    case 'leave':
      return leave(d, me, ctx);
    case 'kick':
    case 'remove': {
      if (!isHost(d, userId)) return no('Only the host can do that.');
      const p = byKey(d, m.key);
      if (!p || p === me) return no('There’s nobody like that here.');
      return leave(d, p, ctx);
    }
    case 'suit': {
      if (d.phase !== 'lobby') return no('Suits are picked in the lobby.');
      if (d.players.some((p) => p !== me && p.suit === m.suit)) return no(`Someone’s wearing ${SUITS[m.suit]!.name} already.`);
      me.suit = m.suit;
      return ALL;
    }
    case 'settings':
      if (!isHost(d, userId)) return no('Only the host can change the rules.');
      if (d.phase !== 'lobby') return no('The rules are set once the game starts.');
      d.settings = m.settings;
      return ALL;
    case 'start':
      if (!isHost(d, userId)) return no('Only the host can start the game.');
      return start(d, ctx);
    case 'again': {
      if (!isHost(d, userId)) return no('Only the host can start another game.');
      if (d.phase !== 'over') return no('This game isn’t over yet.');
      d.players = d.players.filter((p) => !p.left);
      for (const p of d.players) Object.assign(p, { role: null, alive: true, known: false, tasks: [], opened: null, pipe: null, vote: null });
      Object.assign(d, { phase: 'lobby', bodies: [], meeting: null, sabotage: null, winner: null, story: [] });
      return ALL;
    }
    case 'cancel':
      if (!isHost(d, userId)) return no('Only the host can end the game.');
      if (d.phase === 'over' || d.phase === 'cancelled') return NOTHING;
      d.phase = 'cancelled';
      d.meeting = null;
      d.sabotage = null;
      return ALL;
    case 'm':
      return move(d, me, m.x, m.y, now);
    case 'kill':
      return kill(d, me, m.key, ctx);
    case 'report': {
      if (d.phase !== 'play') return NOTHING;
      if (!me.alive) return no('Ghosts can’t report.');
      if (me.pipe) return no('Get out of the pipe first.');
      const body = d.bodies.find((b) => b.key === m.key);
      if (!body) return no('That helmet’s gone.');
      if (!mapIn(d).reaches(me, body, REPORT_RANGE + SLACK)) return no('Get closer to the helmet.');
      callMeeting(d, me, body.key, ctx);
      return ALL;
    }
    case 'bell':
      if (d.phase !== 'play') return NOTHING;
      if (!me.alive) return no('Ghosts can’t ring the bell.');
      if (me.bells <= 0) return no('You’ve rung the bell as often as you may.');
      if (d.sabotage?.kind === 'breach') return no('No meetings while the hull is cracking!');
      if (now < d.bellAt) return no('The bell isn’t ready yet.');
      if (dist(me, mapIn(d).bell) > BELL_RANGE + SLACK) return no('Get closer to the bell.');
      me.bells--;
      callMeeting(d, me, null, ctx);
      return ALL;
    case 'open':
      return open(d, me, m.id, now);
    case 'done':
      return done(d, me, m.id, ctx);
    case 'sabotage': {
      if (d.phase !== 'play') return NOTHING;
      if (me.role !== 'mimic') return no('Only Mimics can do that.');
      if (d.sabotage) return no('Something’s already broken.');
      if (now < d.sabotageAt) return no('Not yet: the station is still on alert.');
      d.sabotage = { kind: m.kind, endsAt: m.kind === 'breach' ? now + BREACH_MS : null, fixed: [] };
      d.story.push({ at: secs(d, now), k: 'sabotage', by: me.key, kind: m.kind });
      return ALL;
    }
    case 'pipe':
      return pipe(d, me, m.to, now);
    case 'vote': {
      const mt = d.meeting;
      if (d.phase !== 'meeting' || !mt) return no('There’s no vote on.');
      if (mt.stage !== 'vote') return no(mt.stage === 'talk' ? 'Voting opens after the talking.' : 'The vote is over.');
      if (!me.alive) return no('Ghosts can’t vote.');
      if (me.vote) return no('You’ve voted already.');
      if (m.target !== 'skip') {
        const t = byKey(d, m.target);
        if (!t || !t.alive || t.left) return no('You can’t vote for them.');
      }
      me.vote = m.target;
      if (living(d).every((p) => p.vote)) endVote(d, ctx);
      return ALL;
    }
    case 'chat': {
      const mt = d.meeting;
      if (d.phase !== 'meeting' || !mt) return no('Chat is for meetings.');
      if (now - me.chatAt < CHAT_GAP_MS) return no('Slow down a little.');
      me.chatAt = now;
      mt.chat.push({ from: me.key, text: m.text.slice(0, CHAT_MAX), ghost: !me.alive });
      if (mt.chat.length > CHAT_KEEP) mt.chat.splice(0, mt.chat.length - CHAT_KEEP);
      return ALL;
    }
  }
}

const secs = (d: GameData, now: number) => Math.max(0, Math.round((now - d.startedAt) / 1000));
const living = (d: GameData) => d.players.filter((p) => p.alive && !p.left);

function leave(d: GameData, p: Player, ctx: Ctx): Outcome {
  if (d.phase === 'lobby' || d.phase === 'cancelled') {
    d.players = d.players.filter((x) => x !== p);
  } else {
    p.left = true;
    if (p.alive && inGame(d)) d.story.push({ at: secs(d, ctx.now), k: 'left', who: p.key });
    p.alive = false;
    p.known = true;
    p.opened = null;
    p.pipe = null;
  }
  if (d.host.id === p.id) {
    const next = d.players.find((x) => !x.left && x !== p);
    if (next) d.host = { id: next.id, name: next.name, picture: next.picture };
    else d.phase = d.phase === 'over' ? 'over' : 'cancelled';
  }
  if (inGame(d)) {
    if (d.meeting?.stage === 'vote' && living(d).every((x) => x.vote)) endVote(d, ctx);
    checkWin(d, ctx);
  }
  return ALL;
}

function start(d: GameData, ctx: Ctx): Outcome {
  if (d.phase !== 'lobby') return no('The game has started already.');
  const n = d.players.length;
  if (n < MIN_PLAYERS) return no(`You need at least ${MIN_PLAYERS} players.`);
  if (d.settings.mimics > maxMimics(n)) return no(`Too many Mimics for ${n} players: ${maxMimics(n)} at most.`);
  const now = ctx.now;
  const order = shuffle(d.players.map((_, i) => i), ctx.rand);
  const mimics = new Set(order.slice(0, d.settings.mimics));
  // Drawn afresh each dive, so Play again on Surprise me moves on.
  const picked = d.settings.map;
  d.map = picked === 'random' ? MAP_IDS[Math.floor(ctx.rand() * MAP_IDS.length)]! : picked;
  const map = mapIn(d);
  const spawns = map.spawnPoints(n);
  const first = now + REVEAL_MS;
  d.players.forEach((p, i) => {
    const role: Role = mimics.has(i) ? 'mimic' : 'diver';
    Object.assign(p, {
      role,
      alive: true,
      left: false,
      known: false,
      x: spawns[i]!.x,
      y: spawns[i]!.y,
      facing: spawns[i]!.x > map.gather.x ? -1 : 1,
      budget: 0,
      movedAt: first,
      trail: [],
      steppedAt: 0,
      warp: p.warp + 1,
      tasks: shuffle(map.stations.map((s) => s.id), ctx.rand)
        .slice(0, d.settings.tasks)
        .map((id) => ({ id, done: false })),
      opened: null,
      killAt: first + Math.min(d.settings.cooldown, 15) * 1000,
      bells: d.settings.bells,
      pipe: null,
      vote: null,
    } satisfies Partial<Player>);
  });
  Object.assign(d, {
    phase: 'reveal',
    round: d.round + 1,
    startedAt: now,
    revealEndsAt: first,
    bodies: [],
    sabotage: null,
    sabotageAt: first + 15_000,
    bellAt: first + BELL_COOLDOWN_MS,
    meeting: null,
    winner: null,
    story: [],
  } satisfies Partial<GameData>);
  return ALL;
}

function shuffle<T>(a: T[], rand: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function move(d: GameData, me: Player, x: number, y: number, now: number): Outcome {
  if (d.phase !== 'play' || me.pipe) return NOTHING;
  const speed = me.alive ? SPEED : GHOST_SPEED;
  me.budget = Math.min(3, me.budget + (Math.max(0, now - me.movedAt) / 1000) * speed * 1.5);
  me.movedAt = now;
  const step = Math.hypot(x - me.x, y - me.y);
  const map = mapIn(d);
  const bad = step > me.budget + 0.05 || x < 0 || y < 0 || x > map.w || y > map.h || (me.alive && map.hits(x, y, RADIUS - 0.05));
  if (bad) {
    // Too far too fast, or into a wall: back to where the game had them.
    me.warp++;
    return ME;
  }
  me.budget -= step;
  if (Math.abs(x - me.x) > 0.01) me.facing = x < me.x ? -1 : 1;
  if (step > 0.01) me.steppedAt = now;
  if (step > 0.01) me.trail = [...(me.trail ?? []).filter((p) => p[2] >= now - AMBUSH_LAG_MS).slice(-5), [me.x, me.y, now]];
  me.x = x;
  me.y = y;
  if (me.opened) {
    const s = map.spot(me.opened.id);
    if (s && dist(me, s) > USE_RANGE + 1) me.opened = null;
  }
  return NOTHING;
}

function kill(d: GameData, me: Player, key: string, ctx: Ctx): Outcome {
  if (d.phase !== 'play') return NOTHING;
  if (me.role !== 'mimic' || !me.alive) return no('Only Mimics can do that.');
  if (me.pipe) return no('Get out of the pipe first.');
  if (ctx.now < me.killAt) return no('Not yet: you need to wait.');
  const t = byKey(d, key);
  if (!t || !t.alive || t.left || t.role !== 'diver' || t.pipe) return no('You can’t get them.');
  const map = mapIn(d);
  const range = KILL_RANGE + SLACK;
  const lately = (t.trail ?? []).some(([x, y, until]) => until >= ctx.now - AMBUSH_LAG_MS && map.reaches(me, { x, y }, range));
  if (!map.reaches(me, t, range) && !lately) return no('Get closer.');
  t.alive = false;
  t.opened = null;
  t.trail = [];
  d.bodies.push({ key: t.key, x: t.x, y: t.y, suit: t.suit });
  // The Mimic stays where they are: no jump onto the helmet.
  me.killAt = ctx.now + d.settings.cooldown * 1000;
  d.story.push({ at: secs(d, ctx.now), k: 'taken', who: t.key, by: me.key });
  checkWin(d, ctx);
  return ALL;
}

function open(d: GameData, me: Player, id: string, now: number): Outcome {
  if (d.phase !== 'play') return NOTHING;
  if (me.pipe) return no('Get out of the pipe first.');
  const spot = mapIn(d).spot(id);
  if (!spot) return no('There’s nothing like that here.');
  if (isFix(id)) {
    if (!me.alive) return no('Ghosts can’t fix that.');
    if (!fixNeeded(d, id)) return no('That doesn’t need fixing.');
  } else {
    const task = me.tasks.find((t) => t.id === id);
    if (!task) return no('That’s not one of your jobs.');
    if (task.done) return no('You’ve done that one.');
  }
  if (dist(me, spot) > USE_RANGE + SLACK) return no('Get closer.');
  me.opened = { id, at: now };
  return NOTHING;
}

/** Whether this fix is still to do, for the rules and for pages alike. */
export function fixNeeded(d: { sabotage: { kind: SabotageKind; fixed: FixId[] } | null }, id: FixId): boolean {
  const s = d.sabotage;
  if (!s || s.fixed.includes(id)) return false;
  return s.kind === 'lights' ? id === 'fuse' : id !== 'fuse';
}

function done(d: GameData, me: Player, id: string, ctx: Ctx): Outcome {
  if (d.phase !== 'play') return NOTHING;
  const o = me.opened;
  if (!o || o.id !== id) return no('Start that job first.');
  if (ctx.now - o.at < MIN_TASK_MS) return no('That was too quick.');
  const spot = mapIn(d).spot(id)!;
  if (dist(me, spot) > USE_RANGE + 1) return no('You walked away.');
  me.opened = null;
  if (isFix(id)) {
    if (!fixNeeded(d, id)) return NOTHING;
    const s = d.sabotage!;
    s.fixed.push(id);
    const all = s.kind === 'lights' ? ['fuse'] : ['valve-west', 'valve-east'];
    if (all.every((f) => s.fixed.includes(f as FixId))) {
      d.story.push({ at: secs(d, ctx.now), k: 'fixed', by: me.key, kind: s.kind });
      d.sabotage = null;
      d.sabotageAt = ctx.now + SABOTAGE_COOLDOWN_MS;
    }
    return ALL;
  }
  const task = me.tasks.find((t) => t.id === id);
  if (!task || task.done) return NOTHING;
  task.done = true;
  checkWin(d, ctx);
  return me.role === 'diver' ? ALL : ME;
}

function pipe(d: GameData, me: Player, to: string | null, now: number): Outcome {
  if (d.phase !== 'play') return NOTHING;
  if (me.role !== 'mimic' || !me.alive) return no('Only Mimics fit in the pipes.');
  const map = mapIn(d);
  if (!me.pipe) {
    const p = to ? map.pipe(to) : undefined;
    if (!p) return no('There’s no pipe there.');
    if (dist(me, p) > PIPE_RANGE + SLACK) return no('Get closer to the pipe.');
    me.pipe = p.id;
  } else if (to === null) {
    me.pipe = null;
    me.movedAt = now;
    me.budget = 0;
    return ME;
  } else {
    if (!map.pipe(me.pipe)!.links.includes(to)) return no('That pipe doesn’t go there.');
    me.pipe = to;
  }
  const p = map.pipe(me.pipe)!;
  me.x = p.x;
  me.y = p.y;
  me.opened = null;
  me.warp++;
  return ME;
}

function callMeeting(d: GameData, by: Player, body: string | null, ctx: Ctx) {
  const now = ctx.now;
  d.story.push({ at: secs(d, now), k: body ? 'report' : 'bell', by: by.key, who: body ?? undefined });
  for (const p of d.players) if (!p.alive) p.known = true;
  const spawns = mapIn(d).spawnPoints(d.players.length);
  d.players.forEach((p, i) => {
    Object.assign(p, { opened: null, pipe: null, vote: null, x: spawns[i]!.x, y: spawns[i]!.y, warp: p.warp + 1 });
  });
  d.bodies = [];
  d.sabotage = null;
  d.phase = 'meeting';
  const talk = d.settings.talk * 1000;
  d.meeting = {
    by: by.key,
    body,
    stage: talk ? 'talk' : 'vote',
    endsAt: now + (talk || d.settings.vote * 1000),
    chat: [],
    result: null,
  };
}

function endVote(d: GameData, ctx: Ctx) {
  const mt = d.meeting!;
  const votes = new Map<string, string[]>();
  for (const p of living(d)) if (p.vote) votes.set(p.vote, [...(votes.get(p.vote) ?? []), p.key]);
  const tally = [...votes].map(([target, voters]) => ({ target, voters })).sort((a, b) => b.voters.length - a.voters.length);
  const top = tally.find((t) => t.target !== 'skip');
  const skips = votes.get('skip')?.length ?? 0;
  let out: Player | null = null;
  let why: MeetingResult['why'] = 'votes';
  if (!top) why = skips ? 'skip' : 'nobody';
  else if (skips >= top.voters.length) why = 'skip';
  else if (tally.filter((t) => t.target !== 'skip' && t.voters.length === top.voters.length).length > 1) why = 'tie';
  else out = byKey(d, top.target) ?? null;
  if (out) {
    out.alive = false;
    out.known = true;
    d.story.push({ at: secs(d, ctx.now), k: 'surfaced', who: out.key });
  } else d.story.push({ at: secs(d, ctx.now), k: 'spared' });
  const reveal = d.settings.reveal;
  mt.result = {
    out: out?.key ?? null,
    why,
    mimic: out && reveal ? out.role === 'mimic' : null,
    mimicsLeft: reveal ? living(d).filter((p) => p.role === 'mimic').length : null,
    tally,
  };
  mt.stage = 'result';
  mt.endsAt = ctx.now + RESULT_MS;
}

/** Ends the game if a side has won. */
function checkWin(d: GameData, ctx: Ctx): boolean {
  if (!inGame(d)) return false;
  // An ejection is shown before the game ends.
  if (d.meeting?.stage === 'result') return false;
  const alive = living(d);
  const mimics = alive.filter((p) => p.role === 'mimic').length;
  const divers = alive.length - mimics;
  const jobs = d.players.filter((p) => p.role === 'diver' && !p.left).flatMap((p) => p.tasks);
  if (mimics === 0) return finish(d, 'diver', 'caught', ctx);
  if (mimics >= divers) return finish(d, 'mimic', 'outnumber', ctx);
  if (jobs.length > 0 && jobs.every((t) => t.done)) return finish(d, 'diver', 'tasks', ctx);
  return false;
}

function finish(d: GameData, side: Role, why: WinWhy, ctx: Ctx): true {
  d.phase = 'over';
  d.winner = { side, why };
  d.meeting = null;
  d.sabotage = null;
  for (const p of d.players) {
    p.opened = null;
    p.pipe = null;
  }
  const at = new Date(ctx.now).toISOString();
  const game = `${d.code}:${d.createdAt}:${d.round}`;
  for (const p of d.players) {
    if (!p.role) continue;
    d.unreported.push({ game, userId: p.id, role: p.role, won: p.role === side, survived: p.alive, finishedAt: at });
  }
  return true;
}

/**
 * The clock: ends the reveal, moves a meeting along, and lets a cracked hull give way.
 * Run it often (a party room does ten times a second while a game is on).
 */
export function tick(d: GameData, ctx: Ctx): Outcome {
  const now = ctx.now;
  let changed = false;
  if (d.phase === 'reveal' && now >= d.revealEndsAt) {
    d.phase = 'play';
    changed = true;
  }
  if (d.phase === 'play' && d.sabotage?.endsAt != null && now >= d.sabotage.endsAt) {
    d.story.push({ at: secs(d, now), k: 'sabotage', kind: 'breach' });
    finish(d, 'mimic', 'breach', ctx);
    changed = true;
  }
  const mt = d.meeting;
  if (d.phase === 'meeting' && mt && now >= mt.endsAt) {
    changed = true;
    if (mt.stage === 'talk') {
      mt.stage = 'vote';
      mt.endsAt = now + d.settings.vote * 1000;
    } else if (mt.stage === 'vote') endVote(d, ctx);
    else {
      d.meeting = null;
      d.phase = 'play';
      for (const p of d.players) {
        p.movedAt = now;
        p.budget = 0;
        p.vote = null;
        if (p.role === 'mimic') p.killAt = now + d.settings.cooldown * 1000;
      }
      d.bellAt = now + BELL_COOLDOWN_MS;
      d.sabotageAt = Math.max(d.sabotageAt, now + 15_000);
      checkWin(d, ctx);
    }
  }
  if (!changed) return NOTHING;
  touch(d, ctx);
  return ALL;
}

/** When the clock next needs to run, or null. */
export function nextDeadline(d: GameData): number | null {
  if (d.phase === 'reveal') return d.revealEndsAt;
  if (d.phase === 'meeting') return d.meeting?.endsAt ?? null;
  if (d.phase === 'play') return d.sabotage?.endsAt ?? null;
  return null;
}

/** How far someone's lamp reaches (Infinity for ghosts and people watching). */
export function visionOf(d: GameData, p: Player | undefined): number {
  if (!p || !p.alive || d.phase === 'over') return Infinity;
  if (p.role === 'mimic') return VISION.mimic;
  return d.sabotage?.kind === 'lights' ? VISION.dark : VISION.diver;
}

/** Where everyone `viewerId` can see is, right now. */
export function positions(d: GameData, viewerId: string | null, now: number): Pos[] {
  if (d.phase !== 'play' && d.phase !== 'reveal') return [];
  const viewer = find(d, viewerId);
  const me = viewer && !viewer.left ? viewer : undefined;
  const range = visionOf(d, me);
  const map = mapIn(d);
  const out: Pos[] = [];
  for (const p of d.players) {
    if (p.left) continue;
    if (p !== me) {
      if (p.pipe) continue;
      // Ghosts are seen only by ghosts.
      if (!p.alive && !(me && !me.alive)) continue;
      if (range !== Infinity && !map.reaches(me!, p, range + 0.5)) continue;
    }
    const flags = (p.alive ? 0 : GHOST) | (p.facing < 0 ? FACING_LEFT : 0) | (now - p.steppedAt < 250 ? WALKING : 0);
    out.push([p.key, Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, flags]);
  }
  return out;
}

/**
 * The game for a TV the whole room can see (a party room's TV): what someone watching
 * gets, less what only the dark hides. A watcher's page could show helmets nobody has
 * found yet, and (from `positions`) where everyone is; the room mustn't learn either, so
 * a TV gets no helmets here and no positions at all (activity.ts).
 */
export function tvView(d: GameData, now: number, online: Set<string> = new Set(), watching = 0): GameView {
  return { ...view(d, null, now, online, watching), bodies: [] };
}

/** The game as `viewerId` may see it. */
export function view(d: GameData, viewerId: string | null, now: number, online: Set<string> = new Set(), watching = 0): GameView {
  const viewer = find(d, viewerId);
  const me = viewer && !viewer.left ? viewer : undefined;
  const over = d.phase === 'over' || d.phase === 'cancelled';
  // Ghosts know who's gone (they see each other); everyone knows everything once it's over.
  const allSeeing = over || (me !== undefined && !me.alive && d.phase !== 'lobby');
  const mimic = me?.role === 'mimic';
  // Ghosts don't learn who the Mimics are: only the end tells them.
  const knowsRole = (p: Player) =>
    over || p === me || (mimic && p.role === 'mimic') || (d.settings.reveal && p.known && !p.alive && !p.left && d.story.some((s) => s.k === 'surfaced' && s.who === p.key));
  const mt = d.meeting;
  const ghostChat = me !== undefined && !me.alive;
  const left = (t: number | null) => (t === null ? null : Math.max(0, t - now));
  const diverJobs = d.players.filter((p) => p.role === 'diver' && !p.left).flatMap((p) => p.tasks);
  return {
    code: d.code,
    map: mapIn(d).id,
    phase: d.phase,
    round: d.round,
    host: d.host.id === viewerId,
    hostName: d.host.name,
    settings: d.settings,
    players: d.players.map((p) => ({
      key: p.key,
      name: p.name,
      picture: p.picture,
      suit: p.suit,
      online: online.has(p.id),
      host: p.id === d.host.id,
      alive: allSeeing || mimic ? p.alive : p.alive || !p.known,
      left: p.left,
      role: p.role && knowsRole(p) ? p.role : null,
      voted: mt?.stage === 'vote' ? p.vote !== null : false,
    })),
    you: me
      ? {
          key: me.key,
          role: d.phase === 'lobby' ? null : me.role,
          alive: me.alive,
          x: me.x,
          y: me.y,
          warp: me.warp,
          tasks: me.tasks,
          killIn: mimic ? Math.max(0, me.killAt - now) : null,
          sabotageIn: mimic ? (d.sabotage ? null : Math.max(0, d.sabotageAt - now)) : null,
          bellIn: Math.max(0, d.bellAt - now),
          bells: me.bells,
          pipe: me.pipe,
          vote: me.vote,
          mates: mimic ? d.players.filter((p) => p.role === 'mimic' && p !== me).map((p) => p.key) : [],
        }
      : null,
    taskBar: { done: diverJobs.filter((t) => t.done).length, total: diverJobs.length },
    bodies: d.phase === 'play' ? d.bodies : [],
    sabotage: d.sabotage ? { kind: d.sabotage.kind, timeLeft: left(d.sabotage.endsAt), fixed: d.sabotage.fixed } : null,
    meeting: mt
      ? {
          by: mt.by,
          body: mt.body,
          stage: mt.stage,
          timeLeft: Math.max(0, mt.endsAt - now),
          chat: mt.chat.filter((c) => !c.ghost || ghostChat || over),
          result: mt.result,
        }
      : null,
    revealLeft: d.phase === 'reveal' ? Math.max(0, d.revealEndsAt - now) : null,
    winner: d.winner,
    story: over ? d.story : null,
    watching,
  };
}
