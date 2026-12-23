/**
 * Clash of Quips (docs/quips.md): its prompts, its rules (shared/quips/game.ts) played
 * through a Webecke Party room (shared/party/room.ts) and through the room's venue
 * (worker/party/host.ts) with fake sockets: whole games to their winners, what each page
 * may see, the timers, the host's strike, a player leaving, and the audience voting.
 */
import { describe, expect, it } from 'vitest';
import { PROMPTS } from '../shared/quips/prompts';
import { BLANK, PACE_MS, SCORES_MS, TALLY_MS, parseClientMessage, parseSettings, tidyAnswer, type GameView } from '../shared/quips/online';
import { scoreBout, type Bout, type QuipsData } from '../shared/quips/game';
import { ACTIVITY_IDS } from '../shared/party/activities';
import { parseClientMessage as parseRoomMessage, type ClientMessage, type RoomView, type ServerMessage } from '../shared/party/online';
import { applyMessage, createRoom, timeout, view, type RoomChange, type RoomCtx, type RoomData, type Who } from '../shared/party/room';
import type { Person } from '../shared/venue';
import { PartyHost, type PartySocket } from '../worker/party/host';
import { testDb } from './d1';

const T = new Date('2026-12-23T19:00:00Z');

function rng(seed = 11) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const person = (name: string): Person => ({ id: `u-${name.toLowerCase()}`, name, picture: `https://account.example.com/${name}.webp` });
const phone = (name: string, user: Person | null = null): Who => ({ secret: `phone${name}secret0000`, user, tv: false });
const TV: Who = { secret: null, user: null, tv: true };
const WATCHER: Who = { secret: 'phoneWatchersecret00', user: null, tv: false };

