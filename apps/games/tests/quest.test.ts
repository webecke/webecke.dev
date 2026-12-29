/**
 * Webecke Quest's rules (shared/quest/rules.ts) on a small map of its own, and its first
 * minigame (Quick Draw). The real maps have their own test (quest-map.test.ts).
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import type { QuestMap, Space } from '../shared/quest/map';
import { MAPS } from '../shared/quest/maps/index';
import { quickdraw, type DrawData } from '../shared/quest/minigames/quickdraw';
import {
  BOX_PRICE,
  BOX_SPACE_MARBLES,
  DECIDE_MS,
  MAX_PIECES,
  ROLL_MS,
  SPACE_MARBLES,
  parseMessage,
  DEFAULT_SETTINGS,
  deadline,
  apply,
  join,
  leave,
  lineup,
  pieceOf,
  result,
  rollerOf,
  start,
  timeout,
  upgrade,
  view,
  type QuestData,
  type QuestMessage,
  type QuestSettings,
} from '../shared/quest/rules';
import { questActivity } from '../shared/quest/activity';
import { COLOR_IDS, TOKEN_IDS, isToken, tokenNow, type TokenId } from '../shared/quest/tokens';
import { WHEEL_AGAIN_MS, WHEEL_MS } from '../shared/quest/wheel';
import { MINIGAMES, MINIGAME_IDS, type MinigameId } from '../shared/quest/minigames/index';

// 0 start · 1 marbles · 2 powerup · 3 fork (steep 4 / easy 5→6) · 7 shop · 8 duel · 9 thorns · 10 surprise · 11 marbles · 12 summit
const sp = (id: number, kind: Space['kind'], next: number[]): Space => ({ id, kind, x: id * 100, y: 500, next });
const TEST_MAP: QuestMap = {
  id: 'mountain',
  name: 'Test hill',
  shape: 'line',
  start: 0,
  boxSpots: [12],
  spaces: [
    sp(0, 'start', [1]),
    sp(1, 'marbles', [2]),
    sp(2, 'powerup', [3]),
    sp(3, 'fork', [4, 5]),
    sp(4, 'thorns', [7]),
    sp(5, 'marbles', [6]),
    sp(6, 'marbles', [7]),
    sp(7, 'shop', [8]),
    sp(8, 'duel', [9]),
    sp(9, 'thorns', [10]),
    sp(10, 'surprise', [11]),
    sp(11, 'marbles', [12]),
    sp(12, 'summit', []),
  ],
};
(MAPS as Record<string, QuestMap>).mountain = TEST_MAP;

const T0 = Date.parse('2026-12-25T19:00:00Z');
let t = T0;
/** Random numbers to hand out, in order; 0 after they run out. */
let rolls: number[] = [];
const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => rolls.shift() ?? 0 });
/** A die face for `rand`: the number that rolls `n` on a six-sided die. */
const face = (n: number) => (n - 1) / 6 + 0.01;

const seats = (...names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null }));
const looking = (seat: string | null): Looking => ({ seat, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: seat === null, runner: false, now: t });

function begin(names: string[], settings: Partial<QuestSettings> = {}): QuestData {
  t = T0;
  rolls = [];
  const c = start(seats(...names), { ...DEFAULT_SETTINGS, ...settings }, ctx());
  if ('error' in c) throw new Error(c.error);
  // The host starts the pick step at once: everyone is dealt to a team, with free pieces and colors.
  const g = apply(c.data, names[0]!.toLowerCase(), true, { t: 'go' }, ctx());
  if ('error' in g) throw new Error(g.error);
  // Put the goats back in the names' order, so piece 0 is the first name's.
  const at = (p: QuestData['pieces'][number]) => Math.min(...p.players.map((k) => names.findIndex((n) => n.toLowerCase() === k)));
  return { ...g.data, pieces: [...g.data.pieces].sort((a, b) => at(a) - at(b)).map((p) => ({ ...p, players: [...p.players].sort((x, y) => names.findIndex((n) => n.toLowerCase() === x) - names.findIndex((n) => n.toLowerCase() === y)) })) };
}

function send(d: QuestData, seat: string, msg: QuestMessage, host = false): QuestData {
  const c = apply(d, seat, host, msg, ctx());
  if ('error' in c) throw new Error(c.error);
  return c.data;
}

/** Lets the clock run out on whatever's on. */
function wait(d: QuestData): QuestData {
  t = Math.max(t, deadline(d) ?? t) + 1;
  const next = timeout(d, ctx());
  if (!next) throw new Error(`Nothing happened in ${d.phase}`);
  return next;
}

/** Past the round card, to the first turn. Pieces go in the order 0, 1, 2… */
function firstTurn(d: QuestData): QuestData {
  d = { ...d, order: d.pieces.map((_, i) => i) };
  return wait(d);
}

/**
 * The clock on `d` runs `ms` from `from`: pages (the phones' countdown, the TV's seconds) see
 * all of it, and time's up comes at its end, not a millisecond before.
 */
function clockRuns(d: QuestData, from: number, ms: number) {
  const was = t;
  expect(d.until).toBe(from + ms);
  t = from;
  expect(view(d, looking('ann')).endsIn).toBe(ms);
  expect(view(d, looking(null)).endsIn).toBe(ms);
  t = from + ms - 1;
  expect(timeout(d, ctx())).toBeNull();
  t = from + ms;
  expect(timeout(d, ctx())).not.toBeNull();
  t = was;
}

const who = (d: QuestData) => rollerOf(d.pieces[d.turn!.piece]!)!;
const rollA = (d: QuestData, n: number) => {
  rolls = [face(n)];
  return send(d, who(d), { t: 'roll' });
};

describe('starting a Quest', () => {
  it('gives each person a goat at the start, solo, in a random order on the first round', () => {
    const d = begin(['Ann', 'Ben', 'Cat']);
    expect(d.pieces).toHaveLength(3);
    expect(d.pieces.every((p) => p.at === 0 && p.marbles === 0 && p.boxes === 0 && p.players.length === 1)).toBe(true);
    expect(d.phase).toBe('round');
    expect(d.round).toBe(1);
    expect([...d.order].sort()).toEqual([0, 1, 2]);
  });

  it('deals anyone left to teams of two, one person short at most, and refuses too few or too many', () => {
    const d = begin(['Ann', 'Ben', 'Cat', 'Dan', 'Eve'], { teams: 'pairs' });
    expect(d.pieces.map((p) => p.players.length).sort()).toEqual([1, 2, 2]);
    // Two people in pairs: two teams of one.
    expect(begin(['Ann', 'Ben'], { teams: 'pairs' }).pieces.map((p) => p.players)).toEqual([['ann'], ['ben']]);
    // It opens with whoever is here, one person too (the rest join as they arrive), but not nobody.
    expect(start(seats('Ann'), DEFAULT_SETTINGS, ctx())).toMatchObject({ data: { phase: 'pick' } });
    expect(start([], DEFAULT_SETTINGS, ctx())).toEqual({ error: expect.stringContaining('someone') });
    expect(start(seats(...'ABCDEFGHIJKLMNOPQ'.split('')), { ...DEFAULT_SETTINGS, teams: 'pairs' }, ctx())).toEqual({ error: expect.stringContaining('more than 8 teams') });
    expect(start(seats(...'ABCDEFGHI'.split('')), DEFAULT_SETTINGS, ctx())).toEqual({ error: expect.stringContaining('more than 8') });
    expect(questActivity.players).toEqual({ min: 2, max: 24 });
  });
});

