/**
 * The Library (shared/quest/rules.ts, "The Library"; docs/quest.md): any Quest minigame on
 * its own, to try it or practice, opened by the host's Go to the Library in Quest's pick
 * step and left by Back to Quest setup. One person is enough, there's no board and no marbles,
 * and nothing counts toward the party's wins. The host picks from the list (a duel's two, or
 * two at random) or spins the wheel; after a minigame, its places, then Play again or Pick
 * another. People come and go between minigames.
 */
import { describe, expect, it } from 'vitest';
import type { Person } from '../shared/venue';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import type { Minigame } from '../shared/quest/minigame';
import { MINIGAMES, MINIGAME_IDS, type MinigameId } from '../shared/quest/minigames/index';
import { RACE_COUNT_MS, type RaceData } from '../shared/quest/kits/race';
import { tiles } from '../shared/quest/minigames/tiles';
import { waddles, waddlesPuzzle } from '../shared/quest/minigames/waddles';
import {
  DEFAULT_SETTINGS,
  apply,
  deadline,
  join,
  leave,
  libraryFit,
  libraryFits,
  parseMessage,
  parseSettings,
  result,
  start,
  timeout,
  upgrade,
  view,
  type QuestData,
  type QuestMessage,
  type QuestSettings,
} from '../shared/quest/rules';
import { questActivity } from '../shared/quest/activity';
import { applyMessage, createRoom, type RoomCtx, type RoomData, type Who } from '../shared/party/room';
import type { ClientMessage } from '../shared/party/online';

let t = Date.parse('2026-12-26T19:00:00Z');
let seed = 3;
const ctx = (): ActivityCtx => ({
  now: new Date(t),
  rand: () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646,
});
const seats = (...names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null }));
const looking = (seat: string | null): Looking => ({ seat, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: seat === null, runner: false, now: t });

const ok = <D,>(c: { data: D } | { error: string }): D => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};
const send = (d: QuestData, seat: string, msg: QuestMessage, host = seat === 'ann') => ok(apply(d, seat, host, msg, ctx(), 1));

/** The Library open with these people: Quest's pick step, then the host's Go to the Library (a TV is here). */
function library(...names: string[]): QuestData {
  const d = ok(start(seats(...names), DEFAULT_SETTINGS, ctx()));
  return send(d, 'ann', { t: 'library' });
}

/** Lets the clock run until the minigame is over (nobody touches their phone, unless `onStep` does). */
function runOut(d: QuestData, onStep?: (d: QuestData) => QuestData): QuestData {
  for (let i = 0; i < 3000 && d.phase === 'minigame'; i++) {
    const due = deadline(d);
    expect(due, `${d.mg?.id} stalls with no deadline`).not.toBeNull();
    t = Math.max(t, due!);
    d = timeout(d, ctx()) ?? d;
    if (onStep) d = onStep(d);
  }
  return d;
}

/** Runs `fn` with a minigame made to need `min` or more players (every one plays with one now). */
function needing<T>(id: MinigameId, min: number, fn: () => T): T {
  const was = MINIGAMES[id];
  (MINIGAMES as Record<string, Minigame>)[id] = { ...was, players: { ...was.players, min } };
  try {
    return fn();
  } finally {
    (MINIGAMES as Record<string, Minigame>)[id] = was;
  }
}

/** Everyone in the intro's lineup says Ready, and it starts. */
const allReady = (d: QuestData) => d.mg!.players.reduce((x, k) => send(x, k, { t: 'ready' }), d);