const ann = person('Ann');
const annPhone = phone('Ann', ann);
const NAMES = ['Ben', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal'];

// ---------- A room's evening, without the venue ----------

function evening(people = 3, seed = 11) {
  const rand = rng(seed);
  let d = createRoom({ code: 'BRKTMP', opener: ann, secret: annPhone.secret! }, { now: T, rand });
  let t = T.getTime();
  const here = new Set<Who>([annPhone]);
  const online = () => new Set([...here].flatMap((w) => d.seats.find((s) => w.secret && s.secrets.includes(w.secret))?.key ?? []));
  const ctx = (): RoomCtx => ({ now: new Date(t), rand, online: online(), tvs: 0 });
  const send = (who: Who, msg: ClientMessage): RoomChange => {
    const c = applyMessage(d, who, msg, ctx());
    if ('data' in c) d = c.data;
    return c;
  };
  const ok = (who: Who, msg: ClientMessage) => {
    const c = send(who, msg);
    if ('error' in c) throw new Error(`${msg.t}: ${c.error}`);
  };
  const act = (who: Who, m: unknown) => send(who, { t: 'act', m });
  const okAct = (who: Who, m: unknown) => ok(who, { t: 'act', m });
  const seat = (w: Who, name: string) => {
    here.add(w);
    ok(w, { t: 'join', name });
  };
  const phones = [annPhone, ...NAMES.slice(0, people - 1).map((n) => phone(n))];
  phones.slice(1).forEach((w, i) => seat(w, NAMES[i]!));
  const keyOf = (w: Who) => d.seats.find((s) => w.secret && s.secrets.includes(w.secret))!.key;
  const byKey = (k: string) => [...here, ...phones].find((w) => w.secret && d.seats.find((s) => s.key === k)?.secrets.includes(w.secret))!;
  const look = (w: Who): RoomView => view(d, w, { ...ctx(), watching: 0 });
  const qv = (w: Who) => look(w).activity!.view as GameView;
  const wait = (ms: number) => {
    t += ms;
    const c = timeout(d, ctx());
    if (c && 'data' in c) d = c.data;
  };
  return {
    get d() {
      return d;
    },
    game: () => d.now!.data as QuipsData,
    phones,
    here,
    send,
    ok,
    act,
    okAct,
    seat,
    keyOf,
    byKey,
    look,
    qv,
    wait,
    now: () => t,
  };
}

type Evening = ReturnType<typeof evening>;

/** Everyone still in writes an answer to each of their prompts, named by them. */
function writeAll(e: Evening, text = (name: string, i: number) => `${name}'s quip ${i}`) {
  for (const p of e.game().players.filter((p) => !p.gone)) {
    const w = e.byKey(p.key);
    const mine = e.qv(w).mine ?? [];
    mine.forEach((m, i) => {
      if (m.answer === null && e.game().phase === 'write') e.okAct(w, { t: 'answer', prompt: i, text: text(p.name, i) });
    });
  }
}

/** Plays a whole game out: everyone answers, and each voter picks by `pick` (the place of the answer). */
function playOut(e: Evening, pick: (voter: Who, v: GameView) => number | null = () => 0) {
  for (let guard = 0; guard < 200 && e.d.now?.winners === null; guard++) {
    const g = e.game();
    if (g.phase === 'write') writeAll(e);
    else if (g.phase === 'vote') {
      const at = g.at;
      for (const w of [...e.here]) {
        const v = e.qv(w);
        if (e.game().phase !== 'vote' || e.game().at !== at) break;
        if (!v.bout?.canVote) continue;
        const i = pick(w, v);
        const target = i === null ? undefined : v.bout.answers[i];
        if (target && !target.mine && !target.blank && !target.struck) e.okAct(w, { t: 'vote', i });
      }
      if (e.game().phase === 'vote' && e.game().at === at) e.wait(e.game().deadline! - e.now());
    } else e.okAct(annPhone, { t: 'next' });
  }
}

const QUIPS = { pace: 'normal', rounds: 2 };

// ---------- The prompts ----------

describe('the prompts', () => {
  it('are about 150 of our own, none twice, each a sensible length', () => {
    expect(PROMPTS.length).toBeGreaterThanOrEqual(150);
    const seen = new Set<string>();
    for (const p of PROMPTS) {
      const k = p.toLowerCase().replace(/[^a-z]/g, '');
      expect(seen.has(k), p).toBe(false);
      seen.add(k);
      expect(p.length, p).toBeGreaterThanOrEqual(12);
      expect(p.length, p).toBeLessThanOrEqual(70);
      expect(p, p).toBe(p.trim());
      expect(p).not.toMatch(/\s{2}|[\u0000-\u001f]/);
    }
  });
});

describe('messages and settings', () => {
  it('takes only messages and settings it knows', () => {
    expect(parseClientMessage({ t: 'answer', prompt: 1, text: 'hi' })).toEqual({ t: 'answer', prompt: 1, text: 'hi' });
    expect(parseClientMessage({ t: 'answer', prompt: 2, text: 'hi' })).toBeNull();
    expect(parseClientMessage({ t: 'answer', prompt: 0, text: 'x'.repeat(500) })).toBeNull();
    expect(parseClientMessage({ t: 'vote', i: 1 })).toEqual({ t: 'vote', i: 1 });
    expect(parseClientMessage({ t: 'vote', i: -1 })).toBeNull();
    expect(parseClientMessage({ t: 'vote', i: 1.5 })).toBeNull();
    expect(parseClientMessage({ t: 'strike', i: 0, on: true })).toEqual({ t: 'strike', i: 0, on: true });
    expect(parseClientMessage({ t: 'strike', i: 0 })).toBeNull();
    expect(parseClientMessage({ t: 'next', extra: 1 })).toEqual({ t: 'next' });
    expect(parseClientMessage({ t: 'kick' })).toBeNull();
    expect(parseClientMessage(null)).toBeNull();
    expect(parseSettings({ pace: 'quick', rounds: 1 })).toEqual({ pace: 'quick', rounds: 1 });
    expect(parseSettings({ pace: 'turbo', rounds: 1 })).toBeNull();
    expect(parseSettings({ pace: 'quick', rounds: 3 })).toBeNull();
    expect(parseRoomMessage(JSON.stringify({ t: 'pick', activity: 'quips', settings: QUIPS }), ACTIVITY_IDS)).toMatchObject({ activity: 'quips' });
  });

  it('tidies answers as names are tidied, up to 60 characters', () => {
    expect(tidyAnswer('  a  dragon\n with\u0000 hiccups ')).toBe('a dragon with hiccups');
    expect([...tidyAnswer('x'.repeat(80))]).toHaveLength(60);
    expect(tidyAnswer('\u200b  ')).toBe('');
  });
});

// ---------- Rounds and pairing ----------

describe('the rounds', () => {
  it('gives every player 2 prompts, each prompt to 2 players, and no prompt twice in a game', () => {
    for (const n of [3, 4, 5, 8]) {
      const e = evening(n, n * 7);
      e.ok(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS });
      expect(e.game().bouts).toHaveLength(n);
      const prompts: string[] = [];
      for (let round = 1; round <= 3; round++) {
        const g = e.game();
        expect(g.round).toBe(round);
        for (const p of g.players) expect(g.bouts.filter((b) => b.by.includes(p.key))).toHaveLength(round === 3 ? 1 : 2);
        for (const b of g.bouts) expect(b.by).toHaveLength(round === 3 ? n : 2);
        if (round < 3) for (const b of g.bouts) expect(new Set(b.by).size).toBe(2);
        prompts.push(...g.bouts.map((b) => b.prompt));
        // To the next round: write, then let every vote and result run out.
        writeAll(e);
        while (e.game().round === round && e.d.now!.winners === null) e.wait(e.game().deadline! - e.now());
      }
      expect(prompts).toHaveLength(2 * n + 1);
      expect(new Set(prompts).size).toBe(prompts.length);
      expect(e.d.now!.winners).not.toBeNull();
    }
  });

  it('pairs people with two different rivals, and new ones in round 2 where it can', () => {
    const e = evening(6, 3);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS });
    const pairs = (g: QuipsData) => new Set(g.bouts.map((b) => [...b.by].sort().join('|')));
    const first = pairs(e.game());
    for (const p of e.game().players) {
      const rivals = e
        .game()
        .bouts.filter((b) => b.by.includes(p.key))
        .map((b) => b.by.find((k) => k !== p.key));
      expect(new Set(rivals).size).toBe(2);
    }
    writeAll(e);
    while (e.game().round === 1) e.wait(e.game().deadline! - e.now());
    const second = pairs(e.game());
    expect([...second].filter((p) => first.has(p))).toEqual([]);
  });

  it('plays the shorter game: one round of duels, then the Grand Melee', () => {
    const e = evening(4);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: { pace: 'quick', rounds: 1 } });
    writeAll(e);
    while (e.game().round === 1) e.wait(e.game().deadline! - e.now());
    expect(e.game()).toMatchObject({ round: 2, phase: 'write' });
    expect(e.qv(annPhone)).toMatchObject({ melee: true, mine: [{ answer: null }] });
    expect(e.game().deadline! - e.now()).toBe(PACE_MS.quick.meleeWrite);
  });

  it('needs 3 players', () => {
    const e = evening(2);
    expect(e.send(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS })).toEqual({ error: 'Clash of Quips needs at least 3 players.' });
  });
});

