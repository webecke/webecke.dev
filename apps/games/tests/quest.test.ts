/**
 * Webecke Quest's rules (shared/quest/rules.ts) on a small map of its own, and its first
 * minigames (Dial, Quick Draw). The real maps have their own test (quest-map.test.ts).
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import type { QuestMap, Space } from '../shared/quest/map';
import { MAPS } from '../shared/quest/maps/index';
import { dial, type DialData, type DialView } from '../shared/quest/minigames/dial';
import { quickdraw, type DrawData } from '../shared/quest/minigames/quickdraw';
import {
  BOX_PRICE,
  SPACE_MARBLES,
  DEFAULT_SETTINGS,
  deadline,
  apply,
  join,
  leave,
  pieceOf,
  result,
  rollerOf,
  start,
  timeout,
  view,
  type QuestData,
  type QuestMessage,
  type QuestSettings,
} from '../shared/quest/rules';
import { questActivity } from '../shared/quest/activity';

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
  // Goats are dealt in a random order: put them back in the names' order, so piece 0 is the first name's.
  const at = (p: QuestData['pieces'][number]) => Math.min(...p.players.map((k) => names.findIndex((n) => n.toLowerCase() === k)));
  return { ...c.data, pieces: [...c.data.pieces].sort((a, b) => at(a) - at(b)).map((p) => ({ ...p, players: [...p.players].sort((x, y) => names.findIndex((n) => n.toLowerCase() === x) - names.findIndex((n) => n.toLowerCase() === y)) })) };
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

  it('deals teams of two, one person short at most, and refuses too few or too many', () => {
    const d = begin(['Ann', 'Ben', 'Cat', 'Dan', 'Eve'], { teams: 'pairs' });
    expect(d.pieces.map((p) => p.players.length).sort()).toEqual([1, 2, 2]);
    expect(start(seats('Ann', 'Ben'), { ...DEFAULT_SETTINGS, teams: 'pairs' }, ctx())).toEqual({ error: expect.stringContaining('two teams') });
    expect(start(seats(...'ABCDEFGHI'.split('')), DEFAULT_SETTINGS, ctx())).toEqual({ error: expect.stringContaining('more than 8') });
    expect(questActivity.players).toEqual({ min: 2, max: 24 });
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

  it('buys a Box passing the summit with enough marbles, goes back to the start either way, and walks on with the steps left', () => {
    let d = firstTurn(begin(['Ann', 'Ben']));
    d = { ...d, pieces: d.pieces.map((q, i) => (i === 0 ? { ...q, at: 11, marbles: BOX_PRICE + 2 } : { ...q, at: 10, marbles: 5 })) };
    d = rollA(d, 2); // the summit, then 1 more step from the start: the marbles space
    expect(d.pieces[0]).toMatchObject({ at: 1, marbles: 2 + SPACE_MARBLES, boxes: 1 });
    expect(d.events.filter((e) => e.t === 'box')).toEqual([expect.objectContaining({ bought: true, piece: 0 })]);
    expect(d.events.filter((e) => e.t === 'move' && e.piece === 0).map((e) => (e as { path: number[] }).path)).toEqual([[11, 12], [12, 0], [0, 1]]);
    d = wait(d);
    d = rollA(d, 2); // right onto the summit: no steps left, so it stays at the start
    expect(d.pieces[1]).toMatchObject({ at: 0, marbles: 5, boxes: 0 });
    expect(d.events.filter((e) => e.t === 'box').at(-1)).toMatchObject({ bought: false, piece: 1 });
    // Then a slide back down to the start.
    expect(d.events.at(-1)).toMatchObject({ t: 'move', path: [12, 0] });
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

  it('plays a two-player minigame, and the winner takes up to 10 marbles', () => {
    let d = atDuel();
    expect(apply(d, 'ann', false, { t: 'duel', piece: 1, stakes: 'box' }, ctx())).toEqual({ error: expect.stringContaining('both need a Box') });
    rolls = [0]; // the duel minigame: the first that can be one, Quick Draw
    d = send(d, 'ann', { t: 'duel', piece: 1, stakes: 'marbles' });
    // First the face-off on the TV, then the minigame.
    expect(d.phase).toBe('faceoff');
    expect(d.mg).toMatchObject({ id: 'quickdraw', duel: { a: 0, b: 1, stakes: 'marbles' } });
    d = wait(d);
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

  it('is turned down by a Shield, which is used up', () => {
    let d = atDuel();
    d = { ...d, pieces: d.pieces.map((q, i) => (i === 2 ? { ...q, items: ['shield'] } : q)) };
    d = send(d, 'ann', { t: 'duel', piece: 2, stakes: 'marbles' });
    expect(d.phase).toBe('moved');
    expect(d.pieces[2]!.items).toEqual([]);
    expect(d.events.at(-1)).toMatchObject({ t: 'duel', outcome: 'shield' });
  });
});

/** Plays every turn of the round out (a 1 each), to the minigame's intro card. */
function toIntro(d: QuestData): QuestData {
  while (d.phase !== 'intro') {
    if (d.phase === 'roll') d = rollA(d, 1);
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
    d = wait(d); // nobody said ready: it starts anyway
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

  it('starts the next round with last place first', () => {
    let d = toIntro(firstTurn(begin(['Ann', 'Ben', 'Cat'])));
    d = { ...d, pieces: d.pieces.map((p, i) => ({ ...p, boxes: [1, 0, 0][i]!, marbles: [0, 9, 2][i]! })) };
    d = wait(d); // the minigame starts…
    d = { ...d, mg: { ...d.mg!, id: 'quickdraw', data: { ...(d.mg!.data as DrawData), phase: 'done' } as DrawData } };
    d = wait({ ...d, phase: 'payout', until: t, mg: null, payout: { places: [], earned: [0, 0, 0], double: false } });
    expect(d.round).toBe(2);
    expect(d.order).toEqual([2, 1, 0]);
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
    expect(d.pieces[pieceOf(d, 'cat')]).toMatchObject({ marbles: least, boxes: 0, at: 0 });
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
    let d = begin(['Ann', 'Ben', 'Cat', 'Dan'], { teams: 'pairs', rounds: 6 });
    d = { ...d, round: 6, phase: 'payout', until: t, pieces: d.pieces.map((p, i) => ({ ...p, boxes: 2, marbles: [5, 9][i]! })) };
    expect(result(d)).toBeNull();
    d = wait(d);
    expect(d.phase).toBe('over');
    expect(result(d)!.winners.sort()).toEqual([...d.pieces[1]!.players].sort());
    expect(result(d)!.places).toHaveLength(2);
  });

  it('gives Bonus Boxes, when the host turned them on, before the winner', () => {
    let d = begin(['Ann', 'Ben', 'Cat'], { rounds: 6, bonus: true });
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

describe('Dial', () => {
  const players = seats('Ann', 'Ben', 'Cat', 'Dan');
  function dialed(): DialData {
    t = T0;
    rolls = [0, 0, 0.5]; // Ann gives the clue
    return dial.start(players, ctx());
  }
  const go = (d: DialData, seat: string, m: unknown) => {
    const c = dial.apply(d, seat, dial.parse(m)!, ctx());
    if ('error' in c) throw new Error(c.error);
    return c.data;
  };

  it('shows the signal only to the one giving the clue, until the reveal', () => {
    let d = dialed();
    expect(d.giver).toBe('ann');
    expect((dial.view(d, looking('ann')) as DialView).signal).toBe(d.signal);
    expect((dial.view(d, looking('ben')) as DialView).signal).toBeNull();
    expect((dial.view(d, looking(null)) as DialView).signal).toBeNull();
    expect(() => go(d, 'ben', { t: 'clue', text: 'soup' })).toThrow();
    expect(() => go(d, 'ann', { t: 'clue', text: 'top 10' })).toThrow('No numbers');
    d = go(d, 'ann', { t: 'clue', text: '  warm   soup ' });
    expect(d.clue).toBe('warm soup');
    d = go(d, 'ben', { t: 'lock', at: d.signal });
    expect((dial.view(d, looking('cat')) as DialView).needles).toBeNull();
    expect((dial.view(d, looking('ben')) as DialView).needle).toBe(d.signal);
  });

  it('puts the closest first, and the clue-giver at the middle needle’s distance', () => {
    let d = go(dialed(), 'ann', { t: 'clue', text: 'warm soup' });
    const s = d.signal;
    d = go(d, 'ben', { t: 'lock', at: s }); // 0 off
    d = go(d, 'cat', { t: 'lock', at: s + 4 }); // 4 off
    d = go(d, 'dan', { t: 'lock', at: s - 20 }); // 20 off
    expect(d.phase).toBe('reveal');
    t += 10_000;
    d = dial.timeout(d, ctx())!;
    // Middle of 0, 4, 20 is 4: Ann ties Cat.
    expect(dial.result(d)).toEqual({ winners: ['ben'], places: [['ben'], ['ann', 'cat'], ['dan']] });
  });

  it('puts a giver with no clue last', () => {
    let d = dialed();
    t += 60_000;
    d = dial.timeout(d, ctx())!;
    expect(d.phase).toBe('tune');
    d = go(d, 'ben', { t: 'lock', at: 50 });
    t += 60_000;
    d = dial.timeout(d, ctx())!;
    t += 60_000;
    d = dial.timeout(d, ctx())!;
    expect(dial.result(d)!.places!.at(-1)).toContain('ann');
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
