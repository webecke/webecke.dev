// Kangaroo Court's rules (shared/court/): dealing cases, what each person may see,
// scoring, closing arguments, and whole games.
import { describe, expect, it } from 'vitest';
import {
  advance,
  applyMessage,
  castVotes,
  createGame,
  join,
  pleadFifth,
  sameAnswer,
  start,
  startProblem,
  tasksFor,
  timeout,
  view,
  vote,
  type Change,
  type Ctx,
  type GameData,
  type Seat,
} from '../shared/court/game';
import {
  ANSWER_MAX,
  CASE_CLOSED_BONUS,
  CASE_POINTS,
  CLOSING_VOTE_POINTS,
  HOUSE_MAX,
  MAX_PLAYERS,
  PROMPT_MAX,
  TIMES,
  guestPersonId,
  isGuestId,
  parseClientMessage,
  parseHouse,
  parseSettings,
} from '../shared/court/online';
import { CASES, CLOSINGS, FIFTH_LINES } from '../shared/court/prompts';

let clock = Date.parse('2026-12-21T19:00:00Z');
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const rand = seeded(7);
const ctx = (): Ctx => ({ now: new Date(clock), rand });

const host: Seat = { id: 'acct-host', name: 'Ada', picture: '/avatars/wizard.webp' };
const person = (n: number): Seat => ({ id: `acct-${n}`, name: `P${n}`, picture: null });
const guest = (n: number): Seat => ({ id: guestPersonId(`guestphone${n}xxxxxxxxxx`), name: '', picture: null });

function ok(c: Change): GameData {
  if ('error' in c) throw new Error(c.error);
  return c.data;
}

/** A game with the host and `others` more people seated. */
function lobby(others: number): { d: GameData; seats: Seat[] } {
  let d = createGame({ code: 'BRWX', host, ctx: ctx() });
  const seats = [host];
  for (let i = 1; i <= others; i++) {
    d = ok(join(d, person(i), null, ctx()));
    seats.push(person(i));
  }
  return { d, seats };
}

const seatOf = (seats: Seat[], d: GameData, key: string) => seats.find((s) => s.id === d.players.find((p) => p.key === key)!.id)!;

/** Everyone answers everything with their name and the case's number. */
function writeAll(d: GameData, seats: Seat[]): GameData {
  for (const s of seats) {
    const p = d.players.find((x) => x.id === s.id)!;
    for (const t of tasksFor(d, p.key)) {
      if (d.phase !== 'write') break;
      d = ok(applyMessage(d, s, { t: 'answer', task: t.id, text: `${s.name} answer ${t.id}` }, ctx()));
    }
  }
  return d;
}

describe('the lobby', () => {
  it('seats the host, then people who join, by first name or a guest’s own name', () => {
    let { d } = lobby(1);
    expect(d.players.map((p) => p.name)).toEqual(['Ada', 'P1']);
    d = ok(join(d, guest(1), 'Gus', ctx()));
    expect(d.players.at(-1)!.name).toBe('Gus');
    expect('error' in join(d, guest(2), null, ctx())).toBe(true);
    expect('error' in join(d, guest(2), 'gus', ctx())).toBe(true);
    expect('error' in join(d, null, 'Tv', ctx())).toBe(true);
    // Joining again changes nothing, and a guest may fix their name.
    expect(ok(join(d, person(1), null, ctx())).players).toHaveLength(3);
    expect(ok(join(d, guest(1), 'Gussie', ctx())).players.at(-1)!.name).toBe('Gussie');
  });

  it('holds at most ten, and nobody joins once court is in session', () => {
    let { d } = lobby(MAX_PLAYERS - 1);
    expect('error' in join(d, person(99), null, ctx())).toBe(true);
    ({ d } = lobby(2));
    d = ok(start(d, host, ctx()));
    expect('error' in join(d, person(99), null, ctx())).toBe(true);
  });

  it('needs three players, and enough of the host’s own prompts to use only those', () => {
    let { d } = lobby(1);
    expect(startProblem(d.players.length, d.settings)).toMatch(/at least 3/);
    expect('error' in start(d, host, ctx())).toBe(true);
    ({ d } = lobby(2));
    expect('error' in start(d, person(1), ctx())).toBe(true);
    d = ok(applyMessage(d, host, { t: 'settings', settings: { pace: 'quick', house: ['One', 'Two'], houseOnly: true } }, ctx()));
    expect(startProblem(d.players.length, d.settings)).toMatch(/need 7/);
    d = ok(applyMessage(d, host, { t: 'settings', settings: { pace: 'quick', house: ['1', '2', '3', '4', '5', '6', '7'], houseOnly: true } }, ctx()));
    d = ok(start(d, host, ctx()));
    expect(d.cases.every((c) => /^\d$/.test(c.prompt))).toBe(true);
    expect(d.deadline).toBe(clock + TIMES.quick.write * 1000);
  });
});

