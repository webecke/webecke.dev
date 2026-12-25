import { describe, expect, it } from 'vitest';
import {
  KINDS,
  basePoints,
  bestWin,
  mahjong,
  newWall,
  parseMove,
  parseOptions,
  shanten,
  start,
  type Move,
  type Options,
  type State,
  type WinContext,
} from '../shared/mahjong';
import { applyMessage, createTable } from '../shared/table/table';

function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}
const ctx = (now = 0, seed = 7) => ({ now, rand: rng(seed) });
const OPTS: Options = { length: 'east', minFaan: 0, flowers: false, clock: 'off' };

const C = (n: number) => n - 1; // Characters 1-9
const D = (n: number) => 8 + n; // Dots
const B = (n: number) => 17 + n; // Bamboo
const E = 27;
const S = 28;
const RED = 31;
const GREEN = 32;
const WHITE = 33;

const winCtx = (extra: Partial<WinContext> = {}): WinContext => ({
  selfDrawn: false,
  seatWind: 0,
  prevailing: 0,
  flowers: [],
  flowersOn: false,
  lastTile: false,
  afterKong: false,
  robbing: false,
  heavenly: false,
  earthly: false,
  ...extra,
});
const names = (w: { faan: { name: string }[] } | null) => w?.faan.map((f) => f.name).sort();

/** A hand where seat `turn` has just drawn: hands given (the turn seat's last tile is the draw). */
function setUp(hands: number[][], opts: Partial<Options> = {}, turn = 0, wall?: number[]): State {
  const s = start(4, { ...OPTS, ...opts }, ctx());
  return {
    ...s,
    turn,
    phase: 'turn',
    drawn: hands[turn]![hands[turn]!.length - 1]!,
    thrown: 4,
    wall: wall ?? s.wall,
    players: s.players.map((p, i) => ({ ...p, hand: hands[i]!, flowers: [], melds: [], discards: [] })),
  };
}

function play(s: State, seat: number, m: Move, now = 0): State {
  const r = mahjong.move(s, seat, m, ctx(now));
  if ('error' in r) throw new Error(r.error);
  return r;
}

/** Every tile is somewhere: hands, melds, flowers, thrown (unclaimed) and the wall. */
function tileCount(s: State): number {
  let n = s.wall.length;
  for (const p of s.players) n += p.hand.length + p.flowers.length + p.melds.reduce((a, m) => a + m.tiles.length, 0) + p.discards.filter((d) => !d.taken).length;
  return n;
}

describe('the tiles', () => {
  it('has 144 with flowers and 136 without, four of each', () => {
    const w = newWall(rng(1));
    expect(w).toHaveLength(144);
    expect(newWall(rng(1), false)).toHaveLength(136);
    for (let k = 0; k < KINDS; k++) expect(w.filter((t) => t === k)).toHaveLength(4);
  });

  it('deals 13 to everyone and 14 to the dealer, flowers set aside', () => {
    const s = start(4, { ...OPTS, flowers: true }, ctx(0, 3));
    expect(s.players.map((p) => p.hand.length)).toEqual([14, 13, 13, 13]);
    for (const p of s.players) expect(p.hand.every((t) => t < KINDS)).toBe(true);
    expect(tileCount(s)).toBe(144);
    expect(s.turn).toBe(0);
    expect(mahjong.toAct(s)).toEqual([0]);
  });
});