// ---------- Scoring and winners ----------

describe('scoring', () => {
  const bout = (patch: Partial<Bout>): Bout => ({
    round: 1,
    melee: false,
    prompt: 'p',
    by: ['a', 'b'],
    text: { a: 'A', b: 'B' },
    order: ['a', 'b'],
    votes: {},
    struck: [],
    tallied: true,
    ...patch,
  });

  it('pays each vote by the round, and Unhorsed! for every vote (at least 2)', () => {
    expect(scoreBout(bout({ votes: { x: 'a', y: 'b' } }))).toMatchObject({ a: { votes: 1, points: 100, unhorsed: false }, b: { votes: 1, points: 100 } });
    expect(scoreBout(bout({ votes: { x: 'a', y: 'a' } }))).toMatchObject({ a: { votes: 2, points: 400, unhorsed: true }, b: { points: 0 } });
    expect(scoreBout(bout({ round: 2, votes: { x: 'a', y: 'a', z: 'a' } }))).toMatchObject({ a: { points: 1000, unhorsed: true } });
    // One vote is no sweep.
    expect(scoreBout(bout({ votes: { x: 'a' } })).a).toMatchObject({ points: 100, unhorsed: false });
    // The Melee: 300 a vote, no bonus, never for your own.
    const melee = bout({ melee: true, round: 3, by: ['a', 'b', 'c'], text: { a: 'A', b: 'B', c: 'C' }, votes: { a: 'b', b: 'a', c: 'a', x: 'a' } });
    expect(scoreBout(melee)).toMatchObject({ a: { votes: 3, points: 900, unhorsed: false }, b: { votes: 1, points: 300 }, c: { votes: 0 } });
  });

  it('counts no votes for a struck or blank answer, and nobody is unhorsed by one', () => {
    expect(scoreBout(bout({ votes: { x: 'a', y: 'a', z: 'b' }, struck: ['a'] }))).toMatchObject({ a: { votes: 0, points: 0 }, b: { votes: 1, points: 100 } });
    expect(scoreBout(bout({ votes: { x: 'b', y: 'b' }, struck: ['a'] })).b).toMatchObject({ points: 200, unhorsed: false });
    expect(scoreBout(bout({ votes: { x: 'b', y: 'b' }, text: { a: null, b: 'B' } })).b).toMatchObject({ points: 200, unhorsed: false });
  });
});

