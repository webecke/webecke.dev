/**
 * Rock Paper Scissors in Quest (shared/quest/minigames/rps.ts): the knockout's pairs and
 * byes for 2 to 24, best of 3, ties and the coin toss, the throw clock, places, leaving,
 * the duel, and that no view carries a pick before both are in.
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import { RPS_COMPUTER, RPS_MAX_TIES, RPS_THROW_MS, rps, stageLabel, throwWinner, type Hand, type RpsData, type RpsView } from '../shared/quest/minigames/rps';

let t = Date.parse('2026-12-26T19:00:00Z');
let seed = 7;
const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646 });
const NAMES = 'Ann Ben Cat Dan Eve Fay Gus Hal Ivy Jo Kai Lu Max Ned Oli Pam Quin Rae Sam Tom Uma Val Wes Xan'.split(' ');
const seats = (n: number): ActivitySeat[] => NAMES.slice(0, n).map((name) => ({ key: name.toLowerCase(), name, picture: null }));
const looking = (seat: string | null): Looking => ({ seat, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: seat === null, runner: false, now: t });
const view = (d: RpsData, seat: string | null) => rps.view(d, looking(seat)) as RpsView;

const ok = (c: { data: RpsData } | { error: string }): RpsData => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};
const pick = (d: RpsData, seat: string, hand: Hand) => ok(rps.apply(d, seat, { t: 'pick', hand }, ctx()));
const round = (d: RpsData) => d.rounds.at(-1)!;
const matchOf = (d: RpsData, seat: string) => round(d).matches.find((m) => m.seats.includes(seat))!;
const opponent = (d: RpsData, seat: string) => matchOf(d, seat).seats.find((s) => s !== seat)!;

/** How many are in each round, from n: half, rounded up, each time. */
function expectedSizes(n: number): number[] {
  const out: number[] = [];
  for (let k = n; k >= 2; k = Math.ceil(k / 2)) out.push(k);
  return out;
}
/** Runs the clock to the next deadline. */
function tick(d: RpsData): RpsData {
  t = Math.max(t, rps.deadline(d)!);
  return rps.timeout(d, ctx()) ?? d;
}
/** Past the round's "get ready", to its first throw. */
function toPlay(d: RpsData): RpsData {
  while (d.phase === 'round' || d.phase === 'through') d = tick(d);
  return d;
}
/** Lets the clock run to the end, nobody picking. */
function runOut(d: RpsData): RpsData {
  for (let i = 0; i < 5000 && d.phase !== 'done'; i++) d = tick(d);
  return d;
}
/** One throw `winner` wins, then past its reveal. */
function beat(d: RpsData, winner: string, loser: string): RpsData {
  d = pick(pick(d, winner, 'rock'), loser, 'scissors');
  const m = matchOf(d, winner);
  expect(m.phase).toBe('reveal');
  t = m.until;
  return rps.timeout(d, ctx())!;
}