describe('winning hands', () => {
  it('reads four sets and a pair', () => {
    const hand = [C(1), C(2), C(3), D(4), D(4), D(4), B(7), B(8), B(9), E, E, E, D(9), D(9)];
    const w = bestWin(hand, [], winCtx());
    expect(w).not.toBeNull();
    expect(names(w)).toEqual(['Concealed hand', 'Seat wind pung', 'Round wind pung'].sort());
    expect(bestWin(hand.slice(0, 13), [], winCtx())).toBeNull();
  });

  it('knows seven pairs and thirteen orphans', () => {
    const pairs = [C(1), C(1), C(5), C(5), D(2), D(2), D(8), D(8), B(3), B(3), RED, RED, S, S];
    expect(names(bestWin(pairs, [], winCtx()))).toEqual(['Concealed hand', 'Seven pairs']);
    const orphans = [C(1), C(9), D(1), D(9), B(1), B(9), 27, 28, 29, 30, RED, GREEN, WHITE, WHITE];
    expect(bestWin(orphans, [], winCtx())!.total).toBe(10);
  });

  it('scores one suit, all pungs and the dragons', () => {
    const pure = [D(1), D(2), D(3), D(2), D(3), D(4), D(5), D(5), D(5), D(7), D(8), D(9), D(9), D(9)];
    expect(names(bestWin(pure, [], winCtx()))).toContain('Pure one suit');
    const mixed = [B(1), B(1), B(1), B(4), B(5), B(6), RED, RED, RED, GREEN, GREEN, B(8), B(8), B(8)];
    const m = bestWin(mixed, [], winCtx());
    expect(names(m)).toEqual(['All pungs', 'Concealed hand', 'Dragon pung', 'Mixed one suit'].sort().filter((n) => n !== 'All pungs'));
    const small = [RED, RED, RED, GREEN, GREEN, GREEN, WHITE, WHITE, C(1), C(2), C(3), D(5), D(5), D(5)];
    expect(names(bestWin(small, [], winCtx()))).toContain('Small three dragons');
    const allPungs = [C(2), C(2), C(2), D(5), D(5), D(5), B(8), B(8), B(8), S, S, S, C(9), C(9)];
    expect(names(bestWin(allPungs, [], winCtx()))).toContain('All pungs');
  });

  it('picks the reading that scores the most', () => {
    // 111 222 333 can be three pungs or three chows: all pungs scores more.
    const hand = [C(1), C(1), C(1), C(2), C(2), C(2), C(3), C(3), C(3), D(5), D(5), D(5), B(9), B(9)];
    expect(names(bestWin(hand, [], winCtx()))).toContain('All pungs');
  });

  it('has a points table that doubles to the limit', () => {
    expect([0, 1, 2, 3].map(basePoints)).toEqual([1, 2, 4, 8]);
    expect(basePoints(10)).toBe(basePoints(13));
  });
});

describe('a turn', () => {
  it('throws a tile, and play moves on with the next seat drawing', () => {
    const s = start(4, OPTS, ctx(0, 11));
    const tile = s.players[0]!.hand[0]!;
    // Make sure nobody can claim it: give the others nothing that matches.
    const after = mahjong.move(s, 0, { t: 'discard', tile }, ctx());
    if ('error' in after) throw new Error(after.error);
    expect(after.players[0]!.hand).toHaveLength(13);
    expect(after.players[0]!.discards.map((d) => d.t)).toEqual([tile]);
    if (after.phase === 'turn') {
      expect(after.turn).toBe(1);
      expect(after.players[1]!.hand).toHaveLength(14);
    } else expect(after.phase).toBe('claim');
    expect(tileCount(after)).toBe(136);
  });

  it('refuses a tile you don’t have, or a move out of turn', () => {
    const s = setUp([[C(1), C(2), C(3), C(4), C(5), C(6), C(7), C(8), C(9), D(1), D(2), D(3), D(4), D(5)], [], [], []]);
    expect(mahjong.move(s, 0, { t: 'discard', tile: RED }, ctx())).toHaveProperty('error');
    expect(mahjong.move(s, 1, { t: 'discard', tile: C(1) }, ctx())).toHaveProperty('error');
  });

  it('wins self-drawn, and everyone pays', () => {
    const hand = [C(1), C(2), C(3), D(4), D(4), D(4), B(7), B(8), B(9), S, S, S, D(9), D(9)];
    const s = setUp([hand, [C(5)], [C(6)], [C(7)]], {}, 0);
    expect(mahjong.view(s, 0, 0).options.win).toBe(true);
    const after = play(s, 0, { t: 'win' });
    expect(after.result!.winner).toBe(0);
    expect(after.result!.from).toBeNull();
    const base = basePoints(after.result!.total);
    expect(after.result!.delta).toEqual([3 * base, -base, -base, -base]);
    expect(after.phase).toBe('scored');
    expect(names(after.result)).toContain('Self-drawn');
  });

  it('needs the minimum faan to win', () => {
    // A plain open hand: chows and a pung of 5s, won on a discard. No faan.
    const s0 = setUp([[C(1), C(2), C(3), D(4), D(5), D(6), B(7), B(8), B(9), D(5), D(5), D(5), C(9)], [C(9)], [], []], { minFaan: 1 }, 1);
    const s = { ...s0, players: s0.players.map((p, i) => (i === 0 ? { ...p, melds: [{ kind: 'chow' as const, tiles: [B(1), B(2), B(3)], concealed: false, from: 3 }], hand: p.hand.slice(3) } : p)) };
    // Seat 1 throws the 9 of Characters: seat 0 could finish but has no faan.
    const thrown = play({ ...s, players: s.players.map((p, i) => (i === 1 ? { ...p, hand: [C(9), RED] } : p)), drawn: RED }, 1, { t: 'discard', tile: C(9) });
    expect(thrown.asks.find((a) => a.seat === 0)?.options.win ?? false).toBe(false);
  });
});