describe('picking teams, pieces and colors', () => {
  /** The pick step, as the host's Start left it: nobody's picked anything. */
  function picking(names: string[], settings: Partial<QuestSettings> = {}): QuestData {
    t = T0;
    rolls = [];
    const c = start(seats(...names), { ...DEFAULT_SETTINGS, ...settings }, ctx());
    if ('error' in c) throw new Error(c.error);
    return c.data;
  }
  const err = (d: QuestData, seat: string, msg: QuestMessage, host = false) => {
    const c = apply(d, seat, host, msg, ctx());
    return 'error' in c ? c.error : null;
  };
  const teams = (d: QuestData) => d.pieces.map((p) => p.players);

  it('starts with a pick step that waits for the host, however long, before round 1', () => {
    const d = picking(['Ann', 'Ben', 'Cat']);
    expect(d.phase).toBe('pick');
    expect(d.round).toBe(0);
    expect(deadline(d)).toBeNull();
    t += 60 * 60_000;
    expect(timeout(d, ctx())).toBeNull();
  });

  it('solo: everyone is their own team at once, and picks a piece and a color nobody else has', () => {
    let d = picking(['Ann', 'Ben', 'Cat']);
    expect(teams(d)).toEqual([['ann'], ['ben'], ['cat']]);
    expect(d.waiting).toEqual([]);
    d = send(d, 'ann', { t: 'token', token: 'duck' });
    d = send(d, 'ann', { t: 'color', color: 'teal' });
    expect(d.pieces[0]).toMatchObject({ token: 'duck', color: 'teal' });
    expect(err(d, 'ben', { t: 'token', token: 'duck' })).toBe('That piece is taken.');
    expect(err(d, 'ben', { t: 'color', color: 'teal' })).toBe('That color is taken.');
    expect(err(d, 'ben', { t: 'make' })).toMatch(/solo/);
    expect(err(d, 'ben', { t: 'join', team: 0 })).toMatch(/solo/);
    // Changing your mind frees the one you had.
    d = send(d, 'ann', { t: 'token', token: 'rocket' });
    d = send(d, 'ben', { t: 'token', token: 'duck' });
    expect(d.pieces.map((p) => p.token)).toEqual(['rocket', 'duck', null]);
  });

  it('teams: joining names the team by a person on it, so a list that shifted still finds it', () => {
    let d = picking(['Ann', 'Ben', 'Cat', 'Dan'], { teams: 'pairs' });
    d = send(d, 'ann', { t: 'make' });
    d = send(d, 'cat', { t: 'make' });
    // Dan tapped Cat's team when it was second; Ann's team goes before the message lands.
    d = send(d, 'ann', { t: 'leave' });
    d = send(d, 'dan', { t: 'join', team: 1, first: 'cat' });
    expect(teams(d)).toEqual([['cat', 'dan']]);
    expect(err(d, 'ben', { t: 'join', team: 0, first: 'ann' })).toBe('That team is gone.');
  });

  it('teams: people make a team or join one with room, up to the size, and switch or leave', () => {
    let d = picking(['Ann', 'Ben', 'Cat', 'Dan', 'Eve'], { teams: 'pairs' });
    expect(d.pieces).toEqual([]);
    expect(d.waiting).toEqual(['ann', 'ben', 'cat', 'dan', 'eve']);
    d = send(d, 'ann', { t: 'make' });
    d = send(d, 'ben', { t: 'join', team: 0 });
    expect(teams(d)).toEqual([['ann', 'ben']]);
    expect(err(d, 'cat', { t: 'join', team: 0 })).toBe('That team is full.');
    expect(err(d, 'cat', { t: 'join', team: 5 })).toBe('That team is gone.');
    d = send(d, 'cat', { t: 'make' });
    d = send(d, 'dan', { t: 'join', team: 1 });
    expect(teams(d)).toEqual([['ann', 'ben'], ['cat', 'dan']]);
    expect(d.waiting).toEqual(['eve']);
    // Ben switches to a team of his own; Ann's has room again.
    d = send(d, 'ben', { t: 'make' });
    expect(teams(d)).toEqual([['ann'], ['cat', 'dan'], ['ben']]);
    // Making again when you're alone on your own team does nothing.
    expect(send(d, 'ben', { t: 'make' })).toBe(d);
    // Dan leaves his team: back to waiting.
    d = send(d, 'dan', { t: 'leave' });
    expect(teams(d)).toEqual([['ann'], ['cat'], ['ben']]);
    expect(d.waiting).toEqual(['eve', 'dan']);
    // Ben joins Ann: his own team, with nobody left on it, goes.
    d = send(d, 'ben', { t: 'join', team: 0 });
    expect(teams(d)).toEqual([['ann', 'ben'], ['cat']]);
    // Threes hold three.
    let e = picking(['Ann', 'Ben', 'Cat', 'Dan'], { teams: 'threes' });
    e = send(e, 'ann', { t: 'make' });
    for (const k of ['ben', 'cat']) e = send(e, k, { t: 'join', team: 0 });
    expect(err(e, 'dan', { t: 'join', team: 0 })).toBe('That team is full.');
  });

  it('lets only the team’s maker pick its piece and color, and hands that on when the maker leaves', () => {
    let d = picking(['Ann', 'Ben', 'Cat', 'Dan'], { teams: 'pairs' });
    d = send(d, 'ann', { t: 'make' });
    d = send(d, 'ben', { t: 'join', team: 0 });
    expect(err(d, 'ben', { t: 'token', token: 'cactus' })).toBe('Ann picks your team’s piece.');
    expect(err(d, 'cat', { t: 'token', token: 'cactus' })).toBe('Make or join a team first.');
    d = send(d, 'ann', { t: 'token', token: 'cactus' });
    d = send(d, 'ann', { t: 'color', color: 'pink' });
    // Ann leaves her team: Ben makes it now, with its piece and color kept.
    d = send(d, 'ann', { t: 'leave' });
    expect(d.pieces[0]).toMatchObject({ players: ['ben'], token: 'cactus', color: 'pink' });
    d = send(d, 'ben', { t: 'color', color: 'lime' });
    expect(d.pieces[0]!.color).toBe('lime');
    // Leaving the room does the same.
    d = send(d, 'ann', { t: 'join', team: 0 });
    d = leave(d, 'ben', ctx());
    expect(d.pieces[0]).toMatchObject({ players: ['ann'], token: 'cactus', color: 'lime' });
    expect(d.people.ben).toBeUndefined();
  });

  it('lets the host move anyone: onto a team with room, onto a new team, or off to wait', () => {
    let d = picking(['Ann', 'Ben', 'Cat', 'Dan', 'Eve'], { teams: 'pairs' });
    d = send(d, 'ben', { t: 'make' });
    d = send(d, 'cat', { t: 'join', team: 0, first: 'ben' });
    d = send(d, 'ben', { t: 'token', token: 'cheese' });
    d = send(d, 'ben', { t: 'color', color: 'yellow' });
    // A waiting person onto a new team of their own.
    d = send(d, 'ann', { t: 'move', who: 'dan', to: 'new' }, true);
    expect(teams(d)).toEqual([['ben', 'cat'], ['dan']]);
    expect(d.waiting).toEqual(['ann', 'eve']);
    // Someone waiting onto a team with room, named by a person on it.
    d = send(d, 'ann', { t: 'move', who: 'eve', to: 'team', first: 'dan' }, true);
    expect(teams(d)).toEqual([['ben', 'cat'], ['dan', 'eve']]);
    // The maker moved off their team: its next person picks for it, the picks kept.
    d = send(d, 'ann', { t: 'move', who: 'ben', to: 'waiting' }, true);
    expect(d.pieces[0]).toMatchObject({ players: ['cat'], token: 'cheese', color: 'yellow' });
    expect(d.waiting).toEqual(['ann', 'ben']);
    // The host can move themself, and someone from one team to another.
    d = send(d, 'ann', { t: 'move', who: 'ann', to: 'team', first: 'cat' }, true);
    expect(teams(d)).toEqual([['cat', 'ann'], ['dan', 'eve']]);
    // Moving someone where they already are changes nothing.
    expect(send(d, 'ann', { t: 'move', who: 'eve', to: 'team', first: 'dan' }, true)).toBe(d);
    // The TV and phones see it like any join or leave.
    expect(view(d, looking(null)).pieces.map((p) => p.players.map((q) => q.key))).toEqual([['cat', 'ann'], ['dan', 'eve']]);
  });

  it('refuses a move from anyone but the host, onto a full team, of someone not here, or past 8 teams', () => {
    let d = picking(['Ann', 'Ben', 'Cat', 'Dan'], { teams: 'pairs' });
    d = send(d, 'ben', { t: 'make' });
    d = send(d, 'cat', { t: 'join', team: 0, first: 'ben' });
    expect(err(d, 'dan', { t: 'move', who: 'dan', to: 'new' })).toBe('Only the host can move people.');
    expect(err(d, 'ann', { t: 'move', who: 'dan', to: 'team', first: 'ben' }, true)).toBe('That team is full.');
    expect(err(d, 'ann', { t: 'move', who: 'zed', to: 'new' }, true)).toBe('They’re not in this Quest.');
    expect(err(d, 'ann', { t: 'move', who: 'dan', to: 'team', first: 'zed' }, true)).toBe('That team is gone.');
    const solo = picking(['Ann', 'Ben']);
    expect(err(solo, 'ann', { t: 'move', who: 'ben', to: 'waiting' }, true)).toBe('In solo, everyone is their own team.');
    let full = picking('ABCDEFGHI'.split(''), { teams: 'pairs' });
    for (const k of 'abcdefgh'.split('')) full = send(full, k, { t: 'make' });
    expect(err(full, 'a', { t: 'move', who: 'i', to: 'new' }, true)).toBe(`There are ${MAX_PIECES} teams already. Join one.`);
    // Once the game is on, there's nothing to move.
    expect(apply(firstTurn(begin(['Ann', 'Ben'], { teams: 'pairs' })), 'ann', true, { t: 'move', who: 'ben', to: 'waiting' }, ctx())).toEqual({ error: 'Not now.' });
  });

  it(`holds at most ${MAX_PIECES} teams`, () => {
    const names = 'ABCDEFGHIJ'.split('');
    let d = picking(names, { teams: 'pairs' });
    for (const n of names.slice(0, MAX_PIECES)) d = send(d, n.toLowerCase(), { t: 'make' });
    expect(err(d, 'i', { t: 'make' })).toMatch(/8 teams already/);
    d = send(d, 'i', { t: 'join', team: 3 });
    expect(d.pieces).toHaveLength(MAX_PIECES);
  });

  it('starts when the host says: anyone left is dealt to a team with room, and missing picks are filled', () => {
    let d = picking(['Ann', 'Ben', 'Cat', 'Dan', 'Eve'], { teams: 'pairs' });
    d = send(d, 'ann', { t: 'make' });
    d = send(d, 'ann', { t: 'token', token: 'lantern' });
    d = send(d, 'ann', { t: 'color', color: 'red' });
    d = send(d, 'cat', { t: 'make' });
    d = send(d, 'cat', { t: 'color', color: 'blue' });
    expect(err(d, 'ben', { t: 'go' })).toBe('Only the host can start.');
    expect(err(d, 'ben', { t: 'roll' })).toBe('Pick your team first.');
    rolls = [0.5, 0.5, 0.5, 0.5, 0.5];
    d = send(d, 'ann', { t: 'go' }, true);
    expect(d.phase).toBe('round');
    expect(d.round).toBe(1);
    expect(d.waiting).toEqual([]);
    const sizes = d.pieces.map((p) => p.players.length);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(5);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(2);
    expect(d.pieces[0]).toMatchObject({ token: 'lantern', color: 'red' });
    expect(d.pieces[1]!.color).toBe('blue');
    expect(d.pieces.every((p) => TOKEN_IDS.includes(p.token!) && COLOR_IDS.includes(p.color!))).toBe(true);
    expect(new Set(d.pieces.map((p) => p.token)).size).toBe(d.pieces.length);
    expect(new Set(d.pieces.map((p) => p.color)).size).toBe(d.pieces.length);
  });

  it('deals everyone left at the host’s Start; with everyone on one team, it makes two', () => {
    let d = picking(['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus'], { teams: 'threes' });
    d = send(d, 'ann', { t: 'go' }, true);
    expect(d.phase).toBe('round');
    expect(d.pieces.map((p) => p.players.length).sort()).toEqual([1, 3, 3]);
    expect(d.pieces.every((p) => p.token && p.color)).toBe(true);

    let e = picking(['Ann', 'Ben'], { teams: 'pairs' });
    e = send(e, 'ann', { t: 'make' });
    e = send(e, 'ben', { t: 'join', team: 0 });
    e = send(e, 'ann', { t: 'go' }, true);
    expect(teams(e)).toEqual([['ann'], ['ben']]);
  });

  it('says when everyone’s set, for the host, and never starts by itself', () => {
    let d = picking(['Ann', 'Ben']);
    d = send(d, 'ann', { t: 'token', token: 'bell' });
    d = send(d, 'ann', { t: 'color', color: 'yellow' });
    d = send(d, 'ben', { t: 'token', token: 'truck' });
    expect(view(d, looking(null)).pick).toEqual({ size: 1, ready: false });
    d = send(d, 'ben', { t: 'color', color: 'purple' });
    expect(view(d, looking(null)).pick).toEqual({ size: 1, ready: true });
    expect(deadline(d)).toBeNull();
    // Someone new: not everyone's set any more.
    d = (join(d, { key: 'cat', name: 'Cat', picture: null }) as { data: QuestData }).data;
    expect(teams(d)).toEqual([['ann'], ['ben'], ['cat']]);
    expect(view(d, looking(null)).pick).toEqual({ size: 1, ready: false });
    expect(deadline(d)).toBeNull();
  });

  it('needs two people and, when the room says how many, a TV to start', () => {
    const one = picking(['Ann']);
    expect(err(one, 'ann', { t: 'go' }, true)).toBe('Quest needs at least 2 players.');
    const d = picking(['Ann', 'Ben']);
    expect(apply(d, 'ann', true, { t: 'go' }, ctx(), 0)).toEqual({ error: 'Quest plays on a TV. Open this party on one first.' });
    expect(apply(d, 'ann', true, { t: 'go' }, ctx(), 1)).toMatchObject({ data: { phase: 'round' } });
  });

  it('lets the host change the settings while people pick, keeping teams together where it can', () => {
    let d = picking(['Ann', 'Ben', 'Cat', 'Dan', 'Eve'], { teams: 'threes' });
    d = send(d, 'ann', { t: 'make' });
    for (const k of ['ben', 'cat']) d = send(d, k, { t: 'join', team: 0, first: 'ann' });
    d = send(d, 'ann', { t: 'token', token: 'duck' });
    expect(err(d, 'ben', { t: 'settings', settings: { ...d.settings, rounds: 6 } })).toBe('Only the host can change the settings.');
    // Fewer rounds: nothing else moves.
    d = send(d, 'ann', { t: 'settings', settings: { ...d.settings, rounds: 6 } }, true);
    expect(d.settings.rounds).toBe(6);
    expect(teams(d)).toEqual([['ann', 'ben', 'cat']]);
    // Up to 2: the team's last person goes back to picking.
    d = send(d, 'ann', { t: 'settings', settings: { ...d.settings, teams: 'pairs' } }, true);
    expect(teams(d)).toEqual([['ann', 'ben']]);
    expect(d.waiting).toEqual(['dan', 'eve', 'cat']);
    expect(d.pieces[0]!.token).toBe('duck');
    // Solo: the maker keeps the piece, everyone else gets one of their own.
    d = send(d, 'ann', { t: 'settings', settings: { ...d.settings, teams: 'solo' } }, true);
    expect(teams(d)).toEqual([['ann'], ['ben'], ['dan'], ['eve'], ['cat']]);
    expect(d.waiting).toEqual([]);
    expect(d.pieces.map((p) => p.token)).toEqual(['duck', null, null, null, null]);
    // Back to teams: everyone stays a team of one, free to join another.
    d = send(d, 'ann', { t: 'settings', settings: { ...d.settings, teams: 'pairs' } }, true);
    expect(teams(d)).toEqual([['ann'], ['ben'], ['dan'], ['eve'], ['cat']]);
    d = send(d, 'ben', { t: 'join', team: 0, first: 'ann' });
    expect(teams(d)).toEqual([['ann', 'ben'], ['dan'], ['eve'], ['cat']]);
    // Too many for solo.
    let big = picking('ABCDEFGHI'.split(''), { teams: 'pairs' });
    expect(err(big, 'a', { t: 'settings', settings: { ...big.settings, teams: 'solo' } }, true)).toMatch(/at most/);
    big = send(big, 'a', { t: 'settings', settings: { ...big.settings, bonus: true } }, true);
    expect(big.settings.bonus).toBe(true);
    // Once the game is on, they're fixed.
    expect(apply(firstTurn(begin(['Ann', 'Ben'])), 'ann', true, { t: 'settings', settings: DEFAULT_SETTINGS }, ctx())).toEqual({ error: 'Not now.' });
  });

  it('puts everyone at the new map’s start, with its Box, when the host changes the map', () => {
    const real = MAPS.isles!;
    let d = picking(['Ann', 'Ben']);
    d = send(d, 'ann', { t: 'settings', settings: { ...d.settings, map: 'isles' } }, true);
    expect(d.settings.map).toBe('isles');
    expect(d.pieces.every((p) => p.at === real.start)).toBe(true);
    expect(real.boxSpots).toContain(d.box.space);
  });

  it('lets people pick their piece while others are still choosing teams, and newcomers arrive', () => {
    let d = picking(['Ann', 'Ben'], { teams: 'pairs' });
    d = send(d, 'ann', { t: 'make' });
    // Ann's picking while Ben hasn't chosen, and Cat arrives.
    d = send(d, 'ann', { t: 'token', token: 'rocket' });
    d = (join(d, { key: 'cat', name: 'Cat', picture: null }) as { data: QuestData }).data;
    expect(d.waiting).toEqual(['ben', 'cat']);
    d = send(d, 'cat', { t: 'make' });
    // Cat made a team, so Cat picks at once.
    d = send(d, 'cat', { t: 'color', color: 'green' });
    d = send(d, 'ann', { t: 'color', color: 'red' });
    d = send(d, 'ben', { t: 'join', team: 1, first: 'cat' });
    expect(d.pieces).toEqual([expect.objectContaining({ players: ['ann'], token: 'rocket', color: 'red' }), expect.objectContaining({ players: ['cat', 'ben'], token: null, color: 'green' })]);
    expect(err(d, 'ben', { t: 'token', token: 'duck' })).toBe('Cat picks your team’s piece.');
  });

  it('lets people come and go during the step, freeing their spot', () => {
    let d = picking(['Ann', 'Ben', 'Cat']);
    d = send(d, 'cat', { t: 'token', token: 'teapot' });
    d = leave(d, 'cat', ctx());
    expect(teams(d)).toEqual([['ann'], ['ben']]);
    d = send(d, 'ann', { t: 'token', token: 'teapot' });
    let e = picking(['Ann', 'Ben', 'Cat'], { teams: 'pairs' });
    e = (join(e, { key: 'dan', name: 'Dan', picture: null }) as { data: QuestData }).data;
    expect(e.waiting).toEqual(['ann', 'ben', 'cat', 'dan']);
    e = leave(e, 'ben', ctx());
    expect(e.waiting).toEqual(['ann', 'cat', 'dan']);
    for (const k of ['ann', 'cat', 'dan']) e = leave(e, k, ctx());
    expect(e.phase).toBe('over');
  });

  it('shows pages each team, its piece and color, who’s waiting, and the step’s clock', () => {
    let d = picking(['Ann', 'Ben', 'Cat'], { teams: 'threes' });
    d = send(d, 'ann', { t: 'make' });
    d = send(d, 'ann', { t: 'token', token: 'mushroom' });
    const v = view(d, looking('ben'));
    expect(v.phase).toBe('pick');
    expect(v.pick).toEqual({ size: 3, ready: false });
    expect(v.pieces).toEqual([expect.objectContaining({ players: [{ key: 'ann', name: 'Ann', picture: null }], token: 'mushroom', color: null })]);
    expect(v.waiting).toEqual([
      { key: 'ben', name: 'Ben', picture: null },
      { key: 'cat', name: 'Cat', picture: null },
    ]);
    expect(v.you).toBeNull();
    expect(view(d, looking('ann')).you).toBe(0);
    expect(v.turn).toBeNull();
    expect(v.minigame).toBeNull();
    expect(v.endsIn).toBeNull();
    expect(view(send(d, 'ann', { t: 'go' }, true), looking('ben')).pick).toBeNull();
  });

  it('reads only the messages it knows', () => {
    expect(parseMessage({ t: 'token', token: 'duck' })).toEqual({ t: 'token', token: 'duck' });
    expect(parseMessage({ t: 'token', token: 'tophat' })).toBeNull();
    expect(parseMessage({ t: 'color', color: 'red' })).toEqual({ t: 'color', color: 'red' });
    expect(parseMessage({ t: 'color', color: '#ff0000' })).toBeNull();
    expect(parseMessage({ t: 'join', team: 2 })).toEqual({ t: 'join', team: 2 });
    expect(parseMessage({ t: 'join', team: -1 })).toBeNull();
    expect(parseMessage({ t: 'join', team: 'x' })).toBeNull();
    expect(parseMessage({ t: 'make' })).toEqual({ t: 'make' });
    expect(parseMessage({ t: 'move', who: 'ben', to: 'new' })).toEqual({ t: 'move', who: 'ben', to: 'new' });
    expect(parseMessage({ t: 'move', who: 'ben', to: 'waiting', first: 'x' })).toEqual({ t: 'move', who: 'ben', to: 'waiting' });
    expect(parseMessage({ t: 'move', who: 'ben', to: 'team', first: 'ann' })).toEqual({ t: 'move', who: 'ben', to: 'team', first: 'ann' });
    expect(parseMessage({ t: 'move', who: 'ben', to: 'team' })).toBeNull();
    expect(parseMessage({ t: 'move', who: 3, to: 'new' })).toBeNull();
    expect(parseMessage({ t: 'move', who: 'ben', to: 'away' })).toBeNull();
    expect(parseMessage({ t: 'go', extra: 1 })).toEqual({ t: 'go' });
    expect(parseMessage({ t: 'start' })).toEqual({ t: 'start' });
    expect(parseMessage({ t: 'settings', settings: DEFAULT_SETTINGS })).toEqual({ t: 'settings', settings: DEFAULT_SETTINGS });
    expect(parseMessage({ t: 'settings', settings: { ...DEFAULT_SETTINGS, rounds: 7 } })).toBeNull();
    expect(parseMessage({ t: 'settings' })).toBeNull();
  });

  it('turns the pick messages away once the game is on', () => {
    const d = firstTurn(begin(['Ann', 'Ben']));
    expect(apply(d, 'ann', false, { t: 'token', token: 'duck' }, ctx())).toEqual({ error: 'Not now.' });
    expect(apply(d, 'ann', true, { t: 'go' }, ctx())).toEqual({ error: 'Not now.' });
  });
});

