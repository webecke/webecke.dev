/**
 * Webecke Party: a room's rules (shared/party/room.ts), Tuned In as its first activity
 * (shared/tuned/activity.ts), the room in a venue (worker/party/host.ts) and its API.
 */
import { describe, expect, it } from 'vitest';
import type { WebeckeUser } from '@webecke/sdk';
import { DEFAULT_AUDIO, HOST_AWAY_MS, MAX_ROOMS, RESUME_MS, parseClientMessage, tidyName, type ClientMessage, type RoomView, type ServerMessage } from '../shared/party/online';
import { applyMessage, createRoom, deadline, timeout, view, type RoomChange, type RoomCtx, type RoomData, type Who } from '../shared/party/room';
import { ACTIVITIES, ACTIVITY_IDS } from '../shared/party/activities';
import type { QuestData, QuestView } from '../shared/quest/rules';
import type { GameData } from '../shared/tuned/game';
import type { GameView } from '../shared/tuned/online';
import { isCode } from '../shared/venue';
import { whereIs } from '../worker/venue/codes';
import type { Person } from '../shared/venue';
import { handleParty } from '../worker/party/api';
import { PartyHost, type PartySocket } from '../worker/party/host';
import { SEAT_HEADER, TV_HEADER } from '../worker/party/venue';
import type { Env } from '../worker/env';
import { KIND_HEADER, PLAYER_HEADER } from '../worker/venue/wire';
import { testDb } from './d1';

const T = new Date('2026-12-23T19:00:00Z');

function rng(seed = 7) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

const person = (name: string): Person => ({ id: `u-${name.toLowerCase()}`, name, picture: `https://account.example.com/${name}.webp` });
const phone = (name: string, user: Person | null = null): Who => ({ secret: `phone${name}secret0000`, user, tv: false });
const TV: Who = { secret: null, user: null, tv: true };

const ann = person('Ann');
const annPhone = phone('Ann', ann);
const [ben, cat, dan] = ['Ben', 'Cat', 'Dan'].map((n) => phone(n)) as [Who, Who, Who];

/** A room's evening: who's online and how many TVs, the clock, and every change in order. */
function evening() {
  const rand = rng();
  let d = createRoom({ code: 'BRKTMP', opener: ann, secret: annPhone.secret! }, { now: T, rand });
  const here = new Set<Who>([annPhone]);
  let tvs = 0;
  let t = T.getTime();
  const ctx = (): RoomCtx => ({ now: new Date(t), rand, online: online(), tvs });
  const online = () => new Set([...here].flatMap((w) => d.seats.find((s) => w.secret && s.secrets.includes(w.secret))?.key ?? []));
  const send = (who: Who, msg: ClientMessage): RoomChange => {
    const c = applyMessage(d, who, msg, ctx());
    if ('data' in c) d = c.data;
    return c;
  };
  const ok = (who: Who, msg: ClientMessage) => {
    const c = send(who, msg);
    if ('error' in c) throw new Error(`${msg.t}: ${c.error}`);
  };
  const look = (who: Who): RoomView => view(d, who, { ...ctx(), watching: 0 });
  const keyOf = (who: Who) => look(who).you!;
  return {
    get d() {
      return d;
    },
    set d(n: RoomData) {
      d = n;
    },
    arrive: (who: Who) => void (who.tv ? tvs++ : here.add(who)),
    away: (who: Who) => void here.delete(who),
    wait: (ms: number) => void (t += ms),
    ctx,
    send,
    ok,
    look,
    keyOf,
    game: () => d.now!.data as GameData,
  };
}

/** Plays Tuned In's rounds out, everyone tuning right onto the signal, until it's over. */
function playOut(e: ReturnType<typeof evening>, people: Who[], aim: (signal: number, i: number) => number = (s) => s) {
  for (let guard = 0; guard < 50 && e.d.now?.winners === null; guard++) {
    const g = e.game();
    const byKey = (k: string) => people.find((w) => e.keyOf(w) === k)!;
    if (g.phase === 'write') for (const x of g.prompts!) e.game().phase === 'write' && e.ok(byKey(x.giver), { t: 'act', m: { t: 'clue', i: 0, text: 'warm' } });
    else if (g.phase === 'clue') e.ok(byKey(g.round!.giver), { t: 'act', m: { t: 'clue', text: 'warm' } });
    else if (g.phase === 'guess')
      g.round!.tuners.forEach((k, i) => {
        if (e.d.now?.winners === null && e.game().phase === 'guess') e.ok(byKey(k), { t: 'act', m: { t: 'tune', at: aim(g.round!.signal, i) } });
      });
    else if (g.phase === 'reveal') e.ok(annPhone, { t: 'act', m: { t: 'next' } });
  }
}

describe('a room’s messages', () => {
  it('takes only messages it knows, and games on its shelf', () => {
    const p = (m: unknown) => parseClientMessage(JSON.stringify(m), ACTIVITY_IDS);
    expect(p({ t: 'join', name: 'Sam' })).toEqual({ t: 'join', name: 'Sam' });
    expect(p({ t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'off' } })).toMatchObject({ t: 'pick', activity: 'tuned' });
    expect(p({ t: 'pick', activity: 'chess', settings: null })).toBeNull();
    expect(p({ t: 'in' })).toEqual({ t: 'in' });
    expect(p({ t: 'go', extra: 1 })).toEqual({ t: 'go' });
    expect(p({ t: 'kick', seat: 'abc' })).toEqual({ t: 'kick', seat: 'abc' });
    expect(p({ t: 'who-plays', whoPlays: 'host' })).toBeNull();
    expect(p({ t: 'act' })).toBeNull();
    expect(parseClientMessage('not json', ACTIVITY_IDS)).toBeNull();
    expect(parseClientMessage('x'.repeat(5000), ACTIVITY_IDS)).toBeNull();
  });

  it('takes the host choosing a game, or none', () => {
    const p = (m: unknown) => parseClientMessage(JSON.stringify(m), ACTIVITY_IDS);
    expect(p({ t: 'choose', activity: 'tuned' })).toEqual({ t: 'choose', activity: 'tuned' });
    expect(p({ t: 'choose', activity: 'tuned', settings: { cluesEach: 2, timer: 'off' } })).toEqual({ t: 'choose', activity: 'tuned', settings: { cluesEach: 2, timer: 'off' } });
    expect(p({ t: 'choose', activity: null })).toEqual({ t: 'choose', activity: null });
    expect(p({ t: 'choose', activity: 'chess' })).toBeNull();
    expect(p({ t: 'choose' })).toBeNull();
  });

  it('tidies names', () => {
    expect(tidyName('  Sam\u0000  the\n  great  ')).toBe('Sam the great');
    expect(tidyName('An extremely long name indeed')).toBe('An extremely long na');
    expect(tidyName('\u200b ')).toBe('');
  });
});

