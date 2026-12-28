/**
 * Con Artists (docs/conartists.md): its prompts, its rules (shared/conartists/game.ts), and what
 * the room (shared/party/room.ts, worker/party/host.ts) does for it: drawings bigger than
 * other games' messages, and the pad kept quietly while people draw.
 */
import { describe, expect, it } from 'vitest';
import { conartistsActivity } from '../shared/conartists/activity';
import { PROMPTS } from '../shared/conartists/prompts';
import { applyMessage, countedVotes, createGame, draft, leave, result, scores, timeout, view, type ConArtistsData } from '../shared/conartists/game';
import { AUDIENCE_GRACE_MS, DEFAULT_SETTINGS, HANDOFF_MS, MAX_PLAYERS, MIN_OPTIONS, PACE_MS, PITCH_MAX, gist, nightName, parseClientMessage, parseSettings, tidyPitch, type ClientMessage, type GameView, type Settings } from '../shared/conartists/online';
import type { ClientMessage as RoomMessage, ServerMessage } from '../shared/party/online';
import type { RoomData, Who } from '../shared/party/room';
import { encodePath, type Sketch } from '../shared/sketch';
import { PartyHost, type PartySocket } from '../worker/party/host';
import { revealTimes } from '../src/games/conartists/reveal';
import { testDb } from './d1';

const T = Date.parse('2026-12-27T19:00:00Z');
const SKETCH: Sketch = [[1, 1, encodePath([10, 10, 200, 300])]];
const ERASED: Sketch = [[0, 1, encodePath([10, 10])]];

function rng(seed = 7) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function game(people = 4, settings: Settings = { pace: 'normal', quarters: 1 }) {
  const rand = rng();
  let t = T;
  const ctx = () => ({ now: new Date(t), rand });
  const keys = ['ann', 'ben', 'cat', 'dan', 'eve', 'fay', 'gus', 'hal'].slice(0, people);
  const start = createGame({ code: 'BRKTMP', players: keys.map((key) => ({ key, name: key, picture: null })), settings }, ctx());
  if ('error' in start) throw new Error(start.error);
  let d = start.data;
  const send = (seat: string, m: ClientMessage) => {
    const c = applyMessage(d, { seat, host: seat === 'ann' }, m, ctx());
    if ('error' in c) return c.error;
    d = c.data;
    return null;
  };
  const ok = (seat: string, m: ClientMessage) => expect(send(seat, m)).toBeNull();
  const g = {
    keys,
    get d() {
      return d;
    },
    set d(n: ConArtistsData) {
      d = n;
    },
    ctx,
    send,
    ok,
    wait(ms: number) {
      t += ms;
      const c = timeout(d, ctx());
      if (c && 'data' in c) d = c.data;
    },
    see: (seat: string | null, tv = false): GameView => view(d, { seat, host: { key: 'ann', name: 'ann' }, online: new Set(keys), tv, runner: false, now: t }),
    ad: () => d.ads[d.at]!,
    writers: () => keys.filter((k) => k !== d.ads[d.at]!.artist),
    draw: () => keys.forEach((k) => ok(k, { t: 'draw', sketch: SKETCH })),
    pitch: () => g.writers().forEach((k) => ok(k, { t: 'pitch', text: `${k} makes a thing` })),
    place: (by: string | 'real') => d.ads[d.at]!.options.findIndex((o) => (by === 'real' ? o.real : o.by === by)),
  };
  return g;
}

describe('the prompts', () => {
  it('are enough for the biggest game, each its own, and dressed as a made-up one would be', () => {
    // Each player's prompt, a swap and the intern's ideas, each quarter.
    expect(PROMPTS.length).toBeGreaterThanOrEqual(MAX_PLAYERS * 2 * (2 + MIN_OPTIONS - 1));
    expect(new Set(PROMPTS.map(gist)).size).toBe(PROMPTS.length);
    for (const b of PROMPTS) expect(tidyPitch(b)).toBe(b);
  });
  it('tidies a made-up one to match', () => {
    expect(tidyPitch('  hats   for whales. ')).toBe('HATS FOR WHALES');
    expect([...tidyPitch('x'.repeat(100))]).toHaveLength(PITCH_MAX);
    expect(tidyPitch(' .\u200b ')).toBe('');
  });
  it('tells the same prompt said another way', () => {
    expect(gist('An umbrella for the Fish!')).toBe(gist('Umbrellas for fish'));
    expect(gist('Umbrellas for cats')).not.toBe(gist('Umbrellas for fish'));
  });
});

