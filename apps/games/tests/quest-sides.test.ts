/**
 * Quest's two sides (shared/quest/sides.ts and rules.ts; docs/quest.md, "Two sides"): the
 * colors of the spaces, the split they make, how often one comes up, what each side is paid,
 * and what happens when people leave, join, skip or practice; then picking the few in The Library.
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import { sidePlaces, type Minigame, type Sides } from '../shared/quest/minigame';
import { MINIGAMES, MINIGAME_IDS, type MinigameId } from '../shared/quest/minigames/index';
import { MAPS } from '../shared/quest/maps/index';
import {
  DEFAULT_SETTINGS,
  SIDES_MS,
  apply,
  deadline,
  join,
  leave,
  libraryFit,
  onlyDuel,
  parseMessage,
  start,
  timeout,
  upgrade,
  view,
  type QuestData,
  type QuestMessage,
  type QuestSettings,
} from '../shared/quest/rules';
import { SIDE_PAYOUT, TWO_FEW_FROM, mostFew, shapeOf, spaceColor, splitUp, type SideColor } from '../shared/quest/sides';

const T0 = Date.parse('2026-12-26T19:00:00Z');
let t = T0;
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const ctx = (): ActivityCtx => ({ now: new Date(t), rand });
const NAMES = 'ABCDEFGHIJKLMNOPQRSTUVWX'.split('');
const seats = (n: number): ActivitySeat[] => NAMES.slice(0, n).map((x) => ({ key: x.toLowerCase(), name: `P${x}`, picture: null }));
const looking = (seat: string | null): Looking => ({ seat, host: { key: 'a', name: 'PA' }, online: new Set(), tv: seat === null, runner: false, now: t });
const ok = <D,>(c: { data: D } | { error: string }): D => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};
const send = (d: QuestData, seat: string, msg: QuestMessage, host = seat === 'a') => ok(apply(d, seat, host, msg, ctx(), 1));
/** Only for one or two against everyone; and the one-on-ones, for half against half (tests/quest-halves.test.ts). */
const SIDED = MINIGAME_IDS.filter((id) => MINIGAMES[id].sides);
const HALVED = MINIGAME_IDS.filter((id) => MINIGAMES[id].halves);
const everyone = (d: QuestData) => d.pieces.flatMap((p) => p.players);

function begin(n: number, settings: Partial<QuestSettings> = {}): QuestData {
  t = T0;
  return send(ok(start(seats(n), { ...DEFAULT_SETTINGS, ...settings }, ctx())), 'a', { t: 'go' });
}
/** The clock runs out on whatever's on; at an intro card, everyone's ready. */
function step(d: QuestData): QuestData {
  if (d.phase === 'intro') return send(d, 'a', { t: 'start' });
  t = Math.max(t, deadline(d) ?? t) + 1;
  const next = timeout(d, ctx());
  if (!next) throw new Error(`Nothing happened in ${d.phase}`);
  return next;
}
function until(d: QuestData, phase: QuestData['phase']): QuestData {
  for (let i = 0; i < 5_000 && d.phase !== phase; i++) d = step(d);
  expect(d.phase).toBe(phase);
  return d;
}

