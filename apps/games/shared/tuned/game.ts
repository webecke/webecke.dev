/**
 * One Tuned In game: its rules as plain functions on the saved game. Online, a venue
 * (worker/tuned/) keeps the data and the WebSockets and runs these through the shared
 * venue host. Tests drive whole games without Cloudflare.
 *
 * The game goes: lobby (people join, the host picks how many clues each and the timer) →
 * then round after round: clue (one person is on the mic: they see a channel, two ends of
 * a scale, and where the signal is on it, and give a clue) → guess (everyone else tunes
 * their own needle and locks it in) → reveal (the signal and every needle, and the points)
 * → … → over, once everyone has given their clues. People can join any time and are on
 * the mic later in the same game.
 *
 * Every function takes `ctx` (the time, and a source of randomness, so tests can fix it)
 * and returns the changed game or why the change isn't allowed. Nothing here sends: the
 * host works out what each person sees with `view`.
 */
import { CARDS } from './cards';
import {
  DEFAULT_SETTINGS,
  DIAL_MAX,
  MAX_PLAYERS,
  MIN_PLAYERS,
  SWITCHES,
  TIMER_MS,
  medianUp,
  pointsFor,
  type ClientMessage,
  type GameView,
  type NeedleResult,
  type Phase,
  type PlayerView,
  type RoundResult,
  type RoundView,
  type Settings,
} from './online';

export interface Seat {
  /** The person's account id (in a party room, their seat key). Never sent to pages. */
  id: string;
  /** First name only. */
  name: string;
  picture: string | null;
  /** The key pages know them by, when it's already decided (a party room's seat key); otherwise one is made up. */
  key?: string;
}

export interface Player extends Seat {
  /** The name pages know them by. */
  key: string;
  score: number;
  /** Clues given (or passed) this game. */
  given: number;
}

/** The round being played. */
export interface Round {
  n: number;
  giver: string;
  giverName: string;
  /** Which card (CARDS). */
  card: number;
  signal: number;
  clue: string | null;
  /** Who tunes this round: everyone else here when the clue went out. */
  tuners: string[];
  /** Locked needles, by key. */
  needles: Record<string, number>;
  switches: number;
}

export interface GameData {
  code: string;
  host: Seat;
  settings: Settings;
  phase: Phase;
  /** Games played with this code, counting this one. */
  game: number;
  /** In the order they joined: the order the mic goes round. */
  players: Player[];
  round: Round | null;
  /** Where in `players` the last person on the mic sat, to go on round from there. */
  lastSeat: number;
  history: RoundResult[];
  /** Cards still to deal, shuffled; dealt from the end, reshuffled when empty. */
  deck: number[];
  /** When this phase's clock runs out (ms since 1970), or null. */
  deadline: number | null;
  /** Counts every change, so the database's copy is never overwritten by an older one. */
  version: number;
  createdAt: string;
  updatedAt: string;
  /** Tuned In keeps no records, so nothing ever waits to be written. */
  unreported: never[];
  /** When to try writing to the database again after it failed (ms since 1970). */
  retryAt: number | null;
}

export interface Ctx {
  now: Date;
  /** A number from 0 up to (not including) 1. */
  rand: () => number;
}

export type Change = { data: GameData } | { error: string };

/** A game can't go on for ever, however many people come and go. */
export const MAX_ROUNDS = 60;
const KEY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

const byId = (d: GameData, id: string | undefined) => (id ? d.players.find((p) => p.id === id) : undefined);
const byKey = (d: GameData, key: string) => d.players.find((p) => p.key === key);
const isHost = (d: GameData, who: Seat | null) => !!who && who.id === d.host.id;
const playing = (d: GameData) => d.phase === 'clue' || d.phase === 'guess' || d.phase === 'reveal';

function newKey(d: GameData, rand: () => number): string {
  for (;;) {
    let k = '';
    for (let i = 0; i < 6; i++) k += KEY_ALPHABET[Math.floor(rand() * KEY_ALPHABET.length)];
    if (!d.players.some((p) => p.key === k)) return k;
  }
}

const seated = (seat: Seat, key: string): Player => ({ id: seat.id, name: seat.name, picture: seat.picture, key, score: 0, given: 0 });