describe('seats', () => {
  it('seats the opener as host, guests by the name they type, people signed in by their own', () => {
    const e = evening();
    expect(e.d.seats).toHaveLength(1);
    expect(e.look(annPhone).you).toBe(e.d.host);
    expect(e.send(ben, { t: 'join', name: '   ' })).toEqual({ error: 'Type your name to join.' });
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.ok(phone('Zed', person('Zed')), { t: 'join', name: 'Whatever I like' });
    expect(e.look(ben).seats.map((s) => [s.name, s.guest, s.host])).toEqual([
      ['Ann', false, true],
      ['Ben', true, false],
      ['Zed', false, false],
    ]);
  });

  it('keeps names apart', () => {
    const e = evening();
    e.ok(ben, { t: 'join', name: 'ann' });
    e.ok(cat, { t: 'join', name: 'Ann' });
    expect(e.d.seats.map((s) => s.name)).toEqual(['Ann', 'ann 2', 'Ann 3']);
    e.ok(cat, { t: 'rename', name: 'Cat' });
    expect(e.d.seats.map((s) => s.name)).toEqual(['Ann', 'ann 2', 'Cat']);
  });

  it('gives a phone its seat back, and an account its seat on another phone', () => {
    const e = evening();
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.ok(ben, { t: 'join', name: 'Benjamin' });
    expect(e.d.seats).toHaveLength(2);
    const laptop: Who = { secret: 'annLaptopSecret00000', user: ann, tv: false };
    expect(e.look(laptop).you).toBe(e.d.host);
    e.ok(laptop, { t: 'join', name: '' });
    expect(e.d.seats).toHaveLength(2);
    expect(e.d.seats[0]!.secrets).toContain('annLaptopSecret00000');
  });

  it('never shows a phone’s id or an account id to anyone', () => {
    const e = evening();
    e.ok(ben, { t: 'join', name: 'Ben' });
    for (const who of [annPhone, ben, TV, dan]) {
      const seen = JSON.stringify(e.look(who));
      expect(seen).not.toContain('secret');
      expect(seen).not.toContain('u-ann');
    }
  });

  it('won’t seat a TV, or a page without its own id', () => {
    const e = evening();
    expect(e.send(TV, { t: 'join', name: 'TV' })).toHaveProperty('error');
    expect(e.send({ secret: null, user: null, tv: false }, { t: 'join', name: 'X' })).toHaveProperty('error');
    expect(e.look(TV)).toMatchObject({ you: null, tv: true });
  });
});

describe('the host', () => {
  it('hands host over, and only the host does host things', () => {
    const e = evening();
    e.ok(ben, { t: 'join', name: 'Ben' });
    const benKey = e.keyOf(ben);
    expect(e.send(ben, { t: 'kick', seat: e.d.host })).toEqual({ error: 'Only the host can do that.' });
    expect(e.send(ben, { t: 'pick', activity: 'tuned', settings: null })).toHaveProperty('error');
    e.ok(annPhone, { t: 'host', seat: benKey });
    expect(e.d.host).toBe(benKey);
    expect(e.look(ben).hostName).toBe('Ben');
  });

  it('lets someone take host once the host’s phone has been away a while', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    expect(e.send(ben, { t: 'take-host' })).toHaveProperty('error');
    e.away(annPhone);
    e.d = { ...e.d, hostAwaySince: T.getTime() };
    e.wait(HOST_AWAY_MS - 1);
    expect(e.look(ben).canTakeHost).toBe(false);
    e.wait(1);
    expect(e.look(ben).canTakeHost).toBe(true);
    e.ok(ben, { t: 'take-host' });
    expect(e.d.host).toBe(e.keyOf(ben));
  });

  it('passes host on when the host leaves', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.ok(annPhone, { t: 'leave' });
    expect(e.d.host).toBe(e.keyOf(ben));
    expect(e.d.seats).toHaveLength(1);
  });
});

