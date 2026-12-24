// Skull King's score tracker (shared/skullking.ts): the scoring, the checks on a
// round, and changing and reading back a game.
import { describe, expect, it } from 'vitest';
import {
  ALL_SETS,
  DEFAULT_RULES,
  DEFAULT_SETS,
  PLANS,
  bonusKeysFor,
  cardCap,
  cardsFor,
  dealerOf,
  deckSize,
  editDraft,
  editRound,
  emptyRound,
  endNow,
  history,
  isOver,
  lostMax,
  leaderOf,
  newLedger,
  noBonus,
  parseLedger,
  problemsOf,
  rematch,
  scoreDraft,
  scoreSeat,
  standings,
  statsOf,
  toTricks,
  totalsOf,
  undoRound,
  type Ledger,
  type Round,
  type Rules,
  type Sets,
} from '../shared/skullking';

const sets = (change: Partial<Sets>) => ({ sets: { ...DEFAULT_SETS, ...change } });
const game = (rules: Partial<Rules> = {}, names = ['Ann', 'Ben', 'Cat']) => newLedger({ names, firstDealer: 0, plan: 'standard', rules: { ...DEFAULT_RULES, ...rules }, now: 1, id: 'g' });

/** A round where each seat bid and took these. */
function round(n: number, bids: number[], tricks: number[], extra: Partial<Round> = {}): Round {
  return { ...emptyRound(n), bids, tricks, ...extra };
}

/** Points for one seat in round `index` (0-based, so its cards are index + 1 in a standard game). */
const pts = (l: Ledger, r: Round, index: number, seat: number) => scoreSeat(l, r, index, seat).total;

describe('classic scoring', () => {
  const l = game();

  it('pays 20 a trick for an exact bid', () => {
    expect(pts(l, round(3, [2, 1, 0], [2, 1, 2]), 4, 0)).toBe(40);
    expect(pts(l, round(3, [2, 1, 0], [2, 1, 2]), 4, 1)).toBe(20);
  });

  it('takes 10 for every trick a bid was off, over or under', () => {
    expect(pts(l, round(3, [3, 1, 1], [1, 3, 1]), 4, 0)).toBe(-20);
    expect(pts(l, round(3, [3, 1, 1], [1, 3, 1]), 4, 1)).toBe(-20);
  });

  it('pays a zero bid 10 × the cards dealt, and takes the same when it fails', () => {
    // Round 7: 7 cards.
    expect(pts(l, round(3, [0, 3, 4], [0, 3, 4]), 6, 0)).toBe(70);
    expect(pts(l, round(3, [0, 3, 3], [1, 3, 3]), 6, 0)).toBe(-70);
  });

  it('counts the cards dealt, not the round number, for zero bids in other plans', () => {
    const swift = newLedger({ names: ['A', 'B'], firstDealer: 0, plan: 'swift', rules: DEFAULT_RULES });
    expect(pts(swift, round(2, [0, 5], [0, 5]), 0, 0)).toBe(50);
  });

  it('adds bonuses only to an exact bid', () => {
    const bonus = [{ ...noBonus(), colored14: 2, black14: 1, mermaids: 1, pirates: 1, skullKing: 1 }, noBonus(), noBonus()];
    // 10+10+20+20+30+40 = 130
    expect(pts(l, round(3, [2, 1, 2], [2, 1, 2], { bonus }), 4, 0)).toBe(40 + 130);
    expect(pts(l, round(3, [1, 1, 3], [2, 1, 2], { bonus }), 4, 0)).toBe(-10);
    expect(pts(l, round(3, [0, 1, 3], [0, 2, 2], { bonus: [noBonus(), noBonus(), { ...noBonus(), colored14: 1 }] }), 3, 2)).toBe(-10);
  });

  it('leaves bonuses out when they are turned off', () => {
    const off = game({ bonuses: false });
    const bonus = [{ ...noBonus(), skullKing: 1 }, noBonus(), noBonus()];
    expect(pts(off, round(3, [2, 1, 2], [2, 1, 2], { bonus }), 4, 0)).toBe(40);
  });

  it('pays a loot alliance 20 each only when both make their bids', () => {
    const r = round(3, [2, 1, 2], [2, 1, 2], { loot: [[0, 1]] });
    expect(pts(l, r, 4, 0)).toBe(60);
    expect(pts(l, r, 4, 1)).toBe(40);
    expect(pts(l, r, 4, 2)).toBe(40);
    const broken = round(3, [2, 2, 1], [2, 1, 2], { loot: [[0, 1]] });
    expect(pts(l, broken, 4, 0)).toBe(40);
    expect(pts(l, broken, 4, 1)).toBe(-10);
  });

  it('wins or loses Rascal of Roatan’s bet', () => {
    const on = game(sets({ powers: true }));
    expect(pts(on, round(3, [2, 1, 2], [2, 1, 2], { wager: [20, 0, 0] }), 4, 0)).toBe(60);
    expect(pts(on, round(3, [1, 1, 3], [2, 1, 2], { wager: [10, 0, 0] }), 4, 0)).toBe(-20);
    // Turned off, a bet left in the round counts for nothing.
    expect(pts(l, round(3, [2, 1, 2], [2, 1, 2], { wager: [20, 0, 0] }), 4, 0)).toBe(40);
  });
});