describe('dealing cases', () => {
  for (const n of [3, 4, 7, MAX_PLAYERS]) {
    it(`gives each of ${n} players two cases, against two different people`, () => {
      const { d: lobbyGame } = lobby(n - 1);
      const d = ok(start(lobbyGame, host, ctx()));
      expect(d.cases).toHaveLength(n);
      expect(new Set(d.cases.map((c) => c.prompt)).size).toBe(n);
      for (const p of d.players) {
        const mine = d.cases.filter((c) => c.keys.includes(p.key));
        expect(mine).toHaveLength(2);
        const rivals = mine.map((c) => c.keys.find((k) => k !== p.key));
        expect(new Set(rivals).size).toBe(n === 2 ? 1 : 2);
      }
    });
  }

  it('doesn’t repeat a prompt in the next game with the same code', () => {
    let { d, seats } = lobby(3);
    d = ok(start(d, host, ctx()));
    const first = new Set(d.cases.map((c) => c.prompt));
    d = ok(applyMessage(d, host, { t: 'cancel' }, ctx()));
    d = ok(applyMessage(d, host, { t: 'again' }, ctx()));
    expect(d.phase).toBe('lobby');
    d = ok(start(d, host, ctx()));
    expect(d.cases.some((c) => first.has(c.prompt))).toBe(false);
    expect(seats).toHaveLength(4);
  });
});

describe('what each person sees', () => {
  it('while writing: only your own prompts and answers', () => {
    let { d, seats } = lobby(3);
    d = ok(start(d, host, ctx()));
    const p1 = d.players[1]!;
    const task = tasksFor(d, p1.key)[0]!;
    d = ok(applyMessage(d, seats[1]!, { t: 'answer', task: task.id, text: 'A secret joke' }, ctx()));
    const mine = view(d, seats[1]!.id, new Set(), 0, clock);
    expect(mine.tasks!.find((t) => t.id === task.id)!.answer).toBe('A secret joke');
    for (const s of [seats[0]!, seats[2]!, seats[3]!]) expect(JSON.stringify(view(d, s.id, new Set(), 0, clock))).not.toContain('A secret joke');
    expect(JSON.stringify(view(d, null, new Set(), 0, clock))).not.toContain('A secret joke');
    // Nobody's account id reaches a page.
    expect(JSON.stringify(mine)).not.toContain('acct-');
  });

  it('while the jury votes: both answers, not who wrote them', () => {
    let { d, seats } = lobby(3);
    d = ok(start(d, host, ctx()));
    d = writeAll(d, seats);
    expect(d.phase).toBe('vote');
    const c = d.cases[d.index]!;
    const juror = seats.find((s) => !c.keys.includes(d.players.find((p) => p.id === s.id)!.key))!;
    const v = view(d, juror.id, new Set(), 0, clock);
    expect(v.case!.answers).toEqual([c.answers[0]!.text, c.answers[1]!.text]);
    expect(v.case!.verdict).toBeNull();
    expect(v.case!.canVote).toBe(true);
    // One of the two sees which is theirs, and can't vote.
    const up = seatOf(seats, d, c.keys[1]);
    const upView = view(d, up.id, new Set(), 0, clock);
    expect(upView.case!.yours).toBe(1);
    expect(upView.case!.canVote).toBe(false);
    expect('error' in vote(d, up, 0, ctx())).toBe(true);
    // A TV sees the case but can't vote.
    expect(view(d, null, new Set(), 0, clock).case!.canVote).toBe(false);
    expect('error' in vote(d, null, 0, ctx())).toBe(true);
    // Someone in the gallery can.
    const galleryView = view(d, 'acct-watcher', new Set(), 0, clock);
    expect(galleryView.gallery).toBe(true);
    expect(galleryView.case!.canVote).toBe(true);
  });
});