describe('playing Tuned In', () => {
  it('starts with the people here, the fewest played first, and keeps the settings on the shelf', () => {
    const e = evening();
    for (const w of [ben, cat]) {
      e.arrive(w);
      e.ok(w, { t: 'join', name: w === ben ? 'Ben' : 'Cat' });
    }
    e.ok(dan, { t: 'join', name: 'Dan' }); // seated, but no page open
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'quick' } });
    expect(e.d.now!.players).toEqual([e.keyOf(annPhone), e.keyOf(ben), e.keyOf(cat)]);
    expect(e.d.shelf.tuned).toEqual({ cluesEach: 1, timer: 'quick' });
    expect(e.game().players.map((p) => p.key)).toEqual(e.d.now!.players);
    expect(e.send(annPhone, { t: 'pick', activity: 'tuned', settings: null })).toEqual({ error: 'A game is on. End it first.' });
  });

  it('lets people opt in when more are here than the game takes, first come', () => {
    const e = evening();
    e.arrive(annPhone);
    const crowd = Array.from({ length: 17 }, (_, i) => phone(`P${i}`));
    for (const [i, w] of crowd.entries()) {
      e.arrive(w);
      e.ok(w, { t: 'join', name: `P${i}` });
    }
    // 18 here and Tuned In takes 16: nobody plays yet; it waits for people to opt in.
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'off' } });
    expect(e.d.now).toBeNull();
    expect(e.look(crowd[0]!).signup).toEqual({ id: 'tuned', in: [], min: 2, max: 16 });
    expect(e.send(annPhone, { t: 'go' })).toEqual({ error: 'Tuned In needs at least 2 players.' });
    expect(e.send(crowd[0]!, { t: 'go' })).toEqual({ error: 'Only the host can start it.' });
    for (const w of crowd.slice(0, 16)) e.ok(w, { t: 'in' });
    expect(e.send(crowd[16]!, { t: 'in' })).toEqual({ error: 'It’s full. Maybe next game.' });
    // Dropping out frees a spot for someone else; leaving the room does too.
    e.ok(crowd[3]!, { t: 'out' });
    e.ok(crowd[16]!, { t: 'in' });
    e.ok(crowd[5]!, { t: 'leave' });
    expect(e.d.signup!.in).toHaveLength(15);
    expect(e.send(TV, { t: 'in' })).toEqual({ error: 'Take a seat first.' });
    e.ok(annPhone, { t: 'go' });
    expect(e.d.signup).toBeNull();
    expect(e.d.now!.players).toHaveLength(15);
    expect(e.d.now!.players).not.toContain(e.keyOf(annPhone));
    expect(e.d.now!.players).toContain(e.keyOf(crowd[16]!));
    // The host isn't playing, but still runs the room: the round's host tools are theirs.
    expect((e.look(annPhone).activity!.view as GameView).host).toBe(true);
    expect((e.look(crowd[0]!).activity!.view as GameView).host).toBe(false);
  });

  it('lets the host call off a sign-up', () => {
    const e = evening();
    e.arrive(annPhone);
    for (const [i, w] of Array.from({ length: 16 }, (_, i) => phone(`Q${i}`)).entries()) {
      e.arrive(w);
      e.ok(w, { t: 'join', name: `Q${i}` });
    }
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: null });
    expect(e.send(annPhone, { t: 'pick', activity: 'tuned', settings: null })).toEqual({ data: e.d } as never);
    e.ok(annPhone, { t: 'lobby' });
    expect(e.d.signup).toBeNull();
    expect(e.send(annPhone, { t: 'in' })).toEqual({ error: 'No game is waiting for players.' });
  });

  it('starts with no game chosen, and shows everyone the one the host chooses', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    expect(e.d.choice).toBeNull();
    expect(e.look(TV).choice).toBeNull();
    expect(e.send(ben, { t: 'choose', activity: 'tuned' })).toEqual({ error: 'Only the host picks the game.' });
    e.ok(annPhone, { t: 'choose', activity: 'tuned' });
    expect(e.look(TV).choice).toBe('tuned');
    expect(e.look(ben).choice).toBe('tuned');
    // Choosing it again changes nothing; settings that fit are kept for it, and others refused.
    const before = e.d;
    e.ok(annPhone, { t: 'choose', activity: 'tuned' });
    expect(e.d).toBe(before);
    e.ok(annPhone, { t: 'choose', activity: 'tuned', settings: { cluesEach: 3, timer: 'quick' } });
    expect(e.d.shelf.tuned).toEqual({ cluesEach: 3, timer: 'quick' });
    expect(e.send(annPhone, { t: 'choose', activity: 'tuned', settings: { cluesEach: 9 } })).toEqual({ error: 'Those settings didn’t make sense.' });
    e.ok(annPhone, { t: 'choose', activity: null });
    expect(e.look(TV).choice).toBeNull();
  });

  it('keeps the game chosen through a game and Play again, and a different game clears it', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'off' } });
    expect(e.d.choice).toBe('tuned');
    expect(e.send(annPhone, { t: 'choose', activity: null })).toEqual({ error: 'A game is on. End it first.' });
    playOut(e, [annPhone, ben]);
    e.ok(annPhone, { t: 'again' });
    expect(e.d.choice).toBe('tuned');
    playOut(e, [annPhone, ben]);
    // A different game: back to the lobby with none chosen.
    e.ok(annPhone, { t: 'lobby' });
    expect(e.d.now).toBeNull();
    expect(e.d.choice).toBeNull();
    // Choosing another straight from the end leaves the game that's over.
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'off' } });
    playOut(e, [annPhone, ben]);
    e.ok(annPhone, { t: 'choose', activity: 'tuned' });
    expect(e.d.now).toBeNull();
    expect(e.d.choice).toBe('tuned');
  });

  it('keeps the game chosen when the host ends one or calls off a sign-up', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: null });
    e.ok(annPhone, { t: 'end' });
    expect(e.d.choice).toBe('tuned');
    for (const [i, w] of Array.from({ length: 16 }, (_, i) => phone(`Q${i}`)).entries()) {
      e.arrive(w);
      e.ok(w, { t: 'join', name: `Q${i}` });
    }
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: null });
    expect(e.send(annPhone, { t: 'choose', activity: null })).toEqual({ error: 'People are saying if they’re in. Pick another game first.' });
    e.ok(annPhone, { t: 'lobby' });
    expect(e.d.signup).toBeNull();
    expect(e.d.choice).toBe('tuned');
  });

  it('reads a room from before games were chosen as none chosen', () => {
    const e = evening();
    const { choice: _, ...old } = e.d;
    e.d = old as RoomData;
    expect(e.look(TV).choice).toBeNull();
    e.ok(annPhone, { t: 'choose', activity: 'tuned' });
    expect(e.d.choice).toBe('tuned');
  });

  it('needs enough people here to start', () => {
    const e = evening();
    e.arrive(annPhone);
    expect(e.send(annPhone, { t: 'pick', activity: 'tuned', settings: null })).toEqual({ error: 'Tuned In needs at least 2 players.' });
  });

  it('gives the top scorer a win, once, and keeps it in the history', () => {
    const e = evening();
    for (const [w, n] of [
      [ben, 'Ben'],
      [cat, 'Cat'],
    ] as const) {
      e.arrive(w);
      e.ok(w, { t: 'join', name: n });
    }
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'off' } });
    // Ben tunes right on; Cat and Ann tune far off.
    const benKey = e.keyOf(ben);
    playOut(e, [annPhone, ben, cat], (s, i) => (e.game().round!.tuners[i] === benKey ? s : (s + 50) % 101));
    const scores = e.game().players.map((p) => [p.name, p.score]);
    const top = Math.max(...e.game().players.map((p) => p.score));
    const winners = e
      .game()
      .players.filter((p) => p.score === top)
      .map((p) => p.key);
    expect(e.d.now!.winners).toEqual(winners);
    expect(e.d.seats.filter((s) => s.wins === 1).map((s) => s.key)).toEqual(winners);
    expect(e.d.history).toHaveLength(1);
    expect(e.d.history[0]!.id).toBe('tuned');
    expect(scores.length).toBe(3);
    // Nothing more counts once it's over.
    expect(e.send(ben, { t: 'act', m: { t: 'next' } })).toEqual({ error: 'This game is over.' });
  });

  it('gives the better score of two the win, and shares a tie', () => {
    const two = (aims: (s: number) => number) => {
      const e = evening();
      e.arrive(ben);
      e.ok(ben, { t: 'join', name: 'Ben' });
      e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'off' } });
      playOut(e, [annPhone, ben], aims);
      return e;
    };
    // Both tune right on: 5 for the needle and 10 for the clue, each.
    const tie = two((s) => s);
    expect(tie.game().players.map((p) => p.score)).toEqual([15, 15]);
    expect(tie.d.seats.map((s) => s.wins)).toEqual([1, 1]);
    // Only the first round's needle is on: 5 for whoever tuned it, 10 for the clue.
    let round = 0;
    const won = two((s) => (round++ === 0 ? s : (s + 50) % 101));
    const first = won.game().history[0]!.giver;
    expect(won.game().players.map((p) => p.score).sort((a, b) => a - b)).toEqual([5, 10]);
    expect(won.d.now!.winners).toEqual([first]);
    // Nobody scored: nobody wins.
    expect(two((s) => (s + 50) % 101).d.now!.winners).toEqual([]);
  });

  it('plays again with the same settings, and ends with nobody winning', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'relaxed' } });
    expect(e.send(annPhone, { t: 'again' })).toEqual({ error: 'The game isn’t over.' });
    playOut(e, [annPhone, ben]);
    e.ok(annPhone, { t: 'again' });
    expect(e.d.now).toMatchObject({ game: 2, winners: null, settings: { cluesEach: 1, timer: 'relaxed' } });
    e.ok(annPhone, { t: 'end' });
    expect(e.d.now).toBeNull();
    expect(e.d.history).toHaveLength(1);
    expect(e.d.seats.map((s) => s.played)).toEqual([2, 2]);
  });

  it('seats a newcomer in the game, and takes out someone who leaves', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: null });
    e.arrive(cat);
    e.ok(cat, { t: 'join', name: 'Cat' });
    expect(e.d.now!.players).toContain(e.keyOf(cat));
    expect(e.game().players).toHaveLength(3);
    e.ok(cat, { t: 'leave' });
    expect(e.game().players).toHaveLength(2);
  });

  it('keeps someone the host removed out until the game is over', () => {
    const e = evening();
    for (const [w, n] of [
      [ben, 'Ben'],
      [cat, 'Cat'],
    ] as const) {
      e.arrive(w);
      e.ok(w, { t: 'join', name: n });
    }
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: null });
    e.ok(annPhone, { t: 'kick', seat: e.keyOf(cat) });
    expect(e.game().players).toHaveLength(2);
    expect(e.look(cat)).toMatchObject({ you: null, kicked: true });
    expect(e.send(cat, { t: 'join', name: 'Cat again' })).toHaveProperty('error');
    e.ok(annPhone, { t: 'end' });
    e.ok(cat, { t: 'join', name: 'Cat' });
    expect(e.d.seats).toHaveLength(3);
  });

  it('shows each page only what Tuned In shows them: the signal to the one on the mic', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: null });
    const signals = [annPhone, ben, TV].map((w) => (e.look(w).activity!.view as GameView).round!.signal);
    expect(signals.filter((s) => s !== null)).toHaveLength(1);
    expect(signals[2]).toBeNull();
  });

  it('refuses a message from someone not seated, and messages that aren’t the round’s', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: null });
    expect(e.send(dan, { t: 'act', m: { t: 'next' } })).toEqual({ error: 'Take a seat first.' });
    expect(e.send(annPhone, { t: 'act', m: { t: 'cancel' } })).toEqual({ error: 'That message didn’t make sense.' });
    expect(e.send(annPhone, { t: 'act', m: { t: 'kick', key: e.keyOf(ben) } })).toEqual({ error: 'That message didn’t make sense.' });
  });
});