describe('a whole game in a room', () => {
  it('plays to its winners, who get their wins once, and shares a tie', () => {
    const e = evening(4);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS });
    expect(e.d.now!.players).toHaveLength(4);
    // Everyone votes for whichever answer is Ann's when they can, else the first.
    const annKey = e.keyOf(annPhone);
    playOut(e, (_, v) => {
      const g = e.game();
      const b = g.bouts[g.at]!;
      const i = b.order.indexOf(annKey);
      return i >= 0 && v.bout!.answers[i] && !v.bout!.answers[i]!.mine ? i : v.bout!.answers.findIndex((a) => !a.mine);
    });
    const g = e.qv(annPhone);
    expect(g.phase).toBe('over');
    const top = Math.max(...g.players.map((p) => p.score));
    const winners = g.players.filter((p) => p.score === top).map((p) => p.key);
    expect(winners).toContain(annKey);
    expect(e.d.now!.winners).toEqual(winners);
    expect(
      e.d.seats
        .filter((s) => s.wins === 1)
        .map((s) => s.key)
        .sort(),
    ).toEqual([...winners].sort());
    expect(e.d.history).toEqual([{ id: 'quips', winners: winners.map((k) => e.d.seats.find((s) => s.key === k)!.name), at: expect.any(String) }]);
    // The end shows the Melee's result.
    expect(g.bout).toMatchObject({ melee: true });
    expect(g.bout!.answers.every((a) => a.by)).toBe(true);
    // Nothing more counts, and Play again keeps the settings.
    expect(e.act(annPhone, { t: 'next' })).toEqual({ error: 'This game is over.' });
    e.ok(annPhone, { t: 'again' });
    expect(e.d.now).toMatchObject({ id: 'quips', game: 2, settings: QUIPS, winners: null });
  });

  it('shares the win on a tie, and nobody wins when nobody scored', () => {
    const e = evening(3);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: { pace: 'quick', rounds: 1 } });
    // Nobody ever votes.
    playOut(e, () => null);
    expect(e.d.now!.winners).toEqual([]);
    expect(e.d.seats.every((s) => s.wins === 0)).toBe(true);
  });
});

// ---------- Secrets ----------

describe('what each page sees', () => {
  it('while writing: each player only their own prompts; the TV, a watcher and the audience none, and no answers', () => {
    const e = evening(4);
    const aud = phone('Aud');
    e.seat(aud, 'Aud'); // seated, but picked after the game starts: the audience
    e.here.delete(aud);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS });
    e.here.add(aud);
    e.okAct(annPhone, { t: 'answer', prompt: 0, text: 'A secret quip from Ann' });
    const g = e.game();
    const ben = e.phones[1]!;
    const promptsOf = (w: Who) => g.bouts.filter((b) => b.by.includes(e.keyOf(w))).map((b) => b.prompt);
    expect(e.qv(ben).mine!.map((m) => m.prompt)).toEqual(promptsOf(ben));
    expect(e.qv(annPhone).mine).toEqual([
      { prompt: promptsOf(annPhone)[0], answer: 'A secret quip from Ann' },
      { prompt: promptsOf(annPhone)[1], answer: null },
    ]);
    for (const w of [ben, TV, WATCHER, aud]) {
      const seen = JSON.stringify(e.look(w));
      expect(seen).not.toContain('A secret quip from Ann');
      for (const b of g.bouts)
        if (!b.by.includes(w.secret ? (e.d.seats.find((s) => s.secrets.includes(w.secret!))?.key ?? '-') : '-'))
          expect(seen, b.prompt).not.toContain(JSON.stringify(b.prompt).slice(1, -1));
    }
    expect(e.qv(aud)).toMatchObject({ audience: true, playing: false, mine: null, bout: null });
    expect(e.qv(TV)).toMatchObject({ audience: false, playing: false, mine: null });
    // Who's done shows, never what.
    expect(e.qv(TV).players.find((p) => p.key === e.keyOf(annPhone))).toMatchObject({ done: 1, of: 2 });
  });

  it('while voting: the answers with no names, only this duel’s, and the writers mark their own', () => {
    const e = evening(4);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS });
    writeAll(e, (name, i) => `quip-${name}-${i}`);
    const g = e.game();
    expect(g.phase).toBe('vote');
    const b = g.bouts[0]!;
    const later = g.bouts.slice(1);
    const writer = e.byKey(b.by[0]!);
    const voter = e.phones.find((w) => !b.by.includes(e.keyOf(w)))!;
    for (const w of [...e.phones, TV, WATCHER]) {
      const seen = e.look(w);
      const v = seen.activity!.view as GameView;
      expect(v.bout!.prompt).toBe(b.prompt);
      expect(v.bout!.answers.map((a) => a.text).sort()).toEqual(b.by.map((k) => g.bouts[0]!.text[k]).sort());
      for (const a of v.bout!.answers) {
        expect(a).not.toHaveProperty('by');
        expect(a).not.toHaveProperty('voters');
        expect(a).not.toHaveProperty('votes');
      }
      const json = JSON.stringify(seen.activity);
      for (const x of later) {
        expect(json).not.toContain(x.prompt);
        for (const t of Object.values(x.text)) expect(json).not.toContain(t!);
      }
    }
    expect(e.qv(writer).bout).toMatchObject({ inIt: true, canVote: false });
    expect(e.qv(writer).bout!.answers.filter((a) => a.mine)).toHaveLength(1);
    expect(e.qv(voter).bout).toMatchObject({ inIt: false, canVote: true, yourVote: null });
    expect(e.qv(voter).bout!.answers.some((a) => a.mine)).toBe(false);
    expect(e.act(writer, { t: 'vote', i: 0 })).toEqual({ error: 'This is your duel. Everyone else votes on it.' });
    // Who voted for what shows only once the vote is in.
    e.okAct(voter, { t: 'vote', i: 1 });
    expect(e.qv(voter).bout).toMatchObject({ voted: 1, yourVote: 1 });
    expect(JSON.stringify(e.look(TV).activity)).not.toContain(e.keyOf(voter) + '"]');
    e.wait(e.game().deadline! - e.now());
    const tallied = e.qv(TV).bout!;
    expect(e.game().phase).toBe('tally');
    expect(tallied.answers[1]).toMatchObject({ by: { key: b.order[1] }, votes: 1, voters: [e.keyOf(voter)], points: 100, won: true });
  });

  it('never sends a phone id or an account id, over the venue either', async () => {
    const v = await venue();
    const ben = v.open(phone('Ben', person('Ben')));
    const cat = v.open(phone('Cat'));
    await v.say(ben, { t: 'join', name: 'x' });
    await v.say(cat, { t: 'join', name: 'Cat' });
    const tv = v.open(TV);
    await v.say(v.a, { t: 'pick', activity: 'quips', settings: QUIPS });
    for (const p of [v.a, ben, cat]) {
      const mine = (p.last().activity!.view as GameView).mine!;
      for (const [i] of mine.entries()) await v.say(p, { t: 'act', m: { t: 'answer', prompt: i, text: `from ${i}` } });
    }
    const all = JSON.stringify([...v.a.got, ...ben.got, ...cat.got, ...tv.got]);
    expect(all).not.toMatch(/u-ann|u-ben|secret0000/);
    expect((tv.last().activity!.view as GameView).phase).toBe('vote');
  });
});