describe('a turn', () => {
  it('rolls, walks and lands: marbles, thorns, a power-up', () => {
    let d = firstTurn(begin(['Ann', 'Ben']));
    expect(d.phase).toBe('roll');
    d = rollA(d, 1);
    expect(d.pieces[0]).toMatchObject({ at: 1, marbles: 3, found: 3 });
    expect(d.events.map((e) => e.t)).toEqual(['roll', 'move', 'space']);
    expect(d.phase).toBe('moved');
    d = wait(d);
    // Ben's turn: two steps, a power-up.
    expect(d.turn!.piece).toBe(1);
    rolls = [face(2), 0.99];
    d = send(d, 'ben', { t: 'roll' });
    expect(d.pieces[1]).toMatchObject({ at: 2, items: ['shield'] });
  });

  it('only lets the roller roll, and nobody out of turn', () => {
    let d = firstTurn(begin(['Ann', 'Ben', 'Cat', 'Dan'], { teams: 'pairs' }));
    const p = d.pieces[0]!;
    const mate = p.players.find((k) => k !== rollerOf(p))!;
    expect(apply(d, mate, false, { t: 'roll' }, ctx())).toEqual({ error: expect.stringContaining('roll') });
    const other = d.pieces[1]!.players[0]!;
    expect(apply(d, other, false, { t: 'roll' }, ctx())).toEqual({ error: 'It’s not your turn.' });
    // A teammate can still use a power-up for the team.
    d = { ...d, pieces: d.pieces.map((q, i) => (i === 0 ? { ...q, items: ['steady'] } : q)) };
    d = send(d, mate, { t: 'use', item: 'steady' });
    expect(d.turn!.die).toBe('steady');
  });

  it('gives 30 seconds to roll', () => {
    expect(ROLL_MS).toBe(30_000);
    const d = firstTurn(begin(['Ann', 'Ben']));
    expect(d.phase).toBe('roll');
    clockRuns(d, t, 30_000);
  });

  it('rolls by itself when time runs out, and the next teammate rolls next time', () => {
    let d = firstTurn(begin(['Ann', 'Ben', 'Cat', 'Dan'], { teams: 'pairs' }));
    const first = rollerOf(d.pieces[0]!);
    d = wait(d); // rolled for them (a 1: marbles)
    expect(d.pieces[0]!.at).toBe(1);
    d = wait(d); // the move shown
    expect(d.pieces[0]!.roller).toBe(1);
    expect(rollerOf(d.pieces[0]!)).not.toBe(first);
  });

  it('uses one power-up a turn: a double die rolls two, an extra roll goes again', () => {
    let d = firstTurn(begin(['Ann', 'Ben']));
    d = { ...d, pieces: d.pieces.map((q, i) => (i === 0 ? { ...q, items: ['double', 'extra'] } : q)) };
    d = send(d, 'ann', { t: 'use', item: 'extra' });
    expect(apply(d, 'ann', false, { t: 'use', item: 'double' }, ctx())).toEqual({ error: 'One power-up a turn.' });
    d = rollA(d, 1);
    d = wait(d);
    // Still Ann's turn: her extra roll.
    expect(d.turn).toMatchObject({ piece: 0, rolled: false, extra: false });
    d = rollA(d, 1);
    expect(d.pieces[0]!.at).toBe(2);
    d = wait(d);
    expect(d.turn!.piece).toBe(1);
  });

  it('puts a picked power-up back before the roll, but not once it has been rolled with', () => {
    let d = firstTurn(begin(['Ann', 'Ben']));
    d = { ...d, pieces: d.pieces.map((q, i) => (i === 0 ? { ...q, items: ['double', 'extra'] } : q)) };
    expect(apply(d, 'ann', false, { t: 'unuse' }, ctx())).toEqual({ error: 'You haven’t picked one.' });
    d = send(d, 'ann', { t: 'use', item: 'double' });
    expect(d.turn).toMatchObject({ die: 'double', used: 'double' });
    expect(apply(d, 'ben', false, { t: 'unuse' }, ctx())).toEqual({ error: 'It’s not your turn.' });
    d = send(d, 'ann', { t: 'unuse' });
    expect(d.turn).toMatchObject({ die: 'plain', used: null });
    expect(d.pieces[0]!.items).toEqual(['extra', 'double']);
    expect(d.events.at(-1)).toMatchObject({ t: 'item', item: 'double', how: 'back' });
    // An extra roll goes back too, until its first roll is done.
    d = send(d, 'ann', { t: 'use', item: 'extra' });
    d = rollA(d, 1);
    d = wait(d);
    expect(d.turn).toMatchObject({ piece: 0, rolled: false, used: 'extra', extra: false });
    expect(apply(d, 'ann', false, { t: 'unuse' }, ctx())).toEqual({ error: 'It’s too late to put it back.' });
  });

  it('stops at a fork to pick a way, and takes the first way when nobody picks', () => {
    let d = firstTurn(begin(['Ann', 'Ben']));
    d = rollA(d, 5);
    expect(d.phase).toBe('fork');
    expect(d.pieces[0]!.at).toBe(3);
    expect(d.turn!.left).toBe(2);
    d = send(d, 'ann', { t: 'way', i: 1 }); // the long way: 5, then 6 (marbles)
    expect(d.pieces[0]).toMatchObject({ at: 6, marbles: 3 });

    let e = firstTurn(begin(['Ann', 'Ben']));
    e = rollA(e, 4);
    e = wait(e); // nobody picked: the steep way (4, thorns)
    expect(e.pieces[0]!.at).toBe(4);
  });

  it('gives 30 seconds to pick a way at a fork, from when the TV has shown the goat get there', () => {
    expect(DECIDE_MS).toBe(30_000);
    let d = firstTurn(begin(['Ann', 'Ben']));
    d = rollA(d, 4);
    expect(d.phase).toBe('fork');
    clockRuns(d, d.showUntil, 30_000);
  });

  it('gives 30 seconds at the Shop, passing it or landing on it', () => {
    for (const roll of [3, 1]) {
      let d = firstTurn(begin(['Ann', 'Ben']));
      d = { ...d, pieces: d.pieces.map((q, i) => (i === 0 ? { ...q, at: 6, marbles: 9 } : q)) };
      d = rollA(d, roll);
      expect(d.phase).toBe('shop');
      clockRuns(d, d.showUntil, 30_000);
    }
  });

  it('stops when passing the Shop, sells power-ups, then walks on', () => {
    let d = firstTurn(begin(['Ann', 'Ben']));
    d = { ...d, pieces: d.pieces.map((q, i) => (i === 0 ? { ...q, at: 6, marbles: 9 } : q)) };
    d = rollA(d, 3);
    expect(d.phase).toBe('shop');
    expect(d.pieces[0]!.at).toBe(7);
    d = send(d, 'ann', { t: 'buy', item: 'shield' });
    expect(d.pieces[0]).toMatchObject({ marbles: 4, items: ['shield'] });
    expect(apply(d, 'ann', false, { t: 'buy', item: 'extra' }, ctx())).toEqual({ error: 'Not enough marbles.' });
    d = send(d, 'ann', { t: 'done' });
    expect(d.pieces[0]!.at).toBe(9); // walked on to the thorns
    expect(d.pieces[0]!.marbles).toBe(1);
  });

});