describe('Rascal scoring', () => {
  const l = game({ scoring: 'rascal', cannonball: true });

  it('gives every bid the same potential: all, half or none by how close it was', () => {
    // 5 cards: 50 potential.
    expect(pts(l, round(3, [0, 2, 3], [0, 2, 3]), 4, 0)).toBe(50);
    expect(pts(l, round(3, [3, 2, 0], [2, 2, 1]), 4, 0)).toBe(25);
    expect(pts(l, round(3, [3, 2, 0], [1, 2, 2]), 4, 0)).toBe(0);
  });

  it('pays loot under Rascal only when both bids are exact', () => {
    const r = game({ scoring: 'rascal' });
    const loot: [number, number][] = [[0, 1]];
    expect([0, 1, 2].map((seat) => scoreSeat(r, round(3, [2, 1, 0], [2, 1, 0], { loot }), 2, seat).loot)).toEqual([20, 20, 0]);
    // Off by one still halves the rest, but the alliance earns neither of them anything.
    expect([0, 1, 2].map((seat) => scoreSeat(r, round(3, [2, 0, 0], [2, 1, 0], { loot }), 2, seat).loot)).toEqual([0, 0, 0]);
  });

  it('halves bonuses on a glancing blow', () => {
    const bonus = [{ ...noBonus(), pirates: 1 }, noBonus(), noBonus()];
    expect(pts(l, round(3, [3, 1, 1], [2, 1, 2], { bonus }), 4, 0)).toBe(25 + 15);
  });

  it('pays a cannonball 15 × the cards when exact, and nothing when off at all', () => {
    expect(pts(l, round(3, [2, 1, 2], [2, 1, 2], { cannon: [true, false, false] }), 4, 0)).toBe(75);
    expect(pts(l, round(3, [3, 1, 1], [2, 1, 2], { cannon: [true, false, false] }), 4, 0)).toBe(0);
  });

  it('ignores a cannonball when the table plays without it', () => {
    const plain = game({ scoring: 'rascal', cannonball: false });
    expect(pts(plain, round(3, [3, 1, 1], [2, 1, 2], { cannon: [true, false, false] }), 4, 0)).toBe(25);
  });
});