/** Round `round`'s last turn is ending, with each piece on a space of this kind: red on thorns, blue on marbles, green on a surprise. */
function ending(n: number, colors: string, { round = 2, ...settings }: Partial<QuestSettings> & { round?: number } = {}): QuestData {
  let d = until(begin(n, settings), 'roll');
  const at = (c: string) => MAPS[d.settings.map].spaces.find((s) => s.kind === (c === 'r' ? 'thorns' : c === 'b' ? 'marbles' : 'surprise'))!.id;
  d = { ...d, round, pieces: d.pieces.map((p, i) => ({ ...p, at: at(colors[i]!) })) };
  return { ...d, turnAt: d.order.length - 1, phase: 'moved', until: t };
}
/** The turn ends in a round that has sides, if the spaces can make them (some rounds are a free-for-all anyway). */
function takes(d: QuestData): QuestData {
  let next = step(d);
  for (let i = 0; i < 60 && next.phase !== 'sides'; i++) next = step(d);
  return next;
}
/** The minigame ends with this side winning, and any marbles some players earned on their own. */
function win(d: QuestData, side: 'a' | 'b', bonus?: Record<string, number>): QuestData {
  const id = d.mg!.id;
  const was = MINIGAMES[id];
  const over = { result: () => ({ ...sidePlaces(d.mg!.sides!, side), ...(bonus && { bonus }) }), timeout: (x: unknown) => x };
  (MINIGAMES as Record<string, Minigame>)[id] = { ...was, ...over, ...(was.halves && { halves: { ...was.halves, ...over } }) } as Minigame;
  try {
    return step(d);
  } finally {
    (MINIGAMES as Record<string, Minigame>)[id] = was;
  }
}
/** Only these minigames with sides are left to play. */
const left = (d: QuestData, ...ids: MinigameId[]): QuestData => ({ ...d, played: SIDED.filter((id) => !ids.includes(id)) });

describe('the split', () => {
  it('colors every space on every map', () => {
    for (const m of Object.values(MAPS)) for (const s of m.spaces) expect(['blue', 'red', 'green'], `${m.id} ${s.kind}`).toContain(spaceColor(s.kind));
    expect([spaceColor('thorns'), spaceColor('marbles'), spaceColor('surprise')]).toEqual(['red', 'blue', 'green']);
  });

  it('knows a few against everyone, halves, and neither', () => {
    const table = (n: number) => Array.from({ length: Math.floor(n / 2) + 1 }, (_, small) => shapeOf(small, n));
    expect(table(2)).toEqual([null, null]);
    expect(table(3)).toEqual([null, 'few']);
    expect(table(4)).toEqual([null, 'few', 'half']);
    expect(table(5)).toEqual([null, 'few', 'half']);
    expect(table(6)).toEqual([null, 'few', 'few', 'half']);
    expect(table(7)).toEqual([null, 'few', 'few', 'half']);
    expect(table(8)).toEqual([null, 'few', 'few', null, 'half']);
    expect(TWO_FEW_FROM).toBe(6);
    expect([1, 2, 3, 4, 5, 24].map(mostFew)).toEqual([0, 0, 1, 1, 2, 2]);
  });

  const FEW = ['few'] as const;
  const kinds = (colors: string) => [...colors].map((c) => (c === 'r' ? 'thorns' : c === 'b' ? 'marbles' : c === 'g' ? 'surprise' : null));

  it('goes by the blues and reds alone when there are no greens, and side a is the few', () => {
    expect(splitUp(kinds('rbbb'), FEW, rand)).toEqual({ shape: 'few', from: ['red', 'blue', 'blue', 'blue'], color: ['red', 'blue', 'blue', 'blue'], a: 'red' });
    expect(splitUp(kinds('brrr'), FEW, rand)).toMatchObject({ a: 'blue' });
    // A piece nobody's on has no side.
    expect(splitUp(kinds('r-bb'), FEW, rand)).toMatchObject({ color: ['red', null, 'blue', 'blue'] });
    expect(splitUp(kinds('r-b'), FEW, rand)).toBeNull();
    expect(splitUp(kinds('bbbb'), FEW, rand)).toBeNull();
  });

  it('halves are a split only when there’s a minigame for them', () => {
    expect(splitUp(kinds('rrbb'), FEW, rand)).toBeNull();
    expect(splitUp(kinds('rrbb'), ['few', 'half'], rand)).toMatchObject({ shape: 'half' });
  });

  it('turns the greens whichever way makes sides, and only the greens', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const s = splitUp(kinds('rbgg'), FEW, rand);
      seen.add(s ? s.color.join() : 'free');
      if (s) expect(s.color.slice(0, 2)).toEqual(['red', 'blue']);
    }
    // One against three: both greens go the same way.
    expect([...seen].sort()).toEqual(['red,blue,blue,blue', 'red,blue,red,red']);
  });
});