// ---------- In a venue ----------

function fakeSocket(who: Who) {
  const got: ServerMessage[] = [];
  const s: PartySocket = { who, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
  const last = () => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)?.game;
  return { s, got, last };
}

function hostWith(db: D1Database, now = { t: T.getTime() }) {
  let data: RoomData | null = null;
  const sockets: PartySocket[] = [];
  const alarm = { at: null as number | null };
  const host = new PartyHost({
    load: () => (data ? structuredClone(data) : null),
    save: (d) => (data = structuredClone(d)),
    sockets: () => sockets,
    db,
    alarmAt: (when) => (alarm.at = when),
    now: () => new Date(now.t),
    rand: rng(),
    every: () => () => {},
  });
  return { host, sockets, alarm, now, data: () => data };
}

describe('a game that opens early (Quest)', () => {
  const quest = (e: ReturnType<typeof evening>) => e.d.now!.data as QuestData;
  const act = (m: unknown): ClientMessage => ({ t: 'act', m });

  it('is only Quest: every other game waits for the host’s Start, as before', () => {
    expect(ACTIVITY_IDS.filter((id) => ACTIVITIES[id].opensEarly)).toEqual(['quest']);
    for (const id of ACTIVITY_IDS.filter((id) => id !== 'quest')) {
      const e = evening();
      e.arrive(ben);
      e.ok(ben, { t: 'join', name: 'Ben' });
      e.ok(annPhone, { t: 'choose', activity: id });
      expect(e.d.choice).toBe(id);
      expect(e.d.now).toBeNull();
    }
  });

  it('opens Quest’s picking as soon as the host chooses it, with no TV and the host alone', () => {
    const e = evening();
    e.arrive(annPhone);
    e.ok(annPhone, { t: 'choose', activity: 'quest' });
    expect(e.d.choice).toBe('quest');
    expect(e.d.now).toMatchObject({ id: 'quest', players: [e.keyOf(annPhone)], winners: null });
    expect(quest(e).phase).toBe('pick');
    // The room's own Start doesn't apply: Quest starts itself, at the host's word.
    expect(e.look(annPhone).activity!.id).toBe('quest');
  });

  it('puts everyone who joins the room during picking straight into it, not on a team yet', () => {
    const e = evening();
    e.arrive(annPhone);
    e.ok(annPhone, { t: 'choose', activity: 'quest', settings: { map: 'mountain', rounds: 6, teams: 'pairs', bonus: false } });
    const ann = e.keyOf(annPhone);
    e.ok(annPhone, act({ t: 'make' }));
    e.ok(annPhone, act({ t: 'token', token: 'duck' }));
    for (const [w, n] of [
      [ben, 'Ben'],
      [cat, 'Cat'],
    ] as const) {
      e.arrive(w);
      e.ok(w, { t: 'join', name: n });
    }
    expect(e.d.now!.players).toEqual([ann, e.keyOf(ben), e.keyOf(cat)]);
    expect(quest(e).waiting).toEqual([e.keyOf(ben), e.keyOf(cat)]);
    // Ben joins Ann's team while Cat makes one and picks for it at once.
    e.ok(ben, act({ t: 'join', team: 0, first: ann }));
    e.ok(cat, act({ t: 'make' }));
    e.ok(cat, act({ t: 'color', color: 'green' }));
    const v = e.look(TV).activity!.view as QuestView;
    expect(v.pieces.map((p) => [p.players.map((q) => q.name), p.token, p.color])).toEqual([
      [['Ann', 'Ben'], 'duck', null],
      [['Cat'], null, 'green'],
    ]);
    // The host can still move people.
    e.ok(annPhone, act({ t: 'move', who: e.keyOf(ben), to: 'team', first: e.keyOf(cat) }));
    expect(quest(e).pieces.map((p) => p.players)).toEqual([[ann], [e.keyOf(cat), e.keyOf(ben)]]);
  });

  it('takes in someone seated who was away when it opened, once their phone says join', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.away(ben);
    e.ok(annPhone, { t: 'choose', activity: 'quest' });
    expect(e.d.now!.players).toEqual([e.keyOf(annPhone)]);
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: '' });
    expect(e.d.now!.players).toEqual([e.keyOf(annPhone), e.keyOf(ben)]);
    expect(quest(e).pieces.map((p) => p.players)).toEqual([[e.keyOf(annPhone)], [e.keyOf(ben)]]);
    // Again changes nothing.
    const before = e.d;
    e.ok(ben, { t: 'join', name: '' });
    expect(e.d).toBe(before);
  });

  it('leaves another game’s watchers watching when they say join again', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.arrive(cat);
    e.ok(cat, { t: 'join', name: 'Cat' });
    e.away(cat);
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: null });
    e.arrive(cat);
    const before = e.d;
    e.ok(cat, { t: 'join', name: '' });
    expect(e.d).toBe(before);
    expect(e.d.now!.players).not.toContain(e.keyOf(cat));
  });

  it('starts the board at the host’s Start, only with a TV, and keeps settings changed inside it for Play again', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.ok(annPhone, { t: 'choose', activity: 'quest' });
    const settings = { map: 'mountain', rounds: 6, teams: 'solo', bonus: true };
    expect(e.send(ben, act({ t: 'settings', settings }))).toEqual({ error: 'Only the host can change the settings.' });
    e.ok(annPhone, act({ t: 'settings', settings }));
    expect(e.d.now!.settings).toEqual(settings);
    expect(e.d.shelf.quest).toEqual(settings);
    expect(e.send(ben, act({ t: 'go' }))).toEqual({ error: 'Only the host can start.' });
    expect(e.send(annPhone, act({ t: 'go' }))).toEqual({ error: 'Quest plays on a TV. Open this party on one first.' });
    e.arrive(TV);
    e.ok(annPhone, act({ t: 'go' }));
    expect(quest(e).phase).toBe('round');
    // Play again opens picking again, with the settings the host changed to.
    e.d = { ...e.d, now: { ...e.d.now!, data: { ...quest(e), phase: 'over', until: null }, winners: [] } };
    e.ok(annPhone, { t: 'again' });
    expect(quest(e).settings).toEqual(settings);
    expect(quest(e).phase).toBe('pick');
    // Ended mid-game, choosing it again opens picking too.
    e.ok(annPhone, { t: 'end' });
    expect(e.d.now).toBeNull();
    e.ok(annPhone, { t: 'choose', activity: 'quest' });
    expect(quest(e).phase).toBe('pick');
  });

  it('waits on the host to start a minigame, and the new host once someone takes host', () => {
    const e = evening();
    for (const [w, n] of [
      [ben, 'Ben'],
      [cat, 'Cat'],
    ] as const) {
      e.arrive(w);
      e.ok(w, { t: 'join', name: n });
    }
    e.arrive(TV);
    e.ok(annPhone, { t: 'choose', activity: 'quest' });
    e.ok(annPhone, act({ t: 'go' }));
    // On to a round's minigame's intro card.
    const keys = quest(e).pieces.flatMap((p) => p.players);
    e.d = { ...e.d, now: { ...e.d.now!, data: { ...quest(e), phase: 'intro', until: null, turn: null, ready: [], mg: { id: 'quickdraw', data: null, players: keys, duel: null } } } };
    // No clock: the room has nothing to wait for.
    expect(deadline(e.d)).toBeNull();
    e.wait(60 * 60_000);
    expect(timeout(e.d, e.ctx())).toBeNull();
    expect(e.send(ben, act({ t: 'start' }))).toEqual({ error: 'Only the host can start the minigame.' });
    // Ann's phone goes away; Ben takes host, and his Start starts it.
    e.away(annPhone);
    e.d = { ...e.d, hostAwaySince: e.ctx().now.getTime() - HOST_AWAY_MS };
    e.ok(ben, { t: 'take-host' });
    e.ok(ben, act({ t: 'start' }));
    expect(quest(e).phase).toBe('minigame');
  });

  it('goes back to no game when the host picks a different one during picking', () => {
    const e = evening();
    e.ok(annPhone, { t: 'choose', activity: 'quest' });
    e.ok(annPhone, { t: 'end' });
    e.ok(annPhone, { t: 'choose', activity: null });
    expect(e.d.now).toBeNull();
    expect(e.d.choice).toBeNull();
  });

  it('just chooses it when it can’t open yet, until the host’s settings let it', () => {
    // Nine people solo is more than 8 pieces: chosen, and the host picks teams in Settings.
    const f = evening();
    for (const [i, w] of Array.from({ length: 8 }, (_, i) => phone(`R${i}`)).entries()) {
      f.arrive(w);
      f.ok(w, { t: 'join', name: `R${i}` });
    }
    f.ok(annPhone, { t: 'choose', activity: 'quest' });
    expect(f.d.choice).toBe('quest');
    expect(f.d.now).toBeNull();
    // Choosing it again, still too many, changes nothing.
    const before = f.d;
    f.ok(annPhone, { t: 'choose', activity: 'quest' });
    expect(f.d).toBe(before);
    f.ok(annPhone, { t: 'choose', activity: 'quest', settings: { map: 'mountain', rounds: 10, teams: 'pairs', bonus: false } });
    expect(f.d.now?.id).toBe('quest');
  });

  it('is open from the start in a room opened with it, and only then', () => {
    const rand = rng();
    const d = createRoom({ code: 'BRKTMP', opener: ann, secret: annPhone.secret!, game: 'quest' }, { now: T, rand });
    expect(d.choice).toBe('quest');
    expect(d.now).toMatchObject({ id: 'quest', players: [d.host] });
    expect(createRoom({ code: 'BRKTMP', opener: ann, secret: annPhone.secret!, game: 'tuned' }, { now: T, rand }).now).toBeNull();
  });
});

