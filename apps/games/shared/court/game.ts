/**
 * One Kangaroo Court game: its rules as plain functions on the saved game. Online, the
 * venue (worker/court/) keeps the data and the WebSockets and runs these. Tests drive
 * whole games without Cloudflare. No React.
 *
 * The game goes: lobby (people join, the host sets it up) → round 1 → round 2 → round 3 →
 * over. Rounds 1 and 2 are **cases**: each player is dealt two prompts, each prompt to two
 * players, so everyone faces two others. Everyone writes (`write`), then each case goes to
 * the jury, everyone else (`vote`), and is decided (`reveal`): points split by the share of
 * votes, a bonus when every vote goes one way (Case Closed), nothing for two of the same
 * answer (a mistrial), and everything to the one who answered when the other didn't. After
 * each round, the standings (`scores`). Round 3, **closing arguments**, is one prompt for
 * everyone; each juror hands out three votes among the others' answers.
 *
 * People not playing who are known (signed in, or a guest's phone) may vote too, from the
 * gallery. A TV connects as nobody, so it can't.
 *
 * Every function takes `ctx` (the time, and a source of randomness, so tests can fix it)
 * and returns the changed game or why the change isn't allowed. Nothing here sends: the
 * host works out what each person sees with `view`.
 */
import {
  CASE_CLOSED_BONUS,
  CASE_POINTS,
  CLOSING_VOTES,
  CLOSING_VOTE_POINTS,
  DEFAULT_SETTINGS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  TIMES,
  promptsNeeded,
  type CaseView,
  type ClientMessage,
  type ClosingView,
  type GameView,
  type Phase,
  type PlayerView,
  type Settings,
  type Task,
  type Verdict,
} from './online';
import { CASES, CLOSINGS, FIFTH_LINES } from './prompts';

export interface Seat {
  /** The person's account id, or a guest phone's (`guest:…`). Never sent to pages. */
  id: string;
  name: string;
  picture: string | null;
}

export interface Player extends Seat {
  /** The name pages know them by. */
  key: string;
  score: number;
  /** Points won this round. */
  gained: number;
}

export interface Answer {
  text: string;
  /** Judge Roo wrote it: worth half. */
  fifth: boolean;
}

export interface Case {
  prompt: string;
  /** The two players, by key. */
  keys: [string, string];
  answers: [Answer | null, Answer | null];
  /** The votes, by voter id (players and the gallery alike). */
  votes: Record<string, 0 | 1>;
  verdict: Verdict | null;
}

export interface Closing {
  prompt: string;
  /** Each player's answer, by key. */
  answers: Record<string, Answer>;
  /** The answers' keys, in the order shown (made up once writing ends). */
  order: string[];
  /** Each voter's votes on each answer in `order`, by voter id. */
  votes: Record<string, number[]>;
  result: { votes: number[]; points: number[] } | null;
}

export interface GameData {
  code: string;
  host: Seat;
  settings: Settings;
  phase: Phase;
  /** 0 in the lobby, then 1–3. */
  round: number;
  /** Games played with this code, counting this one. */
  game: number;
  players: Player[];
  /** This round's cases (rounds 1 and 2), in the order the jury hears them. */
  cases: Case[];
  /** The case being voted on or decided. */
  index: number;
  closing: Closing | null;
  /** Prompts this code has used, so another game doesn't repeat them. */
  used: string[];
  /** When this part's clock runs out (ms since 1970), or null. */
  deadline: number | null;
  winners: string[] | null;
  /** Counts every change, so the database's copy is never overwritten by an older one. */
  version: number;
  createdAt: string;
  updatedAt: string;
  /** Kangaroo Court keeps no records; the venue expects the list. */
  unreported: never[];
  retryAt: number | null;
}

export interface Ctx {
  now: Date;
  /** A number from 0 up to (not including) 1. */
  rand: () => number;
}

export type Change = { data: GameData } | { error: string };

const KEY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
/** How many used prompts a code remembers. */
const USED_KEPT = 600;