describe('the Box at the summit', () => {
  /** Ann on `at` with `marbles`, Ben at the bottom with `ben`. */
  function climbing(at: number, marbles: number, ben = 0) {
    const d = firstTurn(begin(['Ann', 'Ben']));
    return { ...d, pieces: d.pieces.map((q, i) => (i === 0 ? { ...q, at, marbles } : { ...q, at: 0, marbles: ben })) };
  }
  const boxes = (d: QuestData) => d.events.filter((e) => e.t === 'box');

  it('offers the Box passing the summit with enough marbles; bought, back to the start and on with the steps left', () => {
    let d = climbing(11, BOX_PRICE + 2);
    d = rollA(d, 2); // the summit, with 1 step left
    expect(d.phase).toBe('box');
    expect(d.pieces[0]).toMatchObject({ at: 12, marbles: BOX_PRICE + 2, boxes: 0 });
    expect(d.turn!.left).toBe(1);
    // The phone answers only once the TV has shown the climb, and the clock starts from then.
    expect(d.until).toBe(d.showUntil + DECIDE_MS);
    expect(view(d, looking('ann')).phase).toBe('box');
    d = send(d, 'ann', { t: 'box', buy: true });
    expect(d.pieces[0]).toMatchObject({ at: 1, marbles: 2 + SPACE_MARBLES, boxes: 1 });
    expect(boxes(d)).toEqual([expect.objectContaining({ bought: true, piece: 0 })]);
    // Up to the summit, a slide back down the trail (the short way, past the fork), then on.
    expect(d.events.filter((e) => e.t === 'move' && e.piece === 0).map((e) => (e as { path: number[] }).path)).toEqual([[11, 12], [12, 11, 10, 9, 8, 7, 4, 3, 2, 1, 0], [0, 1]]);
    expect(d.events.filter((e) => e.t === 'move' && e.piece === 0).map((e) => !!(e as { slide?: true }).slide)).toEqual([false, true, false]);
    expect(d.phase).toBe('moved');
  });

  it('skipped, still slides back to the start and walks on, with its marbles', () => {
    let d = climbing(10, BOX_PRICE + 2);
    d = rollA(d, 4); // 11, the summit, then 2 more
    expect(d.phase).toBe('box');
    expect(d.turn!.left).toBe(2);
    d = send(d, 'ann', { t: 'box', buy: false });
    expect(d.pieces[0]).toMatchObject({ at: 2, boxes: 0, marbles: BOX_PRICE + 2 });
    expect(boxes(d).at(-1)).toMatchObject({ bought: false, skipped: true });
    expect(d.phase).toBe('moved');
  });

  it('gives 30 seconds to answer the offer, then buys it', () => {
    let d = climbing(11, BOX_PRICE);
    d = rollA(d, 1);
    expect(d.phase).toBe('box');
    clockRuns(d, d.showUntil, 30_000);
    t = d.showUntil + 30_000;
    d = timeout(d, ctx())!;
    expect(d.pieces[0]).toMatchObject({ boxes: 1 });
    expect(boxes(d).at(-1)).toMatchObject({ bought: true, piece: 0 });
  });

  it('is bought when time runs out on the offer', () => {
    let d = climbing(11, BOX_PRICE);
    d = rollA(d, 1);
    expect(d.phase).toBe('box');
    d = wait(d);
    expect(d.pieces[0]).toMatchObject({ at: 0, boxes: 1, marbles: BOX_SPACE_MARBLES });
  });

  it('isn’t offered without the marbles: the goat slides back, and the TV says so', () => {
    let d = climbing(11, 3);
    d = rollA(d, 2);
    expect(d.phase).toBe('moved');
    expect(d.pieces[0]).toMatchObject({ at: 1, boxes: 0, marbles: 3 + SPACE_MARBLES });
    expect(boxes(d).at(-1)).toMatchObject({ bought: false });
    expect(boxes(d).at(-1)).not.toHaveProperty('skipped');
  });

  it('pays its marbles to a goat that lands right on it, first, so it may then afford the Box', () => {
    let d = climbing(11, BOX_PRICE - BOX_SPACE_MARBLES + 1);
    const n = d.nextEvent - 1;
    d = rollA(d, 1);
    expect(d.pieces[0]).toMatchObject({ at: 12, marbles: BOX_PRICE + 1, found: BOX_SPACE_MARBLES });
    expect(d.events.filter((e) => e.n > n).map((e) => e.t)).toEqual(['roll', 'move', 'space']);
    expect(d.events.at(-1)).toMatchObject({ t: 'space', kind: 'summit', marbles: BOX_SPACE_MARBLES });
    expect(d.phase).toBe('box');
    d = send(d, 'ann', { t: 'box', buy: true });
    // Bought, then the slide down: not a landing on Start, so nothing for it.
    expect(d.pieces[0]).toMatchObject({ at: 0, boxes: 1, marbles: 1, found: BOX_SPACE_MARBLES });
    expect(d.events.filter((e) => e.n > n).map((e) => e.t)).toEqual(['roll', 'move', 'space', 'box', 'move']);
    expect(d.events.at(-1)).toMatchObject({ t: 'move', path: [12, 11, 10, 9, 8, 7, 4, 3, 2, 1, 0], slide: true });
    expect(d.phase).toBe('moved');
  });

  it('pays a goat that lands right on it without enough even then, which slides back for nothing more', () => {
    let d = climbing(11, 5);
    const n = d.nextEvent - 1;
    d = rollA(d, 1);
    expect(d.pieces[0]).toMatchObject({ at: 0, marbles: 5 + BOX_SPACE_MARBLES, found: BOX_SPACE_MARBLES, boxes: 0 });
    expect(boxes(d).at(-1)).toMatchObject({ bought: false });
    const after = d.events.filter((e) => e.n > n);
    expect(after.map((e) => e.t)).toEqual(['roll', 'move', 'space', 'box', 'move']);
    expect(d.events.at(-1)).toMatchObject({ t: 'move', path: [12, 11, 10, 9, 8, 7, 4, 3, 2, 1, 0], slide: true });
    expect(d.phase).toBe('moved');
  });

  it('doesn’t pay Start when the Box is skipped after landing right on it', () => {
    let d = climbing(11, BOX_PRICE);
    d = rollA(d, 1);
    expect(d.phase).toBe('box');
    d = send(d, 'ann', { t: 'box', buy: false });
    expect(d.pieces[0]).toMatchObject({ at: 0, boxes: 0, marbles: BOX_PRICE + BOX_SPACE_MARBLES });
    expect(d.events.at(-1)).toMatchObject({ t: 'move', slide: true });
  });

  it('doesn’t pay for passing it, nor Start for the slide', () => {
    let d = climbing(11, 0);
    const n = d.nextEvent - 1;
    d = rollA(d, 3); // the summit, then 0 → 1 → 2 (a power-up)
    expect(d.pieces[0]).toMatchObject({ at: 2, marbles: 0, found: 0 });
    expect(d.events.filter((e) => e.n > n && e.t === 'space')).toEqual([]);
  });

  it('pays nothing for the slide when the Box is bought passing it, only where the walk ends', () => {
    let d = climbing(10, BOX_PRICE);
    d = rollA(d, 3); // 11, the summit, then 1 more: 0 → 1 (marbles)
    d = send(d, 'ann', { t: 'box', buy: true });
    expect(d.pieces[0]).toMatchObject({ at: 1, boxes: 1, marbles: SPACE_MARBLES, found: SPACE_MARBLES });
    expect(d.events.some((e) => e.t === 'space' && e.kind === 'start')).toBe(false);
  });

  it('takes the answer only from whoever rolls, and only while it’s offered', () => {
    let d = climbing(11, BOX_PRICE + 2);
    expect(apply(d, 'ann', false, { t: 'box', buy: true }, ctx())).toEqual({ error: 'There’s no Box to buy here.' });
    d = rollA(d, 2);
    expect(apply(d, 'ben', false, { t: 'box', buy: true }, ctx())).toEqual({ error: 'It’s not your turn.' });
    // The Shop's and a fork's answers don't count here either.
    expect(apply(d, 'ann', false, { t: 'done' }, ctx())).toEqual({ error: 'Not now.' });
    expect(apply(d, 'ann', false, { t: 'way', i: 0 }, ctx())).toEqual({ error: 'There’s no way to pick.' });
    expect(parseMessage({ t: 'box', buy: 'yes' })).toBeNull();
    expect(parseMessage({ t: 'box', buy: false })).toEqual({ t: 'box', buy: false });
  });

  it('in a team, is the roller’s call', () => {
    let d = firstTurn(begin(['Ann', 'Ben', 'Cat', 'Dan'], { teams: 'pairs' }));
    const p = d.turn!.piece;
    d = { ...d, pieces: d.pieces.map((q, i) => (i === p ? { ...q, at: 11, marbles: BOX_PRICE + 2 } : q)) };
    d = rollA(d, 2);
    expect(d.phase).toBe('box');
    const roller = who(d);
    const mate = d.pieces[p]!.players.find((k) => k !== roller)!;
    expect(apply(d, mate, false, { t: 'box', buy: true }, ctx())).toEqual({ error: expect.stringContaining('’s call') });
    d = send(d, roller, { t: 'box', buy: true });
    expect(d.pieces[p]!.boxes).toBe(1);
  });

  it('pays a team’s piece the summit once, and no Start, for landing right on it', () => {
    let d = firstTurn(begin(['Ann', 'Ben', 'Cat', 'Dan'], { teams: 'pairs' }));
    const p = d.turn!.piece;
    d = { ...d, pieces: d.pieces.map((q, i) => (i === p ? { ...q, at: 11, marbles: BOX_PRICE } : q)) };
    const others = d.pieces.filter((_, i) => i !== p).map((q) => q.marbles);
    const n = d.nextEvent - 1;
    d = rollA(d, 1);
    d = send(d, who(d), { t: 'box', buy: true });
    expect(d.pieces[p]).toMatchObject({ at: 0, boxes: 1, marbles: BOX_SPACE_MARBLES });
    expect(d.events.filter((e) => e.n > n && e.t === 'space')).toEqual([expect.objectContaining({ piece: p, kind: 'summit', marbles: BOX_SPACE_MARBLES })]);
    // Only that team's piece is paid.
    expect(d.pieces.filter((_, i) => i !== p).map((q) => q.marbles)).toEqual(others);
  });

  it('is bought at once by a goat nobody holds', () => {
    let d = climbing(11, BOX_PRICE + 2);
    d = { ...d, pieces: d.pieces.map((q, i) => (i === 0 ? { ...q, players: [] } : q)) };
    rolls = [face(2)];
    d = wait(d); // it rolls by itself
    expect(d.phase).toBe('box');
    expect(d.until! - d.showUntil).toBeLessThan(DECIDE_MS);
    d = wait(d);
    expect(d.pieces[0]).toMatchObject({ boxes: 1, at: 1 });
  });
});