describe('pausing a game', () => {
  /** Ann, Ben and Cat playing Tuned In with the quick timer: everyone writing their clue. */
  function writing() {
    const e = evening();
    for (const w of [ben, cat]) {
      e.arrive(w);
      e.ok(w, { t: 'join', name: w === ben ? 'Ben' : 'Cat' });
    }
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'quick' } });
    expect(e.game().phase).toBe('write');
    return e;
  }
  const left = (e: ReturnType<typeof evening>, who: Who) => (e.look(who).activity!.view as GameView).timeLeft;
  /** The room's alarm, as the venue runs it: whatever is due, at its time. */
  const alarm = (e: ReturnType<typeof evening>) => {
    const c = timeout(e.d, e.ctx());
    if (c && 'data' in c) e.d = c.data;
  };

  it('is the host’s to do, only while a game is on', () => {
    const e = writing();
    expect(e.send(ben, { t: 'pause' })).toEqual({ error: 'Only the host can do that.' });
    e.ok(annPhone, { t: 'end' });
    expect(e.send(annPhone, { t: 'pause' })).toEqual({ error: 'No game is on.' });
    expect(parseClientMessage('{"t":"pause"}', ACTIVITY_IDS)).toEqual({ t: 'pause' });
    expect(parseClientMessage('{"t":"resume"}', ACTIVITY_IDS)).toEqual({ t: 'resume' });
  });

  it('stops the game’s clock, refuses moves, and carries on after a 3, 2, 1 with the time it had', () => {
    const e = writing();
    e.wait(5_000);
    const before = left(e, ben)!;
    const due = deadline(e.d)!;
    e.ok(annPhone, { t: 'pause' });
    expect(e.look(ben).activity!.paused).toEqual({ resumesIn: null });
    expect(deadline(e.d)).toBeNull();
    // A long pause: the clock doesn't move, and nothing runs out.
    e.wait(10 * 60_000);
    expect(left(e, ben)).toBe(before);
    alarm(e);
    expect(e.game().phase).toBe('write');
    expect(e.send(ben, { t: 'act', m: { t: 'clue', i: 0, text: 'warm' } })).toEqual({ error: 'The host paused the game.' });

    e.ok(annPhone, { t: 'resume' });
    expect(e.look(ben).activity!.paused).toEqual({ resumesIn: RESUME_MS });
    expect(deadline(e.d)).toBe(e.ctx().now.getTime() + RESUME_MS);
    e.wait(1_000);
    alarm(e);
    expect(e.look(ben).activity!.paused).toEqual({ resumesIn: RESUME_MS - 1_000 });
    e.wait(RESUME_MS - 1_000);
    alarm(e);
    expect(e.look(ben).activity!.paused).toBeNull();
    // The same time left as when it stopped, and the deadline moved on by the whole pause.
    expect(left(e, ben)).toBe(before);
    expect(deadline(e.d)).toBe(due + 10 * 60_000 + RESUME_MS);
    e.ok(ben, { t: 'act', m: { t: 'clue', i: 0, text: 'warm' } });
  });

  it('stops a Resume’s 3, 2, 1 when the host pauses again, and adds up two pauses', () => {
    const e = writing();
    const due = deadline(e.d)!;
    e.ok(annPhone, { t: 'pause' });
    e.wait(60_000);
    e.ok(annPhone, { t: 'resume' });
    e.wait(1_000);
    e.ok(annPhone, { t: 'pause' });
    expect(e.look(ben).activity!.paused).toEqual({ resumesIn: null });
    e.wait(RESUME_MS);
    alarm(e);
    expect(e.look(ben).activity!.paused).toEqual({ resumesIn: null });
    e.ok(annPhone, { t: 'resume' });
    e.wait(RESUME_MS);
    alarm(e);
    expect(e.look(ben).activity!.paused).toBeNull();
    e.wait(1_000);
    e.ok(annPhone, { t: 'pause' });
    e.wait(30_000);
    e.ok(annPhone, { t: 'resume' });
    e.wait(RESUME_MS);
    alarm(e);
    expect(deadline(e.d)).toBe(due + 60_000 + 1_000 + RESUME_MS + RESUME_MS + 30_000 + RESUME_MS);
  });

  it('ends a paused game when the host ends it, and starts the next unpaused', () => {
    const e = writing();
    e.ok(annPhone, { t: 'pause' });
    e.ok(annPhone, { t: 'end' });
    expect(e.d.now).toBeNull();
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'quick' } });
    expect(e.look(ben).activity!.paused).toBeNull();
  });
});

