/**
 * Skull King's score tracker, for the pirate trick-taking card game,
 * played with real cards at a real table. The phone only keeps the score: who bid what,
 * who took how many tricks, the bonuses, and the totals. No React.
 *
 * The scoring is the current rulebook's:
 *
 * - Classic: bid 1 or more and take exactly that many tricks for 20 a trick; miss and lose
 *   10 for every trick you were off. Bid 0 and take none for 10 × the cards dealt that
 *   round; take any and lose the same.
 * - Rascal: every bid is worth 10 × the cards dealt. Exact (a direct hit) scores it all,
 *   off by one (a glancing blow) half, off by more nothing. With Cannonball on, each
 *   player may go all in after bidding: 15 × the cards for exact, nothing otherwise.
 * - Bonuses count only on an exact bid (under Rascal, half on a glancing blow): each
 *   yellow, purple or green 14 in your tricks +10, the black 14 +20, each mermaid your
 *   pirate takes +20, each pirate your Skull King takes +30, the Skull King taken by your
 *   mermaid +40. A loot alliance pays both players 20 when both make their bids exactly
 *   (Rascal too: the publisher's FAQ says off by one earns no loot).
 * - The expansion pack adds bonuses, on the same terms: First Mate Con taken by the Skull
 *   King or a mermaid +30, and each sea monster taken with Davy Jones' Locker +20. Each of
 *   its 8s is +5 and each 7 −5, but only on an exact bid, Rascal too: its rules say "only if
 *   their bid is correct". Its 0/14s earn nothing.
 * - Rascal of Roatan's bet (an advanced pirate ability): 0, 10 or 20, won on an exact
 *   bid and lost otherwise.
 * - The Kraken destroys a trick, and a White Whale trick of only special cards is thrown
 *   away, so nobody wins those: the tricks taken add up to the cards dealt less those.
 * - With 2 players a third hand is dealt to Graybeard's ghost, who plays from it but doesn't
 *   bid or score: the tricks he takes count toward the cards dealt, and that's all.
 */

export const MIN_PLAYERS = 2;
/** The box is for 8. With the whole expansion pack 9 can play all ten rounds, and more can with smaller hands (see cardCap). */
export const MAX_PLAYERS = 12;
export const NAME_LENGTH = 16;
/** The most rounds a custom game can have, and the most cards in a hand. */
export const MAX_ROUNDS = 20;
export const MAX_CARDS = 10;
/** The cards every game uses: 56 numbers, 5 escapes, 5 pirates, the Tigress, the Skull King and 2 mermaids. */
export const CORE_CARDS = 70;
/** The most tricks one round can lose, with every card in the deck (see lostMax). */
export const MAX_LOST = 4;
/** At most two loot cards, so two alliances a round. */
export const MAX_LOOT = 2;
/** How many finished games the phone keeps. */
export const HISTORY_SIZE = 20;

export type Scoring = 'classic' | 'rascal';
export type PlanId = 'standard' | 'even' | 'brawl' | 'swift' | 'broadside' | 'whirlpool' | 'bedtime' | 'custom';
export type Wager = 0 | 10 | 20;
export const WAGERS: Wager[] = [0, 10, 20];

