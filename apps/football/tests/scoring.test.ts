import { describe, expect, it } from 'vitest';
import { allAround, applyPick, byId, checkPick, gameOptions, holderOf, lockAt, revealAt, scorePick, standings } from '../shared/scoring';
import type { Game, Pick } from '../shared/types';

const T0 = Date.parse('2026-12-19T01:00:00Z');
const at = (hours: number) => new Date(T0 + hours * 3600_000).toISOString();

function game(id: string, over: Partial<Game> = {}): Game {
  return {
    id,
    contest: 'cfp',
    round: 1,
    sort: 0,
    name: id,
    a: { team: null, from: null, seed: null },
    b: { team: null, from: null, seed: null },
    kickoff: at(0),
    espnId: null,
    aScore: null,
    bScore: null,
    status: 'scheduled',
    clock: null,
    manual: false,
    ...over,
  };
}
const final = (g: Game, a: number, b: number): Game => ({ ...g, aScore: a, bScore: b, status: 'final' });
const pick = (team: string, margin: number | null, when = at(-24), swap?: [string, string]): Pick => ({
  team,
  margin,
  pickedAt: when,
  swapTeam: swap?.[0] ?? null,
  swapAt: swap?.[1] ?? null,
});

/**
 * A little bracket: r1 (BYU v IU) → qf (UGA v r1 winner); r1b (TEX v BOI) → qf2 (WAKE v
 * r1b winner); sf (qf v qf2).
 */
function bracket() {
  const r1 = game('r1', { a: { team: 'byu', from: null, seed: 8 }, b: { team: 'iu', from: null, seed: 9 }, kickoff: at(0) });
  const r1b = game('r1b', { a: { team: 'tex', from: null, seed: 5 }, b: { team: 'boi', from: null, seed: 12 }, kickoff: at(20) });
  const qf = game('qf', { round: 2, a: { team: 'uga', from: null, seed: 1 }, b: { team: null, from: 'r1', seed: null }, kickoff: at(300) });
  const qf2 = game('qf2', { round: 2, a: { team: 'wake', from: null, seed: 4 }, b: { team: null, from: 'r1b', seed: null }, kickoff: at(310) });
  const sf = game('sf', { round: 3, a: { team: null, from: 'qf', seed: null }, b: { team: null, from: 'qf2', seed: null }, kickoff: at(600) });
  return { r1, r1b, qf, qf2, sf };
}

describe('one game', () => {
  const g = final(game('acc', { contest: 'bowls', a: { team: 'wake', from: null, seed: null }, b: { team: 'mia', from: null, seed: null } }), 34, 31);
  const map = byId([g]);

  it('gives a touchdown and the two-point conversion for a margin within 3', () => {
    const s = scorePick(g, pick('wake', 3), map);
    expect(s).toMatchObject({ done: true, kind: 'touchdown', base: 6, bonus: 2, points: 8, off: 0 });
    expect(scorePick(g, pick('wake', 6), map)).toMatchObject({ points: 8, off: 3 });
  });

  it('gives the extra point for a margin within 7, and nothing extra beyond', () => {
    expect(scorePick(g, pick('wake', 10), map)).toMatchObject({ kind: 'touchdown', points: 7, off: 7 });
    expect(scorePick(g, pick('wake', 11), map)).toMatchObject({ kind: 'touchdown', points: 6, off: 8 });
  });

  it('gives a field goal for the wrong team with a margin within 7, compared as numbers', () => {
    expect(scorePick(g, pick('mia', 7), map)).toMatchObject({ kind: 'fieldGoal', points: 3, off: 4 });
    expect(scorePick(g, pick('mia', 10), map)).toMatchObject({ kind: 'fieldGoal', points: 3, off: 7 });
    expect(scorePick(g, pick('mia', 11), map)).toMatchObject({ kind: 'miss', points: 0, off: 8 });
  });

  it('waits for the final', () => {
    const live = { ...g, status: 'live' as const };
    expect(scorePick(live, pick('wake', 3), byId([live]))).toMatchObject({ done: false, points: 0 });
  });

  it('scores championship weekend the way the family worked it out', () => {
    // Real results; made-up players (names stay out of git).
    const games = [
      final(game('b12', { contest: 'bowls', a: { team: 'utah', from: null, seed: null }, b: { team: 'ttu', from: null, seed: null } }), 34, 33),
      final(game('acc', { contest: 'bowls', a: { team: 'wake', from: null, seed: null }, b: { team: 'mia', from: null, seed: null } }), 34, 31),
      final(game('sec', { contest: 'bowls', a: { team: 'uga', from: null, seed: null }, b: { team: 'tex', from: null, seed: null } }), 34, 17),
      final(game('b10', { contest: 'bowls', a: { team: 'iu', from: null, seed: null }, b: { team: 'ucla', from: null, seed: null } }), 31, 21),
    ];
    const rows = standings('bowls', games, {
      p1: { b12: pick('utah', 10), acc: pick('wake', 3), sec: pick('uga', 3), b10: pick('iu', 6) },
      p2: { b12: pick('utah', 7), acc: pick('mia', 3), sec: pick('uga', 3), b10: pick('iu', 9) },
      p3: { acc: pick('mia', 3), sec: pick('uga', 6), b10: pick('iu', 5) },
    });
    expect(rows.map((r) => [r.player, r.points, r.off])).toEqual([
      ['p1', 27, 27],
      ['p2', 24, 21],
      ['p3', 16, 16],
    ]);
  });
});