// ---------- Timers ----------

describe('the timers', () => {
  it('blank a missing answer, which shows but can’t get votes; a missing vote just doesn’t count', () => {
    const e = evening(3);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS });
    expect(e.game().deadline! - e.now()).toBe(PACE_MS.normal.write);
    // Only Ann writes.
    e.qv(annPhone).mine!.forEach((_, i) => e.okAct(annPhone, { t: 'answer', prompt: i, text: `Ann ${i}` }));
    e.wait(PACE_MS.normal.write - 1);
    expect(e.game().phase).toBe('write');
    e.wait(1);
    expect(e.game().phase).toBe('vote');
    expect(e.game().deadline! - e.now()).toBe(PACE_MS.normal.vote);
    const b = e.game().bouts[0]!;
    const voter = e.phones.find((w) => !b.by.includes(e.keyOf(w)))!;
    const v = e.qv(voter).bout!;
    const blank = v.answers.find((a) => a.blank);
    expect(blank).toMatchObject({ text: BLANK });
    if (blank) expect(e.act(voter, { t: 'vote', i: blank.i })).toEqual({ error: 'That scroll was blank.' });
    // Nobody votes: the vote closes on the clock, then the result, then the next duel.
    e.wait(PACE_MS.normal.vote);
    expect(e.game().phase).toBe('tally');
    expect(e.qv(voter).bout!.answers.every((a) => a.votes === 0)).toBe(true);
    e.wait(TALLY_MS);
    // The next duel; one with no answer at all goes straight to its result.
    const next = e.game().bouts[1]!;
    expect(e.game()).toMatchObject({ at: 1, phase: next.by.some((k) => next.text[k]) ? 'vote' : 'tally' });
  });

  it('end writing when everyone has written, and voting soon after every player has voted', () => {
    const e = evening(4);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS });
    writeAll(e);
    expect(e.game().phase).toBe('vote');
    const b = e.game().bouts[0]!;
    const voters = e.phones.filter((w) => !b.by.includes(e.keyOf(w)));
    e.okAct(voters[0]!, { t: 'vote', i: 0 });
    expect(e.game().deadline! - e.now()).toBe(PACE_MS.normal.vote);
    e.okAct(voters[1]!, { t: 'vote', i: 0 });
    // Every player who may vote has: 3 seconds more for the audience.
    expect(e.game().deadline! - e.now()).toBe(3000);
    // Changing a vote is fine; voting the same again changes nothing.
    const before = e.d;
    e.okAct(voters[1]!, { t: 'vote', i: 0 });
    expect(e.d).toBe(before);
    e.okAct(voters[1]!, { t: 'vote', i: 1 });
    e.wait(3000);
    expect(e.game().phase).toBe('tally');
    // The host may move on before the result's timer.
    expect(e.act(voters.find((w) => w !== annPhone)!, { t: 'next' })).toEqual({ error: 'Only the host can move things on.' });
    e.okAct(annPhone, { t: 'next' });
    expect(e.game()).toMatchObject({ phase: 'vote', at: 1 });
    expect(e.act(annPhone, { t: 'next' })).toEqual({ error: 'That waits for the timer.' });
  });

  it('show the scores between rounds, then the next round', () => {
    const e = evening(3);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS });
    writeAll(e);
    while (e.game().phase !== 'scores') e.wait(e.game().deadline! - e.now());
    expect(e.game().deadline! - e.now()).toBe(SCORES_MS);
    expect(e.qv(TV)).toMatchObject({ phase: 'scores', bout: null, round: 1 });
    e.wait(SCORES_MS);
    expect(e.game()).toMatchObject({ phase: 'write', round: 2 });
  });
});

