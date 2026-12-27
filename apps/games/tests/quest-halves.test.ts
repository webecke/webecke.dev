/**
 * Half against half (docs/quest.md, "Half against half"; shared/quest/kits/pairs.ts): the
 * one-on-ones (the speed duels and Rock Paper Scissors) played red against blue. Who's paired
 * with whom, uneven sides, a side that wins, ties, leaving, which rounds they come up in, and
 * The Library's Two sides.
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import { decide, leavePairs, pairOff, settleMatch, winsOf, type Pairs } from '../shared/quest/kits/pairs';
import type { DuelData } from '../shared/quest/kits/duel';
import type { Minigame, Sides } from '../shared/quest/minigame';
import type { RpsData } from '../shared/quest/minigames/rps';
import { MINIGAMES, MINIGAME_IDS, type MinigameId } from '../shared/quest/minigames/index';
import { DEFAULT_SETTINGS, apply, canHalve, deadline, gameFor, join, leave, libraryFit, parseMessage, start, timeout, view, type QuestData, type QuestMessage } from '../shared/quest/rules';

let t = Date.parse('2026-12-26T19:00:00Z');
let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const ctx = (): ActivityCtx => ({ now: new Date(t), rand });
const seats = (n: number): ActivitySeat[] => 'abcdefghijklmnopqrstuvwx'.slice(0, n).split('').map((k) => ({ key: k, name: k.toUpperCase(), picture: null }));
const halves = (a: number, b: number): Sides => {
  const all = seats(a + b).map((s) => s.key);
  return { shape: 'half', a: all.slice(0, a), b: all.slice(a) };
};
const ok = <D,>(c: { data: D } | { error: string }): D => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};
const HALVED: MinigameId[] = ['connect4', 'dots', 'filler', 'tack', 'rps'];
const twin = (id: MinigameId) => MINIGAMES[id].halves as Minigame<any, any>;
const begin = <D,>(id: MinigameId, sides: Sides) => twin(id).start(seats(sides.a.length + sides.b.length), ctx(), sides) as D;
const tick = <D,>(id: MinigameId, data: D): D => {
  t = Math.max(t, twin(id).deadline(data) ?? t) + 1;
  return (twin(id).timeout(data, ctx()) ?? data) as D;
};
function finish<D>(id: MinigameId, data: D) {
  for (let i = 0; i < 2_000 && !twin(id).result(data); i++) data = tick(id, data);
  return twin(id).result(data)!;
}
const matches = (data: unknown) => (data as { pairs: Pairs }).pairs.matches;

it('is for the one-on-ones, and no others', () => {
  expect(MINIGAME_IDS.filter(canHalve).sort()).toEqual([...HALVED].sort());
  for (const id of HALVED) {
    expect(MINIGAMES[id].round).toBe(true);
    expect(MINIGAMES[id].sides).toBeUndefined();
    expect(gameFor(id, false)).toBe(MINIGAMES[id]);
    expect(gameFor(id, true)).toMatchObject({ id, name: MINIGAMES[id].name, round: false, duel: false, sides: { shape: 'half' } });
    expect(gameFor(id, true).how).not.toBe(MINIGAMES[id].how);
  }
});

describe('pairs', () => {
  it('are one of red against one of blue, everyone in one, whatever the sides', () => {
    for (const [a, b] of [[2, 2], [2, 3], [5, 4], [12, 12], [6, 3]] as const) {
      const sides = halves(a, b);
      const p = pairOff(sides, rand);
      expect(p.matches).toHaveLength(Math.max(a, b));
      const [reds, blues] = [p.matches.map((m) => m.a), p.matches.map((m) => m.b)];
      expect(new Set(reds.filter(Boolean))).toEqual(new Set(sides.a));
      expect(new Set(blues.filter(Boolean))).toEqual(new Set(sides.b));
      const gaps = [...reds, ...blues].filter((k) => k === null).length;
      expect(gaps).toBe(Math.abs(a - b));
    }
  });

  const three = (): Pairs => ({ a: ['a', 'b', 'c'], b: ['d', 'e', 'f'], matches: [{ a: 'a', b: 'd' }, { a: 'b', b: 'e' }, { a: 'c', b: 'f' }] });
  const play = (...won: (['a' | 'b' | 'draw', number] | null)[]) => won.reduce<Pairs>((p, w, i) => (w ? settleMatch(p, i, w[0], w[1]) : p), three());

  it('the most matches wins; level, whoever got there first; dead level, a coin', () => {
    expect(decide(play(['a', 5], ['b', 1], ['a', 9]), () => 0).won).toEqual({ side: 'a', by: 'matches' });
    expect(decide(play(['a', 5], ['b', 4], ['draw', 6]), () => 0).won).toEqual({ side: 'b', by: 'first' });
    expect(decide(play(['a', 5], ['b', 5], ['draw', 6]), () => 0).won).toEqual({ side: 'a', by: 'coin' });
    expect(decide(play(['draw', 5], ['draw', 5], ['draw', 6]), () => 0.9).won).toEqual({ side: 'b', by: 'coin' });
  });

  it('a settled match stays settled, and leaving frees the seat of one that isn’t', () => {
    const p = leavePairs(leavePairs(play(['a', 1], null, null), 'b'), 'a');
    expect(p.a).toEqual(['c']);
    expect(p.matches).toEqual([{ a: 'a', b: 'd', won: 'a', at: 1 }, { a: null, b: 'e' }, { a: 'c', b: 'f' }]);
    expect(settleMatch(p, 0, 'b', 9)).toEqual(p);
  });
});

describe.each(HALVED)('%s, half against half', (id) => {
  it.each([[2, 2], [2, 3], [3, 2], [4, 4], [12, 12]])('%i against %i ends with one side winning, nobody playing', (a, b) => {
    const sides = halves(a, b);
    const data = begin(id, sides);
    expect(twin(id).view(data, { seat: 'a', now: t } as Looking)).toMatchObject({ pairs: { a: sides.a, b: sides.b, wins: { a: 0, b: 0 } } });
    const r = finish(id, data);
    expect([sides.a, sides.b]).toContainEqual(r.winners);
    expect(r.places).toHaveLength(2);
    expect(r.places!.flat().sort()).toEqual([...sides.a, ...sides.b].sort());
  });

  it('goes on when someone leaves, and ends when a side is empty, at any point', () => {
    for (let steps = 0; steps < 4; steps++) {
      let data = begin<unknown>(id, halves(2, 2));
      for (let i = 0; i < steps; i++) data = tick(id, data);
      data = twin(id).leave(data, 'a', ctx());
      const one = finish(id, data);
      expect(one.places!.flat().sort()).toEqual(['b', 'c', 'd']);
      data = twin(id).leave(data, 'b', ctx());
      const none = finish(id, data);
      if (!twin(id).result(data) && !(data as { pairs: Pairs }).pairs.won) throw new Error('never settled');
      expect(none.places!.flat().sort()).toEqual(['c', 'd']);
      if ((data as { pairs: Pairs }).pairs.won!.by === 'left') expect(none.winners).toEqual(['c', 'd']);
    }
  });

  it('keeps its duel, and its play without sides, as they were', () => {
    const data = MINIGAMES[id].start(seats(4), ctx());
    expect(data).not.toHaveProperty('pairs');
    expect(MINIGAMES[id].view(data, { seat: 'a', now: t } as Looking)).not.toHaveProperty('pairs');
  });
});

describe('a speed duel', () => {
  it('gives the smaller side a computer, and each side the first move on every other board', () => {
    const d = begin<DuelData>('connect4', halves(3, 2));
    expect(d.tables.filter((x) => x.seats.includes(null))).toHaveLength(1);
    expect(matches(d).filter((m) => m.b === null)).toHaveLength(1);
    d.tables.forEach((x, i) => {
      expect(x.sides!.map((s) => matches(d)[i]![s])).toEqual(x.seats);
      if (i) expect(x.sides![0]).not.toBe(d.tables[i - 1]!.sides![0]);
    });
  });

  it('a computer finishes for whoever leaves', () => {
    let d = begin<DuelData>('tack', halves(2, 2));
    d = twin('tack').leave(d, 'a', ctx());
    expect(d.phase).toBe('play');
    expect(matches(d).filter((m) => m.a === null)).toHaveLength(1);
    expect(matches(d).every((m) => !m.won)).toBe(true);
  });
});

describe('Rock Paper Scissors', () => {
  it('is one round, and leaving gives your match away', () => {
    let d = begin<RpsData>('rps', halves(3, 3));
    d = twin('rps').leave(d, 'a', ctx());
    expect(winsOf(matches(d))).toEqual({ a: 0, b: 1 });
    finish('rps', d);
    for (let i = 0; i < 200 && d.phase !== 'done'; i++) d = tick('rps', d);
    expect(d.rounds).toHaveLength(1);
    expect(matches(d).every((m) => m.won === 'a' || m.won === 'b')).toBe(true);
  });
});

describe('the rounds they come up in', () => {
  const send = (d: QuestData, msg: QuestMessage) => ok(apply(d, 'a', true, msg, ctx(), 1));
  /** A free-for-all's intro card, with this many pieces. */
  const card = (n: number): QuestData => {
    for (;;) {
      let d = send(ok(start(seats(n), DEFAULT_SETTINGS, ctx())), { t: 'go' });
      for (let i = 0; i < 500 && d.phase !== 'intro'; i++) {
        t = Math.max(t, deadline(d) ?? t) + 1;
        d = timeout(d, ctx())!;
      }
      if (!d.mg!.duel && !d.mg!.sides) return d;
    }
  };
  /** Every minigame the wheel and the host's A different minigame come to, from here. */
  const all = (d: QuestData) => {
    const seen = new Set<MinigameId>([d.mg!.id]);
    for (let i = 0; i < 50; i++) {
      const was = d.mg!.id;
      d = send(d, { t: 'skip' });
      expect(d.mg!.id).not.toBe(was);
      expect(d.mg!.sides).toBeFalsy();
      seen.add(d.mg!.id);
      for (const s of d.wheel!.slices) seen.add(s);
      while (d.phase !== 'intro') {
        t = Math.max(t, deadline(d) ?? t) + 1;
        d = timeout(d, ctx())!;
      }
    }
    return [...seen].sort();
  };
  const rounds = MINIGAME_IDS.filter((id) => MINIGAMES[id].round);

  it.each([3, 4, 8])('never a free-for-all with %i pieces, which has all the others', (n) => {
    expect(all(card(n))).toEqual(rounds.filter((id) => !HALVED.includes(id)).sort());
  });

  it('with only 2 pieces, one against one, they’re all there', () => {
    expect(all(card(2))).toEqual([...rounds].sort());
  });
});