describe('the bracket', () => {
  it('works out when picks lock: the first kickoff of any game above', () => {
    const b = bracket();
    const map = byId(Object.values(b));
    expect(lockAt(b.r1, map)).toBe(Infinity);
    expect(lockAt(b.qf, map)).toBe(Date.parse(b.r1.kickoff));
    expect(lockAt(b.sf, map)).toBe(Date.parse(b.r1.kickoff));
    expect(revealAt(b.qf2, map)).toBe(Date.parse(b.r1b.kickoff));
  });

  it('lets only teams that can still get there be picked', () => {
    let b = bracket();
    expect(gameOptions(b.sf, byId(Object.values(b))).sort()).toEqual(['boi', 'byu', 'iu', 'tex', 'uga', 'wake']);
    b = { ...b, r1: final(b.r1, 20, 27) }; // IU wins
    expect(gameOptions(b.qf, byId(Object.values(b))).sort()).toEqual(['iu', 'uga']);
  });

  it('pays the full touchdown when the picked team gets there and wins, times the round', () => {
    let b = bracket();
    b = { ...b, r1: final(b.r1, 30, 20), qf: final(b.qf, 10, 24) }; // BYU wins both
    const s = scorePick(b.qf, pick('byu', 14), byId(Object.values(b)));
    expect(s).toMatchObject({ kind: 'touchdown', points: 8, holder: 'byu' });
    b = { ...b, r1b: final(b.r1b, 30, 20), qf2: final(b.qf2, 10, 3), sf: final(b.sf, 21, 14) };
    expect(scorePick(b.sf, pick('byu', 7), byId(Object.values(b)))).toMatchObject({ kind: 'touchdown', mult: 2, points: 16 });
  });

  it('passes the belt to whoever knocked your team out: 3 if they win, no margin', () => {
    let b = bracket();
    b = { ...b, r1: final(b.r1, 20, 27), qf: final(b.qf, 17, 24) }; // IU beats BYU, then UGA
    const map = byId(Object.values(b));
    expect(holderOf(b.qf, 'byu', map)).toBe('iu');
    expect(scorePick(b.qf, pick('byu', 14), map)).toMatchObject({ kind: 'belt', points: 3, off: null, holder: 'iu' });
    // Picking UGA there: they played and lost by 7, so a margin of 14 is a field goal, 30 is nothing.
    expect(scorePick(b.qf, pick('uga', 14), map)).toMatchObject({ kind: 'fieldGoal', points: 3 });
    expect(scorePick(b.qf, pick('uga', 30), map)).toMatchObject({ kind: 'miss', points: 0 });
  });

  it('passes the belt down more than one round', () => {
    let b = bracket();
    b = { ...b, r1: final(b.r1, 20, 27), qf: final(b.qf, 30, 24), r1b: final(b.r1b, 30, 3), qf2: final(b.qf2, 3, 30), sf: final(b.sf, 28, 21) };
    // BYU lost to IU, IU lost to UGA; UGA won the semi.
    expect(scorePick(b.sf, pick('byu', 3), byId(Object.values(b)))).toMatchObject({ kind: 'belt', holder: 'uga', points: 6 });
  });

  it('gives no belt when the team carrying it loses', () => {
    let b = bracket();
    b = { ...b, r1: final(b.r1, 20, 27), qf: final(b.qf, 30, 24) };
    expect(scorePick(b.qf, pick('byu', 3), byId(Object.values(b)))).toMatchObject({ kind: 'miss', holder: 'iu', points: 0 });
  });

  it('makes a late pick a safety: 2 if it wins, no margin and no field goal', () => {
    let b = bracket();
    b = { ...b, r1: final(b.r1, 30, 20), qf: final(b.qf, 10, 24) };
    const map = byId(Object.values(b));
    const late = at(1); // after r1 kicked off
    expect(scorePick(b.qf, pick('byu', null, late), map)).toMatchObject({ kind: 'safety', points: 2, late: true });
    expect(scorePick(b.qf, pick('uga', null, late), map)).toMatchObject({ kind: 'miss', points: 0 });
  });

  it('caps a belt from a late pick at a safety', () => {
    let b = bracket();
    // Picked TEX for the semi after r1 started; BOI beat TEX, then beat WAKE and won the semi.
    b = { ...b, r1: final(b.r1, 30, 20), qf: final(b.qf, 30, 20), r1b: final(b.r1b, 3, 30), qf2: final(b.qf2, 3, 30), sf: final(b.sf, 3, 30) };
    expect(scorePick(b.sf, pick('tex', null, at(1)), byId(Object.values(b)))).toMatchObject({ kind: 'safety', holder: 'boi', points: 4 });
  });

  it('scores a swap as a safety', () => {
    let b = bracket();
    b = { ...b, r1: final(b.r1, 20, 27), qf: final(b.qf, 30, 24) };
    const p = pick('byu', 10, at(-24), ['uga', at(5)]);
    expect(scorePick(b.qf, p, byId(Object.values(b)))).toMatchObject({ kind: 'safety', team: 'uga', swapped: true, points: 2 });
  });
});