const byId = (d: GameData, id: string | undefined | null) => (id ? d.players.find((p) => p.id === id) : undefined);
const isHost = (d: GameData, who: Seat | null) => !!who && who.id === d.host.id;
const isGuest = (who: Seat) => who.id.startsWith('guest:');
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);

/** Two answers are the same joke if they match ignoring case, spaces and punctuation. */
export const sameAnswer = (a: string, b: string) => {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  return norm(a) === norm(b);
};

export function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function newKey(d: GameData, rand: () => number): string {
  for (;;) {
    let k = '';
    for (let i = 0; i < 6; i++) k += KEY_ALPHABET[Math.floor(rand() * KEY_ALPHABET.length)];
    if (!d.players.some((p) => p.key === k)) return k;
  }
}

function changed(d: GameData, ctx: Ctx, patch: Partial<GameData>): Change {
  return { data: { ...d, ...patch, version: d.version + 1, updatedAt: ctx.now.toISOString() } };
}

const seat = (who: Seat, key: string, name = who.name): Player => ({ id: who.id, name, picture: who.picture, key, score: 0, gained: 0 });

/** A new game in its lobby, the host in the first seat. */
export function createGame(input: { code: string; host: Seat; ctx: Ctx }): GameData {
  const stamp = input.ctx.now.toISOString();
  const d: GameData = {
    code: input.code,
    host: input.host,
    settings: { ...DEFAULT_SETTINGS, house: [] },
    phase: 'lobby',
    round: 0,
    game: 1,
    players: [],
    cases: [],
    index: 0,
    closing: null,
    used: [],
    deadline: null,
    winners: null,
    version: 1,
    createdAt: stamp,
    updatedAt: stamp,
    unreported: [],
    retryAt: null,
  };
  return { ...d, players: [seat(input.host, newKey(d, input.ctx.rand))] };
}

/** Takes a seat in the lobby. Someone not signed in gives a name. */
export function join(d: GameData, who: Seat | null, name: string | null, ctx: Ctx): Change {
  if (!who) return { error: 'Sign in, or open the game on your own phone, to play.' };
  const guest = isGuest(who);
  const shown = guest ? name : who.name;
  const me = byId(d, who.id);
  if (me) {
    // A guest can fix their name while the game is in its lobby.
    if (!guest || !shown || shown === me.name || d.phase !== 'lobby') return { data: d };
    if (d.players.some((p) => p !== me && p.name.toLowerCase() === shown.toLowerCase())) return { error: `Someone here is already ${shown}. Pick another name.` };
    return changed(d, ctx, { players: d.players.map((p) => (p === me ? { ...p, name: shown } : p)) });
  }
  if (d.phase !== 'lobby') return { error: 'Court is already in session. You can vote from the gallery.' };
  if (d.players.length >= MAX_PLAYERS) return { error: `The court is full (${MAX_PLAYERS} players). You can vote from the gallery.` };
  if (!shown) return { error: 'Give a name to play.' };
  if (guest && d.players.some((p) => p.name.toLowerCase() === shown.toLowerCase())) return { error: `Someone here is already ${shown}. Pick another name.` };
  return changed(d, ctx, { players: [...d.players, seat(who, newKey(d, ctx.rand), shown)] });
}

export function leave(d: GameData, who: Seat | null, ctx: Ctx): Change {
  const me = byId(d, who?.id);
  if (!me) return { data: d };
  if (isHost(d, who)) return { error: 'You’re the host. End the game instead.' };
  if (d.phase !== 'lobby') return { error: 'The game has started. Stay on the stand!' };
  return changed(d, ctx, { players: d.players.filter((p) => p !== me) });
}

export function kick(d: GameData, who: Seat | null, key: string, ctx: Ctx): Change {
  if (!isHost(d, who)) return { error: 'Only the host can do that.' };
  if (d.phase !== 'lobby') return { error: 'Only in the lobby.' };
  const p = d.players.find((x) => x.key === key);
  if (!p) return { data: d };
  if (p.id === d.host.id) return { error: 'You can’t remove yourself.' };
  return changed(d, ctx, { players: d.players.filter((x) => x !== p) });
}