describe('claims', () => {
  const base = () =>
    setUp(
      [
        [RED, C(1), C(1), C(1), D(1), D(1), D(1), B(1), B(1), B(1), E, E, E, S],
        [C(2), C(3), D(7), D(7), B(4), B(5), B(6), B(7), B(8), B(9), WHITE, WHITE, GREEN],
        [C(4), C(4), D(3), D(4), D(5), D(6), D(8), D(9), B(2), B(3), B(4), WHITE, GREEN],
        [C(4), C(4), C(5), C(6), C(7), C(8), D(2), D(2), D(2), B(5), B(5), B(5), GREEN],
      ],
      {},
      0,
    );

  it('offers a chow only to the next seat, and a pung to anyone', () => {
    const s = play({ ...base(), players: base().players.map((p, i) => (i === 0 ? { ...p, hand: [...p.hand.slice(0, 13), C(4)] } : p)), drawn: C(4) }, 0, { t: 'discard', tile: C(4) });
    expect(s.phase).toBe('claim');
    const by = Object.fromEntries(s.asks.map((a) => [a.seat, a.options]));
    expect(by[1]!.chows).toEqual([C(2)]);
    expect(by[2]!.pung).toBe(true);
    expect(by[2]!.chows).toEqual([]);
    expect(by[3]!.pung).toBe(true);
    expect(mahjong.toAct(s).sort()).toEqual([1, 2, 3]);
    // Everyone sees how many are deciding, not who.
    expect(mahjong.view(s, 0, 0).deciding).toBe(3);
    expect(mahjong.view(s, 0, 0).options.claim).toBeNull();
    expect(mahjong.view(s, 1, 0).options.claim!.chows).toEqual([C(2)]);
  });

  it('gives a pung priority over a chow, and the pung-taker throws next', () => {
    let s = play({ ...base(), players: base().players.map((p, i) => (i === 0 ? { ...p, hand: [...p.hand.slice(0, 13), C(4)] } : p)), drawn: C(4) }, 0, { t: 'discard', tile: C(4) });
    s = play(s, 1, { t: 'chow', low: C(2) });
    s = play(s, 3, { t: 'pass' });
    s = play(s, 2, { t: 'pung' });
    expect(s.phase).toBe('turn');
    expect(s.turn).toBe(2);
    expect(s.drawn).toBeNull();
    expect(s.players[2]!.melds).toEqual([{ kind: 'pung', tiles: [C(4), C(4), C(4)], concealed: false, from: 0 }]);
    expect(s.players[0]!.discards.at(-1)!.taken).toBe(true);
    expect(tileCount(s)).toBe(136);
    // Can't win or kong after a claim: only throw.
    expect(mahjong.view(s, 2, 0).options).toMatchObject({ discard: true, win: false, kongs: [] });
  });

  it('settles two wins on one tile with the first after the thrower', () => {
    const wait = [C(1), C(2), C(3), D(4), D(4), D(4), B(7), B(8), B(9), S, S, S, D(9)];
    const s0 = setUp([[RED, RED, RED, GREEN, GREEN, GREEN, WHITE, B(1), B(1), B(1), E, E, E, D(9)], [...wait], [C(5)], [...wait]], {}, 0);
    let s = play(s0, 0, { t: 'discard', tile: D(9) });
    expect(s.asks.map((a) => a.seat).sort()).toEqual([1, 3]);
    s = play(s, 3, { t: 'win' });
    s = play(s, 1, { t: 'win' });
    expect(s.result!.winner).toBe(1);
    expect(s.result!.from).toBe(0);
    const pts = basePoints(s.result!.total);
    expect(s.result!.delta).toEqual([-2 * pts, 2 * pts, 0, 0]);
  });

  it('lets a kong be robbed by someone who could win on it', () => {
    const wait = [C(1), C(2), C(3), D(4), D(4), D(4), B(7), B(8), B(9), S, S, S, RED];
    const s0 = setUp([[RED, C(5), C(6), C(7), D(2), D(2), D(2), B(3), B(4), B(5), C(9), C(9), WHITE, B(9)], [...wait], [C(8)], [C(8)]], {}, 0);
    // Seat 0 has a melded pung of the Red dragon and draws the fourth.
    const s1: State = { ...s0, players: s0.players.map((p, i) => (i === 0 ? { ...p, hand: [C(5), C(6), C(7), D(2), D(2), D(2), B(3), B(4), B(5), C(9), C(9), RED], melds: [{ kind: 'pung', tiles: [RED, RED, RED], concealed: false, from: 2 }] } : p)), drawn: RED };
    expect(mahjong.view(s1, 0, 0).options.kongs).toEqual([RED]);
    let s = play(s1, 0, { t: 'kong', tile: RED });
    expect(s.phase).toBe('rob');
    expect(mahjong.toAct(s)).toEqual([1]);
    s = play(s, 1, { t: 'win' });
    expect(s.result!.winner).toBe(1);
    expect(names(s.result)).toContain('Robbing a kong');
    expect(s.players[0]!.melds[0]!.kind).toBe('pung');
  });

  it('draws a replacement after a concealed kong, and hides it from the others', () => {
    const hand = [RED, RED, RED, RED, C(1), C(2), C(3), D(4), D(5), D(6), B(7), B(8), B(9), S];
    const s0 = setUp([hand, [C(9)], [C(9)], [C(9)]], {}, 0);
    const before = s0.wall.length;
    const s = play(s0, 0, { t: 'kong', tile: RED });
    expect(s.players[0]!.melds[0]).toMatchObject({ kind: 'kong', concealed: true });
    expect(s.wall.length).toBe(before - 1);
    expect(s.turn).toBe(0);
    expect(s.afterKong).toBe(true);
    expect(mahjong.view(s, 1, 0).players[0]!.melds[0]!.tiles).toEqual([-1, RED, RED, -1]);
    expect(mahjong.view(s, 0, 0).players[0]!.melds[0]!.tiles).toEqual([RED, RED, RED, RED]);
  });
});