describe('a Quest saved when the Box was a piece', () => {
  /** A game going on in its room from before: Ann's team is the Box. */
  function old() {
    const d = firstTurn(begin(['Ann', 'Ben']));
    return { ...d, pieces: d.pieces.map((q, i) => (i === 0 ? { ...q, token: 'box' as unknown as TokenId } : { ...q, token: 'potato' as const })) };
  }
  const tvLook = (): Looking => ({ ...looking(null), now: t });

  it('still loads and draws: the Box piece reads as the lantern', () => {
    const d = old();
    expect(isToken('box')).toBe(false);
    expect(tokenNow('box')).toBe('lantern');
    expect(TOKEN_IDS).not.toContain('box');
    expect(TOKEN_IDS).toContain('lantern');
    expect(TOKEN_IDS).toHaveLength(14);
    const v = questActivity.view(d, tvLook()) as ReturnType<typeof view>;
    expect(v.pieces.map((p) => p.token)).toEqual(['lantern', 'potato']);
    expect(upgrade(d).pieces[0]!.token).toBe('lantern');
    // Up to date already: the same data back.
    const now = upgrade(d);
    expect(upgrade(now)).toBe(now);
  });

  it('plays on: a move saves the new piece', () => {
    rolls = [face(1)];
    const c = questActivity.apply(old(), { seat: 'ann', host: false }, { t: 'roll' }, ctx());
    if ('error' in c) throw new Error(c.error);
    expect(c.data.pieces[0]!.token).toBe('lantern');
    const timed = questActivity.timeout!({ ...old(), until: t - 1 }, ctx());
    expect(timed && 'data' in timed ? timed.data.pieces[0]!.token : null).toBe('lantern');
  });

  it('can’t be picked any more', () => {
    expect(parseMessage({ t: 'token', token: 'box' })).toBeNull();
    expect(parseMessage({ t: 'token', token: 'lantern' })).toEqual({ t: 'token', token: 'lantern' });
  });
});

describe('duels', () => {
  function atDuel() {
    let d = firstTurn(begin(['Ann', 'Ben', 'Cat']));
    d = { ...d, pieces: d.pieces.map((q, i) => (i === 0 ? { ...q, at: 7, marbles: 7 } : { ...q, marbles: 12, boxes: i === 1 ? 1 : 0 })) };
    d = rollA(d, 1);
    expect(d.phase).toBe('duel');
    return d;
  }

  it('gives 30 seconds to pick a rival, the same as a fork or the Shop', () => {
    const d = atDuel();
    clockRuns(d, d.showUntil, DECIDE_MS);
    expect(DECIDE_MS).toBe(30_000);
  });

  it('plays a two-player minigame, and the winner takes up to 10 marbles', () => {
    let d = atDuel();
    expect(apply(d, 'ann', false, { t: 'duel', piece: 1, stakes: 'box' }, ctx())).toEqual({ error: expect.stringContaining('both need a Box') });
    rolls = [0]; // the duel minigame: the first that can be one, Quick Draw
    d = send(d, 'ann', { t: 'duel', piece: 1, stakes: 'marbles' });
    // First the face-off on the TV, then the wheel, then the intro card, then the minigame.
    expect(d.phase).toBe('faceoff');
    expect(d.mg).toMatchObject({ id: 'quickdraw', duel: { a: 0, b: 1, stakes: 'marbles' } });
    d = wait(d);
    expect(d).toMatchObject({ phase: 'wheel', until: t + WHEEL_MS });
    d = wait(d);
    expect(d).toMatchObject({ phase: 'intro', until: null, ready: [] });
    d = send(d, 'ann', { t: 'ready' });
    d = send(d, 'cat', { t: 'ready' }); // only watching: doesn't count
    expect(d).toMatchObject({ phase: 'intro', ready: ['ann'] });
    d = send(d, 'ben', { t: 'ready' });
    expect(d.phase).toBe('minigame');
    expect(d.mg).toMatchObject({ id: 'quickdraw', players: ['ann', 'ben'], duel: { a: 0, b: 1, stakes: 'marbles' } });
    d = wait(d); // GO
    d = send(d, 'ben', { t: 'mg', m: { t: 'tap' } });
    d = send(d, 'ann', { t: 'mg', m: { t: 'tap' } });
    d = wait(d); // the result shown
    expect(d.phase).toBe('moved');
    // Ann had 7: all of it goes to Ben.
    expect(d.pieces[1]).toMatchObject({ marbles: 19, duels: 1 });
    expect(d.pieces[0]!.marbles).toBe(0);
    expect(d.events.at(-1)).toMatchObject({ t: 'duel', outcome: 'lost', amount: 7 });
  });

  it('is called off if a goat in the face-off has nobody left to play it', () => {
    let d = atDuel();
    rolls = [0.99];
    d = send(d, 'ann', { t: 'duel', piece: 1, stakes: 'marbles' });
    d = leave(d, 'ben', ctx());
    d = wait(d);
    expect(d.phase).toBe('moved');
    expect(d.events.at(-1)).toMatchObject({ t: 'duel', outcome: 'passed' });
  });

  /** Ann's duel with Ben, on its intro card. */
  function duelIntro() {
    const d = wait(wait(send(atDuel(), 'ann', { t: 'duel', piece: 1, stakes: 'marbles' })));
    expect(d.phase).toBe('intro');
    return d;
  }

  it('keeps its minigame secret till the wheel lands, and the wheel has only duel minigames', () => {
    let d = send(atDuel(), 'ann', { t: 'duel', piece: 1, stakes: 'marbles' });
    const pick = d.mg!.id;
    const duel = { a: 0, b: 1, stakes: 'marbles' };
    for (const seat of ['ann', null]) expect(view(d, looking(seat))).toMatchObject({ phase: 'faceoff', minigame: null, wheel: null, duel });
    d = wait(d);
    expect(view(d, looking('ann'))).toMatchObject({ phase: 'wheel', minigame: null, wheel: null, duel });
    const { wheel } = view(d, looking(null));
    expect(wheel!.slices[wheel!.land]!.id).toBe(pick);
    for (const s of wheel!.slices) expect(MINIGAMES[s.id].duel, s.id).toBe(true);
    d = wait(d);
    expect(view(d, looking('cat'))).toMatchObject({ minigame: { id: pick, players: ['ann', 'ben'], out: [] }, duel });
  });

  it('lets the host start it, or skip it for another duel minigame', () => {
    let d = duelIntro();
    const was = d.mg!;
    d = send(d, 'cat', { t: 'skip' }, true);
    expect(d).toMatchObject({ phase: 'wheel', until: t + WHEEL_AGAIN_MS, mg: { players: ['ann', 'ben'], duel: was.duel } });
    expect(d.mg!.id).not.toBe(was.id);
    expect(MINIGAMES[d.mg!.id].duel).toBe(true);
    const sat = d.sat;
    d = send(wait(d), 'cat', { t: 'start' }, true);
    expect(d).toMatchObject({ phase: 'minigame', mg: { players: ['ann', 'ben'] } });
    // Watching a duel isn't sitting a minigame out.
    expect(d.sat).toEqual(sat);
  });

  it('can be practiced, for nothing, then played', () => {
    let d = duelIntro();
    d = { ...d, mg: { ...d.mg!, id: 'quickdraw' } };
    const before = d.pieces;
    expect(apply(d, 'cat', false, { t: 'practice' }, ctx())).toEqual({ error: expect.any(String) });
    d = wait(send(d, 'ann', { t: 'practice' })); // GO
    for (const k of ['ben', 'ann']) d = send(d, k, { t: 'mg', m: { t: 'tap' } });
    d = wait(d);
    expect(d.phase).toBe('practiced');
    d = wait(d);
    expect(d).toMatchObject({ phase: 'intro', mg: { duel: { a: 0, b: 1 }, players: ['ann', 'ben'] } });
    expect(d.pieces).toEqual(before);
  });

  it.each(['wheel', 'intro'])('is called off if one of the two leaves at the %s', (phase) => {
    let d = wait(send(atDuel(), 'ann', { t: 'duel', piece: 1, stakes: 'marbles' }));
    if (phase === 'intro') d = send(wait(d), 'ann', { t: 'ready' });
    expect(d.phase).toBe(phase);
    d = leave(d, 'ben', ctx());
    expect(d).toMatchObject({ phase: 'moved', mg: null });
    expect(d.events.at(-1)).toMatchObject({ t: 'duel', outcome: 'passed' });
  });

  it('takes a teammate for one who leaves, who says Ready for themselves', () => {
    let d = duelIntro();
    d = { ...d, people: { ...d.people, dan: { name: 'Dan', picture: null } }, pieces: d.pieces.map((q, i) => (i === 1 ? { ...q, players: ['ben', 'dan'], roller: 0 } : q)) };
    d = send(d, 'ben', { t: 'ready' });
    d = leave(d, 'ben', ctx());
    expect(d).toMatchObject({ phase: 'intro', ready: [], mg: { players: ['ann', 'dan'] } });
    d = send(send(d, 'ann', { t: 'ready' }), 'dan', { t: 'ready' });
    expect(d).toMatchObject({ phase: 'minigame', mg: { players: ['ann', 'dan'] } });
  });

  it('goes to the one still here when the challenger leaves mid-duel', () => {
    let d = duelIntro();
    d = { ...d, mg: { ...d.mg!, id: 'quickdraw' } };
    d = wait(send(d, 'cat', { t: 'start' }, true)); // GO
    d = leave(d, 'ann', ctx());
    if (d.phase === 'minigame') d = send(d, 'ben', { t: 'mg', m: { t: 'tap' } });
    while (d.phase === 'minigame') d = wait(d);
    expect(d.pieces[1]).toMatchObject({ marbles: 19, duels: 1 });
  });

  it('is turned down by a Shield, which is used up', () => {
    let d = atDuel();
    d = { ...d, pieces: d.pieces.map((q, i) => (i === 2 ? { ...q, items: ['shield'] } : q)) };
    d = send(d, 'ann', { t: 'duel', piece: 2, stakes: 'marbles' });
    expect(d.phase).toBe('moved');
    expect(d.pieces[2]!.items).toEqual([]);
    expect(d.events.at(-1)).toMatchObject({ t: 'duel', outcome: 'shield' });
  });
});