describe('the room’s sound', () => {
  const p = (m: unknown) => parseClientMessage(JSON.stringify(m), ACTIVITY_IDS);

  it('takes levels from 0 to 100, rounded and kept in range, and nothing else', () => {
    expect(p({ t: 'audio', master: 60 })).toEqual({ t: 'audio', master: 60 });
    expect(p({ t: 'audio', music: 12.6, effects: 0 })).toEqual({ t: 'audio', music: 13, effects: 0 });
    expect(p({ t: 'audio', master: 250, music: -4 })).toEqual({ t: 'audio', master: 100, music: 0 });
    expect(p({ t: 'audio', master: 50, volume: 90 })).toEqual({ t: 'audio', master: 50 });
    // Not numbers, or no level at all: not a message.
    expect(p({ t: 'audio', master: '80' })).toBeNull();
    expect(p({ t: 'audio', master: null })).toBeNull();
    expect(p({ t: 'audio', master: 50, music: true })).toBeNull();
    expect(parseClientMessage('{"t":"audio","master":1e999}', ACTIVITY_IDS)).toBeNull();
    expect(p({ t: 'audio' })).toBeNull();
  });

  it('starts at the defaults, on every page, in the lobby and with no game picked', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    expect(DEFAULT_AUDIO).toEqual({ master: 80, music: 50, effects: 100 });
    for (const who of [annPhone, ben, TV]) expect(e.look(who).audio).toEqual(DEFAULT_AUDIO);
    // A room saved before there were levels gets the defaults too.
    const old = { ...e.d };
    delete old.audio;
    e.d = old;
    expect(e.look(TV).audio).toEqual(DEFAULT_AUDIO);
  });

  it('is the host’s to set, any time, and every page and TV sees it', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    e.ok(annPhone, { t: 'audio', master: 40 });
    e.ok(annPhone, { t: 'audio', music: 0, effects: 70 });
    for (const who of [annPhone, ben, TV]) expect(e.look(who).audio).toEqual({ master: 40, music: 0, effects: 70 });
    // During a game, paused too.
    e.ok(annPhone, { t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'quick' } });
    e.ok(annPhone, { t: 'pause' });
    e.ok(annPhone, { t: 'audio', music: 65 });
    expect(e.look(TV).audio).toEqual({ master: 40, music: 65, effects: 70 });
    // The same levels again change nothing.
    const before = e.d;
    e.ok(annPhone, { t: 'audio', music: 65 });
    expect(e.d).toBe(before);
  });

  it('refuses anyone but the host, a TV too, and levels that aren’t', () => {
    const e = evening();
    e.arrive(ben);
    e.ok(ben, { t: 'join', name: 'Ben' });
    expect(e.send(ben, { t: 'audio', master: 0 })).toEqual({ error: 'Only the host can change the sound.' });
    expect(e.send(TV, { t: 'audio', master: 0 })).toEqual({ error: 'Only the host can change the sound.' });
    expect(e.send(dan, { t: 'audio', master: 0 })).toEqual({ error: 'Only the host can change the sound.' });
    // Past the parser (a message built by hand): still checked, and kept in range.
    expect(e.send(annPhone, { t: 'audio', master: Number.NaN })).toEqual({ error: 'That isn’t a sound level.' });
    e.ok(annPhone, { t: 'audio', master: 300, effects: -1 });
    expect(e.look(ben).audio).toEqual({ master: 100, music: 50, effects: 0 });
    // A new host can.
    e.ok(annPhone, { t: 'host', seat: e.keyOf(ben) });
    expect(e.send(annPhone, { t: 'audio', master: 10 })).toEqual({ error: 'Only the host can change the sound.' });
    e.ok(ben, { t: 'audio', master: 10 });
    expect(e.look(TV).audio.master).toBe(10);
  });

  it('is saved with the room, and sent to every page without a database write each time', async () => {
    const { db, raw } = testDb();
    const h = hostWith(db);
    await h.host.create({ code: 'BRKTMP', opener: ann, secret: annPhone.secret! });
    const a = fakeSocket(annPhone);
    const b = fakeSocket(ben);
    const tv1 = fakeSocket(TV);
    const tv2 = fakeSocket(TV);
    for (const x of [a, b, tv1, tv2]) {
      h.sockets.push(x.s);
      h.host.welcome(x.s);
    }
    await h.host.message(b.s, JSON.stringify({ t: 'join', name: 'Ben' }));
    const row = raw.prepare('select version from party_rooms').get();
    await h.host.message(a.s, JSON.stringify({ t: 'audio', master: 30, music: 20 }));
    for (const x of [a, b, tv1, tv2]) expect(x.last()!.audio).toEqual({ master: 30, music: 20, effects: 100 });
    expect(h.data()!.audio).toEqual({ master: 30, music: 20, effects: 100 });
    expect(raw.prepare('select version from party_rooms').get()).toEqual(row);
    await h.host.message(b.s, JSON.stringify({ t: 'audio', master: 100 }));
    expect(b.got.at(-2)).toEqual({ t: 'error', message: 'Only the host can change the sound.' });
    expect(h.data()!.audio!.master).toBe(30);
    await h.host.message(a.s, JSON.stringify({ t: 'audio', master: 'loud' }));
    expect(a.got.at(-1)).toEqual({ t: 'error', message: 'That message didn’t make sense.' });
  });
});