// ---------- The host's strike ----------

describe('the host’s strike', () => {
  it('takes an answer’s votes away, lets its voters vote again, and can be undone', () => {
    const e = evening(5);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS });
    writeAll(e);
    // A duel Ann isn't in, so she votes too.
    while (e.game().bouts[e.game().at]!.by.includes(e.keyOf(annPhone))) {
      e.wait(e.game().deadline! - e.now());
      e.wait(TALLY_MS);
    }
    const b = e.game().bouts[e.game().at]!;
    const voters = e.phones.filter((w) => !b.by.includes(e.keyOf(w)));
    expect(voters).toHaveLength(3);
    for (const w of voters) e.okAct(w, { t: 'vote', i: 0 });
    const other = voters.find((w) => w !== annPhone)!;
    expect(e.act(other, { t: 'strike', i: 0, on: true })).toEqual({ error: 'Only the host can strike an answer.' });
    e.okAct(annPhone, { t: 'strike', i: 0, on: true });
    const seen = e.qv(other).bout!;
    expect(seen.answers[0]).toMatchObject({ struck: true });
    expect(seen).toMatchObject({ voted: 0, yourVote: null });
    // Struck mid-vote: there's time to vote again, and none for it.
    expect(e.game().deadline! - e.now()).toBeGreaterThanOrEqual(8000);
    expect(e.act(other, { t: 'vote', i: 0 })).toEqual({ error: 'The host struck that answer.' });
    e.okAct(other, { t: 'vote', i: 1 });
    e.wait(e.game().deadline! - e.now());
    const tallied = e.qv(TV).bout!;
    expect(tallied.answers[0]).toMatchObject({ struck: true, votes: 0, points: 0 });
    expect(tallied.answers[1]).toMatchObject({ votes: 1, points: 100, unhorsed: false });
    // Restored while its result is on screen: its votes count again.
    e.okAct(annPhone, { t: 'strike', i: 0, on: false });
    expect(e.qv(TV).bout!.answers[0]).toMatchObject({ struck: false, votes: 2, points: 200 });
    // Once the duel has gone by, it can't be struck.
    e.okAct(annPhone, { t: 'next' });
    while (e.game().phase === 'vote') e.wait(e.game().deadline! - e.now());
    if (e.game().phase === 'scores') expect(e.act(annPhone, { t: 'strike', i: 0, on: true })).toEqual({ error: 'There’s no answer on screen to strike.' });
  });

  it('works on the Grand Melee too, and can’t strike a blank scroll', () => {
    const e = evening(3);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: { pace: 'quick', rounds: 1 } });
    writeAll(e);
    while (e.game().round === 1) e.wait(e.game().deadline! - e.now());
    // Only Ann and Ben answer the Melee.
    e.okAct(annPhone, { t: 'answer', prompt: 0, text: 'Ann melee' });
    e.okAct(e.phones[1]!, { t: 'answer', prompt: 0, text: 'Ben melee' });
    e.wait(e.game().deadline! - e.now());
    expect(e.game().phase).toBe('vote');
    const v = e.qv(e.phones[2]!).bout!;
    expect(v).toMatchObject({ melee: true, canVote: true });
    const blank = v.answers.find((a) => a.blank)!;
    expect(e.act(annPhone, { t: 'strike', i: blank.i, on: true })).toEqual({ error: 'That scroll was blank already.' });
    const ben = v.answers.find((a) => a.text === 'Ben melee')!;
    e.okAct(annPhone, { t: 'strike', i: ben.i, on: true });
    expect(e.act(e.phones[2]!, { t: 'vote', i: ben.i })).toEqual({ error: 'The host struck that answer.' });
    // Your own answer isn't yours to vote for.
    const own = e.qv(annPhone).bout!.answers.find((a) => a.mine)!;
    expect(e.act(annPhone, { t: 'vote', i: own.i })).toEqual({ error: 'You can’t vote for your own answer.' });
  });
});