export function setSettings(d: GameData, who: Seat | null, settings: Settings, ctx: Ctx): Change {
  if (!isHost(d, who)) return { error: 'Only the host can change the setup.' };
  if (d.phase !== 'lobby') return { error: 'The game has started.' };
  return changed(d, ctx, { settings });
}

/** Why the game can't start yet, or null. */
export function startProblem(n: number, settings: Settings): string | null {
  if (n < MIN_PLAYERS) return `It takes at least ${MIN_PLAYERS} players. ${MIN_PLAYERS - n} more to go.`;
  const need = promptsNeeded(n);
  if (settings.houseOnly && settings.house.length < need)
    return `With only your own prompts, ${n} players need ${need}. Add ${need - settings.house.length} more, or mix in Judge Roo’s.`;
  return null;
}

export function start(d: GameData, who: Seat | null, ctx: Ctx): Change {
  if (!isHost(d, who)) return { error: 'Only the host can start.' };
  if (d.phase !== 'lobby') return { error: 'It has started already.' };
  const problem = startProblem(d.players.length, d.settings);
  if (problem) return { error: problem };
  return beginRound(d, 1, ctx);
}

/**
 * Prompts for a round: the host's mixed in with the built-in ones (about half and half
 * while both last), or only the host's. Prompts this code has used come last.
 */
function draw(d: GameData, count: number, closing: boolean, rand: () => number): { prompts: string[]; used: string[] } {
  const used = new Set(d.used);
  const house = d.settings.house;
  const builtIn = closing ? CLOSINGS : CASES;
  const fresh = (list: readonly string[]) => shuffle(list.filter((p) => !used.has(p)), rand);
  let mine = fresh(house);
  let theirs = d.settings.houseOnly ? [] : fresh(builtIn);
  const prompts: string[] = [];
  while (prompts.length < count) {
    if (mine.length === 0 && theirs.length === 0) {
      // Everything's been used: start over, still skipping this round's.
      mine = shuffle(house.filter((p) => !prompts.includes(p)), rand);
      theirs = d.settings.houseOnly ? [] : shuffle(builtIn.filter((p) => !prompts.includes(p)), rand);
      used.clear();
      if (mine.length === 0 && theirs.length === 0) break;
    }
    const fromMine = mine.length > 0 && (theirs.length === 0 || rand() < 0.5);
    prompts.push((fromMine ? mine : theirs).shift()!);
  }
  const all = [...used, ...prompts];
  return { prompts, used: all.slice(-USED_KEPT) };
}

function beginRound(d: GameData, round: number, ctx: Ctx): Change {
  const times = TIMES[d.settings.pace];
  const players = d.players.map((p) => ({ ...p, gained: 0 }));
  const base = { players, round, phase: 'write' as const, index: 0, winners: null };
  if (round === 3) {
    const { prompts, used } = draw(d, 1, true, ctx.rand);
    const closing: Closing = { prompt: prompts[0] ?? 'Why should you win this game?', answers: {}, order: [], votes: {}, result: null };
    return changed(d, ctx, { ...base, cases: [], closing, used, deadline: ctx.now.getTime() + times.closingWrite * 1000 });
  }
  // Seat everyone round a table: each faces the person on either side, so everyone has two cases.
  const ring = shuffle(players.map((p) => p.key), ctx.rand);
  const { prompts, used } = draw(d, ring.length, false, ctx.rand);
  const cases = shuffle(
    ring.map((k, i): Case => {
      const pair: [string, string] = ctx.rand() < 0.5 ? [k, ring[(i + 1) % ring.length]!] : [ring[(i + 1) % ring.length]!, k];
      return { prompt: prompts[i]!, keys: pair, answers: [null, null], votes: {}, verdict: null };
    }),
    ctx.rand,
  );
  return changed(d, ctx, { ...base, cases, closing: null, used, deadline: ctx.now.getTime() + times.write * 1000 });
}