describe('whole Quests', () => {
  it.each([3, 4, 5, 6, 7, 8])('with %i pieces about half the rounds are a free-for-all, over all the maps', (n) => {
    let [rounds, sided] = [0, 0];
    for (const map of Object.keys(MAPS) as QuestSettings['map'][]) {
      for (let g = 0; g < 14; g++) {
        let d = begin(n, { map, rounds: 15 });
        const ids: MinigameId[] = [];
        while (d.phase !== 'over') {
          const before = d.phase;
          d = step(d);
          if (d.phase !== 'minigame' || before !== 'intro') continue;
          const mg = d.mg!;
          rounds++;
          expect(!!d.split).toBe(!!mg.sides);
          if (!mg.sides) {
            expect(MINIGAMES[mg.id].round).toBe(true);
            // One on one is for halves.
            expect(HALVED).not.toContain(mg.id);
            continue;
          }
          sided++;
          expect([...mg.sides.a, ...mg.sides.b].sort()).toEqual([...mg.players].sort());
          ids.push(mg.id);
        }
        // None again till every one of its shape has been played.
        for (const group of [SIDED, HALVED]) {
          const its = ids.filter((id) => group.includes(id));
          for (let i = 0; i < its.length; i += group.length) expect(new Set(its.slice(i, i + group.length)).size).toBe(its.slice(i, i + group.length).length);
        }
      }
    }
    expect(sided / rounds).toBeGreaterThan(0.36);
    expect(sided / rounds).toBeLessThan(0.56);
  }, 60_000);

  it('two pieces never split', () => {
    expect(takes(ending(2, 'rb')).phase).toBe('wheel');
  });
});