// ---------- Leaving and the audience ----------

describe('leaving mid-game', () => {
  it('blanks what they hadn’t written, ends writing if everyone left has, and keeps playing', () => {
    const e = evening(4);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS });
    const dan = e.phones[3]!;
    const danKey = e.keyOf(dan);
    e.qv(dan).mine!.forEach((_, i) => i === 0 && e.okAct(dan, { t: 'answer', prompt: 0, text: 'Dan was here' }));
    for (const w of e.phones.slice(0, 3)) e.qv(w).mine!.forEach((_, i) => e.okAct(w, { t: 'answer', prompt: i, text: `${i} from someone` }));
    expect(e.game().phase).toBe('write');
    e.ok(dan, { t: 'leave' });
    expect(e.game().phase).toBe('vote');
    const his = e.game().bouts.filter((b) => b.by.includes(danKey));
    expect(his.map((b) => b.text[danKey]).sort()).toEqual(['Dan was here', null].sort());
    expect(e.game().players.find((p) => p.key === danKey)!.gone).toBe(true);
    // The next round leaves him out.
    playOut(e);
    expect(e.d.now!.winners).not.toContain(danKey);
    expect(
      e
        .game()
        .past.filter((b) => b.round === 2)
        .every((b) => !b.by.includes(danKey)),
    ).toBe(true);
  });

  it('ends with nobody winning when fewer than 2 are left', () => {
    const e = evening(3);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS });
    e.ok(e.phones[1]!, { t: 'leave' });
    expect(e.game().phase).toBe('write');
    e.ok(annPhone, { t: 'kick', seat: e.keyOf(e.phones[2]!) });
    expect(e.game()).toMatchObject({ phase: 'over', ended: true });
    expect(e.d.now!.winners).toEqual([]);
    expect(e.qv(annPhone)).toMatchObject({ ended: true, bout: null });
  });
});

describe('the audience', () => {
  it('lets seats that aren’t playing vote, people who join mid-game included, and counts them the same', () => {
    const e = evening(3);
    e.ok(annPhone, { t: 'pick', activity: 'quips', settings: QUIPS });
    const late = phone('Late');
    e.seat(late, 'Late');
    expect(e.d.now!.players).not.toContain(e.keyOf(late));
    expect(e.qv(late)).toMatchObject({ audience: true, playing: false, mine: null });
    expect(e.act(late, { t: 'answer', prompt: 0, text: 'me too' })).toEqual({ error: 'You’re not playing this game. You can vote on the duels.' });
    // Someone watching without a seat can't vote at all.
    expect(e.send(WATCHER, { t: 'act', m: { t: 'vote', i: 0 } })).toEqual({ error: 'Take a seat first.' });
    writeAll(e);
    const b = e.game().bouts[0]!;
    const voter = e.phones.find((w) => !b.by.includes(e.keyOf(w)))!;
    expect(e.qv(late).bout).toMatchObject({ canVote: true, inIt: false });
    e.okAct(late, { t: 'vote', i: 0 });
    // The only player who may vote does: the audience's grace, then the result.
    e.okAct(voter, { t: 'vote', i: 0 });
    expect(e.game().deadline! - e.now()).toBe(3000);
    e.wait(3000);
    const a = e.qv(TV).bout!.answers[0]!;
    expect(a).toMatchObject({ votes: 2, points: 400, unhorsed: true });
    expect(a.voters!.sort()).toEqual([e.keyOf(late), e.keyOf(voter)].sort());
  });
});

// ---------- Through the venue ----------

function socketPage(who: Who) {
  const got: ServerMessage[] = [];
  const s: PartySocket = { who, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
  const last = () => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)!.game;
  return { s, got, last };
}