describe('deciding a case', () => {
  /** A 5-player game at its first vote, and the case's jurors. */
  function atVote() {
    let { d, seats } = lobby(4);
    d = ok(start(d, host, ctx()));
    d = writeAll(d, seats);
    const c = d.cases[d.index]!;
    const jury = seats.filter((s) => !c.keys.includes(d.players.find((p) => p.id === s.id)!.key));
    return { d, seats, jury, c };
  }
  const scoreOf = (d: GameData, key: string) => d.players.find((p) => p.key === key)!.score;

  it('splits the points by the share of votes, and closes on the last juror', () => {
    let { d, jury, c } = atVote();
    expect(jury).toHaveLength(3);
    d = ok(vote(d, jury[0]!, 0, ctx()));
    d = ok(vote(d, jury[1]!, 0, ctx()));
    expect(d.phase).toBe('vote');
    d = ok(vote(d, jury[2]!, 1, ctx()));
    expect(d.phase).toBe('reveal');
    const v = d.cases[d.index]!.verdict!;
    expect(v.points).toEqual([Math.round((CASE_POINTS[1] * 2) / 3), Math.round(CASE_POINTS[1] / 3)]);
    expect(v.closed).toBeNull();
    expect(v.jury[0]).toHaveLength(2);
    expect(scoreOf(d, c.keys[0])).toBe(v.points[0]);
    // Now everyone may see who wrote what.
    expect(view(d, null, new Set(), 0, clock).case!.verdict!.keys).toEqual(c.keys);
  });

  it('gives Case Closed when every vote goes one way, gallery included', () => {
    let { d, jury } = atVote();
    d = ok(vote(d, { id: 'acct-watcher', name: 'W', picture: null }, 1, ctx()));
    for (const j of jury) d = ok(vote(d, j, 1, ctx()));
    const v = d.cases[d.index]!.verdict!;
    expect(v.closed).toBe(1);
    expect(v.gallery).toEqual([0, 1]);
    expect(v.points).toEqual([0, CASE_POINTS[1] + CASE_CLOSED_BONUS[1]]);
  });

  it('halves the points of an answer Judge Roo wrote', () => {
    let { d, seats } = lobby(4);
    d = ok(start(d, host, ctx()));
    const c0 = d.cases[0]!;
    const pleader = seatOf(seats, d, c0.keys[0]);
    d = ok(pleadFifth(d, pleader, 0, ctx()));
    expect(FIFTH_LINES).toContain(d.cases[0]!.answers[0]!.text);
    d = writeAll(d, seats.filter((s) => s !== pleader));
    // The pleader still owes their other case.
    const other = tasksFor(d, c0.keys[0]).find((t) => t.answer === null)!;
    d = ok(applyMessage(d, pleader, { t: 'answer', task: other.id, text: 'Mine' }, ctx()));
    while (d.index !== 0 && d.phase !== 'scores') d = ok(advance(d, host, ctx()));
    const at = d.cases[0]!;
    const jury = seats.filter((s) => !at.keys.includes(d.players.find((p) => p.id === s.id)!.key));
    for (const j of jury) d = ok(vote(d, j, 0, ctx()));
    expect(d.cases[0]!.verdict!.points[0]).toBe((CASE_POINTS[1] + CASE_CLOSED_BONUS[1]) / 2);
  });

  it('calls a mistrial on the same answer, and pays a no-show’s rival in full', () => {
    let { d, seats } = lobby(2);
    d = ok(start(d, host, ctx()));
    const [c0, c1] = [d.cases[0]!, d.cases[1]!];
    d = ok(applyMessage(d, seatOf(seats, d, c0.keys[0]), { t: 'answer', task: 0, text: 'A goat!' }, ctx()));
    d = ok(applyMessage(d, seatOf(seats, d, c0.keys[1]), { t: 'answer', task: 0, text: 'a  GOAT' }, ctx()));
    d = ok(applyMessage(d, seatOf(seats, d, c1.keys[0]), { t: 'answer', task: 1, text: 'Only me' }, ctx()));
    clock += TIMES.normal.write * 1000;
    d = ok(timeout(d, ctx())!);
    expect(d.phase).toBe('reveal');
    expect(d.index).toBe(0);
    expect(d.cases[0]!.verdict).toMatchObject({ mistrial: true, points: [0, 0] });
    d = ok(advance(d, host, ctx()));
    expect(d.index).toBe(1);
    expect(d.cases[1]!.verdict).toMatchObject({ noShow: true, points: [CASE_POINTS[1], 0] });
    // The third case had no answers at all: skipped, on to the standings.
    d = ok(advance(d, host, ctx()));
    expect(d.phase).toBe('scores');
  });

  it('knows the same joke when it sees it', () => {
    expect(sameAnswer('A goat!', 'a goat')).toBe(true);
    expect(sameAnswer('A goat', 'A boat')).toBe(false);
  });
});