function changed(d: GameData, ctx: Ctx, patch: Partial<GameData>): Change {
  return { data: { ...d, ...patch, version: d.version + 1, updatedAt: ctx.now.toISOString() } };
}

function shuffled(n: number, rand: () => number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Deals the next card: the card and the deck left. */
function deal(deck: number[], rand: () => number): { card: number; deck: number[] } {
  const d = deck.length ? deck : shuffled(CARDS.length, rand);
  return { card: d[d.length - 1]!, deck: d.slice(0, -1) };
}

/** A new game in its lobby, the host seated. */
export function createGame(input: { code: string; host: Seat; ctx: Ctx }): GameData {
  const stamp = input.ctx.now.toISOString();
  const d: GameData = {
    code: input.code,
    host: { id: input.host.id, name: input.host.name, picture: input.host.picture },
    settings: { ...DEFAULT_SETTINGS },
    phase: 'lobby',
    game: 1,
    players: [],
    round: null,
    lastSeat: -1,
    history: [],
    deck: shuffled(CARDS.length, input.ctx.rand),
    deadline: null,
    version: 1,
    createdAt: stamp,
    updatedAt: stamp,
    unreported: [],
    retryAt: null,
  };
  d.players = [seated(input.host, input.host.key ?? newKey(d, input.ctx.rand))];
  return d;
}

// ---------- Coming and going ----------

/** Anyone signed in may join, at any time but once it's over: mid-game, they tune from the next round. */
export function join(d: GameData, who: Seat | null, ctx: Ctx): Change {
  if (!who) return { error: 'Sign in to play.' };
  if (byId(d, who.id)) return { data: d };
  if (d.phase === 'cancelled') return { error: 'This game has ended.' };
  if (d.players.length >= MAX_PLAYERS) return { error: `This game is full (${MAX_PLAYERS} players).` };
  return changed(d, ctx, { players: [...d.players, seated(who, who.key ?? newKey(d, ctx.rand))] });
}

export function leave(d: GameData, who: Seat | null, ctx: Ctx): Change {
  const p = byId(d, who?.id);
  if (!p) return { error: 'You’re not in this game.' };
  if (isHost(d, who)) return { error: 'You’re the host. End the game instead.' };
  return without(d, p, ctx);
}

/** The host takes someone out (they went home, or their phone died). */
export function kick(d: GameData, who: Seat | null, key: string, ctx: Ctx): Change {
  if (!isHost(d, who)) return { error: 'Only the host can do that.' };
  const p = byKey(d, key);
  if (!p) return { data: d };
  if (p.id === d.host.id) return { error: 'You can’t remove yourself. End the game instead.' };
  return without(d, p, ctx);
}

/** The game without one player, and whatever they were holding up moves on. */
function without(d: GameData, p: Player, ctx: Ctx): Change {
  const seat = d.players.indexOf(p);
  const players = d.players.filter((q) => q !== p);
  // Keep going round from the same place.
  const lastSeat = seat <= d.lastSeat ? d.lastSeat - 1 : d.lastSeat;
  let n: GameData = { ...d, players, lastSeat };
  if (!playing(n)) return changed(n, ctx, {});
  if (players.length < MIN_PLAYERS) return finish(n, ctx);
  const r = n.round!;
  if (n.phase === 'clue' && r.giver === p.key) return nextRound(n, ctx);
  if (n.phase === 'guess') {
    const needles = { ...r.needles };
    delete needles[p.key];
    n = { ...n, round: { ...r, tuners: r.tuners.filter((k) => k !== p.key), needles } };
    if (allLocked(n)) return reveal(n, ctx);
  }
  return changed(n, ctx, {});
}

export function setSettings(d: GameData, who: Seat | null, settings: Settings, ctx: Ctx): Change {
  if (!isHost(d, who)) return { error: 'Only the host can change the setup.' };
  if (d.phase !== 'lobby') return { error: 'The game has started.' };
  return changed(d, ctx, { settings });
}

// ---------- Rounds ----------

export function start(d: GameData, who: Seat | null, ctx: Ctx): Change {
  if (!isHost(d, who)) return { error: 'Only the host can start the game.' };
  if (d.phase !== 'lobby') return { error: 'The game has already started.' };
  if (d.players.length < MIN_PLAYERS) return { error: `Tuned In needs at least ${MIN_PLAYERS} players.` };
  const players = d.players.map((p) => ({ ...p, score: 0, given: 0 }));
  return nextRound({ ...d, players, history: [], round: null, lastSeat: -1 }, ctx);
}

/**
 * Who goes on the mic next: going round from the last person, the next one who has given
 * the fewest clues, so the room goes round once before anyone goes twice, and someone who
 * joined late takes their turn when the mic reaches their seat. Null once everyone has
 * given their clues.
 */
export function nextGiver(d: GameData): Player | null {
  if (d.history.length + (d.round && d.phase !== 'reveal' ? 1 : 0) >= MAX_ROUNDS) return null;
  const left = d.players.filter((p) => p.given < d.settings.cluesEach);
  if (!left.length) return null;
  const fewest = Math.min(...left.map((p) => p.given));
  const count = d.players.length;
  for (let i = 1; i <= count; i++) {
    const p = d.players[(((d.lastSeat + i) % count) + count) % count]!;
    if (p.given === fewest) return p;
  }
  return null;
}

/** The next person goes on the mic with a fresh channel, or the game ends. */
function nextRound(d: GameData, ctx: Ctx): Change {
  const giver = nextGiver(d);
  if (!giver) return finish(d, ctx);
  const { card, deck } = deal(d.deck, ctx.rand);
  const timer = d.settings.timer;
  return changed(d, ctx, {
    phase: 'clue',
    players: d.players.map((p) => (p === giver ? { ...p, given: p.given + 1 } : p)),
    lastSeat: d.players.indexOf(giver),
    deck,
    round: {
      n: d.history.length + 1,
      giver: giver.key,
      giverName: giver.name,
      card,
      signal: Math.floor(ctx.rand() * (DIAL_MAX + 1)),
      clue: null,
      tuners: [],
      needles: {},
      switches: 0,
    },
    deadline: timer === 'off' ? null : ctx.now.getTime() + TIMER_MS[timer].clue,
  });
}

const onMic = (d: GameData, who: Seat | null) => {
  const p = byId(d, who?.id);
  return !!p && !!d.round && d.round.giver === p.key;
};

/** The one on the mic switches to another channel (the signal stays where it is). */
export function switchChannel(d: GameData, who: Seat | null, ctx: Ctx): Change {
  if (d.phase !== 'clue' || !onMic(d, who)) return { error: 'Only the one on the mic can switch channels.' };
  const r = d.round!;
  if (r.switches >= SWITCHES) return { error: 'No more switches this round.' };
  const { card, deck } = deal(d.deck, ctx.rand);
  return changed(d, ctx, { deck, round: { ...r, card, switches: r.switches + 1 } });
}

/** The clue goes out, and everyone else here starts tuning. */
export function giveClue(d: GameData, who: Seat | null, text: string, ctx: Ctx): Change {
  if (d.phase !== 'clue' || !onMic(d, who)) return { error: 'It’s not your turn on the mic.' };
  if (/\d/.test(text)) return { error: 'No numbers in a clue: that’s too easy.' };
  const r = d.round!;
  const timer = d.settings.timer;
  return changed(d, ctx, {
    phase: 'guess',
    round: { ...r, clue: text, tuners: d.players.filter((p) => p.key !== r.giver).map((p) => p.key), needles: {} },
    deadline: timer === 'off' ? null : ctx.now.getTime() + TIMER_MS[timer].guess,
  });
}

const allLocked = (d: GameData) => !!d.round && d.round.tuners.every((k) => k in d.round!.needles);

/** A needle locked in. Once everyone tuning has locked in, the signal shows. */
export function tune(d: GameData, who: Seat | null, at: number, ctx: Ctx): Change {
  const p = byId(d, who?.id);
  if (d.phase !== 'guess' || !p || !d.round!.tuners.includes(p.key)) return { error: 'You’re not tuning this round.' };
  if (!Number.isInteger(at) || at < 0 || at > DIAL_MAX) return { error: 'That’s off the dial.' };
  const n = { ...d, round: { ...d.round!, needles: { ...d.round!.needles, [p.key]: at } } };
  if (allLocked(n)) return reveal(n, ctx);
  return changed(n, ctx, {});
}

/** Take your needle back to move it again, until everyone has locked in. */
export function unlock(d: GameData, who: Seat | null, ctx: Ctx): Change {
  const p = byId(d, who?.id);
  if (d.phase !== 'guess' || !p || !(p.key in d.round!.needles)) return { data: d };
  const needles = { ...d.round!.needles };
  delete needles[p.key];
  return changed(d, ctx, { round: { ...d.round!, needles } });
}

/** The host or the one on the mic shows the signal now, with whatever needles are in. */
export function revealNow(d: GameData, who: Seat | null, ctx: Ctx): Change {
  if (d.phase !== 'guess') return { error: 'There’s nothing to reveal.' };
  if (!isHost(d, who) && !onMic(d, who)) return { error: 'Only the host or the one on the mic can do that.' };
  return reveal(d, ctx);
}

/**
 * The signal shows: each locked needle scores by its band, and the one on the mic scores
 * the median of those. A needle that wasn't locked in doesn't count either way.
 */
function reveal(d: GameData, ctx: Ctx): Change {
  const r = d.round!;
  const needles: NeedleResult[] = r.tuners
    .filter((k) => k in r.needles)
    .map((k) => ({ key: k, name: byKey(d, k)?.name ?? '', at: r.needles[k]!, points: pointsFor(r.needles[k]!, r.signal) }));
  const giverPoints = medianUp(needles.map((x) => x.points));
  const gained = new Map(needles.map((x) => [x.key, x.points]));
  gained.set(r.giver, giverPoints);
  const result: RoundResult = { n: r.n, giver: r.giver, giverName: r.giverName, ...CARDS[r.card]!, clue: r.clue, signal: r.signal, needles, giverPoints };
  return changed(d, ctx, {
    phase: 'reveal',
    players: d.players.map((p) => ({ ...p, score: p.score + (gained.get(p.key) ?? 0) })),
    history: [...d.history, result],
    deadline: null,
  });
}

/** The one on the mic passes (or the host skips them): their turn is used, and the mic moves on. */
export function pass(d: GameData, who: Seat | null, ctx: Ctx): Change {
  if (d.phase !== 'clue') return { error: 'The clue is already out.' };
  if (!isHost(d, who) && !onMic(d, who)) return { error: 'Only the host or the one on the mic can do that.' };
  return nextRound(d, ctx);
}

/** After a reveal, the host or whoever's next on the mic starts the next round. */
export function next(d: GameData, who: Seat | null, ctx: Ctx): Change {
  if (d.phase !== 'reveal') return { error: 'The round isn’t over.' };
  const up = nextGiver(d);
  if (!isHost(d, who) && !(up && who && up.id === who.id)) return { error: 'The host or whoever’s next on the mic starts the next round.' };
  return nextRound(d, ctx);
}

/** This phase's clock ran out: a silent mic passes, and tuning ends with the needles that are in. */
export function timeout(d: GameData, ctx: Ctx): Change | null {
  if (d.deadline === null || ctx.now.getTime() < d.deadline) return null;
  if (d.phase === 'clue') return nextRound(d, ctx);
  if (d.phase === 'guess') return reveal(d, ctx);
  return null;
}

function finish(d: GameData, ctx: Ctx): Change {
  return changed(d, ctx, { phase: 'over', round: null, deadline: null });
}

/** After a game: everyone back to the lobby for another, with the same setup. */
export function again(d: GameData, who: Seat | null, ctx: Ctx): Change {
  if (!isHost(d, who)) return { error: 'Only the host can start another game.' };
  if (d.phase !== 'over' && d.phase !== 'cancelled') return { error: 'This game isn’t over.' };
  return changed(d, ctx, {
    phase: 'lobby',
    game: d.game + 1,
    players: d.players.map((p) => ({ ...p, score: 0, given: 0 })),
    round: null,
    lastSeat: -1,
    history: [],
    deadline: null,
  });
}

/** The host ends the game. */
export function cancel(d: GameData, who: Seat | null, ctx: Ctx): Change {
  if (!isHost(d, who)) return { error: 'Only the host can end the game.' };
  if (d.phase === 'over' || d.phase === 'cancelled') return { data: d };
  return changed(d, ctx, { phase: 'cancelled', deadline: null });
}

/** One message from a player's page, applied to the game. */
export function applyMessage(d: GameData, who: Seat | null, msg: ClientMessage, ctx: Ctx): Change {
  switch (msg.t) {
    case 'join':
      return join(d, who, ctx);
    case 'leave':
      return leave(d, who, ctx);
    case 'kick':
      return kick(d, who, msg.key, ctx);
    case 'settings':
      return setSettings(d, who, msg.settings, ctx);
    case 'start':
      return start(d, who, ctx);
    case 'clue':
      return giveClue(d, who, msg.text, ctx);
    case 'switch':
      return switchChannel(d, who, ctx);
    case 'tune':
      return tune(d, who, msg.at, ctx);
    case 'unlock':
      return unlock(d, who, ctx);
    case 'reveal':
      return revealNow(d, who, ctx);
    case 'pass':
      return pass(d, who, ctx);
    case 'next':
      return next(d, who, ctx);
    case 'again':
      return again(d, who, ctx);
    case 'cancel':
      return cancel(d, who, ctx);
  }
}

// ---------- What each person sees ----------

/**
 * The game as one person sees it: `userId` is who's looking (null when not signed in, or a
 * TV), `online` the account ids with the game open, `watching` how many connected aren't
 * playing. Before the reveal, only the one on the mic sees the signal, and nobody sees
 * anyone's needle but their own.
 */
export function view(d: GameData, userId: string | null, online: Set<string>, watching: number, nowMs: number): GameView {
  const me = userId ? byId(d, userId) : undefined;
  const r = d.round;
  const last = d.history.at(-1);
  const revealed = d.phase === 'reveal' && !!last && !!r && last.n === r.n;
  const tuning = d.phase === 'guess' && !!r;

  const players: PlayerView[] = d.players.map((p) => ({
    key: p.key,
    name: p.name,
    picture: p.picture,
    online: online.has(p.id),
    host: p.id === d.host.id,
    score: p.score,
    given: p.given,
    tuning: tuning && r!.tuners.includes(p.key),
    locked: tuning && p.key in r!.needles,
  }));

  let round: RoundView | null = null;
  if (r && (d.phase === 'clue' || d.phase === 'guess' || revealed)) {
    const mine = !!me && me.key === r.giver;
    round = {
      n: r.n,
      giver: r.giver,
      giverName: r.giverName,
      ...CARDS[r.card]!,
      clue: r.clue,
      signal: revealed || mine ? r.signal : null,
      needles: revealed ? last.needles : null,
      giverPoints: revealed ? last.giverPoints : null,
      switchesLeft: mine && d.phase === 'clue' ? SWITCHES - r.switches : null,
    };
  }

  const up = d.phase === 'reveal' ? nextGiver(d) : null;
  const inProgress = d.phase === 'clue' || d.phase === 'guess' ? 1 : 0;
  const toCome = d.players.reduce((n, p) => n + Math.max(0, d.settings.cluesEach - p.given), 0);

  return {
    code: d.code,
    phase: d.phase,
    game: d.game,
    host: !!userId && userId === d.host.id,
    hostName: d.host.name,
    settings: d.settings,
    players,
    you: me
      ? {
          key: me.key,
          onMic: !!r && r.giver === me.key && (d.phase === 'clue' || d.phase === 'guess'),
          tuning: tuning && r!.tuners.includes(me.key),
          needle: tuning ? (r!.needles[me.key] ?? null) : null,
        }
      : null,
    round,
    rounds: d.phase === 'lobby' ? d.players.length * d.settings.cluesEach : Math.min(MAX_ROUNDS, d.history.length + inProgress + toCome),
    next: up?.key ?? null,
    canNext: d.phase === 'reveal' && !!userId && (userId === d.host.id || up?.id === userId),
    timeLeft: d.deadline === null ? null : Math.max(0, d.deadline - nowMs),
    waiting: tuning ? r!.tuners.filter((k) => !(k in r!.needles)).length : 0,
    history: d.phase === 'over' ? d.history : null,
    watching,
  };
}