/** A player's answers to write this round. */
export function tasksFor(d: GameData, key: string): Task[] {
  if (d.round === 3 && d.closing) {
    const a = d.closing.answers[key];
    return [{ id: 0, prompt: d.closing.prompt, answer: a?.text ?? null, fifth: false }];
  }
  return d.cases.flatMap((c, id) => {
    const side = c.keys.indexOf(key);
    if (side < 0) return [];
    const a = c.answers[side];
    return [{ id, prompt: c.prompt, answer: a?.text ?? null, fifth: a?.fifth ?? false }];
  });
}

const doneWriting = (d: GameData, key: string) => tasksFor(d, key).every((t) => t.answer !== null);

function setAnswer(d: GameData, who: Seat | null, task: number, answer: Answer, ctx: Ctx): Change {
  if (d.phase !== 'write') return { error: 'It’s not time to write.' };
  const me = byId(d, who?.id);
  if (!me) return { error: 'You’re not on the stand this game.' };
  let next: GameData;
  if (d.round === 3 && d.closing) {
    if (task !== 0) return { error: 'That’s not one of yours.' };
    next = { ...d, closing: { ...d.closing, answers: { ...d.closing.answers, [me.key]: answer } } };
  } else {
    const c = d.cases[task];
    const side = c ? c.keys.indexOf(me.key) : -1;
    if (!c || side < 0) return { error: 'That’s not one of yours.' };
    const answers: Case['answers'] = side === 0 ? [answer, c.answers[1]] : [c.answers[0], answer];
    next = { ...d, cases: d.cases.map((x, i) => (i === task ? { ...c, answers } : x)) };
  }
  if (d.players.every((p) => doneWriting(next, p.key))) return endWriting(next, ctx);
  return changed(next, ctx, {});
}

/** Sends (or changes) an answer while writing. */
export function answer(d: GameData, who: Seat | null, task: number, text: string, ctx: Ctx): Change {
  return setAnswer(d, who, task, { text, fifth: false }, ctx);
}

/** Pleads the Fifth: Judge Roo answers for you, for half the points. Not in closing arguments. */
export function pleadFifth(d: GameData, who: Seat | null, task: number, ctx: Ctx): Change {
  if (d.round === 3) return { error: 'No pleading the Fifth in closing arguments. Say something!' };
  const other = d.cases[task]?.answers.find((a) => a !== null)?.text;
  const lines = FIFTH_LINES.filter((l) => !other || !sameAnswer(l, other));
  const text = lines[Math.floor(ctx.rand() * lines.length)]!;
  return setAnswer(d, who, task, { text, fifth: true }, ctx);
}

function endWriting(d: GameData, ctx: Ctx): Change {
  if (d.round === 3 && d.closing) {
    const order = shuffle(Object.keys(d.closing.answers).filter((k) => d.players.some((p) => p.key === k)), ctx.rand);
    const closing = { ...d.closing, order };
    if (order.length < 2) return decideClosing({ ...d, closing }, ctx);
    return changed(d, ctx, { closing, phase: 'vote', deadline: ctx.now.getTime() + TIMES[d.settings.pace].closingVote * 1000 });
  }
  return openCase(d, 0, ctx);
}

/**
 * The next case for the jury, from `i`. One nobody answered is skipped; one with a no-show
 * or two of the same answer is decided at once. After the last, the standings.
 */
function openCase(d: GameData, i: number, ctx: Ctx): Change {
  const times = TIMES[d.settings.pace];
  for (; i < d.cases.length; i++) {
    const c = d.cases[i]!;
    const [a, b] = c.answers;
    if (!a && !b) continue;
    if (!a || !b || sameAnswer(a.text, b.text)) return decideCase({ ...d, index: i }, ctx);
    return changed(d, ctx, { phase: 'vote', index: i, deadline: ctx.now.getTime() + times.vote * 1000 });
  }
  return changed(d, ctx, { phase: 'scores', deadline: ctx.now.getTime() + times.scores * 1000 });
}

