/**
 * Clash of Quips' rules (docs/quips.md), as plain functions on its saved data, for a
 * Webecke Party room (activity.ts). Players are room seats, known by their seat key.
 *
 * A game is 1 or 2 rounds of duels, then the Grand Melee. In a round of duels every player
 * answers 2 prompts and each prompt goes to 2 players (a random circle: prompt i to the
 * i-th and next player). Then the duels are voted on one at a time, by everyone in the
 * room who isn't in it. In the Melee everyone answers one prompt and everyone votes.
 *
 * Every function returns a new object when something changed and the same one when
 * nothing did, as the room checks changes by identity. Nothing here mutates its input.
 */
import type { ActivityChange, ActivityCtx, ActivitySeat, Looking, Result } from '../party/activity';
import {
  AUDIENCE_GRACE_MS,
  BLANK,
  MAX_PLAYERS,
  MELEE_POINTS,
  MIN_PLAYERS,
  PACE_MS,
  SCORES_MS,
  TALLY_MS,
  UNHORSED_MIN_VOTES,
  UNHORSED_POINTS,
  VOTE_POINTS,
  tidyAnswer,
  type AnswerView,
  type BoutView,
  type ClientMessage,
  type GameView,
  type Phase,
  type Settings,
} from './online';
import { PROMPTS } from './prompts';

export interface QuipsPlayer {
  key: string;
  name: string;
  picture: string | null;
  /** Left the game. */
  gone: boolean;
}

/** One prompt and its answers: a duel (two writers) or the Grand Melee (everyone). */
export interface Bout {
  round: number;
  melee: boolean;
  prompt: string;
  /** Who writes for it (seat keys). */
  by: string[];
  /** Each writer's answer; null once writing closed without one (a blank scroll). Missing: not yet. */
  text: Record<string, string | null>;
  /** The answers' order on screen (writers' keys), shuffled when writing closes. Pages name answers by place in it. */
  order: string[];
  /** Each voter's vote (voter's seat key to writer's key). Votes for a struck or blank answer don't count. */
  votes: Record<string, string>;
  /** Writers whose answer the host struck. */
  struck: string[];
  /** The vote is in. */
  tallied: boolean;
}

export interface QuipsData {
  code: string;
  settings: Settings;
  players: QuipsPlayer[];
  phase: Phase;
  /** 1 and 2 are duels; settings.rounds + 1 is the Grand Melee. */
  round: number;
  /** This round's bouts, in the order they're shown. */
  bouts: Bout[];
  /** The bout on screen (vote and tally). */
  at: number;
  /** Bouts of earlier rounds. */
  past: Bout[];
  /** Prompts dealt for this game and not used yet. */
  deck: string[];
  deadline: number | null;
  /** Ended early, with too few players left: nobody wins. */
  ended: boolean;
}

// ---------- Helpers ----------