describe('a round with two sides', () => {
  it('shows the sides for a moment, then the wheel, with no word of the minigame', () => {
    let d = takes(ending(4, 'rbbb'));
    expect(d.phase).toBe('sides');
    expect(d.until).toBe(t + SIDES_MS);
    for (const s of ['a', 'b', null]) {
      const v = view(d, looking(s));
      expect(v.split).toMatchObject({ shape: 'few', color: ['red', 'blue', 'blue', 'blue'], a: 'red' });
      expect(v.minigame).toBeNull();
      expect(v.wheel).toBeNull();
      expect(JSON.stringify(v)).not.toMatch(new RegExp(SIDED.join('|')));
    }
    d = step(d);
    expect(d.phase).toBe('wheel');
    // The wheel's pick reaches no phone till it lands.
    expect(view(d, looking('a'))).toMatchObject({ minigame: null, wheel: null });
    expect(JSON.stringify(view(d, looking('a')))).not.toContain(d.mg!.id);
    expect(view(d, looking(null)).wheel!.slices.every((s) => SIDED.includes(s.id))).toBe(true);
    d = step(d);
    const mg = view(d, looking('b')).minigame!;
    expect(mg.sides).toMatchObject({ shape: 'few', a: [d.pieces[0]!.players[0]], roles: { a: MINIGAMES[mg.id].sides!.a } });
    expect(mg.sides!.b).toHaveLength(3);
  });

  it.each([
    ['in round 1', (d: QuestData) => ({ ...d, round: 1 })],
    ['once they’ve all been played, starting them over', (d: QuestData) => left(d)],
  ])('comes up %s too', (_, change) => {
    const d = until(takes(change(ending(4, 'rbbb'))), 'wheel');
    expect(SIDED).toContain(d.mg!.id);
    expect(d.played.filter((id) => SIDED.includes(id))).toEqual([d.mg!.id]);
  });

  it('halves are red against blue, on a one-on-one, and pay 8 and 2', () => {
    let d = takes(ending(4, 'brbr'));
    expect(d.split).toMatchObject({ shape: 'half', a: 'red' });
    d = until(d, 'intro');
    expect(HALVED).toContain(d.mg!.id);
    expect(d.played.filter((id) => HALVED.includes(id))).toEqual([d.mg!.id]);
    expect(d.mg!.sides).toEqual({ shape: 'half', a: [d.pieces[1]!.players[0], d.pieces[3]!.players[0]], b: [d.pieces[0]!.players[0], d.pieces[2]!.players[0]] });
    d = until(d, 'minigame');
    const purse = d.pieces.map((p) => p.marbles);
    d = win(d, 'b');
    expect(d.pieces.map((p, i) => p.marbles - purse[i]!)).toEqual([8, 2, 8, 2]);
  });

  it.each([
    ['the few win', 'a', [12, 2, 2, 2], 2],
    ['the crowd wins', 'b', [2, 6, 6, 6], 2],
    ['the few win on a double', 'a', [24, 4, 4, 4], DEFAULT_SETTINGS.rounds],
    ['the crowd wins on a double', 'b', [4, 12, 12, 12], DEFAULT_SETTINGS.rounds],
  ] as const)('%s', (_, side, earned, round) => {
    let d = until(takes(ending(4, 'rbbb', { round })), 'minigame');
    const purse = d.pieces.map((p) => p.marbles);
    const won = d.pieces.map((p) => p.won);
    d = win(d, side);
    expect(d.phase).toBe('payout');
    expect(d.payout).toEqual({ places: side === 'a' ? [[0], [1, 2, 3]] : [[1, 2, 3], [0]], earned, double: round !== 2 });
    expect(d.pieces.map((p, i) => p.marbles - purse[i]!)).toEqual(earned);
    expect(d.pieces.map((p, i) => p.won - won[i]!)).toEqual(side === 'a' ? [1, 0, 0, 0] : [0, 1, 1, 1]);
    expect(SIDE_PAYOUT.few).toEqual({ a: 12, b: 6, lost: 2 });
    // The next round starts clean.
    if (round === 2) expect(step(d)).toMatchObject({ phase: 'round', split: null });
  });

  it('adds what players earned on their own (Hiding in the Herd’s flags) to their piece’s, doubled on a double', () => {
    for (const [round, times] of [[2, 1], [DEFAULT_SETTINGS.rounds, 2]] as const) {
      let d = until(takes(ending(4, 'rbbb', { round })), 'minigame');
      const purse = d.pieces.map((p) => p.marbles);
      const [b1, b2] = [d.pieces[1]!.players[0]!, d.pieces[2]!.players[0]!];
      // Junk from a minigame is held to sense: none below 0, none past 20.
      d = win(d, 'a', { [b1]: 5, [b2]: 1, [d.pieces[3]!.players[0]!]: -4, nobody: 3 });
      expect(d.payout!.earned).toEqual([12, 7, 3, 2].map((n) => n * times));
      expect(d.pieces.map((p, i) => p.marbles - purse[i]!)).toEqual([12, 7, 3, 2].map((n) => n * times));
    }
  });

  it('keeps whole teams together, with uneven teams’ extras sitting out', () => {
    let d = takes(ending(5, 'rbb', { teams: 'pairs' }));
    expect(d.phase).toBe('sides');
    d = until(d, 'intro');
    const { sides, players } = d.mg!;
    const side = (k: string) => (sides!.a.includes(k) ? 'a' : 'b');
    d.pieces.forEach((p, i) => p.players.filter((k) => players.includes(k)).forEach((k) => expect(side(k)).toBe(i === 0 ? 'a' : 'b')));
    expect(players).toHaveLength(3);
    expect(view(d, looking(null)).minigame!.out).toHaveLength(2);
    // Even teams all play: two trolls of one team.
    const even = until(takes(ending(6, 'rbb', { teams: 'pairs' })), 'intro');
    expect(even.mg!.sides!.a.slice().sort()).toEqual([...even.pieces[0]!.players].sort());
    expect(even.mg!.sides!.b).toHaveLength(4);
  });

  it('holds 24 people', () => {
    const d = until(takes(ending(24, 'rbbbbbbr', { teams: 'threes' })), 'minigame');
    expect(d.mg!.sides!.a).toHaveLength(6);
    expect(d.mg!.sides!.b).toHaveLength(18);
  });
});