describe('the deal', () => {
  it('passes the deal left each round, and the dealer’s left leads', () => {
    const l = newLedger({ names: ['A', 'B', 'C', 'D'], firstDealer: 2, plan: 'standard', rules: DEFAULT_RULES });
    expect([0, 1, 2, 3, 4].map((r) => dealerOf(l, r))).toEqual([2, 3, 0, 1, 2]);
    expect(leaderOf(l, 0)).toBe(3);
  });

  it('follows each plan from the rulebook', () => {
    expect(cardsFor('standard', 4)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(cardsFor('whirlpool', 4)).toEqual(PLANS.whirlpool.cards);
    expect(cardsFor('custom', 3, [3, 3, 12])).toEqual([3, 3, 10]);
  });

  it('repeats the biggest hand the deck allows when there are too many players for 10 each', () => {
    expect(cardCap(7)).toBe(10);
    expect(cardCap(8)).toBe(9);
    expect(cardsFor('standard', 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 9]);
  });

  it('needs two players', () => {
    expect(() => newLedger({ names: ['Solo'], firstDealer: 0, plan: 'standard', rules: DEFAULT_RULES })).toThrow();
  });
});

describe('checking a round', () => {
  const l = game();

  it('wants the tricks to add up to the cards dealt', () => {
    expect(problemsOf(l, round(3, [1, 1, 1], [1, 1, 1]), 2)).toEqual([]);
    expect(problemsOf(l, round(3, [1, 1, 1], [1, 1, 0]), 2)[0]).toMatchObject({ kind: 'tricks', message: '1 trick still to hand out.' });
    expect(problemsOf(l, round(3, [1, 1, 1], [2, 1, 1]), 2)[0].message).toMatch(/1 trick too many/);
  });

  it('takes tricks lost to the Kraken off what has to add up', () => {
    expect(problemsOf(l, round(3, [1, 1, 1], [1, 1, 0], { lost: 1 }), 2)).toEqual([]);
    const without = game(sets({ kraken: false, whale: false }));
    expect(problemsOf(without, round(3, [1, 1, 1], [1, 1, 0], { lost: 1 }), 2)).toHaveLength(1);
  });

  it('lets a zero bid succeed when the Kraken eats the trick', () => {
    const r = round(3, [0, 0, 0], [0, 0, 0], { lost: 1 });
    expect(problemsOf(l, r, 0)).toEqual([]);
    expect(pts(l, r, 0, 0)).toBe(10);
  });

  it('keeps bids between 0 and the cards dealt', () => {
    expect(problemsOf(l, round(3, [4, 0, 0], [3, 0, 0]), 2, 'bids')).toHaveLength(1);
  });

  it('knows how many of each bonus card the deck has', () => {
    const bonus = [
      { ...noBonus(), black14: 1, pirates: 1 },
      { ...noBonus(), black14: 1, pirates: 1 },
      noBonus(),
    ];
    const kinds = problemsOf(l, round(3, [1, 1, 1], [1, 1, 1], { bonus }), 2).map((p) => p.message);
    expect(kinds.some((m) => m.includes('black 14'))).toBe(true);
    expect(kinds.some((m) => m.includes('Skull King'))).toBe(true);
  });

  it('wants a trick behind every bonus', () => {
    const bonus = [noBonus(), noBonus(), { ...noBonus(), colored14: 1 }];
    expect(problemsOf(l, round(3, [1, 2, 0], [1, 2, 0]), 2)).toEqual([]);
    expect(problemsOf(l, round(3, [1, 2, 0], [1, 2, 0], { bonus }), 2)[0]).toMatchObject({ kind: 'bonus', seat: 2 });
  });

  it('allows two loot alliances between different players', () => {
    expect(problemsOf(l, round(3, [1, 1, 1], [1, 1, 1], { loot: [[0, 0]] }), 2)).toHaveLength(1);
    expect(problemsOf(l, round(3, [1, 1, 1], [1, 1, 1], { loot: [[0, 1], [1, 2], [0, 2]] }), 2)).toHaveLength(1);
  });
});

describe('a whole game', () => {
  function play(l: Ledger, bids: number[], tricks: number[], extra: Partial<Round> = {}) {
    l = editDraft(l, () => round(l.names.length, bids, tricks, extra));
    return scoreDraft(toTricks(l), 5);
  }

  it('scores round by round and keeps running totals', () => {
    let l = game();
    l = play(l, [1, 0, 0], [1, 0, 0]); // 20, 10, 10
    l = play(l, [1, 1, 0], [1, 0, 1]); // 20, -10, -20
    expect(history(l).map((h) => h.totals)).toEqual([
      [20, 10, 10],
      [40, 0, -10],
    ]);
    expect(standings(l).map((s) => [s.seat, s.place])).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
    ]);
  });

  it('won’t score a round whose tricks don’t add up', () => {
    const l = game();
    expect(play(l, [1, 0, 0], [0, 0, 0]).rounds).toHaveLength(0);
  });

  it('shares a place between a tie', () => {
    let l = game();
    l = play(l, [0, 0, 0], [0, 0, 0], { lost: 1 });
    expect(standings(l).map((s) => s.place)).toEqual([1, 1, 1]);
  });

  it('ends after the last round', () => {
    let l = newLedger({ names: ['A', 'B'], firstDealer: 0, plan: 'bedtime', rules: DEFAULT_RULES });
    l = play(l, [1, 0], [1, 0]);
    expect(isOver(l)).toBe(true);
    expect(l.draft).toBeNull();
    expect(l.endedAt).toBe(5);
    expect(play(l, [1, 0], [1, 0]).rounds).toHaveLength(1);
  });

  it('puts a past round right, and the totals follow', () => {
    let l = game();
    l = play(l, [1, 0, 0], [1, 0, 0]);
    l = play(l, [1, 1, 0], [1, 0, 1]);
    l = editRound(l, 0, round(3, [0, 1, 0], [0, 1, 0]));
    expect(totalsOf(l)).toEqual([30, 10, -10]);
    // One that doesn't add up changes nothing.
    expect(editRound(l, 0, round(3, [0, 1, 0], [0, 0, 0]))).toBe(l);
  });

  it('takes back the last round to fix it', () => {
    let l = newLedger({ names: ['A', 'B'], firstDealer: 0, plan: 'bedtime', rules: DEFAULT_RULES });
    l = play(l, [1, 0], [1, 0]);
    l = undoRound(l);
    expect(l.rounds).toHaveLength(0);
    expect(l.endedAt).toBeNull();
    expect(l.draft).toMatchObject({ stage: 'tricks', round: { bids: [1, 0] } });
  });

  it('can end early with the rounds so far', () => {
    let l = game();
    expect(endNow(l)).toBe(l);
    l = play(l, [1, 0, 0], [1, 0, 0]);
    l = endNow(l, 9);
    expect(isOver(l)).toBe(true);
    expect(l.cards).toEqual([1]);
  });

  it('counts each player’s exact bids, bonuses and best round', () => {
    let l = game();
    l = play(l, [1, 0, 0], [1, 0, 0], { bonus: [{ ...noBonus(), colored14: 1 }, noBonus(), noBonus()] });
    l = play(l, [1, 1, 0], [1, 0, 1]);
    expect(statsOf(l, 0)).toEqual({ exact: 2, rounds: 2, bonus: 10, best: 30, bestRound: 0 });
  });

  it('starts a rematch with the same players and the deal moved on', () => {
    const l = rematch(game());
    expect(l.names).toEqual(['Ann', 'Ben', 'Cat']);
    expect(l.firstDealer).toBe(1);
    expect(l.plan).toBe('standard');
    expect(l.rounds).toEqual([]);
  });
});