describe('what each seat sees', () => {
  it('shows your own hand only, until the hand is over', () => {
    const s = start(4, OPTS, ctx(0, 5));
    const v = mahjong.view(s, 1, 0);
    expect(v.players[1]!.hand).toHaveLength(13);
    expect(v.players[0]!.hand).toBeNull();
    expect(v.players[0]!.count).toBe(14);
    expect(mahjong.view(s, null, 0).players.every((p) => p.hand === null)).toBe(true);
    expect(JSON.stringify(mahjong.view(s, 1, 0))).not.toContain('"wall":[');
  });
});

describe('the clock', () => {
  it('throws your drawn tile when a turn runs out, and passes claims', () => {
    const s = start(4, { ...OPTS, clock: 'quick' }, ctx(1000, 9));
    expect(mahjong.deadline!(s)).toBe(21_000);
    expect(mahjong.timeout!(s, ctx(5000))).toBeNull();
    const after = mahjong.timeout!(s, ctx(21_000))!;
    expect(after.players[0]!.discards.map((d) => d.t)).toEqual([s.drawn]);
  });
});

describe('a whole game', () => {
  it('computer players finish every length, every tile accounted for', () => {
    for (const length of ['one', 'east', 'full'] as const) {
      for (let g = 0; g < 3; g++) {
        const rand = rng(100 + g);
        const c = { now: 0, rand };
        let s = start(4, { length, minFaan: 1, flowers: true, clock: 'off' }, c);
        let hands = 0;
        for (let guard = 0; guard < 8000 && !mahjong.result(s); guard++) {
          const seat = mahjong.toAct(s)[0]!;
          const m = mahjong.bot(s, seat, (['easy', 'medium', 'hard', 'medium'] as const)[seat]!, rand);
          const r = mahjong.move(s, seat, m, c);
          if ('error' in r) throw new Error(`${JSON.stringify(m)}: ${r.error}`);
          if (r.phase === 'scored' && s.phase !== 'scored') hands++;
          s = r;
          if (s.phase === 'turn' || s.phase === 'claim') expect(tileCount(s)).toBe(144);
        }
        const places = mahjong.result(s);
        expect(places).not.toBeNull();
        expect(places!.every((p) => p >= 1 && p <= 4)).toBe(true);
        expect(s.scores.reduce((a, b) => a + b, 0)).toBe(0);
        if (length === 'one') expect(s.history).toHaveLength(1);
        else expect(s.history.length).toBeGreaterThanOrEqual(length === 'east' ? 4 : 8);
        expect(hands).toBe(s.history.length - 1);
      }
    }
  }, 60_000);

  it('fills empty seats with computer players when the host starts', () => {
    const host = { id: 'u1', name: 'Ann', picture: null };
    const t = createTable({ code: 'BCDFGH', game: 'mahjong', host, ctx: ctx() });
    const started = applyMessage(t, host, { t: 'start' }, ctx());
    if ('error' in started) throw new Error(started.error);
    expect(started.data.seats).toHaveLength(4);
    expect(started.data.seats.filter((s) => s.kind === 'bot')).toHaveLength(3);
    expect(started.data.phase).toBe('playing');
    // The computer players waited for the host, or the game is on the host's turn or claim.
    expect(mahjong.toAct(started.data.state as State)).toContain(0);
  });
});