describe('a room in its venue', () => {
  it('runs an evening over sockets, writing the code’s row', async () => {
    const { db, raw } = testDb();
    const h = hostWith(db);
    const open = { code: 'BRKTMP', opener: ann, secret: annPhone.secret! };
    expect(await h.host.create(open)).toBe(true);
    expect(await h.host.create(open)).toBe(false);
    expect(raw.prepare('select code, opener_id, seats, activity from party_rooms').all()).toEqual([{ code: 'BRKTMP', opener_id: 'u-ann', seats: 1, activity: null }]);

    const a = fakeSocket(annPhone);
    const b = fakeSocket(ben);
    const tv = fakeSocket(TV);
    for (const x of [a, b, tv]) {
      h.sockets.push(x.s);
      h.host.welcome(x.s);
    }
    expect(tv.last()).toMatchObject({ tvs: 1, watching: 1 });
    await h.host.message(b.s, JSON.stringify({ t: 'join', name: 'Ben' }));
    expect(tv.last()!.seats.map((s) => [s.name, s.online])).toEqual([
      ['Ann', true],
      ['Ben', true],
    ]);
    await h.host.message(a.s, JSON.stringify({ t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'quick' } }));
    expect(raw.prepare('select seats, activity from party_rooms').get()).toEqual({ seats: 2, activity: 'tuned' });
    expect(h.alarm.at).not.toBeNull();

    await h.host.message(b.s, JSON.stringify({ t: 'pick', activity: 'tuned', settings: null }));
    expect(b.got.at(-2)).toEqual({ t: 'error', message: 'Only the host picks the game.' });
    await h.host.message(b.s, 'nonsense');
    expect(b.got.at(-1)).toEqual({ t: 'error', message: 'That message didn’t make sense.' });
  });

  it('notes when the host’s phone goes away, and wakes when someone may take over', async () => {
    const { db } = testDb();
    const h = hostWith(db);
    await h.host.create({ code: 'BRKTMP', opener: ann, secret: annPhone.secret! });
    const b = fakeSocket(ben);
    h.sockets.push(b.s);
    h.host.welcome(b.s);
    expect(h.data()!.hostAwaySince).toBe(T.getTime());
    expect(h.alarm.at).toBe(T.getTime() + HOST_AWAY_MS);
    await h.host.message(b.s, JSON.stringify({ t: 'join', name: 'Ben' }));
    h.now.t += HOST_AWAY_MS;
    await h.host.tick();
    expect(b.last()!.canTakeHost).toBe(true);
    await h.host.message(b.s, JSON.stringify({ t: 'take-host' }));
    expect(b.last()!.host).toBe(b.last()!.you);
  });

  it('ends the party when the host says: every page is told, the code’s row says so, and the code opens again', async () => {
    const { db, raw } = testDb();
    const h = hostWith(db);
    await h.host.create({ code: 'BRKTMP', opener: ann, secret: annPhone.secret! });
    const a = fakeSocket(annPhone);
    const b = fakeSocket(ben);
    const tv = fakeSocket(TV);
    for (const x of [a, b, tv]) {
      h.sockets.push(x.s);
      h.host.welcome(x.s);
    }
    await h.host.message(b.s, JSON.stringify({ t: 'join', name: 'Ben' }));
    await h.host.message(a.s, JSON.stringify({ t: 'pick', activity: 'tuned', settings: { cluesEach: 1, timer: 'quick' } }));
    const wins = h.data()!.seats.map((s) => s.wins);

    await h.host.message(b.s, JSON.stringify({ t: 'end-party' }));
    expect(b.got.at(-2)).toEqual({ t: 'error', message: 'Only the host can end the party.' });
    expect(h.data()!.endedAt ?? null).toBeNull();

    h.now.t += 60_000;
    await h.host.message(a.s, JSON.stringify({ t: 'end-party' }));
    for (const x of [a, b, tv]) expect(x.got.at(-1)).toEqual({ t: 'gone' });
    // The game on ends with nobody winning, and nothing is left to run.
    expect(h.data()!.now).toBeNull();
    expect(h.data()!.seats.map((s) => s.wins)).toEqual(wins);
    expect(h.alarm.at).toBeNull();
    expect(raw.prepare('select activity, ended_at from party_rooms').get()).toEqual({ activity: null, ended_at: new Date(T.getTime() + 60_000).toISOString() });

    // Any page still open, or opened later, hears it's gone.
    const late = fakeSocket(cat);
    h.host.welcome(late.s);
    expect(late.got).toEqual([{ t: 'gone' }]);
    await h.host.message(a.s, JSON.stringify({ t: 'join', name: 'Ann' }));
    expect(a.got.at(-1)).toEqual({ t: 'gone' });

    // A new party may open under the code at once.
    expect(await h.host.create({ code: 'BRKTMP', opener: ann, secret: annPhone.secret! })).toBe(true);
    expect(h.data()!.endedAt ?? null).toBeNull();
    expect(raw.prepare('select ended_at from party_rooms').get()).toEqual({ ended_at: null });
  });

  it('tells a page there’s no room', () => {
    const { db } = testDb();
    const h = hostWith(db);
    const b = fakeSocket(ben);
    h.host.welcome(b.s);
    expect(b.got).toEqual([{ t: 'gone' }]);
  });
});

// ---------- The API ----------