/** Plays every turn of the round out (a 1 each), to the TV's minigame wheel. */
function toWheel(d: QuestData): QuestData {
  while (d.phase !== 'wheel') {
    if (d.phase === 'roll') d = rollA(d, 1);
    else d = wait(d);
  }
  return d;
}

/** Plays every turn of the round out (a 1 each; a goat nobody plays rolls itself), past the wheel, to the minigame's intro card. */
function toIntro(d: QuestData): QuestData {
  while (d.phase !== 'intro') {
    if (d.phase === 'roll' && d.pieces[d.turn!.piece]!.players.length) d = rollA(d, 1);
    else d = wait(d);
  }
  return d;
}

describe('a round’s minigame', () => {
  it('waits for everyone to be ready, then pays 10, 7, 5, 3 and 1 by place', () => {
    let d = firstTurn(begin(['Ann', 'Ben', 'Cat', 'Dan', 'Eve']));
    d = toIntro(d);
    rolls = [];
    d = { ...d, mg: { ...d.mg!, id: 'quickdraw' } };
    for (const k of ['ann', 'ben', 'cat', 'dan']) d = send(d, k, { t: 'ready' });
    expect(d.phase).toBe('intro');
    d = send(d, 'eve', { t: 'ready' });
    expect(d.phase).toBe('minigame');
    const before = d.pieces.map((p) => p.marbles);
    d = wait(d); // GO
    for (const k of ['cat', 'ann', 'eve', 'ben']) d = send(d, k, { t: 'mg', m: { t: 'tap' } });
    d = wait(d); // Dan never tapped: out of time
    d = wait(d);
    expect(d.phase).toBe('payout');
    const got = d.pieces.map((p, i) => p.marbles - before[i]!);
    const by = (k: string) => got[pieceOf(d, k)];
    expect([by('cat'), by('ann'), by('eve'), by('ben'), by('dan')]).toEqual([10, 7, 5, 3, 1]);
    expect(d.pieces[pieceOf(d, 'cat')]!.won).toBe(1);
  });

  it('pays a team by its best player, and double in the last three rounds', () => {
    let d = begin(['Ann', 'Ben', 'Cat', 'Dan'], { teams: 'pairs', rounds: 6 });
    d = { ...d, round: 4 };
    d = toIntro(firstTurn(d));
    d = { ...d, mg: { ...d.mg!, id: 'quickdraw' } };
    d = send(d, 'ann', { t: 'start' }, true); // nobody said ready: the host starts it anyway
    const before = d.pieces.map((p) => p.marbles);
    d = wait(d); // GO
    const loser = d.pieces[1]!.players[0]!;
    const winner = d.pieces[0]!.players[1]!;
    d = send(d, winner, { t: 'mg', m: { t: 'tap' } });
    d = send(d, loser, { t: 'mg', m: { t: 'tap' } });
    d = wait(d);
    d = wait(d);
    expect(d.payout!.double).toBe(true);
    expect(d.pieces.map((p, i) => p.marbles - before[i]!)).toEqual([20, 14]);
  });

  it('lets the host skip a minigame for another', () => {
    let d = toIntro(firstTurn(begin(['Ann', 'Ben', 'Cat'])));
    const was = d.mg!.id;
    expect(apply(d, 'ben', false, { t: 'skip' }, ctx())).toEqual({ error: expect.stringContaining('host') });
    d = send(d, 'ann', { t: 'skip' }, true);
    expect(d.mg!.id).not.toBe(was);
  });

  it('spins the TV’s wheel to the pick first, and tells the phones only once it lands', () => {
    let d = toWheel(firstTurn(begin(['Ann', 'Ben', 'Cat'])));
    const pick = d.mg!.id;
    expect(d.until).toBe(t + WHEEL_MS);
    // Phones hear nothing of the pick while it spins.
    const phone = view(d, looking('ann'));
    expect(phone.phase).toBe('wheel');
    expect(phone.minigame).toBeNull();
    expect(phone.wheel).toBeNull();
    expect(JSON.stringify(phone)).not.toContain(MINIGAMES[pick].name);
    // The TV gets the wheel, which lands on it, and how far into the spin it is.
    t += 1200;
    const tv = view(d, looking(null));
    expect(tv.minigame).toBeNull();
    expect(tv.wheel!.slices[tv.wheel!.land]).toEqual({ id: pick, name: MINIGAMES[pick].name });
    expect(tv.wheel!.elapsed).toBe(1200);
    // Nobody can say Ready, or skip, before it lands.
    d = send(d, 'ann', { t: 'ready' });
    expect(d).toMatchObject({ phase: 'wheel', ready: [] });
    expect(apply(d, 'ann', true, { t: 'skip' }, ctx())).toEqual({ error: expect.any(String) });
    // It lands: the intro card, with its full wait.
    d = wait(d);
    expect(d.phase).toBe('intro');
    expect(d.until).toBeNull();
    expect(view(d, looking('ann')).minigame!.id).toBe(pick);
    expect(view(d, looking(null)).wheel).toBeNull();
  });

  it('spins again, shorter, when the host skips one', () => {
    let d = toIntro(firstTurn(begin(['Ann', 'Ben', 'Cat'])));
    const was = d.mg!.id;
    d = send(d, 'ann', { t: 'skip' }, true);
    expect(d.phase).toBe('wheel');
    expect(d.until).toBe(t + WHEEL_AGAIN_MS);
    expect(d.wheel!.ms).toBe(WHEEL_AGAIN_MS);
    expect(d.wheel!.slices[d.wheel!.land]).toBe(d.mg!.id);
    expect(d.mg!.id).not.toBe(was);
    expect(view(d, looking('ben')).minigame).toBeNull();
    d = wait(d);
    expect(d.phase).toBe('intro');
    expect(d.until).toBeNull();
  });

  it('never starts by itself: no clock on the intro, for the phones or the TV', () => {
    let d = toIntro(firstTurn(begin(['Ann', 'Ben', 'Cat'])));
    expect(d.until).toBeNull();
    expect(deadline(d)).toBeNull();
    expect(view(d, looking(null)).endsIn).toBeNull();
    expect(view(d, looking('ben')).endsIn).toBeNull();
    t += 60 * 60_000;
    expect(timeout(d, ctx())).toBeNull();
    // Some ready still isn't everyone.
    d = send(d, 'ben', { t: 'ready' });
    t += 60 * 60_000;
    expect(timeout(d, ctx())).toBeNull();
    expect(d.phase).toBe('intro');
  });

  it('starts at the host’s Start, whoever’s ready', () => {
    let d = toIntro(firstTurn(begin(['Ann', 'Ben', 'Cat'])));
    d = send(d, 'cat', { t: 'ready' });
    d = send(d, 'ann', { t: 'start' }, true);
    expect(d.phase).toBe('minigame');
    expect(d.mg!.players.sort()).toEqual(['ann', 'ben', 'cat']);
    // A host who isn't on a team (watching) can start it too.
    const e = toIntro(firstTurn(begin(['Ann', 'Ben', 'Cat'])));
    expect(send(e, 'someone', { t: 'start' }, true).phase).toBe('minigame');
  });

  it('turns down Start from anyone but the host, and outside the intro', () => {
    const c = start(seats('Ann', 'Ben'), DEFAULT_SETTINGS, ctx());
    if ('error' in c) throw new Error(c.error);
    expect(apply(c.data, 'ann', true, { t: 'start' }, ctx())).toHaveProperty('error');
    let d = firstTurn(begin(['Ann', 'Ben', 'Cat']));
    expect(d.phase).toBe('roll');
    expect(apply(d, 'ann', true, { t: 'start' }, ctx())).toEqual({ error: 'There’s no minigame to start.' });
    d = toIntro(d);
    expect(apply(d, 'ben', false, { t: 'start' }, ctx())).toEqual({ error: 'Only the host can start the minigame.' });
    expect(d.phase).toBe('intro');
    d = send(d, 'ann', { t: 'start' }, true);
    // Twice (a double tap): the minigame is on already.
    expect(apply(d, 'ann', true, { t: 'start' }, ctx())).toEqual({ error: 'There’s no minigame to start.' });
  });

  it('starts at once when everyone playing is ready, a goat nobody plays aside', () => {
    let d = firstTurn(begin(['Ann', 'Ben', 'Cat']));
    // Cat leaves during the turns: their goat plays itself, and isn't in the minigame.
    d = leave(d, 'cat', ctx());
    d = toIntro(d);
    expect(d.mg!.players.sort()).toEqual(['ann', 'ben']);
    d = send(d, 'ben', { t: 'ready' });
    expect(d.phase).toBe('intro');
    d = send(d, 'ann', { t: 'ready' });
    expect(d.phase).toBe('minigame');
    // And when the last one not ready leaves the intro.
    let e = toIntro(firstTurn(begin(['Ann', 'Ben', 'Cat'])));
    e = send(send(e, 'ann', { t: 'ready' }), 'ben', { t: 'ready' });
    e = leave(e, 'cat', ctx());
    expect(e.phase).toBe('minigame');
  });

  it('starts the next round with last place first', () => {
    let d = toIntro(firstTurn(begin(['Ann', 'Ben', 'Cat'])));
    d = { ...d, pieces: d.pieces.map((p, i) => ({ ...p, boxes: [1, 0, 0][i]!, marbles: [0, 9, 2][i]! })) };
    d = send(d, 'ann', { t: 'start' }, true); // the minigame starts…
    d = { ...d, mg: { ...d.mg!, id: 'quickdraw', data: { ...(d.mg!.data as DrawData), phase: 'done' } as DrawData } };
    d = wait({ ...d, phase: 'payout', until: t, mg: null, payout: { places: [], earned: [0, 0, 0], double: false } });
    expect(d.round).toBe(2);
    expect(d.order).toEqual([2, 1, 0]);
  });
});