describe('people coming and going, with two sides', () => {
  const card = (n = 4, colors = 'rbbb') => until(takes(ending(n, colors)), 'intro');

  it.each(['sides', 'wheel', 'intro'] as const)('the few leaving at %s makes it a free-for-all, and that minigame can still come up', (phase) => {
    let d = until(takes(ending(4, 'rbbb')), phase);
    const id = d.mg?.id;
    d = leave(d, d.pieces[0]!.players[0]!, ctx());
    if (phase === 'sides') d = step(d);
    expect(d.phase).toBe('wheel');
    expect(d.split).toBeNull();
    expect(d.mg!.sides).toBeUndefined();
    expect(MINIGAMES[d.mg!.id].round).toBe(true);
    if (id) expect(d.played).not.toContain(id);
    expect(until(d, 'payout').payout!.earned).toHaveLength(4);
  });

  it('one of the crowd leaving carries on while enough are left', () => {
    let d = card();
    d = leave(d, d.pieces[3]!.players[0]!, ctx());
    expect(d.phase).toBe('intro');
    expect(d.mg!.sides).toMatchObject({ a: d.pieces[0]!.players, b: [...d.pieces[1]!.players, ...d.pieces[2]!.players] });
    d = leave(d, d.pieces[2]!.players[0]!, ctx());
    expect(d.phase).toBe('wheel');
    expect(d.split).toBeNull();
  });

  it('two never take on two or fewer: once too many leave, it’s a free-for-all', () => {
    let d = card(6, 'rrbbbb');
    expect(d.mg!.sides!.a).toHaveLength(2);
    d = leave(d, d.pieces[5]!.players[0]!, ctx());
    expect(d.phase).toBe('intro');
    d = leave(d, d.pieces[4]!.players[0]!, ctx());
    expect(d.phase).toBe('wheel');
    expect(d.split).toBeNull();
  });

  it('starting with someone gone since keeps the sides right, and the last one ready starts it', () => {
    let d = card();
    for (const i of [0, 1, 2]) d = send(d, d.pieces[i]!.players[0]!, { t: 'ready' });
    d = leave(d, d.pieces[3]!.players[0]!, ctx());
    expect(d.phase).toBe('minigame');
    expect(d.mg!.sides!.b).toHaveLength(2);
  });

  it('a side that all leaves mid-minigame loses, and nobody’s piece gets nothing', () => {
    let d = until(card(), 'minigame');
    d = leave(d, d.pieces[0]!.players[0]!, ctx());
    d = until(d, 'payout');
    expect(d.payout!.places).toEqual([[1, 2, 3], [0]]);
    expect(d.payout!.earned).toEqual([0, 6, 6, 6]);
  });

  it('the winners leaving once they’ve won doesn’t make the losers winners', () => {
    let d = until(left(ending(4, 'rbbb'), 'giant'), 'moved');
    d = until(takes(d), 'minigame');
    const lone = d.mg!.sides!.a[0]!;
    // Time's up with no word from a TV: the giant wins.
    while ((d.mg!.data as { phase: string }).phase === 'play') d = step(d);
    expect((d.mg!.data as { winner: string }).winner).toBe('a');
    d = until(leave(d, lone, ctx()), 'payout');
    expect(d.payout!.earned).toEqual([0, 2, 2, 2]);
    expect(d.pieces.every((p) => p.won === 0)).toBe(true);
  });

  it('someone who joins waits for the next round, on neither side', () => {
    let d = ok(join(card(), { key: 'z', name: 'Zed', picture: null }, ctx()));
    expect(d.waiting).toEqual(['z']);
    expect(view(d, looking('z')).minigame!.players).not.toContain('z');
    d = until(until(d, 'payout'), 'round');
    expect(everyone(d)).toContain('z');
    expect(d.split).toBeNull();
  });

  it('the host’s different minigame keeps the sides, and goes through them all before one comes back', () => {
    let d = card();
    const seen = [d.mg!.id];
    for (let i = 1; i < SIDED.length; i++) {
      d = until(send(d, 'a', { t: 'skip' }), 'intro');
      expect(d.mg!.sides).toBeTruthy();
      seen.push(d.mg!.id);
    }
    expect(new Set(seen).size).toBe(SIDED.length);
    d = until(send(d, 'a', { t: 'skip' }), 'intro');
    expect(d.mg!.sides).toBeTruthy();
    expect(d.mg!.id).not.toBe(seen.at(-1));
  });

  it('practice has the same sides, pays nothing, and comes back to the card; someone going meanwhile is handled', () => {
    const d = card();
    const purses = d.pieces.map((p) => p.marbles);
    let p = send(d, 'a', { t: 'practice' });
    expect(p.mg!.sides).toEqual(d.mg!.sides);
    p = win(p, 'b');
    expect(p.phase).toBe('practiced');
    expect(view(p, looking('a')).last!.sides).toMatchObject({ won: MINIGAMES[p.mg!.id].sides!.b.many, a: d.mg!.sides!.a });
    const back = step(p);
    expect(back).toMatchObject({ phase: 'intro', mg: { sides: d.mg!.sides } });
    expect(back.pieces.map((x) => x.marbles)).toEqual(purses);
    // The few left while its places showed: a free-for-all.
    const gone = step(leave(p, d.pieces[0]!.players[0]!, ctx()));
    expect(gone.phase).toBe('wheel');
    expect(gone.split).toBeNull();
  });
});