function apiEnv() {
  const { db, raw } = testDb();
  const hosts = new Map<string, ReturnType<typeof hostWith>>();
  const sockets: { code: string; player: string | null; seat: string | null; tv: string | null }[] = [];
  const env = {
    DB: db,
    VENUES: {
      idFromName: (name: string) => name,
      get: (code: string) => {
        if (!hosts.has(code)) hosts.set(code, hostWith(db));
        const h = hosts.get(code)!;
        return {
          create: (kind: string, input: Parameters<PartyHost['create']>[0]) => (expect(kind).toBe('party'), h.host.create(input)),
          fetch: async (_url: string, init: { headers: Headers }) => {
            expect(init.headers.get(KIND_HEADER)).toBe('party');
            sockets.push({ code, player: init.headers.get(PLAYER_HEADER), seat: init.headers.get(SEAT_HEADER), tv: init.headers.get(TV_HEADER) });
            return new Response('socket');
          },
        };
      },
    },
  } as unknown as Env;
  return { env, raw, sockets, hosts };
}

const user = (name: string) =>
  ({ id: `u-${name.toLowerCase()}`, name, email: `${name.toLowerCase()}@example.com`, picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;
const call = (env: Env, path: string, u: WebeckeUser | null, init: RequestInit = {}) => handleParty(new Request(`https://games.example.com${path}`, init), env, u, T);
const openBody = (seat = 'annPhoneSecret000000') => ({ method: 'POST', body: JSON.stringify({ seat }) });

describe('Webecke Party’s API', () => {
  it('opens a room for someone signed in, seated as host, and finds it by code', async () => {
    const { env, hosts } = apiEnv();
    expect((await call(env, '/api/party/rooms', null, openBody())).status).toBe(401);
    expect((await call(env, '/api/party/rooms', user('Ann'), { method: 'POST', body: '{}' })).status).toBe(400);
    expect((await call(env, '/api/party/rooms', user('Ann'), openBody('short'))).status).toBe(400);
    const res = await call(env, '/api/party/rooms', user('Ann'), openBody());
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(isCode(code)).toBe(true);
    expect(hosts.get(code)!.data()!.seats[0]).toMatchObject({ name: 'Ann', userId: 'u-ann', secrets: ['annPhoneSecret000000'] });
    expect(await (await call(env, `/api/party/rooms/${code}`, null)).json()).toEqual({ code, seats: 1 });
    expect((await call(env, '/api/party/rooms/ZZZZZZ', null)).status).toBe(404);
  });

  it('opens a room with a game picked, from that game’s own page, and refuses one that isn’t on the shelf', async () => {
    const { env, hosts } = apiEnv();
    const post = (game: unknown) => call(env, '/api/party/rooms', user('Ann'), { method: 'POST', body: JSON.stringify({ seat: 'annPhoneSecret000000', game }) });
    expect((await post('chess')).status).toBe(400);
    expect((await post(7)).status).toBe(400);
    const res = await post('mafia');
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(hosts.get(code)!.data()!.choice).toBe('mafia');
    expect(hosts.get(code)!.data()!.now).toBeNull();
    // Without one, nothing is picked.
    const plain = (await (await call(env, '/api/party/rooms', user('Ann'), openBody())).json()) as { code: string };
    expect(hosts.get(plain.code)!.data()!.choice).toBeNull();
  });

  it('keeps one person to a few open rooms', async () => {
    const { env } = apiEnv();
    for (let i = 0; i < MAX_ROOMS; i++) expect((await call(env, '/api/party/rooms', user('Ann'), openBody())).status).toBe(201);
    expect((await call(env, '/api/party/rooms', user('Ann'), openBody())).status).toBe(429);
    expect((await call(env, '/api/party/rooms', user('Ben'), openBody())).status).toBe(201);
  });

  it('forgets an ended party: no code to find, no socket, and it no longer counts toward the opener’s rooms', async () => {
    const { env, hosts, raw } = apiEnv();
    const codes: string[] = [];
    for (let i = 0; i < MAX_ROOMS; i++) codes.push(((await (await call(env, '/api/party/rooms', user('Ann'), openBody())).json()) as { code: string }).code);
    expect((await call(env, '/api/party/rooms', user('Ann'), openBody())).status).toBe(429);
    const code = codes[0]!;
    expect(await whereIs(env.DB, code, T)).toBe('party');

    const h = hosts.get(code)!;
    const a = fakeSocket({ secret: 'annPhoneSecret000000', user: ann, tv: false });
    h.sockets.push(a.s);
    h.host.welcome(a.s);
    await h.host.message(a.s, JSON.stringify({ t: 'end-party' }));
    expect(a.got.at(-1)).toEqual({ t: 'gone' });
    expect(raw.prepare('select ended_at from party_rooms where code = ?').get(code)).toEqual({ ended_at: T.toISOString() });

    expect(await whereIs(env.DB, code, T)).toBeNull();
    expect((await call(env, `/api/party/rooms/${code}`, null)).status).toBe(404);
    const upgrade = { headers: { upgrade: 'websocket' } };
    expect((await call(env, `/api/party/rooms/${code}/socket?seat=benPhoneSecret000000`, null, upgrade)).status).toBe(404);
    expect((await call(env, '/api/party/rooms', user('Ann'), openBody())).status).toBe(201);
  });

  it('opens sockets only to real rooms: phones with their own id, TVs only signed in and as nobody', async () => {
    const { env, sockets } = apiEnv();
    const { code } = (await (await call(env, '/api/party/rooms', user('Ann'), openBody())).json()) as { code: string };
    const upgrade = { headers: { upgrade: 'websocket', [PLAYER_HEADER]: '{"id":"u-evil","name":"Evil"}', [SEAT_HEADER]: 'forgedSecret00000000' } };
    expect((await call(env, `/api/party/rooms/ZZZZZZ/socket?seat=benPhoneSecret000000`, null, upgrade)).status).toBe(404);
    expect((await call(env, `/api/party/rooms/${code}/socket`, null, upgrade)).status).toBe(400);
    expect((await call(env, `/api/party/rooms/${code}/socket?tv=1`, null, upgrade)).status).toBe(401);
    await call(env, `/api/party/rooms/${code}/socket?seat=benPhoneSecret000000`, null, upgrade);
    await call(env, `/api/party/rooms/${code}/socket?seat=annPhoneSecret000000`, user('Ann'), upgrade);
    await call(env, `/api/party/rooms/${code}/socket?tv=1&seat=annPhoneSecret000000`, user('Ann'), upgrade);
    expect(sockets).toEqual([
      { code, player: null, seat: 'benPhoneSecret000000', tv: null },
      { code, player: JSON.stringify({ id: 'u-ann', name: 'Ann', picture: null }), seat: 'annPhoneSecret000000', tv: null },
      { code, player: null, seat: null, tv: '1' },
    ]);
  });
});