/** The rulebook's ways to deal the rounds, and how many cards each hand gets. */
export const PLANS: Record<Exclude<PlanId, 'custom'>, { name: string; blurb: string; cards: number[] }> = {
  standard: { name: 'Standard', blurb: '10 rounds: 1 card, then 2, up to 10.', cards: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  even: { name: 'Even Keeled', blurb: 'Two rounds each of 2, 4, 6, 8 and 10 cards.', cards: [2, 2, 4, 4, 6, 6, 8, 8, 10, 10] },
  brawl: { name: 'Skip to the Brawl', blurb: '5 rounds: 6 cards, then 7, up to 10.', cards: [6, 7, 8, 9, 10] },
  swift: { name: 'Swift-n-Salty', blurb: 'A quick 5 rounds of 5 cards.', cards: [5, 5, 5, 5, 5] },
  broadside: { name: 'Broadside Barrage', blurb: '10 rounds of 10 cards.', cards: [10, 10, 10, 10, 10, 10, 10, 10, 10, 10] },
  whirlpool: { name: 'Whirlpool', blurb: 'Two rounds each of 9, 7, 5, 3 and 1 cards.', cards: [9, 9, 7, 7, 5, 5, 3, 3, 1, 1] },
  bedtime: { name: 'Past Your Bedtime', blurb: 'One round of 1 card, then bed.', cards: [1] },
};
export const PLAN_IDS: PlanId[] = ['standard', 'even', 'brawl', 'swift', 'broadside', 'whirlpool', 'bedtime', 'custom'];

/**
 * The cards a table can play with or without. In the box: the Kraken, the White Whale, loot,
 * and the pirates' powers (no more cards, just more to do with the pirates). The rest are the
 * expansion pack's, which its rulebook says to use as many or as few of as you like.
 */
export const BOX_SETS = ['kraken', 'whale', 'loot', 'powers'] as const;
export const EXPANSION_SETS = ['firstMate', 'wild15', 'zero14', 'sevensEights', 'mary', 'plank', 'stingray', 'davy', 'volley'] as const;
export const CARD_SETS = [...BOX_SETS, ...EXPANSION_SETS] as const;
export type CardSet = (typeof CARD_SETS)[number];
export type Sets = Record<CardSet, boolean>;

/** Each set: how many cards it adds, and whether it's left out with 2 players. */
export const SET_INFO: Record<CardSet, { name: string; cards: number; notWithTwo?: boolean }> = {
  kraken: { name: 'Kraken', cards: 1 },
  whale: { name: 'White Whale', cards: 1 },
  loot: { name: 'Loot', cards: 2 },
  powers: { name: 'Pirate powers', cards: 0 },
  firstMate: { name: 'First Mate Con', cards: 1 },
  wild15: { name: 'Wild 15', cards: 1, notWithTwo: true },
  zero14: { name: '0/14s', cards: 4, notWithTwo: true },
  sevensEights: { name: 'Extra 7s and 8s', cards: 8 },
  mary: { name: 'Mary Thorne', cards: 1 },
  plank: { name: 'Walk the Plank', cards: 1, notWithTwo: true },
  stingray: { name: 'Spotted Stingray', cards: 1 },
  davy: { name: 'Davy Jones’ Locker', cards: 1 },
  volley: { name: 'The Last Volley', cards: 1 },
};

const setsWith = (on: readonly CardSet[]) => Object.fromEntries(CARD_SETS.map((k) => [k, on.includes(k)])) as Sets;
export const DEFAULT_SETS: Sets = setsWith(['kraken', 'whale', 'loot']);
export const ALL_SETS: Sets = setsWith(CARD_SETS);

/** The sets a table this size can use: with 2 players a few stay in the box. */
export const setsFor = (sets: Sets, players: number): Sets => setsWith(CARD_SETS.filter((k) => sets[k] && !(players === 2 && SET_INFO[k].notWithTwo)));
/** How many cards are in the deck. */
export const deckSize = (sets: Sets) => CARD_SETS.reduce((n, k) => n + (sets[k] ? SET_INFO[k].cards : 0), CORE_CARDS);

export interface Rules {
  scoring: Scoring;
  /** Rascal only: players may pick Cannonball after bidding. */
  cannonball: boolean;
  /** 14s and captures. */
  bonuses: boolean;
  /** Which optional cards are in the deck. They decide the bonuses, the biggest hand and the tricks nobody can win. */
  sets: Sets;
}

export const DEFAULT_RULES: Rules = { scoring: 'classic', cannonball: false, bonuses: true, sets: DEFAULT_SETS };

/** One player's bonuses in one round. */
export interface Bonus {
  /** Yellow, purple or green 14s in their tricks (3 in the deck). */
  colored14: number;
  /** The black 14 (1 in the deck). */
  black14: number;
  /** Mermaids their pirate took (2 in the deck). */
  mermaids: number;
  /** Pirates their Skull King took (5 pirates and the Tigress). */
  pirates: number;
  /** The Skull King, taken by their mermaid. */
  skullKing: number;
  /** Expansion: its 8s in their tricks (4). */
  eights: number;
  /** Expansion: its 7s in their tricks (4); these cost points. */
  sevens: number;
  /** Expansion: First Mate Con, taken by their Skull King or mermaid. */
  firstMate: number;
  /** Expansion: sea monsters taken with Davy Jones' Locker (the Kraken, White Whale and Stingray). */
  monsters: number;
}

const BASE_BONUS_KEYS = ['colored14', 'black14', 'mermaids', 'pirates', 'skullKing'] as const;
const EXPANSION_BONUS_KEYS = ['eights', 'sevens', 'firstMate', 'monsters'] as const;
export const BONUS_KEYS = [...BASE_BONUS_KEYS, ...EXPANSION_BONUS_KEYS] as const;
export type BonusKey = (typeof BONUS_KEYS)[number];
/** Each bonus: what it's worth and how many the deck has. */
export const BONUS_INFO: Record<BonusKey, { points: number; max: number; name: string; short: string }> = {
  colored14: { points: 10, max: 3, name: 'Yellow, purple or green 14', short: '14' },
  black14: { points: 20, max: 1, name: 'Black 14', short: 'Black 14' },
  mermaids: { points: 20, max: 2, name: 'Mermaid taken by your pirate', short: 'Mermaid' },
  pirates: { points: 30, max: 6, name: 'Pirate taken by your Skull King', short: 'Pirate' },
  skullKing: { points: 40, max: 1, name: 'Skull King taken by your mermaid', short: 'Skull King' },
  eights: { points: 5, max: 4, name: 'Expansion 8', short: '8' },
  sevens: { points: -5, max: 4, name: 'Expansion 7', short: '7' },
  firstMate: { points: 30, max: 1, name: 'First Mate Con taken by your Skull King or mermaid', short: 'First Mate' },
  monsters: { points: 20, max: 3, name: 'Sea monster taken with Davy Jones’ Locker', short: 'Sea monster' },
};

/** Bonuses that need an exact bid under any scoring: a glancing blow gets none of them, not half. */
export const EXACT_ONLY: readonly BonusKey[] = ['eights', 'sevens'];

const MONSTERS = ['kraken', 'whale', 'stingray'] as const;
/** How many of a bonus this game's deck has: Mary Thorne is one more pirate, and Davy Jones only takes the sea monsters that are in. */
export function bonusMax({ sets }: Rules, k: BonusKey): number {
  switch (k) {
    case 'pirates':
      return BONUS_INFO.pirates.max + (sets.mary ? 1 : 0);
    case 'eights':
    case 'sevens':
      return sets.sevensEights ? BONUS_INFO[k].max : 0;
    case 'firstMate':
      return sets.firstMate ? 1 : 0;
    case 'monsters':
      return sets.davy ? MONSTERS.filter((m) => sets[m]).length : 0;
    default:
      return BONUS_INFO[k].max;
  }
}
/** The bonuses this game's deck can give. */
export const bonusKeysFor = (rules: Rules): readonly BonusKey[] => BONUS_KEYS.filter((k) => bonusMax(rules, k) > 0);
/**
 * The most tricks nobody can win in a round of this many cards: one for the Kraken, one each
 * for the White Whale and the Stingray (a trick of only special cards), and one filled with
 * the expansion's cards that can't win.
 */
export const lostMax = ({ sets }: Rules, cards: number) => Math.min(MONSTERS.filter((m) => sets[m]).length + (sets.plank || sets.davy || sets.volley ? 1 : 0), cards);

export const noBonus = (): Bonus => ({ colored14: 0, black14: 0, mermaids: 0, pirates: 0, skullKing: 0, eights: 0, sevens: 0, firstMate: 0, monsters: 0 });

/** Who plays the third hand when there are only 2 players. */
export const GHOST = 'Graybeard';
/** Whether this many players deal a hand to Graybeard's ghost. */
export const hasGhost = (players: number) => players === 2;

/** One round as entered: everything per seat is in seat order. */
export interface Round {
  bids: number[];
  tricks: number[];
  /** Tricks nobody won (the Kraken, a White Whale trick of only specials). */
  lost: number;
  /** With 2 players: tricks Graybeard's ghost won. He has no bid and no score. */
  ghost: number;
  bonus: Bonus[];
  /** Loot alliances: two seats each. */
  loot: [number, number][];
  wager: Wager[];
  /** Rascal: who went Cannonball. */
  cannon: boolean[];
}

export interface Ledger {
  v: 1;
  id: string;
  startedAt: number;
  endedAt: number | null;
  names: string[];
  /** The seat that deals round 1; the deal passes left (the next seat) each round. */
  firstDealer: number;
  plan: PlanId;
  /** Cards dealt in each round, in order: the plan, fitted to the players. */
  cards: number[];
  rules: Rules;
  /** Rounds scored so far. */
  rounds: Round[];
  /** The round being entered now, if any. */
  draft: { stage: 'bids' | 'tricks'; round: Round } | null;
}

/* ---------- Setting up ---------- */

/** The most cards each player can get with this many at the table. */
export const cardCap = (players: number, sets: Sets = DEFAULT_SETS) => Math.max(1, Math.min(MAX_CARDS, Math.floor(deckSize(setsFor(sets, players)) / Math.max(1, players))));

/** A plan's cards for this many players: with too many for the deck, the big rounds repeat the most everyone can get. */
export function cardsFor(plan: PlanId, players: number, custom: number[] = [], sets: Sets = DEFAULT_SETS): number[] {
  const cap = cardCap(players, sets);
  const cards = plan === 'custom' ? custom : PLANS[plan].cards;
  return cards.slice(0, MAX_ROUNDS).map((c) => Math.max(1, Math.min(cap, Math.round(c) || 1)));
}

export const cleanName = (name: string, seat: number) => name.trim().slice(0, NAME_LENGTH) || `Player ${seat + 1}`;

export function emptyRound(players: number): Round {
  return {
    bids: Array(players).fill(0),
    tricks: Array(players).fill(0),
    lost: 0,
    ghost: 0,
    bonus: Array.from({ length: players }, noBonus),
    loot: [],
    wager: Array(players).fill(0),
    cannon: Array(players).fill(false),
  };
}

export function newLedger(opts: { names: string[]; firstDealer: number; plan: PlanId; custom?: number[]; rules: Rules; now?: number; id?: string }): Ledger {
  const names = opts.names.slice(0, MAX_PLAYERS).map(cleanName);
  if (names.length < MIN_PLAYERS) throw new Error(`Skull King needs at least ${MIN_PLAYERS} players.`);
  const cards = cardsFor(opts.plan, names.length, opts.custom, opts.rules.sets);
  if (cards.length === 0) throw new Error('A game needs at least one round.');
  const rules = { ...opts.rules, cannonball: opts.rules.scoring === 'rascal' && opts.rules.cannonball, sets: setsFor(opts.rules.sets, names.length) };
  return {
    v: 1,
    id: opts.id ?? Math.random().toString(36).slice(2, 10),
    startedAt: opts.now ?? Date.now(),
    endedAt: null,
    names,
    firstDealer: ((opts.firstDealer % names.length) + names.length) % names.length,
    plan: opts.plan,
    cards,
    rules,
    rounds: [],
    draft: { stage: 'bids', round: emptyRound(names.length) },
  };
}

/** The same players and rules again, the deal moving on one seat. */
export const rematch = (l: Ledger, now?: number): Ledger => ({
  ...newLedger({ names: l.names, firstDealer: l.firstDealer + 1, plan: 'custom', custom: l.cards, rules: l.rules, now }),
  plan: l.plan,
});

/* ---------- Whose turn ---------- */

export const dealerOf = (l: Ledger, round: number) => (l.firstDealer + round) % l.names.length;
/** The player on the dealer's left leads the first trick. */
export const leaderOf = (l: Ledger, round: number) => (dealerOf(l, round) + 1) % l.names.length;
/** The round being entered or the next to be (0-based). */
export const currentRound = (l: Ledger) => l.rounds.length;
export const isOver = (l: Ledger) => l.rounds.length >= l.cards.length;

/* ---------- Scoring ---------- */

export type Hit = 'exact' | 'glance' | 'miss';

export interface SeatScore {
  hit: Hit;
  /** Points for the bid itself. */
  base: number;
  /** 14s and captures. */
  bonus: number;
  loot: number;
  wager: number;
  total: number;
}

const bonusPoints = (b: Bonus, hit: Hit) => BONUS_KEYS.reduce((sum, k) => sum + b[k] * BONUS_INFO[k].points * (EXACT_ONLY.includes(k) && hit !== 'exact' ? 0 : shareOf(hit)), 0);

/** How a seat's bid went: exact, off by one (which only Rascal grapeshot rewards) or a miss. */
function hitOf(l: Ledger, round: Round, seat: number): Hit {
  const off = Math.abs(round.bids[seat] - round.tricks[seat]);
  if (off === 0) return 'exact';
  if (off === 1 && l.rules.scoring === 'rascal' && !(l.rules.cannonball && round.cannon[seat])) return 'glance';
  return 'miss';
}

/** The share of potential points (and bonuses) a hit earns. */
const shareOf = (hit: Hit) => (hit === 'exact' ? 1 : hit === 'glance' ? 0.5 : 0);

export function scoreSeat(l: Ledger, round: Round, index: number, seat: number): SeatScore {
  const cards = l.cards[index];
  const bid = round.bids[seat];
  const tricks = round.tricks[seat];
  const hit = hitOf(l, round, seat);
  let base: number;
  if (l.rules.scoring === 'classic') {
    if (bid === 0) base = tricks === 0 ? 10 * cards : -10 * cards;
    else base = tricks === bid ? 20 * bid : -10 * Math.abs(tricks - bid);
  } else if (round.cannon[seat] && l.rules.cannonball) {
    base = hit === 'exact' ? 15 * cards : 0;
  } else {
    base = 10 * cards * shareOf(hit);
  }
  const bonus = l.rules.bonuses ? bonusPoints(round.bonus[seat], hit) : 0;
  let loot = 0;
  if (l.rules.sets.loot)
    for (const [a, b] of round.loot) {
      if (a !== seat && b !== seat) continue;
      const partner = a === seat ? b : a;
      if (hit === 'exact' && hitOf(l, round, partner) === 'exact') loot += 20;
    }
  const w = l.rules.sets.powers ? round.wager[seat] : 0;
  const wager = w === 0 ? 0 : hit === 'exact' ? w : -w;
  return { hit, base, bonus, loot, wager, total: base + bonus + loot + wager };
}

export const scoreRound = (l: Ledger, round: Round, index: number): SeatScore[] => l.names.map((_, seat) => scoreSeat(l, round, index, seat));

/** Every scored round's points for each seat, and the running totals after each. */
export function history(l: Ledger): { scores: SeatScore[]; totals: number[] }[] {
  const running = l.names.map(() => 0);
  return l.rounds.map((round, i) => {
    const scores = scoreRound(l, round, i);
    scores.forEach((s, seat) => (running[seat] += s.total));
    return { scores, totals: [...running] };
  });
}

export const totalsOf = (l: Ledger): number[] => history(l).at(-1)?.totals ?? l.names.map(() => 0);

/** The seats from first place to last; ties share a place. */
export function standings(l: Ledger): { seat: number; total: number; place: number }[] {
  const totals = totalsOf(l);
  const order = totals.map((total, seat) => ({ seat, total })).sort((a, b) => b.total - a.total || a.seat - b.seat);
  return order.map((r) => ({ ...r, place: 1 + order.filter((o) => o.total > r.total).length }));
}

/** A seat's game in numbers, for the final standings. */
export function statsOf(l: Ledger, seat: number): { exact: number; rounds: number; bonus: number; best: number; bestRound: number } {
  let exact = 0;
  let bonus = 0;
  let best = -Infinity;
  let bestRound = 0;
  history(l).forEach(({ scores }, i) => {
    const s = scores[seat];
    if (s.hit === 'exact') exact++;
    bonus += s.bonus + s.loot;
    if (s.total > best) {
      best = s.total;
      bestRound = i;
    }
  });
  return { exact, rounds: l.rounds.length, bonus, best: Number.isFinite(best) ? best : 0, bestRound };
}

/* ---------- Checking a round ---------- */

export interface Problem {
  /** `tricks` blocks scoring until the tricks add up; the rest block it too, but are about one seat or the deck. */
  kind: 'bids' | 'tricks' | 'bonus' | 'loot';
  seat?: number;
  message: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Everything that makes a round impossible as entered. An empty list means it can be scored. */
export function problemsOf(l: Ledger, round: Round, index: number, stage: 'bids' | 'tricks' = 'tricks'): Problem[] {
  const cards = l.cards[index];
  const out: Problem[] = [];
  round.bids.forEach((b, seat) => {
    if (!Number.isInteger(b) || b < 0 || b > cards) out.push({ kind: 'bids', seat, message: `${l.names[seat]}’s bid has to be 0 to ${cards}.` });
  });
  if (stage === 'bids') return out;
  const ghost = hasGhost(l.names.length) ? round.ghost : 0;
  const taken = round.tricks.reduce((a, b) => a + b, 0) + ghost;
  const lost = round.lost;
  const want = cards - lost;
  const most = lostMax(l.rules, cards);
  if (lost > most) out.push({ kind: 'tricks', message: most === 0 ? 'With these cards, somebody wins every trick.' : `At most ${plural(most, 'trick')} can go to nobody.` });
  else if (taken !== want) {
    const lostNote = lost ? ` (${cards} cards, ${lost} lost)` : '';
    out.push({
      kind: 'tricks',
      message: taken < want ? `${plural(want - taken, 'trick')} still to hand out${lostNote}.` : `${plural(taken - want, 'trick')} too many: there were only ${want}${lostNote}.`,
    });
  }
  if (l.rules.bonuses) {
    for (const k of bonusKeysFor(l.rules)) {
      const sum = round.bonus.reduce((a, b) => a + b[k], 0);
      const max = bonusMax(l.rules, k);
      if (sum > max) out.push({ kind: 'bonus', message: `There ${max === 1 ? 'is only 1' : `are only ${max}`} in the deck: ${BONUS_INFO[k].name.toLowerCase()} (${sum} entered).` });
    }
    if (round.bonus.filter((b) => b.pirates > 0).length > 1) out.push({ kind: 'bonus', message: 'Only one player can have the Skull King, so only one can capture pirates with it.' });
    round.bonus.forEach((b, seat) => {
      if (round.tricks[seat] === 0 && BONUS_KEYS.some((k) => b[k] > 0)) out.push({ kind: 'bonus', seat, message: `${l.names[seat]} has bonuses but no tricks: bonuses come from tricks won.` });
    });
  }
  if (l.rules.sets.loot) {
    if (round.loot.length > MAX_LOOT) out.push({ kind: 'loot', message: `There are only ${MAX_LOOT} loot cards.` });
    round.loot.forEach(([a, b]) => {
      if (a === b || a < 0 || b < 0 || a >= l.names.length || b >= l.names.length) out.push({ kind: 'loot', message: 'A loot alliance is between two different players.' });
    });
  }
  return out;
}

/* ---------- Changing the ledger ---------- */

/** The draft with a change made to it. */
export function editDraft(l: Ledger, change: (r: Round) => Round): Ledger {
  if (!l.draft) return l;
  return { ...l, draft: { ...l.draft, round: change(l.draft.round) } };
}

export function toTricks(l: Ledger): Ledger {
  if (!l.draft || problemsOf(l, l.draft.round, currentRound(l), 'bids').length) return l;
  return { ...l, draft: { ...l.draft, stage: 'tricks' } };
}

export function toBids(l: Ledger): Ledger {
  return l.draft ? { ...l, draft: { ...l.draft, stage: 'bids' } } : l;
}

/** Scores the draft, if it adds up, and starts the next round (or ends the game). */
export function scoreDraft(l: Ledger, now = Date.now()): Ledger {
  if (!l.draft || isOver(l) || problemsOf(l, l.draft.round, currentRound(l)).length) return l;
  const rounds = [...l.rounds, tidy(l, l.draft.round)];
  const over = rounds.length >= l.cards.length;
  return { ...l, rounds, draft: over ? null : { stage: 'bids', round: emptyRound(l.names.length) }, endedAt: over ? now : null };
}

/** A round with what the rules don't use cleared out, so it scores the same whatever was left in it. */
function tidy(l: Ledger, r: Round): Round {
  const n = l.names.length;
  const keys = bonusKeysFor(l.rules);
  return {
    bids: r.bids.slice(0, n),
    tricks: r.tricks.slice(0, n),
    lost: r.lost,
    ghost: hasGhost(n) ? r.ghost : 0,
    bonus: l.rules.bonuses ? r.bonus.slice(0, n).map((b) => Object.fromEntries(BONUS_KEYS.map((k) => [k, keys.includes(k) ? b[k] : 0])) as unknown as Bonus) : Array.from({ length: n }, noBonus),
    loot: l.rules.sets.loot ? r.loot : [],
    wager: l.rules.sets.powers ? r.wager.slice(0, n) : Array(n).fill(0),
    cannon: l.rules.cannonball ? r.cannon.slice(0, n) : Array(n).fill(false),
  };
}

/** Puts a past round right; refused (the same ledger) if the new one doesn't add up. */
export function editRound(l: Ledger, index: number, round: Round): Ledger {
  if (index < 0 || index >= l.rounds.length || problemsOf(l, round, index).length) return l;
  const rounds = l.rounds.map((r, i) => (i === index ? tidy(l, round) : r));
  return { ...l, rounds };
}

/** Takes back the last scored round: it becomes the draft again, at its tricks. */
export function undoRound(l: Ledger): Ledger {
  const last = l.rounds.at(-1);
  if (!last) return l;
  return { ...l, rounds: l.rounds.slice(0, -1), draft: { stage: 'tricks', round: last }, endedAt: null };
}

/** Ends the game now, with the rounds scored so far. */
export function endNow(l: Ledger, now = Date.now()): Ledger {
  if (l.rounds.length === 0) return l;
  return { ...l, cards: l.cards.slice(0, l.rounds.length), draft: null, endedAt: now };
}

export const rename = (l: Ledger, names: string[]): Ledger => ({ ...l, names: l.names.map((old, i) => cleanName(names[i] ?? old, i)) });

/* ---------- Reading a saved one back ---------- */

const int = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const ints = (v: unknown, n: number, min: number, max: number) => Array.isArray(v) && v.length === n && v.every((x) => int(x, min, max));

function parseRound(raw: unknown, n: number): Round | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!ints(r.bids, n, 0, MAX_CARDS) || !ints(r.tricks, n, 0, MAX_CARDS) || !int(r.lost, 0, MAX_LOST)) return null;
  // Games saved before Graybeard had a row don't have it.
  const ghost = r.ghost ?? 0;
  if (!int(ghost, 0, hasGhost(n) ? MAX_CARDS : 0)) return null;
  if (!Array.isArray(r.bonus) || r.bonus.length !== n) return null;
  const bonus: Bonus[] = [];
  for (const b of r.bonus) {
    if (!b || typeof b !== 'object') return null;
    const one = noBonus();
    for (const k of BONUS_KEYS) {
      const v = (b as Record<string, unknown>)[k] ?? 0;
      if (!int(v, 0, BONUS_INFO[k].max + 1)) return null;
      one[k] = v as number;
    }
    bonus.push(one);
  }
  if (!Array.isArray(r.loot) || r.loot.length > MAX_LOOT || !r.loot.every((p) => ints(p, 2, 0, n - 1))) return null;
  if (!Array.isArray(r.wager) || r.wager.length !== n || !r.wager.every((w) => WAGERS.includes(w as Wager))) return null;
  if (!Array.isArray(r.cannon) || r.cannon.length !== n || !r.cannon.every((c) => typeof c === 'boolean')) return null;
  return { bids: r.bids as number[], tricks: r.tricks as number[], lost: r.lost as number, ghost: ghost as number, bonus, loot: r.loot as [number, number][], wager: r.wager as Wager[], cannon: r.cannon as boolean[] };
}