describe('reading a saved game back', () => {
  it('reads back what it saved', () => {
    let l = game(sets({ powers: true }));
    l = editDraft(l, () => round(3, [1, 0, 0], [1, 0, 0], { wager: [10, 0, 0], loot: [[0, 1]] }));
    l = scoreDraft(toTricks(l), 3);
    expect(parseLedger(JSON.parse(JSON.stringify(l)))).toEqual(l);
  });

  it('refuses anything broken', () => {
    const good = JSON.parse(JSON.stringify(game()));
    expect(parseLedger(null)).toBeNull();
    expect(parseLedger({ ...good, v: 2 })).toBeNull();
    expect(parseLedger({ ...good, names: ['Solo'] })).toBeNull();
    expect(parseLedger({ ...good, cards: [11] })).toBeNull();
    expect(parseLedger({ ...good, rounds: [{ bids: [1] }] })).toBeNull();
    expect(parseLedger({ ...good, rules: { ...good.rules, scoring: 'golf' } })).toBeNull();
  });

  it('gives a game that lost its draft a fresh one', () => {
    const good = JSON.parse(JSON.stringify(game()));
    expect(parseLedger({ ...good, draft: null })?.draft).toEqual({ stage: 'bids', round: emptyRound(3) });
  });
});

describe('the expansion pack', () => {
  const on = game({ sets: ALL_SETS });
  const with_ = (b: Partial<ReturnType<typeof noBonus>>) => ({ bonus: [{ ...noBonus(), ...b }, noBonus(), noBonus()] });
  const made = (b: Partial<ReturnType<typeof noBonus>>) => round(3, [2, 1, 2], [2, 1, 2], with_(b));

  it('scores its 8s, 7s, First Mate Con and sea monsters, only on an exact bid', () => {
    expect(pts(on, made({ eights: 2 }), 4, 0)).toBe(50);
    expect(pts(on, made({ sevens: 1 }), 4, 0)).toBe(35);
    expect(pts(on, made({ firstMate: 1 }), 4, 0)).toBe(70);
    expect(pts(on, made({ monsters: 3 }), 4, 0)).toBe(100);
    // A missed bid keeps out the 7s' penalty as well.
    expect(pts(on, round(3, [1, 1, 3], [2, 1, 2], with_({ sevens: 4 })), 4, 0)).toBe(-10);
  });

  it('checks them against the deck: one more pirate, and one more trick nobody can win', () => {
    expect(problemsOf(on, made({ pirates: 7, sevens: 4 }), 4)).toEqual([]);
    expect(problemsOf(on, made({ sevens: 5 }), 4)).toHaveLength(1);
    expect(problemsOf(game(), made({ pirates: 7 }), 4)).toHaveLength(1);
    const lost = round(3, [1, 1, 0], [1, 1, 0], { lost: 3 });
    expect(problemsOf(on, lost, 4)).toEqual([]);
    expect(problemsOf(game(), lost, 4)).toHaveLength(1);
    // Bonuses need a trick, a 7 included.
    expect(problemsOf(on, round(3, [0, 3, 2], [0, 3, 2], with_({ sevens: 1 })), 4)).toHaveLength(1);
  });

  it('gives nothing for its 7s and 8s on a glancing blow, and half for the rest', () => {
    const rascal = game({ scoring: 'rascal', sets: ALL_SETS });
    const off = (b: Partial<ReturnType<typeof noBonus>>) => round(3, [3, 1, 1], [2, 1, 2], with_(b));
    expect(pts(rascal, made({ eights: 1 }), 4, 0)).toBe(55);
    expect(pts(rascal, made({ sevens: 1 }), 4, 0)).toBe(45);
    expect(pts(rascal, off({ eights: 1 }), 4, 0)).toBe(25);
    expect(pts(rascal, off({ sevens: 3 }), 4, 0)).toBe(25);
    expect(pts(rascal, off({ firstMate: 1, monsters: 1, eights: 1 }), 4, 0)).toBe(25 + 25);
  });

  it('adds up 7s, 8s and 14s across several players', () => {
    const bonus = [{ ...noBonus(), eights: 1, sevens: 2 }, { ...noBonus(), eights: 3, colored14: 1 }, { ...noBonus(), sevens: 2 }];
    const r = round(3, [2, 1, 1], [2, 1, 2], { bonus });
    expect(problemsOf(on, r, 4)).toEqual([]);
    expect([0, 1, 2].map((seat) => pts(on, r, 4, seat))).toEqual([35, 45, -10]);
  });

  it('deals 9 players all ten rounds, and more with smaller hands', () => {
    expect(cardCap(8)).toBe(9);
    expect(cardCap(9, ALL_SETS)).toBe(10);
    expect(cardsFor('standard', 9, [], ALL_SETS)).toEqual(PLANS.standard.cards);
    expect(cardsFor('standard', 12, [], ALL_SETS)).toEqual([1, 2, 3, 4, 5, 6, 7, 7, 7, 7]);
    const l = game({ sets: ALL_SETS }, Array.from({ length: 12 }, (_, i) => `P${i}`));
    expect(l.names).toHaveLength(12);
    expect(parseLedger(JSON.parse(JSON.stringify(l)))).toEqual(l);
    expect(parseLedger({ ...l, names: [...l.names, 'P12'] })).toBeNull();
  });
});