describe('messages and settings', () => {
  it('takes only ones that make sense', () => {
    expect(parseClientMessage({ t: 'draw', sketch: SKETCH })).toEqual({ t: 'draw', sketch: SKETCH });
    for (const bad of [null, {}, { t: 'draw' }, { t: 'draw', sketch: [[99, 0, 'KK']] }, { t: 'vote', i: -1 }, { t: 'vote', i: 8 }, { t: 'strike', i: 0 }, { t: 'pitch', text: 'x'.repeat(401) }, { t: 'win' }]) expect(parseClientMessage(bad)).toBeNull();
    expect(parseSettings(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({ pace: 'normal', quarters: 3 })).toBeNull();
  });
  it('names its nights', () => expect([nightName(1), nightName(2)]).toEqual(['Opening night', 'Closing night']));
});

describe('drawing', () => {
  it('gives everyone their own prompt, seen by nobody else', () => {
    const g = game();
    expect(new Set(g.d.ads.map((a) => a.prompt)).size).toBe(4);
    for (const k of g.keys) {
      const text = JSON.stringify(g.see(k));
      for (const a of g.d.ads) expect(text.includes(a.prompt)).toBe(a.artist === k);
    }
    for (const a of g.d.ads) for (const w of [g.see(null, true), g.see('watcher')]) expect(JSON.stringify(w)).not.toContain(a.prompt);
  });
  it('trades a patron once, starting the drawing over', () => {
    const g = game();
    g.d = draft(g.d, 'ben', SKETCH);
    const before = g.see('ben').mine!.prompt;
    g.ok('ben', { t: 'swap' });
    expect(g.see('ben').mine).toMatchObject({ sketch: [], canSwap: false });
    expect(g.see('ben').mine!.prompt).not.toBe(before);
    expect(g.send('ben', { t: 'swap' })).toMatch(/only drop one/);
  });
  it('moves on once every piece is in, and takes each only once', () => {
    const g = game(3);
    g.ok('ann', { t: 'draw', sketch: SKETCH });
    expect(g.send('ann', { t: 'draw', sketch: SKETCH })).toMatch(/already/);
    expect(g.send('watcher', { t: 'draw', sketch: SKETCH })).toMatch(/not playing/);
    g.ok('ben', { t: 'draw', sketch: SKETCH });
    expect(g.d.phase).toBe('draw');
    g.ok('cat', { t: 'draw', sketch: SKETCH });
    expect(g.d.phase).toBe('pitch');
    expect(g.see(null, true).ad!.of).toBe(3);
  });
  it('gives phones a moment past the clock to send, then runs what the room has and skips blanks', () => {
    const g = game(3);
    g.d = draft(g.d, 'ann', SKETCH);
    g.d = draft(g.d, 'ben', ERASED);
    expect(g.see('ann').timeLeft).toBe(PACE_MS.normal.draw);
    g.wait(PACE_MS.normal.draw);
    expect(g.see('ann').timeLeft).toBe(0);
    g.ok('cat', { t: 'draw', sketch: SKETCH });
    g.wait(HANDOFF_MS);
    expect(g.d.phase).toBe('pitch');
    expect(g.d.ads.map((a) => a.artist).sort()).toEqual(['ann', 'cat']);
    expect(g.d.missed).toEqual(['ben']);
  });
  it('ends with nobody winning when nobody draws', () => {
    const g = game(3);
    g.wait(PACE_MS.normal.draw + HANDOFF_MS);
    expect(g.d.phase).toBe('over');
    expect(result(g.d)).toEqual({ winners: [] });
  });
  it('ignores a pad once its ad is in', () => {
    const g = game(3);
    g.ok('ann', { t: 'draw', sketch: SKETCH });
    expect(draft(g.d, 'ann', ERASED)).toBe(g.d);
  });
});

describe('making up prompts', () => {
  it('is for everyone but the artist, once', () => {
    const g = game();
    g.draw();
    const [w] = g.writers();
    expect(g.send(g.ad().artist, { t: 'pitch', text: 'Hats' })).toMatch(/your piece/);
    expect(g.send(w!, { t: 'pitch', text: ' ... ' })).toMatch(/Write something/);
    g.ok(w!, { t: 'pitch', text: 'Hats for whales' });
    expect(g.send(w!, { t: 'pitch', text: 'Hats for dogs' })).toMatch(/already/);
  });
  it('refuses a copy of someone else’s', () => {
    const g = game();
    g.draw();
    const [a, b] = g.writers() as [string, string];
    g.ok(a, { t: 'pitch', text: 'Hats for whales' });
    expect(g.send(b, { t: 'pitch', text: 'a hat for the whale' })).toMatch(/Too close/);
  });
  it('takes the real one, from as many as write it, and puts up fewer to pick from', () => {
    for (const [people, right, left] of [[4, 1, 3], [4, 2, 2], [4, 3, 2], [3, 1, 3], [3, 2, 2], [8, 3, 5]] as const) {
      const g = game(people);
      g.draw();
      const prompt = g.ad().prompt;
      g.writers().forEach((k, i) => g.ok(k, { t: 'pitch', text: i < right ? `the ${prompt.toLowerCase()}!` : `${k} makes a thing` }));
      expect(g.d.phase).toBe('vote');
      expect(g.ad().options).toHaveLength(left);
      expect(g.ad().options.filter((o) => gist(o.text) === gist(prompt))).toEqual([{ text: prompt, by: null, real: true, struck: false }]);
    }
  });
  it('tells whoever wrote the real one nothing until the reveal, and pays their vote for it', () => {
    const g = game();
    g.draw();
    const [a, b, c] = g.writers() as [string, string, string];
    g.ok(a, { t: 'pitch', text: g.ad().prompt });
    for (const k of [b, c]) g.ok(k, { t: 'pitch', text: `${k} makes a thing` });
    for (const o of g.see(a).ad!.options!) expect(o).toEqual({ i: o.i, text: o.text, struck: false, mine: false });
    for (const k of [a, b, c]) g.ok(k, { t: 'vote', i: g.place('real') });
    g.wait(AUDIENCE_GRACE_MS);
    expect(scores(g.d)).toEqual({ [g.ad().artist]: 1500, [a]: 1000, [b]: 1000, [c]: 1000 });
  });
  it('shows nobody the real prompt, or which is whose, before the reveal', () => {
    const g = game();
    g.draw();
    const prompt = g.ad().prompt;
    for (const s of [...g.writers(), null]) expect(JSON.stringify(g.see(s))).not.toContain(prompt);
    g.pitch();
    expect(g.d.phase).toBe('vote');
    for (const s of [...g.keys, null, 'watcher'])
      for (const o of g.see(s).ad!.options!) {
        expect(o).not.toHaveProperty('real');
        expect(o).not.toHaveProperty('by');
        expect(o.mine).toBe(s !== null && g.d.ads[g.d.at]!.options[o.i]!.by === s);
      }
  });
  it('has the intern fill in when there are few', () => {
    const g = game(3);
    g.draw();
    g.wait(PACE_MS.normal.pitch);
    expect(g.ad().options).toHaveLength(MIN_OPTIONS);
    expect(g.ad().options.filter((o) => o.real)).toHaveLength(1);
  });
});

describe('the vote', () => {
  const voting = (people = 4) => {
    const g = game(people);
    g.draw();
    g.pitch();
    return g;
  };
  it('is not for the artist, nor for your own', () => {
    const g = voting();
    const [w] = g.writers();
    expect(g.send(g.ad().artist, { t: 'vote', i: 0 })).toMatch(/your piece/);
    expect(g.send(w!, { t: 'vote', i: g.place(w!) })).toMatch(/made that one up/);
  });
  it('pays for finding it, for being understood and for fooling people, the audience’s votes too', () => {
    const g = voting();
    const [a, b, c] = g.writers() as [string, string, string];
    g.ok(a, { t: 'vote', i: g.place('real') });
    g.ok(b, { t: 'vote', i: g.place(a) });
    g.ok(c, { t: 'vote', i: g.place(a) });
    g.ok('watcher', { t: 'vote', i: g.place('real') });
    expect(scores(g.d)).toEqual({ ann: 0, ben: 0, cat: 0, dan: 0 });
    g.wait(AUDIENCE_GRACE_MS);
    expect(g.d.phase).toBe('reveal');
    expect(scores(g.d)).toEqual({ [g.ad().artist]: 1000, [a]: 2000, [b]: 0, [c]: 0 });
    expect(g.see(b).ad!.options!.find((o) => o.real)!.voters).toEqual([a, 'watcher']);
  });
  it('lets the host strike a prompt, whose voters vote again', () => {
    const g = voting();
    const [a, b, c] = g.writers() as [string, string, string];
    g.ok(b, { t: 'vote', i: g.place(a) });
    expect(g.send('ben', { t: 'strike', i: g.place(a), on: true })).toMatch(/Only the host/);
    g.ok('ann', { t: 'strike', i: g.place(a), on: true });
    expect(countedVotes(g.ad())).toEqual([]);
    expect(g.see(b).ad!.yourVote).toBeNull();
    expect(g.send(c, { t: 'vote', i: g.place(a) })).toMatch(/struck/);
  });
  it('lets the host pull an ad, which then pays nobody', () => {
    const g = voting();
    const [a] = g.writers();
    g.ok(a!, { t: 'vote', i: g.place('real') });
    expect(g.send('ben', { t: 'pull' })).toMatch(/Only the host/);
    g.ok('ann', { t: 'pull' });
    expect(g.d).toMatchObject({ phase: 'pitch', at: 1 });
    expect(Object.values(scores(g.d))).toEqual([0, 0, 0, 0]);
  });
});

describe('a whole game', () => {
  const play = (g: ReturnType<typeof game>) => {
    for (let guard = 0; g.d.phase !== 'over' && guard < 99; guard++) {
      if (g.d.phase === 'draw') g.draw();
      else if (g.d.phase === 'pitch') g.pitch();
      else if (g.d.phase === 'vote') {
        g.writers().forEach((k) => g.ok(k, { t: 'vote', i: k === 'ben' ? g.place('real') : g.place(g.writers().find((w) => w !== k)!) }));
        g.wait(AUDIENCE_GRACE_MS);
      } else g.ok('ann', { t: 'next' });
    }
  };
  it('plays both quarters, the second at double, and never the same client twice', () => {
    const g = game(4, { pace: 'quick', quarters: 2 });
    play(g);
    const ads = [...g.d.past, ...g.d.ads];
    expect(ads).toHaveLength(8);
    expect(new Set(ads.map((a) => a.prompt)).size).toBe(8);
    const one = game(4, { pace: 'quick', quarters: 1 });
    play(one);
    expect(g.d.quarter).toBe(2);
    // Ben finds all three each quarter: 3,000, then 6,000 at double pay.
    expect(scores(one.d).ben).toBeGreaterThanOrEqual(3000);
    expect(scores(g.d).ben).toBeGreaterThanOrEqual(9000);
    expect(g.see('cat').wall).toHaveLength(8);
    expect(g.see('cat').awards.map((a) => a.id)).toEqual(['spin', 'clear']);
    expect(result(g.d)!.winners.length).toBeGreaterThan(0);
  });
  it('plays with the most players, and never runs out of prompts', () => {
    const g = game(MAX_PLAYERS, { pace: 'quick', quarters: 2 });
    play(g);
    expect(g.see(null, true).wall).toHaveLength(16);
  });
});

describe('leaving', () => {
  it('waits for nobody who left, but still runs their ad', () => {
    const g = game(4);
    g.ok('dan', { t: 'draw', sketch: SKETCH });
    for (const k of ['ann', 'ben']) g.ok(k, { t: 'draw', sketch: SKETCH });
    const c = leave(g.d, 'cat', g.ctx());
    if ('data' in c) g.d = c.data;
    expect(g.d.phase).toBe('pitch');
    expect(g.d.missed).toEqual(['cat']);
  });
  it('ends the game with fewer than three', () => {
    const g = game(3);
    const c = leave(g.d, 'cat', g.ctx());
    expect('data' in c && c.data).toMatchObject({ phase: 'over', ended: true });
    expect('data' in c && result(c.data)).toEqual({ winners: [] });
  });
});

describe('the reveal', () => {
  it('shows the real prompt last, inside its time, however many fooled people', () => {
    const o = (i: number, real: boolean, voters: string[]) => ({ i, text: `${i}`, struck: false, mine: false, real, by: null, voters });
    const { at, real } = revealTimes([o(0, true, ['a']), ...Array.from({ length: 7 }, (_, i) => o(i + 1, false, ['b']))]);
    expect(at[0]).toBe(real);
    expect(Math.max(...at.slice(1))).toBeLessThan(real);
    expect(real).toBeLessThan(12_000);
  });
});

describe('in a room', () => {
  const phone = (name: string): Who => ({ secret: `phone${name}secret0000`, user: name === 'Ann' ? { id: 'u-ann', name, picture: null } : null, tv: false });
  async function room() {
    let saved: RoomData | null = null;
    let saves = 0;
    const sockets: PartySocket[] = [];
    const { db } = testDb();
    const host = new PartyHost({ load: () => saved, save: (d) => void ((saved = d), saves++), sockets: () => sockets, db, alarmAt: () => {}, now: () => new Date(T), rand: rng(), every: () => () => {} });
    await host.create({ code: 'BRKTMP', opener: phone('Ann').user!, secret: phone('Ann').secret! });
    const join = async (name: string) => {
      const got: ServerMessage[] = [];
      const socket: PartySocket = { who: phone(name), send: (m) => void got.push(JSON.parse(m) as ServerMessage) };
      sockets.push(socket);
      host.welcome(socket);
      const send = (m: RoomMessage) => host.message(socket, JSON.stringify(m));
      if (name !== 'Ann') await send({ t: 'join', name });
      return { got, send, errors: () => got.flatMap((m) => (m.t === 'error' ? [m.message] : [])) };
    };
    const [a, b, c] = [await join('Ann'), await join('Ben'), await join('Cat')];
    const data = () => saved!.now!.data as ConArtistsData;
    return { a, b, c, data, saves: () => saves };
  }
  /** Longer than any other game's message may be. */
  const BIG: Sketch = Array.from({ length: 40 }, () => [1, 0, 'KK' + 'CC'.repeat(100)]);

  it('takes a big drawing, and keeps a pad quietly until something else is saved', async () => {
    const r = await room();
    await r.a.send({ t: 'pick', activity: 'conartists', settings: DEFAULT_SETTINGS });
    expect(JSON.stringify(BIG).length).toBeGreaterThan(4000);
    const before = r.saves();
    await r.b.send({ t: 's', m: BIG });
    await r.b.send({ t: 's', m: [['nonsense']] });
    expect(r.saves()).toBe(before);
    await r.a.send({ t: 'act', m: { t: 'draw', sketch: BIG } });
    expect(r.a.errors()).toEqual([]);
    expect(r.data().ads.map((x) => [x.sketch.length, x.sent])).toEqual([[40, true], [40, false], [0, false]]);
  });
  it('still refuses a message that long for any other game', async () => {
    const r = await room();
    await r.a.send({ t: 'pick', activity: 'quips', settings: null });
    await r.a.send({ t: 'act', m: { t: 'answer', prompt: 0, text: 'hi', pad: 'x'.repeat(5000) } });
    expect(r.a.errors()).toEqual(['That message didn’t make sense.']);
  });
  it('says what it needs', () => {
    expect(conartistsActivity.players).toEqual({ min: 3, max: 8 });
    expect('error' in createGame({ code: 'X', players: [], settings: DEFAULT_SETTINGS }, { now: new Date(T), rand: rng() })).toBe(true);
  });
});