it('reads a game saved before there were sides', () => {
  let d = ending(4, 'rbbb');
  const { split: _s, ...old } = d as QuestData & { split?: unknown };
  d = upgrade(JSON.parse(JSON.stringify(old)) as QuestData);
  expect(view(d, looking('a')).split).toBeNull();
  expect(takes(d).phase).toBe('sides');
  const mid = until(ending(4, 'bbbb'), 'intro');
  const { split: _x, ...saved } = mid;
  expect(view(upgrade(saved as QuestData), looking('a')).minigame!.sides).toBeNull();
  expect(until(upgrade(saved as QuestData), 'payout').payout!.places.length).toBeGreaterThan(0);
});

describe('minigames with sides', () => {
  it.each(SIDED)('%s: is only for sides, takes 3 to 24, and plays to a winning side by itself', (id) => {
    const g = MINIGAMES[id] as Minigame;
    expect([g.round, g.duel, onlyDuel(id)]).toEqual([false, false, false]);
    expect(g.players).toMatchObject({ min: 3, max: 24 });
    for (const [a, b] of [[1, 2], [1, 7], [2, 4], [6, 18]] as const) {
      const all = seats(a + b);
      const sides: Sides = { shape: 'few', a: all.slice(0, a).map((s) => s.key), b: all.slice(a).map((s) => s.key) };
      let data = g.start(all, ctx(), sides);
      for (let i = 0; i < 200 && !g.result(data); i++) {
        t = (g.deadline(data) ?? t) + 1;
        data = g.timeout(data, ctx()) ?? data;
      }
      const r = g.result(data)!;
      expect([[...sides.a], [...sides.b]]).toContainEqual(r.winners);
      expect(r.places!.flat().sort()).toEqual(all.map((s) => s.key).sort());
    }
  });
});