describe('closing arguments', () => {
  function atClosing() {
    let { d, seats } = lobby(3);
    d = ok(start(d, host, ctx()));
    for (let round = 1; round <= 2; round++) {
      d = writeAll(d, seats);
      while (d.phase !== 'scores') d = ok(advance(d, host, ctx()));
      d = ok(advance(d, host, ctx()));
    }
    expect(d.round).toBe(3);
    expect(CLOSINGS).toContain(d.closing!.prompt);
    expect('error' in pleadFifth(d, seats[0]!, 0, ctx())).toBe(true);
    d = writeAll(d, seats);
    expect(d.phase).toBe('vote');
    return { d, seats };
  }

  it('takes three votes each, none for your own, and pays for each', () => {
    let { d, seats } = atClosing();
    const order = d.closing!.order;
    const mineAt = (s: Seat) => order.indexOf(d.players.find((p) => p.id === s.id)!.key);
    const own = order.map((_, i) => (i === mineAt(seats[0]!) ? 1 : 0));
    expect('error' in castVotes(d, seats[0]!, own, ctx())).toBe(true);
    expect('error' in castVotes(d, seats[0]!, order.map(() => 1), ctx())).toBe(true);
    expect('error' in castVotes(d, seats[0]!, [3], ctx())).toBe(true);
    const before = d.players.map((p) => p.score);
    // Everyone gives all three to the first answer that isn't theirs.
    for (const s of seats) {
      const target = mineAt(s) === 0 ? 1 : 0;
      d = ok(castVotes(d, s, order.map((_, i) => (i === target ? 3 : 0)), ctx()));
    }
    expect(d.phase).toBe('reveal');
    const result = d.closing!.result!;
    expect(result.votes.reduce((a, b) => a + b, 0)).toBe(12);
    expect(result.points).toEqual(result.votes.map((v) => v * CLOSING_VOTE_POINTS));
    const gained = d.players.map((p, i) => p.score - before[i]!);
    expect(gained.reduce((a, b) => a + b, 0)).toBe(12 * CLOSING_VOTE_POINTS);
    // Authors show only now.
    expect(view(d, null, new Set(), 0, clock).closing!.verdict!.keys).toEqual(order);
    d = ok(advance(d, host, ctx()));
    expect(d.phase).toBe('over');
    const best = Math.max(...d.players.map((p) => p.score));
    expect(d.winners).toEqual(d.players.filter((p) => p.score === best).map((p) => p.key));
  });

  it('hides who wrote which answer while the votes are out', () => {
    const { d, seats } = atClosing();
    const v = view(d, seats[1]!.id, new Set(), 0, clock);
    expect(v.closing!.verdict).toBeNull();
    expect(v.closing!.answers.filter((a) => a.mine)).toHaveLength(1);
    expect(view(d, null, new Set(), 0, clock).closing!.answers.some((a) => a.mine)).toBe(false);
  });
});