describe('the bracket', () => {
  it.each(Array.from({ length: 23 }, (_, i) => i + 2))('pairs off %i players, with a bye for an odd one out, round after round to one winner', (n) => {
    let d = rps.start(seats(n), ctx());
    const everyone = seats(n).map((s) => s.key);
    const sizes: number[] = [];
    let lastBye: string | null = null;
    let rounds = 0;
    while (d.phase !== 'done') {
      const r = round(d);
      if (d.rounds.length > rounds) {
        rounds = d.rounds.length;
        const inIt = [...r.matches.flatMap((m) => m.seats), ...(r.bye ? [r.bye] : [])];
        // Everyone still in is in exactly one place.
        expect(new Set(inIt).size).toBe(inIt.length);
        expect(inIt.every((k) => everyone.includes(k))).toBe(true);
        expect(r.bye !== null).toBe(inIt.length % 2 === 1);
        expect(r.matches).toHaveLength(Math.floor(inIt.length / 2));
        // Never the same bye two rounds running (there's always someone else who could have it).
        if (r.bye) expect(r.bye).not.toBe(lastBye);
        lastBye = r.bye;
        sizes.push(inIt.length);
        expect(view(d, null).stages.map((s) => s.players)).toEqual(expectedSizes(n));
      }
      d = tick(d);
    }
    expect(sizes).toEqual(expectedSizes(n));
    expect(sizes).toHaveLength(Math.ceil(Math.log2(n)));
    const result = rps.result(d)!;
    expect(result.winners).toEqual([d.champion]);
    expect(result.places![0]).toEqual([d.champion]);
    expect(result.places!.flat().sort()).toEqual([...everyone].sort());
    // Later rounds out place higher.
    const outAt = (k: string) => (k === d.champion ? Infinity : d.out[k]!.round);
    const order = result.places!.map((tie) => outAt(tie[0]!));
    expect([...order].sort((a, b) => b - a)).toEqual(order);
  });

  it('names the rounds by how many are in them', () => {
    expect([24, 12, 6, 3, 2].map((n, i) => stageLabel(n, i))).toEqual(['Round 1', 'Round 2', 'Round 3', 'Semi-final', 'Final']);
    expect(view(rps.start(seats(4), ctx()), null).stages.map((s) => s.label)).toEqual(['Semi-final', 'Final']);
  });

  it('plays every pair at once, and starts the next round only when all are done', () => {
    let d = toPlay(rps.start(seats(4), ctx()));
    const [m1, m2] = round(d).matches;
    d = beat(d, m1!.seats[0], m1!.seats[1]);
    d = beat(d, m2!.seats[1], m2!.seats[0]);
    d = beat(d, m1!.seats[0], m1!.seats[1]);
    expect(matchOf(d, m1!.seats[0]).phase).toBe('over');
    expect(d.phase).toBe('play'); // the other pair still plays
    expect(d.rounds).toHaveLength(1);
    d = beat(d, m2!.seats[1], m2!.seats[0]);
    expect(d.phase).toBe('through');
    d = toPlay(d);
    expect(round(d).matches.map((m) => m.seats)).toEqual([[m1!.seats[0], m2!.seats[1]]]);
  });
});

describe('best of 3', () => {
  it('first to 2 games wins the match; a tie doesn’t count', () => {
    let d = toPlay(rps.start(seats(2), ctx()));
    const [a, b] = round(d).matches[0]!.seats;
    d = beat(d, a, b);
    expect(round(d).matches[0]!.wins).toEqual([1, 0]);
    d = pick(pick(d, a, 'paper'), b, 'paper');
    const m = round(d).matches[0]!;
    expect(m.throws.at(-1)).toMatchObject({ hands: ['paper', 'paper'], win: null });
    expect(m.wins).toEqual([1, 0]);
    t = m.until;
    d = rps.timeout(d, ctx())!;
    d = beat(d, b, a);
    expect(round(d).matches[0]!.wins).toEqual([1, 1]);
    d = beat(d, a, b);
    expect(round(d).matches[0]).toMatchObject({ phase: 'over', winner: a, wins: [2, 1] });
    expect(d.phase).toBe('shown');
    d = runOut(d);
    expect(rps.result(d)).toEqual({ winners: [a], places: [[a], [b]] });
  });

  it('knows who beats whom', () => {
    expect(throwWinner('rock', 'scissors')).toBe(0);
    expect(throwWinner('scissors', 'paper')).toBe(0);
    expect(throwWinner('paper', 'rock')).toBe(0);
    expect(throwWinner('rock', 'paper')).toBe(1);
    expect(throwWinner('scissors', 'scissors')).toBeNull();
  });

  it('settles a game with a coin toss after too many ties, so it always ends', () => {
    let d = toPlay(rps.start(seats(2), ctx()));
    const [a, b] = round(d).matches[0]!.seats;
    for (let i = 0; i < RPS_MAX_TIES; i++) {
      d = pick(pick(d, a, 'rock'), b, 'rock');
      expect(round(d).matches[0]!.throws.at(-1)!.win).toBeNull();
      t = round(d).matches[0]!.until;
      d = rps.timeout(d, ctx())!;
    }
    d = pick(pick(d, a, 'rock'), b, 'rock');
    const m = round(d).matches[0]!;
    const last = m.throws.at(-1)!;
    expect(last.coin).toBe(true);
    expect(last.win).not.toBeNull();
    expect(m.wins[last.win!]).toBe(1);
    expect(m.ties).toBe(0);
  });

  it('picks at random for anyone out of time', () => {
    let d = toPlay(rps.start(seats(2), ctx()));
    const [a] = round(d).matches[0]!.seats;
    d = pick(d, a, 'paper');
    expect(round(d).matches[0]!.phase).toBe('pick');
    t += RPS_THROW_MS;
    d = rps.timeout(d, ctx())!;
    const last = round(d).matches[0]!.throws.at(-1)!;
    expect(last.hands[0]).toBe('paper');
    expect(last.auto).toEqual([false, true]);
  });

  it('lets a second pick, a pick between throws, and one from someone with a bye go quietly', () => {
    let d = rps.start(seats(3), ctx());
    const bye = round(d).bye!;
    const [a, b] = round(d).matches[0]!.seats;
    expect(pick(d, a, 'rock')).toBe(d); // before the first throw opens
    d = toPlay(d);
    expect(pick(d, bye, 'rock')).toBe(d);
    d = pick(d, a, 'rock');
    expect(pick(d, a, 'paper')).toBe(d);
    d = pick(d, b, 'paper');
    expect(pick(d, a, 'rock')).toBe(d); // during the reveal
    expect(rps.apply(d, 'zed', { t: 'pick', hand: 'rock' }, ctx())).toEqual({ error: 'You’re not in this one.' });
  });

  it('turns down messages that make no sense', () => {
    for (const raw of [null, { t: 'pick' }, { t: 'pick', hand: 'lizard' }, { t: 'throw', hand: 'rock' }]) expect(rps.parse(raw)).toBeNull();
    expect(rps.parse({ t: 'pick', hand: 'scissors' })).toEqual({ t: 'pick', hand: 'scissors' });
  });
});