describe('two players and Graybeard’s ghost', () => {
  const two = () => game({}, ['Ann', 'Ben']);

  it('counts his tricks toward the cards dealt, and gives him no score', () => {
    const l = two();
    expect(problemsOf(l, round(2, [2, 0], [2, 0], { ghost: 3 }), 4)).toEqual([]);
    expect(problemsOf(l, round(2, [2, 0], [2, 0], { ghost: 2, lost: 1 }), 4)).toEqual([]);
    expect(problemsOf(l, round(2, [2, 0], [2, 0]), 4)[0].message).toMatch(/3 tricks still to hand out/);
    expect(problemsOf(l, round(2, [2, 0], [2, 0], { ghost: 4 }), 4)[0].message).toMatch(/1 trick too many/);
    expect([0, 1].map((seat) => pts(l, round(2, [2, 0], [2, 0], { ghost: 3 }), 4, seat))).toEqual([40, 50]);
  });

  it('scores a round he won outright, and keeps his tricks when it’s saved and fixed', () => {
    let l = editDraft(two(), () => round(2, [0, 1], [0, 0], { ghost: 1 }));
    l = scoreDraft(toTricks(l), 3);
    expect(totalsOf(l)).toEqual([10, -10]);
    expect(parseLedger(JSON.parse(JSON.stringify(l)))).toEqual(l);
    expect(totalsOf(editRound(l, 0, round(2, [0, 1], [0, 1])))).toEqual([10, 20]);
  });

  it('is only there with 2 players', () => {
    expect(problemsOf(game(), round(3, [1, 1, 0], [1, 1, 0], { ghost: 1 }), 2)).toHaveLength(1);
    const three = JSON.parse(JSON.stringify(game()));
    three.draft.round.ghost = 1;
    expect(parseLedger(three)).toBeNull();
    const bad = JSON.parse(JSON.stringify(two()));
    bad.draft.round.ghost = -1;
    expect(parseLedger(bad)).toBeNull();
  });

  it('reads a game saved before he had a row', () => {
    const old = JSON.parse(JSON.stringify(two()));
    delete old.draft.round.ghost;
    expect(parseLedger(old)).toEqual(two());
  });
});