describe('a whole game on the clock alone', () => {
  it('runs from the first prompt to the verdict, round 2 paying double', () => {
    let { d, seats } = lobby(4);
    d = ok(start(d, host, ctx()));
    let roundOneMax = 0;
    for (let guard = 0; d.phase !== 'over' && guard < 200; guard++) {
      if (d.phase === 'write') d = writeAll(d, seats);
      else if (d.phase === 'vote' && d.round < 3) {
        const c = d.cases[d.index]!;
        for (const s of seats) if (!c.keys.includes(d.players.find((p) => p.id === s.id)!.key) && d.phase === 'vote') d = ok(vote(d, s, 0, ctx()));
      } else {
        if (d.phase === 'reveal' && d.round === 1) roundOneMax = Math.max(roundOneMax, ...d.cases[d.index]!.verdict!.points);
        if (d.phase === 'reveal' && d.round === 2) expect(Math.max(...d.cases[d.index]!.verdict!.points)).toBe(roundOneMax * 2);
        clock = d.deadline!;
        d = ok(timeout(d, ctx())!);
      }
    }
    expect(d.phase).toBe('over');
    expect(d.players.reduce((a, p) => a + p.score, 0)).toBeGreaterThan(0);
  });

  it('doesn’t move before the clock runs out, and only the host skips', () => {
    let { d } = lobby(2);
    d = ok(start(d, host, ctx()));
    expect(timeout(d, ctx())).toBeNull();
    expect('error' in advance(d, person(1), ctx())).toBe(true);
    expect(ok(advance(d, host, ctx())).phase).not.toBe('write');
  });
});

describe('messages', () => {
  it('reads what pages send, and nothing else', () => {
    expect(parseClientMessage(JSON.stringify({ t: 'answer', task: 2, text: '  two   spaces ' }))).toEqual({ t: 'answer', task: 2, text: 'two spaces' });
    expect(parseClientMessage(JSON.stringify({ t: 'answer', task: 2, text: 'x'.repeat(ANSWER_MAX + 1) }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'answer', task: 2, text: '   ' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'vote', pick: 2 }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'votes', votes: [1, 2, 0] }))).toEqual({ t: 'votes', votes: [1, 2, 0] });
    expect(parseClientMessage(JSON.stringify({ t: 'votes', votes: [1.5] }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'join', name: null }))).toEqual({ t: 'join', name: null });
    expect(parseClientMessage(JSON.stringify({ t: 'join', name: 'A very long name indeed' }))).toBeNull();
    expect(parseClientMessage('nope')).toBeNull();
    expect(parseClientMessage(JSON.stringify({ t: 'hack' }))).toBeNull();
  });

  it('tidies the host’s own prompts', () => {
    expect(parseHouse('  One \n\nTwo\none\n' + 'x'.repeat(PROMPT_MAX + 1))).toEqual(['One', 'Two']);
    expect(parseHouse(Array.from({ length: 60 }, (_, i) => `P${i}`).join('\n'))).toHaveLength(HOUSE_MAX);
    expect(parseSettings({ pace: 'normal', house: ['A'], houseOnly: false })).toEqual({ pace: 'normal', house: ['A'], houseOnly: false });
    expect(parseSettings({ pace: 'warp', house: [], houseOnly: false })).toBeNull();
  });

  it('knows a guest phone’s id', () => {
    expect(isGuestId('abcdEFGH12345678')).toBe(true);
    expect(isGuestId('short')).toBe(false);
    expect(isGuestId('has spaces in it, sixteen+')).toBe(false);
  });
});

describe('the prompts', () => {
  it('are short enough, and none repeats', () => {
    for (const list of [CASES, CLOSINGS]) {
      expect(new Set(list).size).toBe(list.length);
      for (const p of list) expect(p.length, p).toBeLessThanOrEqual(PROMPT_MAX);
    }
    for (const l of FIFTH_LINES) expect(l.length, l).toBeLessThanOrEqual(ANSWER_MAX);
    expect(CASES.length).toBeGreaterThanOrEqual(100);
  });
});