describe('with two teams', () => {
  const later = (d: QuestData): QuestData => {
    t = Math.max(t, deadline(d) ?? t) + 1;
    return timeout(d, ctx()) ?? d;
  };
  const host = (d: QuestData, msg: QuestMessage) => ok(apply(d, 'a', true, msg, ctx(), 1));
  /** Two teams of two at a one-on-one's intro card. */
  function card(): QuestData {
    let d = host(ok(start(seats(4), { ...DEFAULT_SETTINGS, teams: 'pairs' }, ctx())), { t: 'go' });
    while (d.phase !== 'intro') d = later(d);
    for (let i = 0; i < 200 && !HALVED.includes(d.mg!.id); i++) {
      d = host(d, { t: 'skip' });
      while (d.phase !== 'intro') d = later(d);
    }
    expect(HALVED).toContain(d.mg!.id);
    return d;
  }

  it('it’s team against team, never two teammates, and pays by side', () => {
    let d = card();
    expect(d.pieces.filter((p) => p.players.length)).toHaveLength(2);
    const team = (k: string) => d.pieces.findIndex((p) => p.players.includes(k));
    expect(new Set(d.mg!.sides!.a.map(team)).size).toBe(1);
    expect(new Set(d.mg!.sides!.b.map(team)).size).toBe(1);
    d = host(d, { t: 'start' });
    for (const m of matches(d.mg!.data)) expect(team(m.a!)).not.toBe(team(m.b!));
    while (d.phase === 'minigame') d = later(d);
    expect(d.phase).toBe('payout');
    expect([...d.payout!.earned].sort()).toEqual([2, 8]);
  });

  it('a different minigame after one is any that fit, not only the one-on-ones', () => {
    const seen = new Set<MinigameId>();
    for (let i = 0; i < 30; i++) {
      const d = host(card(), { t: 'skip' });
      seen.add(d.mg!.id);
      if (!HALVED.includes(d.mg!.id)) expect(d.split).toBeNull();
    }
    expect([...seen].some((id) => !HALVED.includes(id))).toBe(true);
  });
});