describe('the cards in the deck', () => {
  it('counts the box and the expansion pack', () => {
    expect(deckSize(DEFAULT_SETS)).toBe(74);
    expect(deckSize(ALL_SETS)).toBe(74 + 19);
  });

  it('offers only the bonuses these cards can give', () => {
    expect(bonusKeysFor(game().rules)).toEqual(['colored14', 'black14', 'mermaids', 'pirates', 'skullKing']);
    expect(bonusKeysFor(game(sets({ sevensEights: true })).rules)).toContain('eights');
    expect(bonusKeysFor(game(sets({ sevensEights: true })).rules)).not.toContain('firstMate');
    // Davy Jones with no sea monsters to take earns nothing.
    expect(bonusKeysFor(game(sets({ davy: true })).rules)).toContain('monsters');
    expect(bonusKeysFor(game(sets({ davy: true, kraken: false, whale: false })).rules)).not.toContain('monsters');
  });

  it('refuses a bonus from a card that isn’t in, and more sea monsters than there are', () => {
    const with_ = (b: Partial<ReturnType<typeof noBonus>>) => round(3, [2, 1, 2], [2, 1, 2], { bonus: [{ ...noBonus(), ...b }, noBonus(), noBonus()] });
    const davy = game(sets({ davy: true }));
    expect(problemsOf(davy, with_({ monsters: 2 }), 4)).toEqual([]);
    expect(problemsOf(davy, with_({ monsters: 3 }), 4)).toHaveLength(1);
    expect(problemsOf(game(sets({ mary: true })), with_({ pirates: 7 }), 4)).toEqual([]);
    expect(problemsOf(game(sets({ firstMate: true })), with_({ pirates: 7 }), 4)).toHaveLength(1);
    // Left over from before: it's cleared when the round is scored.
    let l = editDraft(game(), () => round(3, [1, 0, 0], [1, 0, 0], { bonus: [{ ...noBonus(), eights: 2 }, noBonus(), noBonus()] }));
    l = scoreDraft(toTricks(l), 3);
    expect(totalsOf(l)[0]).toBe(20);
  });

  it('only loses tricks to cards that are in', () => {
    const none = { kraken: false, whale: false };
    expect(lostMax(game(sets(none)).rules, 5)).toBe(0);
    expect(lostMax(game(sets({ whale: false })).rules, 5)).toBe(1);
    expect(lostMax(game(sets({ ...none, plank: true })).rules, 5)).toBe(1);
    expect(lostMax(game({ sets: ALL_SETS }).rules, 10)).toBe(4);
    expect(lostMax(game({ sets: ALL_SETS }).rules, 1)).toBe(1);
  });

  it('leaves out the Wild 15, the 0/14s and Walk the Plank with 2 players', () => {
    const two = game({ sets: ALL_SETS }, ['Ann', 'Ben']).rules.sets;
    expect(two).toEqual({ ...ALL_SETS, wild15: false, zero14: false, plank: false });
  });

  it('refuses a saved game that doesn’t say which cards it has', () => {
    const good = JSON.parse(JSON.stringify(game()));
    expect(parseLedger(good)).not.toBeNull();
    expect(parseLedger({ ...good, rules: { ...good.rules, sets: undefined } })).toBeNull();
    expect(parseLedger({ ...good, rules: { ...good.rules, sets: { ...good.rules.sets, davy: 1 } } })).toBeNull();
  });
});