/** The players who judge this case: everyone but its two. */
const jurors = (d: GameData, c: Case) => d.players.filter((p) => !c.keys.includes(p.key));

export function vote(d: GameData, who: Seat | null, pick: 0 | 1, ctx: Ctx): Change {
  if (d.phase !== 'vote' || d.round === 3) return { error: 'There’s nothing to vote on right now.' };
  if (!who) return { error: 'Open the game on your own phone to vote.' };
  const c = d.cases[d.index]!;
  const me = byId(d, who.id);
  if (me && c.keys.includes(me.key)) return { error: 'You can’t vote on your own case.' };
  const next = { ...d, cases: d.cases.map((x, i) => (i === d.index ? { ...c, votes: { ...c.votes, [who.id]: pick } } : x)) };
  const updated = next.cases[d.index]!;
  if (jurors(next, updated).every((p) => updated.votes[p.id] !== undefined)) return decideCase(next, ctx);
  return changed(next, ctx, {});
}

/** Points for one answer: its share of the case's points (halved for the Fifth). */
const scored = (points: number, fifth: boolean) => (fifth ? Math.round(points / 2) : Math.round(points));

/** Works out a case: votes, points, Case Closed, a mistrial or a no-show. */
export function verdictOf(d: GameData, c: Case): Verdict {
  const round = d.round === 2 ? 2 : 1;
  const [a, b] = c.answers;
  const keys = c.keys;
  const fifth: [boolean, boolean] = [a?.fifth ?? false, b?.fifth ?? false];
  const empty = { keys, fifth, jury: [[], []] as [string[], string[]], gallery: [0, 0] as [number, number] };
  if (!a || !b) {
    const points: [number, number] = [a ? scored(CASE_POINTS[round], fifth[0]) : 0, b ? scored(CASE_POINTS[round], fifth[1]) : 0];
    return { ...empty, points, closed: null, mistrial: false, noShow: true };
  }
  if (sameAnswer(a.text, b.text)) return { ...empty, points: [0, 0], closed: null, mistrial: true, noShow: false };
  const jury: [string[], string[]] = [[], []];
  const gallery: [number, number] = [0, 0];
  for (const [voter, side] of Object.entries(c.votes)) {
    const p = byId(d, voter);
    if (p) jury[side].push(p.key);
    else gallery[side]++;
  }
  const counts = [jury[0].length + gallery[0], jury[1].length + gallery[1]];
  const total = counts[0]! + counts[1]!;
  const closed = total >= 2 && counts[0] === total ? 0 : total >= 2 && counts[1] === total ? 1 : null;
  const points = [0, 1].map((s) => {
    if (total === 0) return 0;
    const share = (CASE_POINTS[round] * counts[s]!) / total + (closed === s ? CASE_CLOSED_BONUS[round] : 0);
    return scored(share, fifth[s]!);
  }) as [number, number];
  return { keys, fifth, jury, gallery, points, closed, mistrial: false, noShow: false };
}

function decideCase(d: GameData, ctx: Ctx): Change {
  const c = d.cases[d.index]!;
  const verdict = verdictOf(d, c);
  const players = d.players.map((p) => {
    const side = c.keys.indexOf(p.key);
    return side < 0 ? p : { ...p, score: p.score + verdict.points[side]!, gained: p.gained + verdict.points[side]! };
  });
  return changed(d, ctx, {
    players,
    cases: d.cases.map((x, i) => (i === d.index ? { ...c, verdict } : x)),
    phase: 'reveal',
    deadline: ctx.now.getTime() + TIMES[d.settings.pace].reveal * 1000,
  });
}