describe('making picks', () => {
  it('closes a game at kickoff', () => {
    const b = bracket();
    const map = byId(Object.values(b));
    expect(checkPick(b.r1, 'byu', 7, T0, map)).toMatchObject({ ok: false });
    expect(checkPick(b.r1, 'byu', 7, T0 - 1, map)).toEqual({ ok: true, late: false, margin: 7 });
  });

  it('needs a whole-number margin on time, and drops it for a safety', () => {
    const b = bracket();
    const map = byId(Object.values(b));
    for (const bad of [0, 61, 2.5, 'x', null]) expect(checkPick(b.qf, 'uga', bad, T0 - 1, map).ok).toBe(false);
    expect(checkPick(b.qf, 'uga', null, T0 + 1, map)).toEqual({ ok: true, late: true, margin: null });
  });

  it('turns away teams that are out or never in it', () => {
    let b = bracket();
    b = { ...b, r1: final(b.r1, 20, 27) };
    const map = byId(Object.values(b));
    expect(checkPick(b.qf, 'byu', null, T0 + 3600_000, map)).toMatchObject({ ok: false });
    expect(checkPick(b.qf, 'ohio', 3, T0 - 1, map)).toMatchObject({ ok: false });
  });

  it('keeps an on-time pick and records a late change as a swap, which can be undone', () => {
    const b = bracket();
    const map = byId(Object.values(b));
    const original = pick('byu', 10, at(-24));
    const swapped = applyPick(original, 'uga', { late: true, margin: null }, at(2), b.qf, map);
    expect(swapped).toMatchObject({ team: 'byu', margin: 10, swapTeam: 'uga', swapAt: at(2) });
    expect(applyPick(swapped, 'byu', { late: true, margin: null }, at(3), b.qf, map)).toMatchObject({ team: 'byu', swapTeam: null });
    // On time it just replaces the pick.
    expect(applyPick(original, 'uga', { late: false, margin: 3 }, at(-1), b.qf, map)).toEqual(pick('uga', 3, at(-1)));
    // A first pick made late is a late pick, not a swap.
    expect(applyPick(null, 'uga', { late: true, margin: null }, at(2), b.qf, map)).toEqual(pick('uga', null, at(2)));
  });
});

describe('All-Around', () => {
  it('gives each contest leader 100 and everyone else their share', () => {
    const row = (player: string, points: number) => ({ player, points, rank: 0, off: 0, scored: 0, right: 0, scores: {} });
    const rows = allAround({ bowls: [row('a', 40), row('b', 20)], cfp: [row('b', 60), row('a', 15)], nfl: [] });
    expect(rows).toEqual([
      { player: 'b', rank: 1, total: 150, parts: { bowls: 50, cfp: 100 } },
      { player: 'a', rank: 2, total: 125, parts: { bowls: 100, cfp: 25 } },
    ]);
  });

  it('counts a contest nobody has scored in as nothing', () => {
    const row = (player: string, points: number) => ({ player, points, rank: 0, off: 0, scored: 0, right: 0, scores: {} });
    expect(allAround({ cfp: [row('a', 0)] })[0].total).toBe(0);
  });
});