describe('secrets', () => {
  it('no view but your own shows your pick before both are in: only that you picked', () => {
    let d = toPlay(rps.start(seats(8), ctx()));
    // A pair part way through, so there's history to show (one throw: the others' clocks are still on).
    const first = round(d).matches[0]!;
    d = beat(d, first.seats[0], first.seats[1]);
    expect(round(d).matches.every((m) => m.phase === 'pick')).toBe(true);
    for (const m of round(d).matches) {
      const [a, b] = m.seats;
      const lookers = [null, b, ...d.players.filter((k) => !m.seats.includes(k))];
      const views = (['rock', 'paper', 'scissors'] as const).map((h) => pick(d, a, h));
      for (const who of lookers) {
        const seen = views.map((x) => JSON.stringify(view(x, who)));
        expect(seen[1], `${who} sees ${a}'s pick`).toBe(seen[0]);
        expect(seen[2]).toBe(seen[0]);
      }
      expect(view(views[1]!, a).pick).toBe('paper');
      expect(view(views[1]!, b).pick).toBeNull();
      expect(view(views[1]!, b).matches.find((x) => x.seats[0] === a)!.picked).toEqual([true, false]);
      expect(view(views[1]!, null).pick).toBeNull();
    }
  });

  it('shows both hands once both are in', () => {
    let d = toPlay(rps.start(seats(2), ctx()));
    const [a, b] = round(d).matches[0]!.seats;
    d = pick(pick(d, a, 'scissors'), b, 'paper');
    expect(view(d, null).matches[0]!.throws.at(-1)).toMatchObject({ hands: ['scissors', 'paper'], win: 0 });
  });

  it('never shows the computer’s pick either', () => {
    let d = toPlay(rps.start(seats(1), ctx()));
    const m = round(d).matches[0]!;
    expect(m.seats).toEqual(['ann', RPS_COMPUTER]);
    expect(m.picks[1]).not.toBeNull(); // it picks as the throw opens
    const v = view(d, 'ann');
    expect(v.matches[0]!.picked).toEqual([false, true]);
    expect(JSON.stringify(v)).not.toMatch(/rock|paper|scissors/);
    d = pick(d, 'ann', 'rock');
    expect(view(d, 'ann').matches[0]!.phase).toBe('reveal');
  });
});