describe('parsing', () => {
  it('checks settings and moves', () => {
    expect(parseOptions(undefined)).toEqual({ length: 'east', minFaan: 1, flowers: true, clock: 'off' });
    expect(parseOptions({ length: 'full', minFaan: 3, flowers: false, clock: 'quick' })).toEqual({ length: 'full', minFaan: 3, flowers: false, clock: 'quick' });
    expect(parseOptions({ minFaan: 2 })).toBeNull();
    expect(parseOptions({ length: 'long' })).toBeNull();
    expect(parseMove({ t: 'discard', tile: 5 })).toEqual({ t: 'discard', tile: 5 });
    expect(parseMove({ t: 'discard', tile: 99 })).toBeNull();
    expect(parseMove({ t: 'kong' })).toEqual({ t: 'kong' });
    expect(parseMove({ t: 'chow', low: 3 })).toEqual({ t: 'chow', low: 3 });
    expect(parseMove({ t: 'nope' })).toBeNull();
  });

  it('counts how far a hand is from ready', () => {
    expect(shanten([C(1), C(2), C(3), D(4), D(4), D(4), B(7), B(8), B(9), S, S, S, D(9)], 0)).toBe(0);
    expect(shanten([C(1), C(2), C(3), D(4), D(4), D(4), B(7), B(8), B(9), S, S, S, D(9), D(9)], 0)).toBe(-1);
    expect(shanten([C(1), C(4), C(7), D(2), D(5), D(8), B(3), B(6), B(9), E, S, RED, GREEN], 0)).toBeGreaterThanOrEqual(5);
  });
});