// ---------- The venue: sockets, the database and the clock ----------

import type { WebeckeUser } from '@webecke/sdk';
import { onTestFinished, vi } from 'vitest';
import type { GameView, ServerMessage } from '../shared/court/online';
import { isCode } from '../shared/court/online';
import { courtPerson, handleCourt } from '../worker/court/api';
import { CourtHost, type Socket } from '../worker/court/host';
import type { Env } from '../worker/env';
import { KIND_HEADER, PLAYER_HEADER } from '../worker/venue/wire';
import { testDb } from './d1';

function fakeSocket(user: Seat | null) {
  const got: ServerMessage[] = [];
  const s: Socket = { user, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
  const last = (): GameView | undefined => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)?.game;
  return { s, got, last };
}

function hostWith(db: D1Database) {
  let data: GameData | null = null;
  const sockets: Socket[] = [];
  const alarm = { at: null as number | null };
  const host = new CourtHost({
    load: () => (data ? structuredClone(data) : null),
    save: (d) => (data = structuredClone(d)),
    sockets: () => sockets,
    db,
    alarmAt: (when) => (alarm.at = when),
    now: () => new Date(clock),
    rand,
  });
  return { host, sockets, alarm, data: () => data };
}

describe('the game’s venue', () => {
  it('runs a game over sockets: guests, a TV, the gallery, the clock and the code’s row', async () => {
    const { db, raw } = testDb();
    const h = hostWith(db);
    expect(await h.host.create({ code: 'BCDF', host })).toBe(true);
    expect(raw.prepare('select code, phase, players from court_games').all()).toEqual([{ code: 'BCDF', phase: 'lobby', players: 1 }]);

    const seats = [host, person(1), guest(1)];
    const socks = seats.map((p) => fakeSocket(p));
    const tv = fakeSocket(null);
    const watcher = fakeSocket(guest(9));
    for (const x of [...socks, tv, watcher]) {
      h.sockets.push(x.s);
      h.host.welcome(x.s);
    }
    await h.host.message(socks[1]!.s, JSON.stringify({ t: 'join', name: null }));
    await h.host.message(socks[2]!.s, JSON.stringify({ t: 'join', name: 'Gus' }));
    expect(tv.last()!.players.map((p) => p.name)).toEqual(['Ada', 'P1', 'Gus']);
    expect(tv.last()!.watching).toBe(2);
    expect(watcher.last()!.gallery).toBe(true);
    expect(tv.last()!.gallery).toBe(false);
    // Only the host starts.
    await h.host.message(socks[1]!.s, JSON.stringify({ t: 'start' }));
    expect(socks[1]!.got.at(-2)).toEqual({ t: 'error', message: 'Only the host can start.' });
    await h.host.message(socks[0]!.s, JSON.stringify({ t: 'start' }));
    expect(tv.last()!.phase).toBe('write');
    expect(h.alarm.at).toBe(clock + TIMES.normal.write * 1000);
    expect(raw.prepare('select phase, players from court_games').get()).toEqual({ phase: 'write', players: 3 });

    // Everyone writes; nobody sees another's answers.
    for (const x of socks) for (const t of x.last()!.tasks!) await h.host.message(x.s, JSON.stringify({ t: 'answer', task: t.id, text: `Seat ${socks.indexOf(x)} says ${t.id}` }));
    const at = tv.last()!;
    expect(at.phase).toBe('vote');
    expect(JSON.stringify(at)).not.toMatch(/acct-|guest:/);
    // The gallery votes; then the one juror; the case is decided.
    await h.host.message(watcher.s, JSON.stringify({ t: 'vote', pick: 0 }));
    const juror = socks.find((x) => x.last()!.case!.yours === null)!;
    await h.host.message(juror.s, JSON.stringify({ t: 'vote', pick: 0 }));
    expect(tv.last()!.phase).toBe('reveal');
    expect(tv.last()!.case!.verdict).toMatchObject({ closed: 0, gallery: [1, 0] });

    // The clock moves it along when it runs out.
    clock = h.alarm.at!;
    await h.host.tick();
    expect(['vote', 'reveal']).toContain(tv.last()!.phase);
    expect(tv.last()!.case!.index).toBe(1);
  });
});