describe('practice on the intro card', () => {
  /** On the intro card with a minigame that has a seed (its run comes from the room's dice). */
  const atIntro = (): QuestData => {
    const d = toIntro(firstTurn(begin(['Ann', 'Ben', 'Cat'])));
    return { ...d, mg: { ...d.mg!, id: 'tiles' } };
  };
  const tryAs = (d: QuestData, seat: string, msg: QuestMessage, host = false) => apply(d, seat, host, msg, ctx());
  /** Runs whatever is on by its own clock until `until`. */
  const runTo = (d: QuestData, until: (d: QuestData) => boolean) => {
    for (let i = 0; i < 3000 && !until(d); i++) d = wait(d);
    return d;
  };

  it('reads the messages', () => {
    expect(parseMessage({ t: 'practice' })).toEqual({ t: 'practice' });
    expect(parseMessage({ t: 'endPractice' })).toEqual({ t: 'endPractice' });
  });

  it('puts the whole room into practice when anyone playing taps it, and every page sees it', () => {
    let d = atIntro();
    d = send(d, 'ben', { t: 'practice' });
    expect(d.practice).toBe('ben');
    expect(d.phase).toBe('minigame');
    for (const seat of ['ann', 'ben', 'cat', null]) expect(view(d, looking(seat)).minigame!.practice).toBe('ben');
    // A second tap, from anyone, changes nothing: it's on already, still Ben's.
    expect(send(d, 'cat', { t: 'practice' })).toBe(d);
    // It's in the saved game, so a phone that reloads (later, with the room's next view) comes back into it.
    t += 30_000;
    expect(view(d, looking('cat')).minigame!.practice).toBe('ben');
    expect(view(atIntro(), looking('cat')).minigame!.practice).toBeNull();
  });

  it('lets only those playing it start practice, and anyone in the game (or the host) end it', () => {
    let d = atIntro();
    // Cat sits this one out (as with uneven teams): they can't start it, but can end it.
    d = { ...d, mg: { ...d.mg!, players: ['ann', 'ben'] } };
    expect(tryAs(d, 'cat', { t: 'practice' })).toEqual({ error: 'Only those playing it can practice.' });
    expect(tryAs(d, 'zed', { t: 'practice' })).toEqual({ error: 'Only those playing it can practice.' });
    d = send(d, 'ann', { t: 'practice' });
    expect(tryAs(d, 'zed', { t: 'endPractice' })).toEqual({ error: 'Only those in the game can end practice.' });
    expect(send(d, 'cat', { t: 'endPractice' }).practice).toBeNull();
    // A host who isn't on a team can end it too.
    expect(send(d, 'zed', { t: 'endPractice' }, true).practice).toBeNull();
    // Ending it when it's already over (two phones at once) changes nothing.
    const back = send(d, 'ben', { t: 'endPractice' });
    expect(send(back, 'ann', { t: 'endPractice' })).toBe(back);
  });

  it('is only on the intro card', () => {
    const d = firstTurn(begin(['Ann', 'Ben', 'Cat']));
    expect(d.phase).toBe('roll');
    expect(tryAs(d, 'ann', { t: 'practice' })).toEqual({ error: 'There’s no minigame to practice.' });
    expect(tryAs(toWheel(d), 'ann', { t: 'practice' })).toEqual({ error: 'There’s no minigame to practice.' });
  });

  it('holds Start, Ready and a different minigame until it ends, and keeps who was ready', () => {
    let d = atIntro();
    d = send(d, 'cat', { t: 'ready' });
    d = send(d, 'ann', { t: 'practice' });
    expect(tryAs(d, 'ann', { t: 'start' }, true)).toEqual({ error: expect.stringContaining('practicing') });
    expect(tryAs(d, 'ben', { t: 'ready' })).toEqual({ error: expect.stringContaining('practicing') });
    expect(tryAs(d, 'ann', { t: 'skip' }, true)).toEqual({ error: expect.stringContaining('practicing') });
    // Someone already ready is still ready: nothing to refuse.
    expect(send(d, 'cat', { t: 'ready' })).toBe(d);
    d = send(d, 'ben', { t: 'endPractice' });
    expect(d).toMatchObject({ phase: 'intro', practice: null, ready: ['cat'] });
    // Back to the card as it was: Ready and Start work again.
    d = send(d, 'ben', { t: 'ready' });
    expect(d.phase).toBe('intro');
    d = send(d, 'ann', { t: 'start' }, true);
    expect(d.phase).toBe('minigame');
    expect(d.practice).toBeNull();
  });

  it('plays like a real round on the phones and the TV, then its places, then the intro card', () => {
    let d = send(atIntro(), 'cat', { t: 'ready' });
    const before = d;
    d = send(d, 'ben', { t: 'practice' });
    // The minigame's own view for everyone, the TV too, and phones' messages reach it.
    for (const seat of ['ann', 'ben', 'cat', null]) expect(view(d, looking(seat)).minigame!.view).not.toBeNull();
    expect(send(runTo(d, (x) => (x.mg!.data as { phase: string }).phase === 'play'), 'ann', { t: 'mg', m: { t: 'score', score: 1 } }).phase).toBe('minigame');
    d = runTo(d, (x) => x.phase !== 'minigame');
    expect(d.phase).toBe('practiced');
    const tv = view(d, looking(null));
    expect(tv.last!.places.flat().map((p) => p.key).sort()).toEqual(['ann', 'ben', 'cat']);
    expect(tv.minigame!.practice).toBe('ben');
    expect(tryAs(d, 'ann', { t: 'start' }, true)).toEqual({ error: expect.stringContaining('practicing') });
    // The card comes back by itself, and nothing was won: not a marble, not a minigame.
    d = wait(d);
    expect(d).toMatchObject({ phase: 'intro', practice: null, last: null, ready: ['cat'], until: null });
    expect(d.pieces).toEqual(before.pieces);
    expect(d.played).toEqual(before.played);
    expect(d.round).toBe(before.round);
    expect(d.mg).toEqual(before.mg);
    // And it can be practiced again, or played: then it pays.
    expect(send(d, 'ann', { t: 'practice' }).phase).toBe('minigame');
    d = runTo(send(d, 'ann', { t: 'start' }, true), (x) => x.phase !== 'minigame');
    expect(d.phase).toBe('payout');
  });

  it('gives the real minigame a run of its own', () => {
    const seed = (d: QuestData) => (d.mg!.data as { seed: number }).seed;
    rolls = [0.11];
    let d = send(atIntro(), 'ann', { t: 'practice' });
    const practiced = seed(d);
    d = send(d, 'ann', { t: 'endPractice' });
    expect(d.mg!.data).toBeNull();
    rolls = [0.77];
    expect(seed(send(d, 'ann', { t: 'start' }, true))).not.toBe(practiced);
  });

  it('carries on when someone leaves, and starts when it ends if everyone left is ready', () => {
    let d = atIntro();
    d = send(send(d, 'ann', { t: 'ready' }), 'ben', { t: 'ready' });
    d = send(d, 'cat', { t: 'practice' });
    // Cat, the last one not ready (and who started it), leaves: practice stays on.
    d = leave(d, 'cat', ctx());
    expect(d).toMatchObject({ phase: 'minigame', practice: 'cat' });
    expect(d.mg!.players.sort()).toEqual(['ann', 'ben']);
    // Ending it: everyone left is ready, so the real one starts.
    d = send(d, 'ben', { t: 'endPractice' });
    expect(d).toMatchObject({ phase: 'minigame', practice: null });
    expect(d.mg!.players.sort()).toEqual(['ann', 'ben']);
  });

  it('goes back to the intro card, with a new lineup, when everyone practicing leaves', () => {
    let d = atIntro();
    d = { ...d, mg: { ...d.mg!, players: ['ann'] } };
    d = leave(send(d, 'ann', { t: 'practice' }), 'ann', ctx());
    expect(d).toMatchObject({ phase: 'intro', practice: null });
    expect(d.mg!.players.sort()).toEqual(['ben', 'cat']);
  });

  it.each(MINIGAME_IDS.filter((id) => MINIGAMES[id].round))('plays %s to its places', (id) => {
    let d = atIntro();
    d = send({ ...d, mg: { ...d.mg!, id } }, 'ann', { t: 'practice' });
    expect(d.phase).toBe('minigame');
    d = runTo(d, (x) => x.phase !== 'minigame');
    expect(d.phase).toBe('practiced');
    expect(view(d, looking(null)).last).toMatchObject({ id });
    expect(wait(d).phase).toBe('intro');
  });

  it('reads a room saved while practice was each phone’s own as on the intro card', () => {
    const d = { ...atIntro(), practice: 'ben' };
    expect(upgrade(d)).toMatchObject({ phase: 'intro', practice: null });
    expect(send(upgrade(d), 'ann', { t: 'ready' }).ready).toEqual(['ann']);
  });

  it('reads a game saved before practice as not practicing', () => {
    const { practice: _gone, ...old } = { ...atIntro(), practice: undefined };
    const d = old as QuestData;
    expect(view(d, looking('ann')).minigame!.practice).toBeNull();
    expect(send(d, 'ann', { t: 'ready' }).ready).toEqual(['ann']);
  });
});

describe('uneven teams', () => {
  /** A steady stream of random numbers, so who sits out is picked as it would be. */
  const seeded = (n: number) => {
    let x = 12345;
    return Array.from({ length: n }, () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648));
  };
  /** Teams as given (people by first name), past the pick step. */
  function withTeams(groups: string[][], settings: Partial<QuestSettings> = {}): QuestData {
    const d = begin(groups.flat(), { teams: 'threes', ...settings });
    const keys = groups.map((g) => g.map((n) => n.toLowerCase()));
    return { ...d, pieces: keys.map((players, i) => ({ ...d.pieces[i % d.pieces.length]!, players, roller: 0 })) };
  }
  const inFor = (d: QuestData) => d.pieces.map((p) => p.players.filter((k) => d.mg!.players.includes(k)).length);
  const outOf = (d: QuestData) => d.pieces.flatMap((p) => p.players).filter((k) => !d.mg!.players.includes(k));
  /** On to the next round's minigame, running. */
  function nextMinigame(d: QuestData): QuestData {
    for (let i = 0; i < 400; i++) {
      if (d.phase === 'minigame' && !d.mg!.duel) return d;
      d = d.phase === 'roll' ? rollA(d, 1) : d.phase === 'intro' ? send(d, 'ann', { t: 'start' }, true) : wait(d);
    }
    throw new Error('No minigame');
  }

  it('plays every team with as many people as the smallest, the rest sitting out', () => {
    let d = withTeams([['Ann', 'Ben', 'Cat'], ['Dan', 'Eve'], ['Fay']]);
    d = toIntro(firstTurn(d));
    expect(inFor(d)).toEqual([1, 1, 1]);
    // The TV's intro and the phones see who sits out.
    expect(view(d, looking(null)).minigame!.out.sort()).toEqual(outOf(d).sort());
    expect(outOf(d)).toHaveLength(3);
    // It starts once everyone playing is ready; those sitting out needn't be.
    for (const k of d.mg!.players) d = send(d, k, { t: 'ready' });
    expect(d.phase).toBe('minigame');
    expect(d.sat).toEqual(Object.fromEntries(outOf(d).map((k) => [k, 1])));
  });

  it('leaves solo and even teams alone', () => {
    expect(toIntro(firstTurn(begin(['Ann', 'Ben', 'Cat']))).mg!.players.sort()).toEqual(['ann', 'ben', 'cat']);
    const d = toIntro(firstTurn(withTeams([['Ann', 'Ben'], ['Cat', 'Dan']], { teams: 'pairs' })));
    expect(d.mg!.players.sort()).toEqual(['ann', 'ben', 'cat', 'dan']);
    expect(view(d, looking(null)).minigame!.out).toEqual([]);
  });

  it('takes turns sitting out: everyone as often, and nobody twice running when someone else can', () => {
    let d = firstTurn(withTeams([['Ann', 'Ben', 'Cat'], ['Dan', 'Eve']], { rounds: 15 }));
    rolls = seeded(20000);
    const outs: string[][] = [];
    for (let round = 0; round < 6; round++) {
      d = nextMinigame(d);
      expect(inFor(d)).toEqual([2, 2]);
      outs.push(outOf(d));
      d = wait({ ...d, phase: 'payout', until: t, mg: null });
    }
    // One of Ann, Ben and Cat sits out each time: each of them twice in six, never twice running.
    expect(outs.every((o) => o.length === 1)).toBe(true);
    for (let i = 1; i < outs.length; i++) expect(outs[i]).not.toEqual(outs[i - 1]);
    for (const k of ['ann', 'ben', 'cat']) expect(outs.filter((o) => o[0] === k)).toHaveLength(2);
    expect(d.sat).toEqual({ ann: 2, ben: 2, cat: 2 });
  });

  it('sits out whoever has sat out least, and the one who just did only when nobody else can', () => {
    // Three on a team of three and one on its own: two of the three sit out each time.
    let d = firstTurn(withTeams([['Ann', 'Ben', 'Cat'], ['Dan']]));
    rolls = seeded(20000);
    for (let round = 0; round < 3; round++) {
      d = nextMinigame(d);
      const out = outOf(d);
      expect(out).toHaveLength(2);
      d = wait({ ...d, phase: 'payout', until: t, mg: null });
    }
    expect(d.sat).toEqual({ ann: 2, ben: 2, cat: 2 });
  });

  it('keeps it even when someone leaves before it starts, and plays on when someone leaves during it', () => {
    let d = toIntro(firstTurn(withTeams([['Ann', 'Ben'], ['Cat', 'Dan'], ['Eve']], { teams: 'pairs' })));
    d = { ...d, mg: { ...d.mg!, id: 'quickdraw' } };
    expect(inFor(d)).toEqual([1, 1, 1]);
    // Eve, the smallest team, goes: the others are even now, and everyone plays.
    d = leave(d, 'eve', ctx());
    expect(d.mg!.players.sort()).toEqual(['ann', 'ben', 'cat', 'dan']);
    for (const k of ['ann', 'ben', 'cat']) d = send(d, k, { t: 'ready' });
    expect(d.phase).toBe('intro');
    d = send(d, 'dan', { t: 'ready' });
    expect(d.phase).toBe('minigame');
    d = leave(d, 'ann', ctx());
    expect(d.mg!.players.sort()).toEqual(['ben', 'cat', 'dan']);
  });

  it('picks a lineup of everyone solo, and the smallest team’s number from each team', () => {
    const d = withTeams([['Ann', 'Ben', 'Cat'], ['Dan']]);
    expect(lineup({ ...d, settings: { ...d.settings, teams: 'solo' } }, () => 0).sort()).toEqual(['ann', 'ben', 'cat', 'dan']);
    expect(lineup(d, () => 0)).toHaveLength(2);
  });
});