export function parseLedger(raw: unknown): Ledger | null {
  if (!raw || typeof raw !== 'object') return null;
  const l = raw as Record<string, unknown>;
  if (l.v !== 1 || typeof l.id !== 'string' || typeof l.startedAt !== 'number') return null;
  if (!Array.isArray(l.names) || l.names.length < MIN_PLAYERS || l.names.length > MAX_PLAYERS || !l.names.every((s) => typeof s === 'string')) return null;
  const n = l.names.length;
  if (!int(l.firstDealer, 0, n - 1) || !PLAN_IDS.includes(l.plan as PlanId)) return null;
  if (!Array.isArray(l.cards) || l.cards.length < 1 || l.cards.length > MAX_ROUNDS || !l.cards.every((c) => int(c, 1, MAX_CARDS))) return null;
  const rules = l.rules as Rules | undefined;
  if (!rules || (rules.scoring !== 'classic' && rules.scoring !== 'rascal')) return null;
  if (typeof rules.cannonball !== 'boolean' || typeof rules.bonuses !== 'boolean') return null;
  const sets = rules.sets as Partial<Sets> | undefined;
  if (!sets || typeof sets !== 'object' || !CARD_SETS.every((k) => typeof sets[k] === 'boolean')) return null;
  if (!Array.isArray(l.rounds) || l.rounds.length > (l.cards as number[]).length) return null;
  const rounds: Round[] = [];
  for (const r of l.rounds) {
    const round = parseRound(r, n);
    if (!round) return null;
    rounds.push(round);
  }
  let draft: Ledger['draft'] = null;
  if (l.draft) {
    const d = l.draft as Record<string, unknown>;
    const round = parseRound(d.round, n);
    if (!round || (d.stage !== 'bids' && d.stage !== 'tricks')) return null;
    draft = { stage: d.stage, round };
  }
  const over = rounds.length >= (l.cards as number[]).length;
  if (!over && !draft) draft = { stage: 'bids', round: emptyRound(n) };
  return {
    v: 1,
    id: l.id,
    startedAt: l.startedAt,
    endedAt: over ? (typeof l.endedAt === 'number' ? l.endedAt : l.startedAt) : null,
    names: (l.names as string[]).map((s, i) => cleanName(s, i)),
    firstDealer: l.firstDealer as number,
    plan: l.plan as PlanId,
    cards: l.cards as number[],
    rules: { scoring: rules.scoring, cannonball: rules.cannonball, bonuses: rules.bonuses, sets: setsWith(CARD_SETS.filter((k) => sets[k])) },
    rounds,
    draft: over ? null : draft,
  };
}