describe('places', () => {
  it('the winner, the runner-up, then the semi-finalists by the games they won', () => {
    let d = toPlay(rps.start(seats(4), ctx()));
    const x = opponent(d, 'ann');
    const [y, z] = round(d).matches.find((m) => !m.seats.includes('ann'))!.seats;
    // Ann beats x 2-1; y beats z 2-0 (a throw each in turn, before either throw clock runs out).
    d = beat(d, 'ann', x);
    d = beat(d, y, z);
    d = beat(d, x, 'ann');
    d = beat(d, y, z);
    d = beat(d, 'ann', x);
    d = toPlay(d);
    d = beat(d, y, 'ann');
    d = beat(d, y, 'ann');
    d = runOut(d);
    expect(rps.result(d)).toEqual({ winners: [y], places: [[y], ['ann'], [x], [z]] });
  });

  it('players out in the same round with the same games share a place', () => {
    let d = toPlay(rps.start(seats(4), ctx()));
    for (let i = 0; i < 2; i++) for (const m of round(d).matches) d = beat(d, m.seats[0], m.seats[1]);
    const losers = round(d).matches.map((m) => m.seats[1]).sort();
    d = runOut(toPlay(d));
    const places = rps.result(d)!.places!;
    expect(places).toHaveLength(3);
    expect([...places[2]!].sort()).toEqual(losers);
  });
});

describe('someone leaving', () => {
  it('mid-match: their opponent goes through, and they’re in no place', () => {
    let d = toPlay(rps.start(seats(4), ctx()));
    const x = opponent(d, 'ann');
    d = beat(d, 'ann', x);
    d = rps.leave(d, 'ann', ctx());
    expect(matchOf(d, x)).toMatchObject({ phase: 'over', winner: x, left: 'ann' });
    d = runOut(d);
    const r = rps.result(d)!;
    expect(r.places!.flat()).not.toContain('ann');
    expect(r.places!.flat()).toHaveLength(3);
  });

  it('in the final: the other one wins it', () => {
    let d = toPlay(rps.start(seats(2), ctx()));
    const x = opponent(d, 'ann');
    d = rps.leave(d, 'ann', ctx());
    expect(d.phase).toBe('shown');
    expect(d.champion).toBe(x);
    d = runOut(d);
    expect(rps.result(d)).toEqual({ winners: [x], places: [[x]] });
  });

  it('with a bye, or after winning: nobody goes on in their place', () => {
    let d = toPlay(rps.start(seats(5), ctx()));
    const bye = round(d).bye!;
    d = rps.leave(d, bye, ctx());
    expect(round(d).bye).toBeNull();
    const [m1, m2] = round(d).matches;
    d = beat(d, m1!.seats[0], m1!.seats[1]);
    d = beat(d, m1!.seats[0], m1!.seats[1]);
    d = rps.leave(d, m1!.seats[0], ctx());
    d = beat(d, m2!.seats[0], m2!.seats[1]);
    d = beat(d, m2!.seats[0], m2!.seats[1]);
    // Only m2's winner is left standing: they win.
    expect(d.phase).toBe('shown');
    expect(d.champion).toBe(m2!.seats[0]);
  });

  it('everyone gone: it still ends', () => {
    let d = toPlay(rps.start(seats(3), ctx()));
    for (const k of [...d.players]) d = rps.leave(d, k, ctx());
    d = runOut(d);
    expect(rps.result(d)).toEqual({ winners: [], places: [] });
  });
});

describe('as a duel', () => {
  it('is one best of 3, the final', () => {
    let d = rps.start(seats(2), ctx());
    const v = view(d, null);
    expect(v.stages).toEqual([{ label: 'Final', players: 2 }]);
    expect(v.matches).toHaveLength(1);
    expect(v.bye).toBeNull();
    d = runOut(d);
    expect(d.rounds).toHaveLength(1);
    const r = rps.result(d)!;
    expect(r.winners).toHaveLength(1);
    expect(r.places!.flat().sort()).toEqual(['ann', 'ben']);
  });
});