/** Closing arguments: hands out your three votes (all of them, each time), none on your own. */
export function castVotes(d: GameData, who: Seat | null, votes: number[], ctx: Ctx): Change {
  if (d.phase !== 'vote' || d.round !== 3 || !d.closing) return { error: 'There’s nothing to vote on right now.' };
  if (!who) return { error: 'Open the game on your own phone to vote.' };
  const closing = d.closing;
  if (votes.length !== closing.order.length) return { error: 'That doesn’t match the answers.' };
  if (sum(votes) > CLOSING_VOTES) return { error: `You have ${CLOSING_VOTES} votes to give.` };
  const me = byId(d, who.id);
  const mine = me ? closing.order.indexOf(me.key) : -1;
  if (mine >= 0 && votes[mine]! > 0) return { error: 'You can’t vote for your own answer.' };
  const next = { ...d, closing: { ...closing, votes: { ...closing.votes, [who.id]: votes } } };
  if (d.players.every((p) => sum(next.closing.votes[p.id] ?? []) === CLOSING_VOTES)) return decideClosing(next, ctx);
  return changed(next, ctx, {});
}

function decideClosing(d: GameData, ctx: Ctx): Change {
  const closing = d.closing!;
  const votes = closing.order.map((_, i) => sum(Object.values(closing.votes).map((v) => v[i] ?? 0)));
  const points = votes.map((v) => v * CLOSING_VOTE_POINTS);
  const players = d.players.map((p) => {
    const i = closing.order.indexOf(p.key);
    return i < 0 ? p : { ...p, score: p.score + points[i]!, gained: p.gained + points[i]! };
  });
  return changed(d, ctx, {
    players,
    closing: { ...closing, result: { votes, points } },
    phase: 'reveal',
    deadline: ctx.now.getTime() + TIMES[d.settings.pace].closingReveal * 1000,
  });
}

function finish(d: GameData, ctx: Ctx): Change {
  const best = Math.max(...d.players.map((p) => p.score));
  return changed(d, ctx, { phase: 'over', deadline: null, winners: d.players.filter((p) => p.score === best).map((p) => p.key) });
}

/** Moves on to what comes next: the clock running out, or the host hurrying it along. */
function step(d: GameData, ctx: Ctx): Change | null {
  switch (d.phase) {
    case 'write':
      return endWriting(d, ctx);
    case 'vote':
      return d.round === 3 ? decideClosing(d, ctx) : decideCase(d, ctx);
    case 'reveal':
      return d.round === 3 ? finish(d, ctx) : openCase(d, d.index + 1, ctx);
    case 'scores':
      return beginRound(d, d.round + 1, ctx);
    default:
      return null;
  }
}

/** The clock ran out: what changes, if anything. */
export function timeout(d: GameData, ctx: Ctx): Change | null {
  if (d.deadline === null || ctx.now.getTime() < d.deadline) return null;
  return step(d, ctx);
}

/** The host skips ahead (Next, or Close the vote). */
export function advance(d: GameData, who: Seat | null, ctx: Ctx): Change {
  if (!isHost(d, who)) return { error: 'Only the host can move things along.' };
  return step(d, ctx) ?? { error: 'Nothing to skip.' };
}

/** Back to the lobby for another game, the same people seated, every score at 0. */
export function again(d: GameData, who: Seat | null, ctx: Ctx): Change {
  if (!isHost(d, who)) return { error: 'Only the host can start another game.' };
  if (d.phase !== 'over' && d.phase !== 'cancelled') return { error: 'Finish this one first.' };
  return changed(d, ctx, {
    phase: 'lobby',
    round: 0,
    game: d.game + 1,
    players: d.players.map((p) => ({ ...p, score: 0, gained: 0 })),
    cases: [],
    index: 0,
    closing: null,
    deadline: null,
    winners: null,
  });
}

export function cancel(d: GameData, who: Seat | null, ctx: Ctx): Change {
  if (!isHost(d, who)) return { error: 'Only the host can end the game.' };
  if (d.phase === 'over' || d.phase === 'cancelled') return { data: d };
  return changed(d, ctx, { phase: 'cancelled', deadline: null });
}