async function venue() {
  let data: RoomData | null = null;
  const sockets: PartySocket[] = [];
  const clock = { t: T.getTime() };
  const alarm = { at: null as number | null };
  const host = new PartyHost({
    load: () => (data ? structuredClone(data) : null),
    save: (d) => (data = structuredClone(d)),
    sockets: () => sockets,
    db: testDb().db,
    alarmAt: (when) => (alarm.at = when),
    now: () => new Date(clock.t),
    rand: rng(5),
    every: () => () => {},
  });
  const a = socketPage(annPhone);
  await host.create({ code: 'BRKTMP', opener: ann, secret: annPhone.secret! });
  const open = (who: Who) => {
    const p = socketPage(who);
    sockets.push(p.s);
    host.welcome(p.s);
    return p;
  };
  sockets.push(a.s);
  host.welcome(a.s);
  const say = (p: ReturnType<typeof socketPage>, m: unknown) => host.message(p.s, JSON.stringify(m));
  /** The alarm goes off when it's set for. */
  const ring = async () => {
    clock.t = alarm.at!;
    await host.tick();
  };
  return { host, a, open, say, ring, alarm, data: () => data! };
}

describe('in the venue', () => {
  it('plays a whole game over sockets on the alarm alone, and the winners get their wins', async () => {
    const v = await venue();
    const ben = v.open(phone('Ben'));
    const cat = v.open(phone('Cat'));
    await v.say(ben, { t: 'join', name: 'Ben' });
    await v.say(cat, { t: 'join', name: 'Cat' });
    const tv = v.open(TV);
    await v.say(v.a, { t: 'pick', activity: 'quips', settings: { pace: 'quick', rounds: 1 } });
    const now = () => tv.last().activity!.view as GameView;
    expect(now()).toMatchObject({ phase: 'write', round: 1 });
    expect(v.alarm.at).toBe(T.getTime() + PACE_MS.quick.write);
    // Everyone writes their first prompt only; Ben's page asks something it may not.
    for (const p of [v.a, ben, cat]) await v.say(p, { t: 'act', m: { t: 'answer', prompt: 0, text: 'first!' } });
    await v.say(ben, { t: 'act', m: { t: 'strike', i: 0, on: true } });
    expect(ben.got.at(-2)).toEqual({ t: 'error', message: 'Only the host can strike an answer.' });
    // The clock does the rest; each vote, Ben and Cat vote for the first answer they may.
    for (let guard = 0; guard < 40 && !v.a.last().activity!.winners; guard++) {
      const g = now();
      if (g.phase === 'vote')
        for (const p of [v.a, ben, cat]) {
          const mine = (p.last().activity!.view as GameView).bout!;
          const i = mine.answers.findIndex((x) => !x.mine && !x.blank && !x.struck);
          if (mine.canVote && i >= 0) await v.say(p, { t: 'act', m: { t: 'vote', i } });
        }
      await v.ring();
    }
    const end = v.a.last();
    expect((end.activity!.view as GameView).phase).toBe('over');
    expect(end.activity!.winners!.length).toBeGreaterThan(0);
    for (const k of end.activity!.winners!) expect(end.seats.find((s) => s.key === k)!.wins).toBe(1);
    expect(v.alarm.at).toBeNull();
  });

  it('lets the audience vote over a socket, and a player leave mid-game', async () => {
    const v = await venue();
    const ben = v.open(phone('Ben'));
    const cat = v.open(phone('Cat'));
    const dan = v.open(phone('Dan'));
    for (const [p, n] of [
      [ben, 'Ben'],
      [cat, 'Cat'],
      [dan, 'Dan'],
    ] as const)
      await v.say(p, { t: 'join', name: n });
    await v.say(v.a, { t: 'pick', activity: 'quips', settings: QUIPS });
    const aud = v.open(phone('Aud'));
    await v.say(aud, { t: 'join', name: 'Aud' });
    expect(aud.last().activity!.players).toHaveLength(4);
    expect(aud.last().activity!.players).not.toContain(aud.last().you);
    await v.say(dan, { t: 'leave' });
    expect(v.data().now!.players).toHaveLength(3);
    for (const p of [v.a, ben, cat]) {
      const mine = (p.last().activity!.view as GameView).mine!;
      for (const [i] of mine.entries()) await v.say(p, { t: 'act', m: { t: 'answer', prompt: i, text: `${i}` } });
    }
    const g = aud.last().activity!.view as GameView;
    expect(g.phase).toBe('vote');
    expect(g.bout!.canVote).toBe(true);
    const i = g.bout!.answers.findIndex((a) => !a.blank);
    await v.say(aud, { t: 'act', m: { t: 'vote', i } });
    expect((aud.last().activity!.view as GameView).bout).toMatchObject({ yourVote: i, voted: 1 });
  });
});