describe('people coming and going', () => {
  it('seats a latecomer at the next round: solo, with the fewest marbles and no Boxes', () => {
    let d = firstTurn(begin(['Ann', 'Ben']));
    d = { ...d, pieces: d.pieces.map((p, i) => ({ ...p, marbles: [8, 4][i]!, boxes: 1 })) };
    const c = join(d, { key: 'cat', name: 'Cat', picture: null });
    if ('error' in c) throw new Error(c.error);
    d = c.data;
    expect(pieceOf(d, 'cat')).toBe(-1);
    d = toIntro(d);
    const least = Math.min(...d.pieces.map((p) => p.marbles));
    d = wait({ ...d, phase: 'payout', until: t, mg: null });
    const cat = d.pieces[pieceOf(d, 'cat')]!;
    expect(cat).toMatchObject({ marbles: least, boxes: 0, at: 0 });
    // A free piece and color of their own.
    expect(cat.token && cat.color).toBeTruthy();
    expect(d.pieces.filter((p) => p.token === cat.token || p.color === cat.color)).toEqual([cat]);
  });

  it('puts a latecomer on the smallest team', () => {
    let d = begin(['Ann', 'Ben', 'Cat'], { teams: 'pairs' });
    const small = d.pieces.findIndex((p) => p.players.length === 1);
    d = (join(d, { key: 'dan', name: 'Dan', picture: null }) as { data: QuestData }).data;
    d = wait({ ...d, phase: 'payout', until: t });
    expect(pieceOf(d, 'dan')).toBe(small);
  });

  it('keeps a goat whose people left, playing itself, and ends when everyone has gone', () => {
    let d = firstTurn(begin(['Ann', 'Ben']));
    d = leave(d, 'ann', ctx());
    expect(d.pieces[0]!.players).toEqual([]);
    expect(d.until).toBeGreaterThan(t);
    d = wait(d); // rolled for the empty goat, quickly
    expect(d.pieces[0]!.at).toBeGreaterThan(0);
    d = leave(d, 'ben', ctx());
    expect(d.phase).toBe('over');
  });
});

describe('the end', () => {
  it('ranks by Boxes, then marbles: the winners are the top goat’s people', () => {
    let d = begin(['Ann', 'Ben', 'Cat', 'Dan'], { teams: 'pairs', rounds: 6, bonus: false });
    d = { ...d, round: 6, phase: 'payout', until: t, pieces: d.pieces.map((p, i) => ({ ...p, boxes: 2, marbles: [5, 9][i]! })) };
    expect(result(d)).toBeNull();
    d = wait(d);
    expect(d.phase).toBe('over');
    expect(result(d)!.winners.sort()).toEqual([...d.pieces[1]!.players].sort());
    expect(result(d)!.places).toHaveLength(2);
  });

  it('gives Bonus Boxes, on unless the host turns them off, before the winner', () => {
    expect(DEFAULT_SETTINGS.bonus).toBe(true);
    let d = begin(['Ann', 'Ben', 'Cat'], { rounds: 6 });
    d = { ...d, round: 6, phase: 'payout', until: t, pieces: d.pieces.map((p, i) => ({ ...p, won: [3, 1, 0][i]!, found: [0, 9, 9][i]!, duels: 0 })) };
    d = wait(d);
    expect(d.phase).toBe('bonus');
    expect(d.bonus).toEqual([
      { title: 'Minigame star', pieces: [0] },
      { title: 'Marble finder', pieces: [1, 2] },
    ]);
    expect(d.pieces.map((p) => p.boxes)).toEqual([1, 1, 1]);
    d = wait(d);
    expect(d.phase).toBe('over');
  });
});

describe('what pages see', () => {
  it('shows every goat, its people and place, and which goat is yours', () => {
    const d = firstTurn(begin(['Ann', 'Ben']));
    const v = view(d, looking('ben'));
    expect(v.you).toBe(pieceOf(d, 'ben'));
    expect(v.pieces[0]!.players[0]).toEqual({ key: 'ann', name: 'Ann', picture: null });
    expect(v.turn).toMatchObject({ piece: 0, roller: 'ann' });
    expect(view(d, looking(null)).you).toBeNull();
    expect(v.endsIn).toBeGreaterThan(0);
  });

  it('runs where its minigame runs', () => {
    const d = firstTurn(begin(['Ann', 'Ben']));
    expect(questActivity.runsNow!(d)).toBe('server');
  });
});

describe('a game saved with Dial, since taken out of Quest', () => {
  // Dial was Quest's cut of Tuned In's dial. A Quest saved with it (picked, on, played, or
  // on the wheel) still loads: every way in (`upgrade`) moves on from it.
  const gone = 'dial' as MinigameId;
  const tv = (): Looking => ({ ...looking(null), now: t });
  /** A Quest at its first minigame's intro, with Dial as the round's minigame and played. */
  function atDial(): QuestData {
    const d = toIntro(firstTurn(begin(['Ann', 'Ben', 'Cat'])));
    return { ...d, played: [gone, ...d.played.filter((id) => id !== d.mg!.id)], mg: { ...d.mg!, id: gone } };
  }

  it('is no longer one of Quest’s minigames', () => {
    expect(Object.hasOwn(MINIGAMES, 'dial')).toBe(false);
  });

  it('swaps Dial on the intro card for another minigame, same lineup, nothing else changed', () => {
    const d = atDial();
    const u = upgrade(d);
    expect(u.phase).toBe('intro');
    expect(u.until).toBeNull();
    expect(Object.hasOwn(MINIGAMES, u.mg!.id)).toBe(true);
    expect(u.mg!.players).toEqual(d.mg!.players);
    expect(u.played).not.toContain(gone);
    expect(u.played).toContain(u.mg!.id);
    expect(u.pieces).toEqual(d.pieces);
    // The same pick every way in, and nothing more to change after.
    expect(upgrade(d)).toEqual(u);
    expect(upgrade(u)).toBe(u);
    expect(() => questActivity.view(d, tv())).not.toThrow();
    expect(() => questActivity.view(d, looking('ann'))).not.toThrow();
    expect(questActivity.deadline(d)).toBeNull();
    // And it plays: the host starts the new one.
    const c = questActivity.apply(d, { seat: 'ann', host: true }, { t: 'start' }, ctx());
    if ('error' in c) throw new Error(c.error);
    expect(c.data.phase).toBe('minigame');
    expect(c.data.mg!.id).toBe(u.mg!.id);
  });

  it('moves a Dial that was on to the intro card of another, with no payout', () => {
    const base = atDial();
    const d: QuestData = { ...base, phase: 'minigame', until: null, mg: { ...base.mg!, data: { phase: 'tune', until: t + 5_000 } } };
    const marbles = d.pieces.map((p) => p.marbles);
    expect(questActivity.runsNow!(d)).toBe('server');
    expect(questActivity.deadline(d)).toBeNull();
    const u = upgrade(d);
    expect(u).toMatchObject({ phase: 'intro', until: null, ready: [], practice: null });
    expect(u.mg!.data).toBeNull();
    expect(u.pieces.map((p) => p.marbles)).toEqual(marbles);
    // Its old alarm going off changes nothing: the intro waits for Ready or the host.
    t += 10_000;
    expect(questActivity.timeout!(d, ctx())).toBeNull();
    expect(() => questActivity.view(d, tv())).not.toThrow();
    const r = questActivity.apply(d, { seat: 'ann', host: false }, { t: 'ready' }, ctx());
    expect('data' in r && r.data.ready).toEqual(['ann']);
  });

  it('skips a wheel landing on Dial, or with Dial on a slice, to the intro card', () => {
    const d = atDial();
    const spinning: QuestData = { ...d, phase: 'wheel', until: t + 5_000, wheel: { slices: [gone, 'quickdraw'], land: 0, at: t, ms: 5_000, turns: 3, nudge: 0 } };
    const u = upgrade(spinning);
    expect(u).toMatchObject({ phase: 'intro', until: null, wheel: null });
    expect(u.mg!.id).not.toBe(gone);
    const slice: QuestData = { ...spinning, mg: { ...d.mg!, id: 'quickdraw' }, wheel: { ...spinning.wheel!, land: 1 } };
    expect(upgrade(slice)).toMatchObject({ phase: 'intro', until: null, wheel: null, mg: { id: 'quickdraw' } });
    expect(() => questActivity.view(spinning, tv())).not.toThrow();
  });

  it('drops Dial from the minigames played, and leaves the rest as it was', () => {
    const d = firstTurn(begin(['Ann', 'Ben', 'Cat']));
    const saved: QuestData = { ...d, played: [gone, 'quickdraw'] };
    const u = upgrade(saved);
    expect(u.played).toEqual(['quickdraw']);
    expect({ ...u, played: saved.played }).toEqual(saved);
  });
});

describe('Quick Draw', () => {
  it('puts a false start last, behind anyone who never tapped', () => {
    t = T0;
    rolls = [0];
    let d = quickdraw.start(seats('Ann', 'Ben', 'Cat'), ctx());
    d = (quickdraw.apply(d, 'ann', { t: 'tap' }, ctx()) as { data: DrawData }).data; // too soon
    expect(quickdraw.view(d, looking('ben'))).toMatchObject({ phase: 'wait', endsIn: 0 });
    t = d.until;
    d = quickdraw.timeout(d, ctx())!;
    expect(d.phase).toBe('go');
    t += 230;
    d = (quickdraw.apply(d, 'cat', { t: 'tap' }, ctx()) as { data: DrawData }).data;
    t += 10_000;
    d = quickdraw.timeout(d, ctx())!;
    t += 10_000;
    d = quickdraw.timeout(d, ctx())!;
    expect(quickdraw.result(d)).toEqual({ winners: ['cat'], places: [['cat'], ['ben'], ['ann']] });
    expect(d.taps).toEqual([{ seat: 'cat', ms: 230 }]);
  });
});

describe("Quest's stream", () => {
  const parse = questActivity.stream!.player!.parse;
  it('passes a minigame’s live moves to the TVs, tagged with its id, and nothing else', () => {
    expect(questActivity.stream!.player!.to).toBe('tvs');
    expect(parse({ mg: 'buzzybee', m: [200, 0.3, 4100] })).toEqual({ mg: 'buzzybee', m: [200, 0.3, 4100] });
    expect(parse({ mg: 'buzzybee', m: [200, 0.3, 4100], extra: 'dropped' })).toEqual({ mg: 'buzzybee', m: [200, 0.3, 4100] });
    expect(parse({ mg: 'nope', m: [1] })).toBeNull();
    expect(parse({ mg: 'toString', m: [1] })).toBeNull();
    expect(parse({ mg: 'buzzybee' })).toBeNull();
    expect(parse([200, 0.3])).toBeNull();
    expect(parse({ mg: 'buzzybee', m: 'x'.repeat(500) })).toBeNull();
  });
});