export function applyMessage(d: GameData, who: Seat | null, msg: ClientMessage, ctx: Ctx): Change {
  switch (msg.t) {
    case 'join':
      return join(d, who, msg.name, ctx);
    case 'leave':
      return leave(d, who, ctx);
    case 'kick':
      return kick(d, who, msg.key, ctx);
    case 'settings':
      return setSettings(d, who, msg.settings, ctx);
    case 'start':
      return start(d, who, ctx);
    case 'answer':
      return answer(d, who, msg.task, msg.text, ctx);
    case 'fifth':
      return pleadFifth(d, who, msg.task, ctx);
    case 'vote':
      return vote(d, who, msg.pick, ctx);
    case 'votes':
      return castVotes(d, who, msg.votes, ctx);
    case 'advance':
      return advance(d, who, ctx);
    case 'again':
      return again(d, who, ctx);
    case 'cancel':
      return cancel(d, who, ctx);
  }
}

function statusOf(d: GameData, p: Player): PlayerView['status'] {
  if (d.phase === 'write') return doneWriting(d, p.key) ? 'done' : 'writing';
  if (d.phase !== 'vote') return null;
  if (d.round === 3) return sum(d.closing?.votes[p.id] ?? []) === CLOSING_VOTES ? 'voted' : 'voting';
  const c = d.cases[d.index]!;
  if (c.keys.includes(p.key)) return 'up';
  return c.votes[p.id] !== undefined ? 'voted' : 'voting';
}

function caseView(d: GameData, userId: string | null, me: Player | undefined): CaseView | null {
  if (d.round === 3 || (d.phase !== 'vote' && d.phase !== 'reveal')) return null;
  const c = d.cases[d.index];
  if (!c) return null;
  const side = me ? c.keys.indexOf(me.key) : -1;
  const yours = side === 0 || side === 1 ? side : null;
  return {
    index: d.index,
    of: d.cases.length,
    prompt: c.prompt,
    answers: [c.answers[0]?.text ?? null, c.answers[1]?.text ?? null],
    yours,
    canVote: d.phase === 'vote' && userId !== null && yours === null,
    vote: userId !== null ? (c.votes[userId] ?? null) : null,
    // Who wrote what stays secret until the case is decided.
    verdict: d.phase === 'reveal' ? c.verdict : null,
  };
}

function closingView(d: GameData, userId: string | null, me: Player | undefined): ClosingView | null {
  const c = d.closing;
  if (d.round !== 3 || !c || !['vote', 'reveal', 'over'].includes(d.phase)) return null;
  return {
    prompt: c.prompt,
    answers: c.order.map((k) => ({ text: c.answers[k]!.text, mine: me?.key === k })),
    canVote: d.phase === 'vote' && userId !== null,
    votes: (userId !== null ? c.votes[userId] : undefined) ?? c.order.map(() => 0),
    verdict: c.result ? { keys: c.order, ...c.result } : null,
  };
}

/** The game as this person (or a watcher, null) may see it. */
export function view(d: GameData, userId: string | null, online: Set<string>, watching: number, nowMs: number): GameView {
  const me = byId(d, userId);
  const players: PlayerView[] = d.players.map((p) => ({
    key: p.key,
    name: p.name,
    picture: p.picture,
    online: online.has(p.id),
    host: p.id === d.host.id,
    score: p.score,
    gained: p.gained,
    status: statusOf(d, p),
  }));
  return {
    code: d.code,
    phase: d.phase,
    round: d.round,
    game: d.game,
    host: userId !== null && userId === d.host.id,
    hostName: d.host.name,
    settings: d.settings,
    players,
    you: me?.key ?? null,
    gallery: !me && userId !== null,
    tasks: d.phase === 'write' && me ? tasksFor(d, me.key) : null,
    case: caseView(d, userId, me),
    closing: closingView(d, userId, me),
    timeLeft: d.deadline === null ? null : Math.max(0, d.deadline - nowMs),
    waiting: players.filter((p) => p.status === 'writing' || p.status === 'voting').length,
    winners: d.winners,
    watching,
  };
}