describe('opening The Library', () => {
  it('opens with one person, where the full Quest’s Start needs two', () => {
    const quest = ok(start(seats('Ann'), DEFAULT_SETTINGS, ctx()));
    expect(apply(quest, 'ann', true, { t: 'go' }, ctx(), 1)).toEqual({ error: 'Quest needs at least 2 players.' });
    const d = library('Ann');
    expect(d.phase).toBe('library');
    expect(d.pieces.map((p) => p.players)).toEqual([['ann']]);
    expect(d.pieces[0]!.token && d.pieces[0]!.color).toBeTruthy();
    expect(d.mg).toBeNull();
    expect(view(d, looking('ann')).library).toBe(true);
    expect(view(quest, looking('ann')).library).toBe(false);
    // Opening it changes no setting: Quest's are as they were.
    expect(d.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('still needs a TV, only the host opens it, and only from the pick step', () => {
    const d = ok(start(seats('Ann', 'Ben'), DEFAULT_SETTINGS, ctx()));
    expect(apply(d, 'ann', true, { t: 'library' }, ctx(), 0)).toEqual({ error: 'The Library plays on a TV. Open this party on one first.' });
    expect(apply(d, 'ben', false, { t: 'library' }, ctx(), 1)).toEqual({ error: 'Only the host can open The Library.' });
    expect(parseMessage({ t: 'library' })).toEqual({ t: 'library' });
    // In the full Quest, and in The Library itself, there's no opening it.
    const quest = send(d, 'ann', { t: 'go' });
    expect(quest.phase).toBe('round');
    expect(apply(quest, 'ann', true, { t: 'library' }, ctx(), 1)).toEqual({ error: 'The Library opens from Quest’s setup.' });
    expect(apply(library('Ann'), 'ann', true, { t: 'library' }, ctx(), 1)).toEqual({ error: 'The Library opens from Quest’s setup.' });
  });

  it('is everyone for themselves, whatever the teams setting', () => {
    let d = ok(start(seats('Ann', 'Ben', 'Cat'), { ...DEFAULT_SETTINGS, teams: 'pairs' }, ctx()));
    d = send(d, 'ann', { t: 'make' });
    d = send(d, 'ben', { t: 'join', team: 0 });
    d = send(d, 'ann', { t: 'library' });
    expect(d.pieces.map((p) => p.players)).toEqual([['ann'], ['ben'], ['cat']]);
    expect(d.settings.teams).toBe('pairs');
  });

  it('reads settings saved when The Library was a setting as the full Quest’s, the rest kept', () => {
    expect(parseSettings({ map: 'mountain', rounds: 15, teams: 'pairs', bonus: true, mode: 'library' })).toEqual({ map: 'mountain', rounds: 15, teams: 'pairs', bonus: true });
    expect(parseSettings({ ...DEFAULT_SETTINGS, teams: 'solo', mode: 'library' })).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({ ...DEFAULT_SETTINGS, mode: 'quest' })).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({ ...DEFAULT_SETTINGS, rounds: 7, mode: 'library' })).toBeNull();
  });

  it('reads a Library saved then, still open in its room, as The Library now', () => {
    // As it was saved: the setting, and everyone on their own piece.
    const open = library('Ann', 'Ben');
    const saved = { ...open, settings: { ...DEFAULT_SETTINGS, mode: 'library' }, library: undefined } as unknown as QuestData;
    const d = upgrade(saved);
    expect(d.settings).toEqual(DEFAULT_SETTINGS);
    expect(view(d, looking('ann')).library).toBe(true);
    expect(result({ ...d, phase: 'over' })).toEqual({ winners: [] });
    // Back to setup: everyone on the piece they had.
    const back = send(d, 'ann', { t: 'setup' });
    expect(back.phase).toBe('pick');
    expect(back.pieces.map((p) => [p.players, p.token])).toEqual(open.pieces.map((p) => [p.players, p.token]));
    // A pick step saved with the setting is just Quest's.
    const pick = upgrade({ ...ok(start(seats('Ann'), DEFAULT_SETTINGS, ctx())), settings: { ...DEFAULT_SETTINGS, mode: 'library' } } as unknown as QuestData);
    expect(pick.settings).toEqual(DEFAULT_SETTINGS);
    expect(pick.library).toBeUndefined();
    // Nothing to change: the same object.
    expect(upgrade(open)).toBe(open);
  });

  it('turns down the host’s Library messages when they make no sense', () => {
    expect(parseMessage({ t: 'play', id: 'nope' })).toBeNull();
    expect(parseMessage({ t: 'play', id: 'tiles', two: ['ann'] })).toBeNull();
    expect(parseMessage({ t: 'play', id: 'tiles', two: ['ann', 'ann'] })).toBeNull();
    expect(parseMessage({ t: 'play', id: 'tiles', two: ['ann', 'ben'] })).toEqual({ t: 'play', id: 'tiles', two: ['ann', 'ben'] });
    expect(parseMessage({ t: 'spin' })).toEqual({ t: 'spin' });
  });
});

describe('the list', () => {
  it('greys out what doesn’t fit how many are here, with why', () => {
    // Every minigame plays with one, but one with two sides needs 3.
    const solo = MINIGAME_IDS.filter((id) => !MINIGAMES[id].sides);
    expect(libraryFits(1)).toEqual(solo);
    expect(libraryFits(2)).toEqual(solo);
    expect(libraryFits(3)).toEqual(MINIGAME_IDS);
    needing('quickdraw', 3, () => {
      expect(libraryFit('quickdraw', 1)).toBe('Needs 3 or more players');
      expect(libraryFit('quickdraw', 2)).toBe('Needs 3 or more players');
      expect(libraryFit('quickdraw', 3)).toBeNull();
      expect(libraryFits(1)).toEqual(solo.filter((id) => id !== 'quickdraw'));
      expect(libraryFits(4)).toEqual(MINIGAME_IDS);
    });
    // A minigame that's only ever a duel needs two, and then any number can pick two of them.
    const duelOnly = 'quickdraw' as MinigameId;
    const was = MINIGAMES[duelOnly];
    (MINIGAMES as Record<string, Minigame>)[duelOnly] = { ...was, round: false };
    try {
      expect(libraryFit(duelOnly, 1)).toBe('A duel: it needs 2 players');
      expect(libraryFit(duelOnly, 2)).toBeNull();
      expect(libraryFit(duelOnly, 5)).toBeNull();
    } finally {
      (MINIGAMES as Record<string, Minigame>)[duelOnly] = was;
    }
  });

  it('refuses a minigame that doesn’t fit, and anyone but the host', () => {
    const d = library('Ann', 'Ben');
    needing('quickdraw', 3, () => expect(apply(d, 'ann', true, { t: 'play', id: 'quickdraw' }, ctx())).toEqual({ error: 'Quick Draw: needs 3 or more players.' }));
    expect(apply(d, 'ben', false, { t: 'play', id: 'tiles' }, ctx())).toEqual({ error: 'Only the host picks the minigame.' });
    expect(apply(d, 'ben', false, { t: 'spin' }, ctx())).toEqual({ error: 'Only the host picks the minigame.' });
    expect(apply(d, 'ann', true, { t: 'again' }, ctx())).toEqual({ error: 'There’s no minigame to play again.' });
  });

  it('goes to the minigame’s intro card: Ready, or the host’s Start, and a different one goes back to the list', () => {
    let d = library('Ann', 'Ben');
    d = send(d, 'ann', { t: 'play', id: 'stopclock' });
    expect(d.phase).toBe('intro');
    expect(d.until).toBeNull();
    expect(view(d, looking('ben')).minigame).toMatchObject({ id: 'stopclock', players: ['ann', 'ben'], out: [] });
    expect(send(d, 'ann', { t: 'skip' }).phase).toBe('library');
    d = send(d, 'ben', { t: 'ready' });
    expect(d.phase).toBe('intro');
    d = send(d, 'ann', { t: 'start' });
    expect(d.phase).toBe('minigame');
    expect(apply(d, 'ann', true, { t: 'play', id: 'tiles' }, ctx())).toEqual({ error: 'A minigame is on. Wait for it to end.' });
  });

  it('stays on the minigame while the room practices: no going back to the list until practice ends', () => {
    let d = library('Ann', 'Ben');
    d = send(d, 'ann', { t: 'play', id: 'stopclock' });
    d = send(d, 'ben', { t: 'practice' });
    for (const t of ['skip', 'menu', 'setup'] as const) expect(apply(d, 'ann', true, { t }, ctx(), 1)).toHaveProperty('error');
    d = send(d, 'ann', { t: 'endPractice' });
    expect(send(d, 'ann', { t: 'skip' }).phase).toBe('library');
  });

  it('takes someone who joins during practice into the real one', () => {
    let d = library('Ann', 'Ben');
    d = send(d, 'ann', { t: 'play', id: 'stopclock' });
    d = send(d, 'ben', { t: 'practice' });
    d = ok(join(d, { key: 'cat', name: 'Cat', picture: null }, ctx()));
    expect(d.mg!.players).toEqual(['ann', 'ben']);
    d = send(d, 'ann', { t: 'endPractice' });
    expect(d.phase).toBe('intro');
    expect(d.mg!.players).toEqual(['ann', 'ben', 'cat']);
  });

  it('practices for the whole room, as in Quest: everyone’s view says so, and ending it keeps who’s ready', () => {
    let d = library('Ann', 'Ben', 'Cat');
    d = send(d, 'ann', { t: 'play', id: 'stopclock' });
    d = send(d, 'ben', { t: 'ready' });
    // Cat, who isn't the host, starts it for everyone.
    d = send(d, 'cat', { t: 'practice' });
    expect(d.phase).toBe('minigame');
    for (const seat of ['ann', 'ben', 'cat', null]) expect(view(d, looking(seat)).minigame).toMatchObject({ id: 'stopclock', practice: 'cat', ready: ['ben'] });
    // Nothing starts or leaves the card while it's on: not Ready, not Start, not the host's Library buttons.
    for (const [seat, msg] of [['ann', { t: 'ready' }], ['ann', { t: 'start' }], ['ann', { t: 'skip' }], ['ann', { t: 'menu' }], ['ann', { t: 'setup' }]] as const)
      expect(apply(d, seat, seat === 'ann', msg, ctx(), 1)).toEqual({ error: 'Everyone’s practicing: end practice first.' });
    // A second Practice changes nothing; anyone in the game can end it.
    expect(send(d, 'ann', { t: 'practice' })).toEqual(d);
    d = send(d, 'ben', { t: 'endPractice' });
    expect(d.phase).toBe('intro');
    for (const seat of ['ann', 'ben', 'cat', null]) expect(view(d, looking(seat)).minigame).toMatchObject({ practice: null, ready: ['ben'] });
    d = send(d, 'ann', { t: 'ready' });
    d = send(d, 'cat', { t: 'ready' });
    expect(d.phase).toBe('minigame');
    expect(view(d, looking('ann')).minigame?.practice).toBeNull();
  });
});

describe('every minigame that one can play, played alone', () => {
  it.each(libraryFits(1))('%s plays to its end, then its places, and back to the list', (id) => {
    let d = library('Ann');
    d = send(d, 'ann', { t: 'play', id });
    d = allReady(d);
    expect(d.phase).toBe('minigame');
    expect(() => JSON.stringify(view(d, looking('ann')))).not.toThrow();
    expect(() => JSON.stringify(view(d, looking(null)))).not.toThrow();
    d = runOut(d);
    expect(d.phase).toBe('results');
    expect(d.last).toEqual({ id, places: [['ann']], players: ['ann'] });
    expect(view(d, looking(null)).last).toMatchObject({ id, name: MINIGAMES[id].name, places: [[{ key: 'ann', name: 'Ann' }]] });
    // No marbles, no Boxes, and the Library isn't over: nobody wins anything.
    expect(d.pieces.every((p) => p.marbles === 0 && p.boxes === 0 && p.won === 0)).toBe(true);
    expect(result(d)).toBeNull();
    expect(send(d, 'ann', { t: 'menu' }).phase).toBe('library');
  });

  it('a race alone goes on until you’re out, not the moment it starts', () => {
    let d = library('Ann');
    d = allReady(send(d, 'ann', { t: 'play', id: 'tiles' }));
    t += RACE_COUNT_MS;
    d = timeout(d, ctx())!;
    d = send(d, 'ann', { t: 'mg', m: { t: 'score', score: 12 } });
    expect((d.mg!.data as RaceData).phase).toBe('play');
    t += 5_000;
    d = send(d, 'ann', { t: 'mg', m: { t: 'score', score: 30 } });
    expect((d.mg!.data as RaceData).phase).toBe('play');
    d = send(d, 'ann', { t: 'mg', m: { t: 'score', score: 31, out: true } });
    expect((d.mg!.data as RaceData).phase).toBe('shown');
    d = runOut(d);
    expect(d.phase).toBe('results');
  });

  it('a race with two still ends when one is left, as in Quest', () => {
    let r = tiles.start(seats('Ann', 'Ben'), ctx()) as RaceData;
    t += RACE_COUNT_MS;
    r = tiles.timeout(r, ctx())!;
    r = ok(tiles.apply(r, 'ann', { t: 'score', score: 4 }, ctx()));
    r = ok(tiles.apply(r, 'ben', { t: 'score', score: 3, out: true }, ctx()));
    expect(r.phase).toBe('shown');
    // Begun with two and one left: the one still in has won, as before.
    let s = tiles.start(seats('Ann', 'Ben'), ctx()) as RaceData;
    t += RACE_COUNT_MS;
    s = tiles.timeout(s, ctx())!;
    s = tiles.leave(s, 'ben', ctx());
    expect(s.phase).toBe('shown');
  });

  it('a puzzle alone goes on until you solve it', () => {
    let d = library('Ann');
    d = allReady(send(d, 'ann', { t: 'play', id: 'waddles' }));
    t += RACE_COUNT_MS;
    d = timeout(d, ctx())!;
    d = send(d, 'ann', { t: 'mg', m: { t: 'progress', p: 0.5 } });
    expect((d.mg!.data as RaceData).phase).toBe('play');
    const puzzle = waddlesPuzzle((d.mg!.data as RaceData).seed);
    const answer = puzzle.solution.map((col, row) => row * puzzle.size + col);
    d = send(d, 'ann', { t: 'mg', m: { t: 'solve', answer } });
    expect((d.mg!.data as RaceData).phase).toBe('shown');
    d = runOut(d);
    expect(d.last!.places).toEqual([['ann']]);
    expect(waddles.players.min).toBe(1);
  });
});

describe('after a minigame', () => {
  it('Play again plays the same one with whoever’s here; Pick another goes back to the list', () => {
    let d = library('Ann', 'Ben');
    d = allReady(send(d, 'ann', { t: 'play', id: 'quickdraw' }));
    d = runOut(d);
    expect(d.phase).toBe('results');
    expect(d.last!.places.flat().sort()).toEqual(['ann', 'ben']);
    expect(apply(d, 'ben', false, { t: 'again' }, ctx())).toEqual({ error: 'Only the host picks the minigame.' });
    const again = send(d, 'ann', { t: 'again' });
    expect(again.phase).toBe('intro');
    expect(again.mg).toMatchObject({ id: 'quickdraw', players: ['ann', 'ben'], data: null });
    expect(again.ready).toEqual([]);
    const menu = send(d, 'ann', { t: 'menu' });
    expect(menu.phase).toBe('library');
    expect(menu.last).toBeNull();
    // Or another straight from the results.
    expect(send(d, 'ann', { t: 'play', id: 'flock' }).mg!.id).toBe('flock');
  });

  it('pays no marbles and counts no wins, however many play', () => {
    let d = library('Ann', 'Ben', 'Cat');
    for (const id of ['quickdraw', 'stopclock', 'connect4', 'tiles'] as MinigameId[]) {
      d = runOut(allReady(send(d, 'ann', { t: 'play', id })));
      expect(d.phase).toBe('results');
    }
    expect(d.pieces.every((p) => p.marbles === 0 && p.boxes === 0 && p.won === 0 && p.items.length === 0)).toBe(true);
    expect(d.payout).toBeNull();
    expect(result(d)).toBeNull();
  });

  it('back to setup: the pick step again, settings unchanged, where the host can start the full Quest', () => {
    const settings: QuestSettings = { map: 'mountain', rounds: 6, teams: 'solo', bonus: true };
    let d = ok(start(seats('Ann', 'Ben'), settings, ctx()));
    d = send(d, 'ann', { t: 'library' });
    d = runOut(allReady(send(d, 'ann', { t: 'play', id: 'stopclock' })));
    d = send(d, 'ann', { t: 'setup' });
    expect(d.phase).toBe('pick');
    expect(d.settings).toEqual(settings);
    expect(d.library).toBeNull();
    expect(d.last).toBeNull();
    expect(d.round).toBe(0);
    d = send(d, 'ann', { t: 'go' });
    expect(d.phase).toBe('round');
    expect(d.pieces.map((p) => p.players)).toEqual([['ann'], ['ben']]);
  });

  it('back to setup finds the teams and picks as they were; leavers are off theirs, newcomers pick', () => {
    let d = ok(start(seats('Ann', 'Ben', 'Cat', 'Dan'), { ...DEFAULT_SETTINGS, teams: 'pairs' }, ctx()));
    d = send(d, 'ann', { t: 'make' });
    d = send(d, 'ann', { t: 'token', token: 'duck' });
    d = send(d, 'ben', { t: 'join', team: 0, first: 'ann' });
    d = send(d, 'cat', { t: 'make' });
    d = send(d, 'dan', { t: 'join', team: 1, first: 'cat' });
    // Cat's team has no piece or color yet.
    const teams = d.pieces;
    d = send(d, 'ann', { t: 'library' });
    expect(d.pieces).toHaveLength(4);
    d = leave(d, 'dan', ctx());
    d = ok(join(d, { key: 'eve', name: 'Eve', picture: null }, ctx()));
    d = send(d, 'ann', { t: 'setup' });
    expect(d.pieces.map((p) => p.players)).toEqual([['ann', 'ben'], ['cat']]);
    expect(d.pieces.map((p) => [p.token, p.color])).toEqual([
      ['duck', teams[0]!.color],
      [null, null],
    ]);
    expect(d.waiting).toEqual(['eve']);
    // Solo: a newcomer gets a piece of their own, still to pick.
    let s = library('Ann', 'Ben');
    s = ok(join(s, { key: 'cat', name: 'Cat', picture: null }, ctx()));
    s = send(s, 'ann', { t: 'setup' });
    expect(s.pieces.map((p) => [p.players, p.token])).toEqual([
      [['ann'], null],
      [['ben'], null],
      [['cat'], null],
    ]);
  });
});

describe('a duel in The Library', () => {
  // No minigame on the list is only a duel yet: a round's one made into one, for the test.
  const id = 'quickdraw' as MinigameId;
  const was = MINIGAMES[id];
  const asDuel = <T,>(fn: () => T): T => {
    (MINIGAMES as Record<string, Minigame>)[id] = { ...was, round: false };
    try {
      return fn();
    } finally {
      (MINIGAMES as Record<string, Minigame>)[id] = was;
    }
  };

  it('plays the two the host picks, or two at random, and the rest sit it out', () =>
    asDuel(() => {
      let d = library('Ann', 'Ben', 'Cat', 'Dan');
      expect(apply(d, 'ann', true, { t: 'play', id, two: ['ben', 'eve'] }, ctx())).toEqual({ error: 'Pick two people who are here.' });
      const picked = send(d, 'ann', { t: 'play', id, two: ['ben', 'dan'] });
      expect(picked.mg!.players).toEqual(['ben', 'dan']);
      expect(view(picked, looking('ann')).minigame!.out.sort()).toEqual(['ann', 'cat']);
      const random = send(d, 'ann', { t: 'play', id });
      expect(random.mg!.players).toHaveLength(2);
      expect(new Set(random.mg!.players).size).toBe(2);
      // Ready from the two starts it; the rest can't say Ready for it.
      d = send(picked, 'ann', { t: 'ready' });
      expect(d.ready).toEqual([]);
      d = allReady(d);
      expect(d.phase).toBe('minigame');
      d = runOut(d);
      expect(d.last!.players).toEqual(['ben', 'dan']);
      // Play again: the same two.
      expect(send(d, 'ann', { t: 'again' }).mg!.players).toEqual(['ben', 'dan']);
      // One of them has gone: someone else steps in.
      d = leave(d, 'ben', ctx());
      const next = send(d, 'ann', { t: 'again' });
      expect(next.mg!.players).toHaveLength(2);
      expect(next.mg!.players).not.toContain('ben');
    }));

  it('one of the two leaving the intro card: someone else steps in; down to one, back to the list', () =>
    asDuel(() => {
      let d = library('Ann', 'Ben', 'Cat');
      d = send(d, 'ann', { t: 'play', id, two: ['ann', 'ben'] });
      d = leave(d, 'ben', ctx());
      expect(d.phase).toBe('intro');
      expect(d.mg!.players.sort()).toEqual(['ann', 'cat']);
      d = leave(d, 'cat', ctx());
      expect(d.phase).toBe('library');
      expect(d.mg).toBeNull();
    }));

  it('practice: only its two start it, the rest see the room practicing, and anyone here ends it', () =>
    asDuel(() => {
      let d = library('Ann', 'Ben', 'Cat');
      d = send(d, 'ann', { t: 'play', id, two: ['ann', 'ben'] });
      expect(apply(d, 'cat', false, { t: 'practice' }, ctx(), 1)).toEqual({ error: 'Only those playing it can practice.' });
      d = send(d, 'ben', { t: 'practice' });
      expect(view(d, looking('cat')).minigame).toMatchObject({ practice: 'ben', players: ['ann', 'ben'], out: ['cat'] });
      expect(view(d, looking(null)).minigame).toMatchObject({ practice: 'ben' });
      // Cat has a piece in The Library, so Cat can end it too.
      d = send(d, 'cat', { t: 'endPractice' });
      expect(d.practice).toBeNull();
      expect(d.phase).toBe('intro');
    }));
});

describe('the wheel', () => {
  it('spins to every minigame that fits before any comes round again, and shows it on the wheel', () => {
    let d = library('Ann', 'Ben', 'Cat', 'Dan');
    const fits = libraryFits(4);
    const seen: MinigameId[] = [];
    for (let i = 0; i < fits.length * 2; i++) {
      d = send(d, 'ann', { t: 'spin' });
      expect(d.phase).toBe('wheel');
      const v = view(d, looking(null));
      // Phones don't hear the pick until it lands; the TV's wheel lands on it.
      expect(view(d, looking('ben')).minigame).toBeNull();
      expect(v.wheel!.slices[v.wheel!.land]!.id).toBe(d.mg!.id);
      seen.push(d.mg!.id);
      t = deadline(d)!;
      d = timeout(d, ctx())!;
      expect(d.phase).toBe('intro');
      d = send(d, 'ann', { t: 'skip' });
    }
    // The first time round, every one once; the second time round, every one once again.
    expect([...seen.slice(0, fits.length)].sort()).toEqual([...fits].sort());
    expect([...seen.slice(fits.length)].sort()).toEqual([...fits].sort());
  });

  it('counts one picked from the list as played, so the wheel comes to the others first', () => {
    let d = library('Ann');
    const fits = libraryFits(1);
    for (const id of fits.slice(0, -1)) d = send(send(d, 'ann', { t: 'play', id }), 'ann', { t: 'skip' });
    d = send(d, 'ann', { t: 'spin' });
    expect(d.mg!.id).toBe(fits.at(-1));
  });

  it('with one person, only ones that one can play', () => {
    needing('quickdraw', 3, () => {
      let d = library('Ann');
      for (let i = 0; i < 25; i++) {
        d = send(d, 'ann', { t: 'spin' });
        expect(d.mg!.id).not.toBe('quickdraw');
        d = send(timeout({ ...d }, { ...ctx(), now: new Date(deadline(d)!) })!, 'ann', { t: 'skip' });
      }
    });
  });
});

describe('people coming and going between minigames', () => {
  it('a newcomer gets a piece at once and plays the next one; the list fits whoever’s here', () => {
    needing('quickdraw', 3, () => {
      let d = library('Ann', 'Ben');
      expect(libraryFit('quickdraw', 2)).not.toBeNull();
      d = ok(join(d, { key: 'cat', name: 'Cat', picture: null }, ctx()));
      expect(d.pieces.map((p) => p.players)).toEqual([['ann'], ['ben'], ['cat']]);
      expect(d.pieces[2]!.color).toBeTruthy();
      d = send(d, 'ann', { t: 'play', id: 'quickdraw' });
      expect(d.mg!.players).toEqual(['ann', 'ben', 'cat']);
      // Someone arriving at the intro card plays it too.
      d = ok(join(d, { key: 'dan', name: 'Dan', picture: null }, ctx()));
      expect(d.mg!.players).toEqual(['ann', 'ben', 'cat', 'dan']);
      // Someone leaving it, as long as it still fits.
      d = leave(d, 'dan', ctx());
      expect(d.mg!.players).toEqual(['ann', 'ben', 'cat']);
      expect(d.pieces).toHaveLength(3);
      // Down to two, it doesn't fit: back to the list.
      d = leave(d, 'cat', ctx());
      expect(d.phase).toBe('library');
    });
  });

  it('someone arriving mid-minigame watches it and plays the next', () => {
    let d = library('Ann');
    d = allReady(send(d, 'ann', { t: 'play', id: 'stopclock' }));
    d = ok(join(d, { key: 'ben', name: 'Ben', picture: null }, ctx()));
    expect(d.mg!.players).toEqual(['ann']);
    d = runOut(d);
    expect(d.last!.players).toEqual(['ann']);
    expect(send(d, 'ann', { t: 'again' }).mg!.players).toEqual(['ann', 'ben']);
  });

  it('someone leaving mid-minigame: it plays on with the rest; everyone gone ends it with no winner', () => {
    let d = library('Ann', 'Ben');
    d = allReady(send(d, 'ann', { t: 'play', id: 'stopclock' }));
    d = leave(d, 'ben', ctx());
    expect(d.pieces.map((p) => p.players)).toEqual([['ann']]);
    d = runOut(d);
    expect(d.last!.places).toEqual([['ann']]);
    d = leave(d, 'ann', ctx());
    expect(d.phase).toBe('over');
    expect(result(d)).toEqual({ winners: [] });
  });
});

describe('a Library saved in Dial, since taken out of Quest', () => {
  // A Library saved with Dial picked, on, or in its results goes back to the list.
  const gone = 'dial' as MinigameId;

  it.each(['wheel', 'intro', 'minigame'] as const)('Dial in the %s: back to the list', (phase) => {
    let d = send(library('Ann', 'Ben', 'Cat'), 'ann', { t: 'play', id: 'stopclock' });
    d = { ...d, phase, until: phase === 'wheel' ? t + 5_000 : null, played: [gone, 'stopclock'], mg: { ...d.mg!, id: gone, data: phase === 'minigame' ? { phase: 'clue' } : null } };
    expect(() => questActivity.view(d, looking(null))).not.toThrow();
    expect(questActivity.runsNow!(d)).toBe('server');
    const u = upgrade(d);
    expect(u).toMatchObject({ phase: 'library', mg: null, wheel: null, played: ['stopclock'] });
    // The host picks again from the list.
    const c = questActivity.apply(d, { seat: 'ann', host: true }, { t: 'play', id: 'quickdraw' }, ctx());
    expect('data' in c && c.data.phase).toBe('intro');
  });

  it('Dial’s results: back to the list, with nothing to play again', () => {
    const d: QuestData = { ...library('Ann', 'Ben', 'Cat'), phase: 'results', played: [gone], last: { id: gone, places: [['ann'], ['ben', 'cat']], players: ['ann', 'ben', 'cat'] } };
    expect(() => questActivity.view(d, looking('ann'))).not.toThrow();
    expect(upgrade(d)).toMatchObject({ phase: 'library', last: null, played: [] });
    expect(questActivity.apply(d, { seat: 'ann', host: true }, { t: 'again' }, ctx())).toEqual({ error: 'There’s no minigame to play again.' });
  });
});

describe('in a party room', () => {
  const T = new Date('2026-12-26T20:00:00Z');
  const ann: Person = { id: 'u-ann', name: 'Ann', picture: null };
  const annPhone: Who = { secret: 'phoneAnnsecret0000', user: ann, tv: false };
  const act = (m: QuestMessage): ClientMessage => ({ t: 'act', m });

  it('opens for one person with a TV, plays minigames, and gives nobody a win', () => {
    let now = T.getTime();
    let d: RoomData = createRoom({ code: 'BRKLIB', opener: ann, secret: annPhone.secret! }, { now: T, rand: ctx().rand });
    const rc = (): RoomCtx => ({ now: new Date(now), rand: ctx().rand, online: new Set(d.seats.map((s) => s.key)), tvs: 1 });
    const okRoom = (msg: ClientMessage) => {
      const c = applyMessage(d, annPhone, msg, rc());
      if ('error' in c) throw new Error(c.error);
      d = c.data;
    };
    okRoom({ t: 'choose', activity: 'quest', settings: DEFAULT_SETTINGS });
    okRoom(act({ t: 'library' }));
    const quest = () => d.now!.data as QuestData;
    expect(quest().phase).toBe('library');
    for (const id of ['quickdraw', 'stopclock'] as MinigameId[]) {
      okRoom(act({ t: 'play', id }));
      okRoom(act({ t: 'ready' }));
      for (let i = 0; i < 500 && quest().phase === 'minigame'; i++) {
        now = Math.max(now, deadline(quest())!);
        const next = timeout(quest(), { now: new Date(now), rand: ctx().rand });
        if (next) d = { ...d, now: { ...d.now!, data: next } };
      }
      expect(quest().phase).toBe('results');
    }
    expect(d.now!.winners).toBeNull();
    expect(d.seats.map((s) => s.wins)).toEqual([0]);
    expect(d.history).toEqual([]);
  });

  // Quest opens early, so its pick step and The Library replace the lobby: the host ends the
  // party from the room's menu there, with the room's own end-party, as from the lobby.
  describe('the host ends the party', () => {
    const benPhone: Who = { secret: 'phoneBensecret0000', user: null, tv: false };
    /** A room with Ann (host) and Ben, Quest picked (its pick step), and Go to the Library to open it. */
    function room(library: boolean) {
      let d: RoomData = createRoom({ code: 'BRKEND', opener: ann, secret: annPhone.secret! }, { now: T, rand: ctx().rand });
      const rc = (): RoomCtx => ({ now: T, rand: ctx().rand, online: new Set(d.seats.map((s) => s.key)), tvs: 1 });
      const say = (who: Who, msg: ClientMessage) => applyMessage(d, who, msg, rc());
      const ok = (who: Who, msg: ClientMessage) => {
        const c = say(who, msg);
        if ('error' in c) throw new Error(c.error);
        d = c.data;
      };
      ok(benPhone, { t: 'join', name: 'Ben' });
      ok(annPhone, { t: 'choose', activity: 'quest', settings: DEFAULT_SETTINGS });
      if (library) ok(annPhone, act({ t: 'library' }));
      return { d: () => d, ok, say, quest: () => d.now!.data as QuestData };
    }
    const ended = (d: RoomData) => {
      expect(d.endedAt).toBe(T.toISOString());
      expect(d.now).toBeNull();
      expect(d.seats.map((s) => s.wins)).toEqual([0, 0]);
      expect(d.history).toEqual([]);
    };

    it('from Quest’s pick step: Ben can’t, Ann can', () => {
      const r = room(false);
      expect(r.quest().phase).toBe('pick');
      expect(r.say(benPhone, { t: 'end-party' })).toEqual({ error: 'Only the host can end the party.' });
      r.ok(annPhone, { t: 'end-party' });
      ended(r.d());
    });

    it('from The Library’s list, the middle of a minigame, and its results', () => {
      const list = room(true);
      expect(list.quest().phase).toBe('library');
      expect(list.say(benPhone, { t: 'end-party' })).toEqual({ error: 'Only the host can end the party.' });
      list.ok(annPhone, { t: 'end-party' });
      ended(list.d());

      const playing = room(true);
      playing.ok(annPhone, act({ t: 'play', id: 'quickdraw' }));
      playing.ok(annPhone, act({ t: 'start' }));
      expect(playing.quest().phase).toBe('minigame');
      playing.ok(annPhone, { t: 'end-party' });
      ended(playing.d());

      const results = room(true);
      results.ok(annPhone, act({ t: 'play', id: 'quickdraw' }));
      results.ok(annPhone, act({ t: 'start' }));
      const done = runOut(results.quest());
      expect(done.phase).toBe('results');
      const c = applyMessage({ ...results.d(), now: { ...results.d().now!, data: done } }, annPhone, { t: 'end-party' }, { now: T, rand: ctx().rand, online: new Set(['ann']), tvs: 1 });
      if ('error' in c) throw new Error(c.error);
      ended(c.data);
    });
  });
});

describe('The Library’s lists', () => {
  it('lists every minigame once, A to Z by name', async () => {
    const { LIBRARY_ORDER } = await import('../src/games/quest/library-order');
    const { MINIGAMES, MINIGAME_IDS } = await import('../shared/quest/minigames/index');
    expect([...LIBRARY_ORDER].sort()).toEqual([...MINIGAME_IDS].sort());
    const names = LIBRARY_ORDER.map((id) => MINIGAMES[id].name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(names).toContain('Rock Paper Scissors');
  });
});