describe('The Library, with Two sides', () => {
  const send = (d: QuestData, msg: QuestMessage) => ok(apply(d, 'a', true, msg, ctx(), 1));
  const library = (n: number) => send(ok(start(seats(n), DEFAULT_SETTINGS, ctx())), { t: 'library' });
  const err = (d: QuestData, msg: QuestMessage) => {
    const c = apply(d, 'a', true, msg, ctx(), 1);
    return 'error' in c ? c.error : null;
  };

  it('splits everyone at random and evenly, from 4 people, for the minigames that can', () => {
    expect(libraryFit('filler', 3, true)).toBe('Two sides need 4 or more players');
    expect(libraryFit('filler', 4, true)).toBeNull();
    expect(err(library(3), { t: 'play', id: 'filler', halves: true })).toMatch(/4 or more/);
    expect(err(library(4), { t: 'play', id: 'buzzybee', halves: true })).toMatch(/half against half/);
    expect(parseMessage({ t: 'play', id: 'rps', halves: true })).toEqual({ t: 'play', id: 'rps', halves: true });
    const splits = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const { sides } = send(library(5), { t: 'play', id: 'rps', halves: true }).mg!;
      expect([2, 3]).toContain(sides!.a.length);
      expect([...sides!.a, ...sides!.b].sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
      splits.add([...sides!.a].sort().join(''));
    }
    expect(splits.size).toBeGreaterThan(3);
  });

  it('without it, the same minigame is a free-for-all', () => {
    expect(send(library(4), { t: 'play', id: 'rps' }).mg!.sides).toBeFalsy();
  });

  it('newcomers join the smaller side, a lopsided split is made again, and too few goes back to the list', () => {
    let d = send(library(5), { t: 'play', id: 'rps', halves: true });
    d = ok(join(d, { key: 'z', name: 'Z', picture: null }, ctx()));
    expect([d.mg!.sides!.a.length, d.mg!.sides!.b.length]).toEqual([3, 3]);
    for (const k of d.mg!.sides!.b.filter((x) => x !== 'a').slice(0, 2)) d = leave(d, k, ctx());
    expect(d.phase).toBe('intro');
    expect(Math.abs(d.mg!.sides!.a.length - d.mg!.sides!.b.length)).toBeLessThanOrEqual(1);
    for (const k of d.mg!.players.filter((x) => x !== 'a')) d = leave(d, k, ctx());
    expect(d.phase).toBe('library');
  });

  it('shows which side won, and Play again is two sides again', () => {
    let d = send(send(library(4), { t: 'play', id: 'dots', halves: true }), { t: 'start' });
    for (let i = 0; i < 2_000 && d.phase !== 'results'; i++) {
      t = Math.max(t, deadline(d) ?? t) + 1;
      d = timeout(d, ctx()) ?? d;
    }
    expect(d.phase).toBe('results');
    expect(['Red side', 'Blue side']).toContain(view(d, { seat: 'a', now: t, host: { key: 'a', name: 'A' }, online: new Set(), tv: false, runner: false }).last!.sides!.won);
    expect(send(d, { t: 'again' }).mg).toMatchObject({ id: 'dots', sides: { shape: 'half' } });
  });
});