describe('Kangaroo Court’s API', () => {
  const user = (name: string): WebeckeUser => ({ id: `u-${name.toLowerCase()}`, email: `${name.toLowerCase()}@example.com`, name: `${name} Example`, picture: null, groups: [], role: 'member' }) as WebeckeUser;

  function apiEnv() {
    const { db, raw } = testDb();
    const hosts = new Map<string, ReturnType<typeof hostWith>>();
    const sockets: { code: string; header: string | null }[] = [];
    const env = {
      DB: db,
      VENUES: {
        idFromName: (name: string) => name,
        get: (code: string) => {
          if (!hosts.has(code)) hosts.set(code, hostWith(db));
          const h = hosts.get(code)!;
          return {
            create: (kind: string, input: { code: string; host: Seat }) => (expect(kind).toBe('court'), h.host.create(input)),
            fetch: async (_url: string, init: { headers: Headers }) => {
              expect(init.headers.get(KIND_HEADER)).toBe('court');
              sockets.push({ code, header: init.headers.get(PLAYER_HEADER) });
              return new Response('socket');
            },
          };
        },
      },
    } as unknown as Env;
    return { env, raw, sockets };
  }
  const call = (env: Env, path: string, u: WebeckeUser | null, init: RequestInit = {}) => handleCourt(new Request(`https://games.example.com${path}`, init), env, u);

  it('starts a game for someone signed in and finds it by code', async () => {
    const { env } = apiEnv();
    expect((await call(env, '/api/court/games', null, { method: 'POST' })).status).toBe(401);
    const res = await call(env, '/api/court/games', user('Ann'), { method: 'POST' });
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(isCode(code)).toBe(true);
    expect(await (await call(env, `/api/court/games/${code}`, null)).json()).toEqual({ code, phase: 'lobby', players: 1 });
    expect((await call(env, '/api/court/games/ZZZZ', null)).status).toBe(404);
  });

  it('connects the signed-in person, a guest phone or a TV, and nothing the browser claims', async () => {
    const { env, sockets } = apiEnv();
    const { code } = (await (await call(env, '/api/court/games', user('Ann'), { method: 'POST' })).json()) as { code: string };
    const upgrade = { headers: { upgrade: 'websocket', [PLAYER_HEADER]: '{"id":"u-evil","name":"Evil"}' } };
    expect((await call(env, `/api/court/games/ZZZZ/socket`, null, upgrade)).status).toBe(404);
    expect((await call(env, `/api/court/games/${code}/socket`, null)).status).toBe(426);
    await call(env, `/api/court/games/${code}/socket`, user('Ben'), upgrade);
    await call(env, `/api/court/games/${code}/socket?guest=abcdefgh12345678`, null, upgrade);
    await call(env, `/api/court/games/${code}/socket?guest=short`, null, upgrade);
    await call(env, `/api/court/games/${code}/socket?tv=1`, user('Ann'), upgrade);
    expect(sockets.map((s) => s.header)).toEqual([
      JSON.stringify({ id: 'u-ben', name: 'Ben', picture: null }),
      JSON.stringify({ id: 'guest:abcdefgh12345678', name: '', picture: null }),
      null,
      null,
    ]);
    // A signed-in person is themself, whatever guest id the page sends.
    expect(courtPerson(user('Ben'), new URLSearchParams('guest=abcdefgh12345678'))?.id).toBe('u-ben');
  });

  it('limits how many games one person hosts', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: clock });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { env } = apiEnv();
    for (let i = 0; i < 5; i++) expect((await call(env, '/api/court/games', user('Ann'), { method: 'POST' })).status).toBe(201);
    expect((await call(env, '/api/court/games', user('Ann'), { method: 'POST' })).status).toBe(429);
  });
});