function shuffle<T>(list: readonly T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

const present = (d: QuipsData) => d.players.filter((p) => !p.gone);
const isMelee = (d: QuipsData) => d.round > d.settings.rounds;
const now = (ctx: ActivityCtx) => ctx.now.getTime();
const pace = (d: QuipsData) => PACE_MS[d.settings.pace];

/** An answer that stands: written, and not struck. Only these get votes. */
export const stands = (b: Bout, writer: string) => typeof b.text[writer] === 'string' && !b.struck.includes(writer);

/** The votes that count: for an answer that stands, and not for the voter's own. */
export function countedVotes(b: Bout): [string, string][] {
  return Object.entries(b.votes).filter(([voter, writer]) => voter !== writer && b.by.includes(writer) && stands(b, writer));
}

export interface BoutScore {
  votes: number;
  voters: string[];
  points: number;
  unhorsed: boolean;
}

/** What each writer scored in a bout, once its vote is in. */
export function scoreBout(b: Bout): Record<string, BoutScore> {
  const per = b.melee ? MELEE_POINTS : VOTE_POINTS[Math.min(b.round, VOTE_POINTS.length) - 1]!;
  const counted = countedVotes(b);
  const out: Record<string, BoutScore> = {};
  for (const w of b.by) {
    const voters = counted.filter(([, to]) => to === w).map(([v]) => v);
    out[w] = { votes: voters.length, voters, points: voters.length * per, unhorsed: false };
  }
  if (!b.melee && b.by.length === 2 && b.by.every((w) => stands(b, w))) {
    const [a, z] = b.by as [string, string];
    const sweep = out[a]!.votes === 0 ? z : out[z]!.votes === 0 ? a : null;
    if (sweep && out[sweep]!.votes >= UNHORSED_MIN_VOTES) {
      out[sweep]!.unhorsed = true;
      out[sweep]!.points += UNHORSED_POINTS[Math.min(b.round, UNHORSED_POINTS.length) - 1]!;
    }
  }
  return out;
}

/** Everyone's score: every bout whose vote is in. */
export function scores(d: QuipsData): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(d.players.map((p) => [p.key, 0]));
  for (const b of [...d.past, ...d.bouts]) {
    if (!b.tallied) continue;
    for (const [w, s] of Object.entries(scoreBout(b))) out[w] = (out[w] ?? 0) + s.points;
  }
  return out;
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * A round of duels for these players: a random circle, prompt i to the i-th and next
 * player, so everyone answers 2. `avoid` are last round's pairs: of a few circles, the one
 * keeping fewest of them. Shown evens first, then odds, so the same player isn't in two
 * duels in a row where that can be done.
 */
function pairUp(keys: string[], avoid: Set<string>, rand: () => number): [string, string][] {
  let best: string[] = shuffle(keys, rand);
  const repeats = (c: string[]) => c.filter((k, i) => avoid.has(pairKey(k, c[(i + 1) % c.length]!))).length;
  for (let tries = 0; tries < 30 && avoid.size > 0 && repeats(best) > 0; tries++) {
    const c = shuffle(keys, rand);
    if (repeats(c) < repeats(best)) best = c;
  }
  const pairs = best.map((k, i) => [k, best[(i + 1) % best.length]!] as [string, string]);
  const evens = pairs.filter((_, i) => i % 2 === 0);
  const odds = pairs.filter((_, i) => i % 2 === 1);
  return [...evens, ...odds];
}

// ---------- The game ----------

export function createGame(input: { code: string; players: ActivitySeat[]; settings: Settings }, ctx: ActivityCtx): ActivityChange<QuipsData> {
  const { players, settings } = input;
  if (players.length < MIN_PLAYERS) return { error: `Clash of Quips needs at least ${MIN_PLAYERS} players.` };
  if (players.length > MAX_PLAYERS) return { error: `Clash of Quips takes at most ${MAX_PLAYERS} players.` };
  const need = settings.rounds * players.length + 1;
  const d: QuipsData = {
    code: input.code,
    settings,
    players: players.map((p) => ({ key: p.key, name: p.name, picture: p.picture, gone: false })),
    phase: 'write',
    round: 0,
    bouts: [],
    at: 0,
    past: [],
    deck: shuffle(PROMPTS, ctx.rand).slice(0, need),
    deadline: null,
    ended: false,
  };
  return { data: startRound(d, ctx) };
}

/** The next round: deals its prompts and opens writing. */
function startRound(d: QuipsData, ctx: ActivityCtx): QuipsData {
  const round = d.round + 1;
  const past = [...d.past, ...d.bouts];
  const keys = present(d).map((p) => p.key);
  const melee = round > d.settings.rounds;
  const deck = [...d.deck];
  const bout = (by: string[]): Bout => ({ round, melee, prompt: deck.shift() ?? PROMPTS[0]!, by, text: {}, order: [], votes: {}, struck: [], tallied: false });
  let bouts: Bout[];
  if (melee) bouts = [bout(keys)];
  else {
    const before = new Set(d.bouts.filter((b) => !b.melee).map((b) => pairKey(b.by[0]!, b.by[1]!)));
    bouts = pairUp(keys, before, ctx.rand).map((pair) => bout(pair));
  }
  const ms = melee ? pace(d).meleeWrite : pace(d).write;
  return { ...d, round, past, bouts, at: 0, deck, phase: 'write', deadline: now(ctx) + ms };
}

/** A player's own bouts this round, in the order their prompts are listed to them. */
export const boutsOf = (d: QuipsData, key: string) => d.bouts.filter((b) => b.by.includes(key));

const allWritten = (d: QuipsData) => present(d).every((p) => boutsOf(d, p.key).every((b) => b.text[p.key] !== undefined));

/** Writing closes: missing answers become blank, each bout's answers are shuffled, and the first vote opens. */
function closeWriting(d: QuipsData, ctx: ActivityCtx): QuipsData {
  const bouts = d.bouts.map((b) => ({
    ...b,
    text: Object.fromEntries(b.by.map((k) => [k, b.text[k] ?? null])),
    order: shuffle(b.by, ctx.rand),
  }));
  return openVote({ ...d, bouts }, 0, ctx);
}

function openVote(d: QuipsData, at: number, ctx: ActivityCtx): QuipsData {
  const b = d.bouts[at]!;
  // Nothing standing to vote for: straight to its result.
  if (!b.by.some((w) => stands(b, w))) return tally({ ...d, at }, ctx);
  const ms = b.melee ? pace(d).meleeVote : pace(d).vote;
  return { ...d, at, phase: 'vote', deadline: now(ctx) + ms };
}

function tally(d: QuipsData, ctx: ActivityCtx): QuipsData {
  const bouts = d.bouts.map((b, i) => (i === d.at ? { ...b, tallied: true } : b));
  return { ...d, bouts, phase: 'tally', deadline: now(ctx) + TALLY_MS };
}

/** After a duel's result: the next duel, the scores, or (after the Melee) the end. */
function afterTally(d: QuipsData, ctx: ActivityCtx): QuipsData {
  if (d.at + 1 < d.bouts.length) return openVote(d, d.at + 1, ctx);
  if (isMelee(d)) return { ...d, phase: 'over', deadline: null };
  return { ...d, phase: 'scores', deadline: now(ctx) + SCORES_MS };
}

/** Who may vote on the bout on screen, of the players (the audience may too, but the rules can't wait for them). */
const playerVoters = (d: QuipsData, b: Bout) => present(d).filter((p) => b.melee || !b.by.includes(p.key));

/** Every player who may vote has a vote that counts: the audience gets a few seconds more. */
function maybeHurry(d: QuipsData, ctx: ActivityCtx): QuipsData {
  const b = d.bouts[d.at]!;
  const voters = playerVoters(d, b);
  if (voters.length === 0) return d;
  const counted = new Set(countedVotes(b).map(([v]) => v));
  if (!voters.every((p) => counted.has(p.key))) return d;
  const soon = now(ctx) + AUDIENCE_GRACE_MS;
  return d.deadline !== null && d.deadline <= soon ? d : { ...d, deadline: soon };
}

function endEarly(d: QuipsData): QuipsData {
  return { ...d, phase: 'over', deadline: null, ended: true };
}

export function applyMessage(d: QuipsData, from: { seat: string; host: boolean }, msg: ClientMessage, ctx: ActivityCtx): ActivityChange<QuipsData> {
  if (d.phase === 'over') return { error: 'This game is over.' };
  switch (msg.t) {
    case 'answer': {
      if (d.phase !== 'write') return { error: 'Writing is over for this round.' };
      const me = d.players.find((p) => p.key === from.seat && !p.gone);
      if (!me) return { error: 'You’re not playing this game. You can vote on the duels.' };
      const b = boutsOf(d, me.key)[msg.prompt];
      if (!b) return { error: 'That isn’t one of your prompts.' };
      if (b.text[me.key] !== undefined) return { error: 'You’ve sent that one already.' };
      const text = tidyAnswer(msg.text);
      if (!text) return { error: 'Write an answer first.' };
      const bouts = d.bouts.map((x) => (x === b ? { ...x, text: { ...x.text, [me.key]: text } } : x));
      const n = { ...d, bouts };
      return { data: allWritten(n) ? closeWriting(n, ctx) : n };
    }
    case 'vote': {
      if (d.phase !== 'vote') return { error: 'There’s nothing to vote on right now.' };
      const b = d.bouts[d.at]!;
      if (!b.melee && b.by.includes(from.seat)) return { error: 'This is your duel. Everyone else votes on it.' };
      const writer = b.order[msg.i];
      if (!writer) return { error: 'There’s no such answer.' };
      if (writer === from.seat) return { error: 'You can’t vote for your own answer.' };
      if (!stands(b, writer)) return { error: b.struck.includes(writer) ? 'The host struck that answer.' : 'That scroll was blank.' };
      if (b.votes[from.seat] === writer) return { data: d };
      const bouts = d.bouts.map((x) => (x === b ? { ...x, votes: { ...x.votes, [from.seat]: writer } } : x));
      return { data: maybeHurry({ ...d, bouts }, ctx) };
    }
    case 'strike': {
      if (!from.host) return { error: 'Only the host can strike an answer.' };
      if (d.phase !== 'vote' && d.phase !== 'tally') return { error: 'There’s no answer on screen to strike.' };
      const b = d.bouts[d.at]!;
      const writer = b.order[msg.i];
      if (!writer) return { error: 'There’s no such answer.' };
      if (b.text[writer] === null) return { error: 'That scroll was blank already.' };
      if (b.struck.includes(writer) === msg.on) return { data: d };
      const struck = msg.on ? [...b.struck, writer] : b.struck.filter((k) => k !== writer);
      const bouts = d.bouts.map((x) => (x === b ? { ...x, struck } : x));
      // Struck mid-vote: anyone who voted for it gets a moment to vote again.
      const deadline = d.phase === 'vote' && msg.on && d.deadline !== null ? Math.max(d.deadline, now(ctx) + 8000) : d.deadline;
      return { data: { ...d, bouts, deadline } };
    }
    case 'next': {
      if (!from.host) return { error: 'Only the host can move things on.' };
      if (d.phase === 'tally') return { data: afterTally(d, ctx) };
      if (d.phase === 'scores') return { data: startRound(d, ctx) };
      return { error: 'That waits for the timer.' };
    }
  }
}

/** The clock ran out: whatever phase it is moves on. */
export function timeout(d: QuipsData, ctx: ActivityCtx): ActivityChange<QuipsData> | null {
  if (d.deadline === null || now(ctx) < d.deadline) return null;
  switch (d.phase) {
    case 'write':
      return { data: closeWriting(d, ctx) };
    case 'vote':
      return { data: tally(d, ctx) };
    case 'tally':
      return { data: afterTally(d, ctx) };
    case 'scores':
      return { data: startRound(d, ctx) };
    case 'over':
      return null;
  }
}

/** A player leaves: they're out, their unanswered prompts go blank, and too few left ends it. */
export function leave(d: QuipsData, key: string, ctx: ActivityCtx): ActivityChange<QuipsData> {
  const p = d.players.find((x) => x.key === key);
  if (!p || p.gone || d.phase === 'over') return { data: d };
  let n: QuipsData = { ...d, players: d.players.map((x) => (x === p ? { ...x, gone: true } : x)) };
  if (present(n).length < 2) return { data: endEarly(n) };
  if (n.phase === 'write') {
    n = { ...n, bouts: n.bouts.map((b) => (b.by.includes(key) && b.text[key] === undefined ? { ...b, text: { ...b.text, [key]: null } } : b)) };
    if (allWritten(n)) n = closeWriting(n, ctx);
  } else if (n.phase === 'vote') n = maybeHurry(n, ctx);
  return { data: n };
}

export function result(d: QuipsData): Result | null {
  if (d.phase !== 'over') return null;
  if (d.ended) return { winners: [] };
  const s = scores(d);
  const here = present(d);
  const top = Math.max(0, ...here.map((p) => s[p.key] ?? 0));
  return { winners: top > 0 ? here.filter((p) => s[p.key] === top).map((p) => p.key) : [] };
}

// ---------- What each page sees ----------

function boutView(d: QuipsData, b: Bout, seat: string | null, reveal: boolean): BoutView {
  const score = reveal ? scoreBout(b) : null;
  const top = score ? Math.max(0, ...Object.values(score).map((s) => s.votes)) : 0;
  const counted = countedVotes(b);
  const answers: AnswerView[] = b.order.map((w, i) => {
    const text = b.text[w];
    const a: AnswerView = { i, text: typeof text === 'string' ? text : BLANK, blank: typeof text !== 'string', struck: b.struck.includes(w), mine: w === seat };
    if (score) {
      const p = d.players.find((x) => x.key === w)!;
      const s = score[w]!;
      Object.assign(a, {
        by: { key: p.key, name: p.name, picture: p.picture },
        votes: s.votes,
        voters: s.voters,
        points: s.points,
        won: top > 0 && s.votes === top,
        unhorsed: s.unhorsed,
      });
    }
    return a;
  });
  const inIt = !!seat && !b.melee && b.by.includes(seat);
  const mineCounts = seat ? counted.find(([v]) => v === seat)?.[1] : undefined;
  const canVote = !reveal && !!seat && !inIt && b.order.some((w) => w !== seat && stands(b, w));
  const sameRound = d.bouts.includes(b) ? d.bouts : [b];
  return {
    round: b.round,
    melee: b.melee,
    n: sameRound.indexOf(b) + 1,
    of: sameRound.length,
    prompt: b.prompt,
    answers,
    voted: counted.length,
    inIt,
    canVote,
    yourVote: mineCounts ? b.order.indexOf(mineCounts) : null,
  };
}

export function view(d: QuipsData, looking: Looking): GameView {
  const seat = looking.seat;
  const me = seat ? d.players.find((p) => p.key === seat) : undefined;
  const playing = !!me && !me.gone;
  const s = scores(d);
  const writing = d.phase === 'write';
  const shown = d.phase === 'vote' || d.phase === 'tally' ? d.bouts[d.at] : d.phase === 'over' && !d.ended ? d.bouts.at(-1) : undefined;
  return {
    phase: d.phase,
    round: d.round,
    rounds: d.settings.rounds,
    melee: isMelee(d),
    settings: d.settings,
    players: d.players.map((p) => {
      const mine = writing ? boutsOf(d, p.key) : [];
      return { key: p.key, name: p.name, picture: p.picture, score: s[p.key] ?? 0, gone: p.gone, done: mine.filter((b) => b.text[p.key] !== undefined).length, of: mine.length };
    }),
    playing,
    audience: !!seat && !me,
    host: !!seat && looking.host.key === seat,
    // While writing, a player gets their own prompts and nothing of anyone else's.
    mine:
      writing && playing
        ? boutsOf(d, seat!).map((b) => ({ prompt: b.prompt, answer: typeof b.text[seat!] === 'string' ? (b.text[seat!] as string) : b.text[seat!] === null ? BLANK : null }))
        : null,
    bout: shown && (d.phase !== 'over' || shown.tallied) ? boutView(d, shown, seat, shown.tallied) : null,
    timeLeft: d.deadline === null ? null : Math.max(0, d.deadline - looking.now),
    ended: d.ended,
  };
}