describe('The Library, with two sides', () => {
  const library = (n: number) => {
    t = T0;
    return send(ok(start(seats(n), DEFAULT_SETTINGS, ctx())), 'a', { t: 'library' });
  };
  const id: MinigameId = 'trollbridge';
  const err = (d: QuestData, msg: QuestMessage) => {
    const c = apply(d, 'a', true, msg, ctx(), 1);
    return 'error' in c ? c.error : null;
  };

  it('needs 3, and the host names the few or leaves it to chance', () => {
    expect([1, 2, 3, 8].map((n) => libraryFit(id, n))).toEqual(['Needs 3 or more players', 'Needs 3 or more players', null, null]);
    expect(err(library(2), { t: 'play', id })).toMatch(/needs 3 or more/);
    let d = send(library(5), 'a', { t: 'play', id, few: ['c', 'e'] });
    expect(d.phase).toBe('intro');
    expect(d.mg!.sides).toEqual({ shape: 'few', a: ['c', 'e'], b: ['a', 'b', 'd'] });
    d = send(library(5), 'a', { t: 'play', id });
    expect(d.mg!.sides!.a).toHaveLength(1);
    expect(d.mg!.sides!.b).toHaveLength(4);
  });

  it('refuses people who aren’t here, and too many for the few', () => {
    expect(err(library(4), { t: 'play', id, few: ['z'] })).toBe('Pick people who are here.');
    expect(err(library(4), { t: 'play', id, few: ['a', 'b'] })).toBe('That leaves too few on the other side.');
    expect(parseMessage({ t: 'play', id, few: ['a', 'b'] })).toEqual({ t: 'play', id, few: ['a', 'b'] });
    for (const few of [[], ['a', 'a'], ['a', 'b', 'c'], 'a', [1]]) expect(parseMessage({ t: 'play', id, few })).toBeNull();
  });

  it('shows who won, and playing again gives as many others their go as the few', () => {
    let d = win(until(send(library(5), 'a', { t: 'play', id, few: ['c', 'e'] }), 'minigame'), 'a');
    expect(d.phase).toBe('results');
    expect(view(d, looking('b')).last).toMatchObject({ places: [[{ key: 'c' }, { key: 'e' }], [{ key: 'a' }, { key: 'b' }, { key: 'd' }]], sides: { won: 'Trolls', a: ['c', 'e'] } });
    expect(d.pieces.every((p) => p.marbles === 0 && p.won === 0)).toBe(true);
    d = send(d, 'a', { t: 'again' });
    expect(d.mg!.sides!.a).toHaveLength(2);
    expect(d.mg!.sides!.a.some((k) => ['c', 'e'].includes(k))).toBe(false);
  });

  it('newcomers join the crowd, someone else steps in when the few go, and with 2 left it’s back to the list', () => {
    let d = send(library(3), 'a', { t: 'play', id, few: ['c'] });
    d = ok(join(d, { key: 'z', name: 'Zed', picture: null }, ctx()));
    expect(d.mg!.sides).toEqual({ shape: 'few', a: ['c'], b: ['a', 'b', 'z'] });
    d = leave(d, 'c', ctx());
    expect(d.mg!.sides!.a).toHaveLength(1);
    expect([...d.mg!.sides!.a, ...d.mg!.sides!.b].sort()).toEqual(['a', 'b', 'z']);
    expect(leave(d, 'z', ctx()).phase).toBe('library');
  });

  it('the few come down to one when too many leave for two', () => {
    let d = send(library(5), 'a', { t: 'play', id, few: ['c', 'e'] });
    d = leave(d, 'b', ctx());
    expect(d.mg!.sides).toEqual({ shape: 'few', a: ['c'], b: ['a', 'd', 'e'] });
  });
});

it('every side is a color', () => {
  const sides: SideColor[] = ['red', 'blue'];
  expect(splitUp(['thorns', 'marbles', 'marbles'], ['few'], rand)!.color.every((c) => sides.includes(c!))).toBe(true);
});
