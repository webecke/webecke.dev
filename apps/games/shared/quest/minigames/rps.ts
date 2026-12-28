/**
 * Rock Paper Scissors (docs/quest.md, "Minigames"): a knockout. Everyone is paired off and
 * each pair plays best of 3; the winners play the winners, round after round, until one is
 * left. As a duel it's one best of 3.
 *
 * - **A throw:** both pick Rock, Paper or Scissors on their phone, secret until both have
 *   (or the throw clock ends: whoever hasn't picked gets one at random). Rock beats
 *   Scissors, Scissors beats Paper, Paper beats Rock. A tie doesn't count: throw again, up
 *   to `RPS_MAX_TIES` times in a game, then a coin toss settles it, so a match always ends.
 * - **A round:** every pair plays at once, each at its own pace; the next round starts
 *   once every pair is done. An odd one out gets a bye (at random, never the same person
 *   two rounds running when someone else could have it).
 * - **Places:** the winner first, then by the round each went out in (later is better),
 *   then by games won in the match they lost; the rest share.
 * - **Half against half** there's no knockout: one best of 3 for everyone, each red against
 *   blue (kits/pairs.ts). The computer plays the odd one out's match for the smaller side.
 * - **Leaving:** whoever's left in the match goes through.
 * - **Secrets:** no view carries a pick before both are in: only who has picked. Your
 *   own pick comes back to you alone, so your phone shows it.
 *
 * A lone player (The Library) plays the computer (`RPS_COMPUTER`), who picks at random
 * the moment each throw opens. No React.
 */
import { asHalves, rankBy, sidePlaces, type Minigame } from '../minigame';
import { decide, leavePairs, pairOff, pairsView, settleMatch, sideGone, type Pairs, type PairsView } from '../kits/pairs';

export const HANDS = ['rock', 'paper', 'scissors'] as const;
export type Hand = (typeof HANDS)[number];

/** Who each hand beats. */
export const BEATS: Record<Hand, Hand> = { rock: 'scissors', paper: 'rock', scissors: 'paper' };

/** The pairs, shown before a round's first throw. */
export const RPS_ROUND_MS = 3_000;
/** The throw clock. */
export const RPS_THROW_MS = 5_000;
/** Both hands shown, before the next throw. */
export const RPS_REVEAL_MS = 2_600;
/** After a round's last match: who goes through. */
export const RPS_THROUGH_MS = 3_500;
/** The winner, before the places. */
export const RPS_CHAMP_MS = 4_500;
/** First to this many games wins the match (best of 3). */
export const RPS_TO_WIN = 2;
/** Tied throws in one game before a coin toss settles it. */
export const RPS_MAX_TIES = 3;

/** The computer, for a lone player. */
export const RPS_COMPUTER = 'rps:computer';

export interface RpsThrow {
  hands: [Hand, Hand];
  /** Which side won it, or null for a tie. */
  win: 0 | 1 | null;
  /** Picked at random for someone out of time (or the computer's). */
  auto: [boolean, boolean];
  /** Tied once too often: a coin toss gave the game to `win`. */
  coin?: true;
}

export interface RpsMatch {
  seats: [string, string];
  wins: [number, number];
  phase: 'pick' | 'reveal' | 'over';
  /** This throw's picks: secret until both are in. */
  picks: [Hand | null, Hand | null];
  /** Every throw shown so far. */
  throws: RpsThrow[];
  /** Ties in the game being played. */
  ties: number;
  /** When the throw clock ends ('pick') or the reveal does ('reveal'). */
  until: number;
  winner: string | null;
  /** Someone left: the other went through. */
  left: string | null;
}

export interface RpsRound {
  matches: RpsMatch[];
  bye: string | null;
}

export interface RpsData {
  /** Everyone playing (anyone who left is gone). */
  players: string[];
  /** The bracket so far; the last is the round on now. */
  rounds: RpsRound[];
  /** The round each went out in, and the games they won in the match they lost. */
  out: Record<string, { round: number; games: number }>;
  phase: 'round' | 'play' | 'through' | 'shown' | 'done';
  /** When 'round', 'through' or 'shown' ends. */
  until: number;
  champion: string | null;
  /** Half against half: a match for each of the one round's, in order, red's player in seat 0. */
  pairs?: Pairs;
}

export type RpsMessage = { t: 'pick'; hand: Hand };

export interface RpsMatchView {
  seats: [string, string];
  wins: [number, number];
  phase: RpsMatch['phase'];
  /** Who has picked this throw: never what. */
  picked: [boolean, boolean];
  throws: RpsThrow[];
  /** ms left on the throw clock, while picking. */
  endsIn: number | null;
  winner: string | null;
  left: string | null;
}

export interface RpsStage {
  label: string;
  players: number;
}

export interface RpsView {
  phase: RpsData['phase'];
  /** The round on now (0 is the first), and the way there and on: each round's name and size, then the winner. */
  round: number;
  stages: RpsStage[];
  matches: RpsMatchView[];
  bye: string | null;
  /** Still in: not beaten (in a match not lost yet, or the bye). */
  in: string[];
  /** Out, the latest first. */
  out: { seat: string; round: number }[];
  /** Your match this round, or null (a bye, out, or watching). */
  mine: number | null;
  /** Your side in it. */
  side: 0 | 1 | null;
  /** Your own pick this throw, to you alone. */
  pick: Hand | null;
  champion: string | null;
  /** ms until 'round', 'through' or 'shown' ends. */
  endsIn: number;
  /** Half against half: the sides, and the matches each has won. */
  pairs?: PairsView;
}

/** What a round is called, by how many are in it. */
export function stageLabel(players: number, round: number): string {
  if (players <= 2) return 'Final';
  if (players <= 4) return 'Semi-final';
  return `Round ${round + 1}`;
}

/** The side that wins a throw, or null for a tie. */
export function throwWinner(a: Hand, b: Hand): 0 | 1 | null {
  if (a === b) return null;
  return BEATS[a] === b ? 0 : 1;
}

const pickAt = (rand: () => number): Hand => HANDS[Math.min(2, Math.floor(rand() * 3))]!;
const current = (d: RpsData): RpsRound => d.rounds.at(-1)!;
const matchOf = (r: RpsRound, seat: string) => r.matches.findIndex((m) => m.seats.includes(seat));

/** A throw opens: the clock starts, and the computer picks. */
function open(m: RpsMatch, now: number, rand: () => number): RpsMatch {
  const picks: [Hand | null, Hand | null] = [null, null];
  m.seats.forEach((s, i) => s === RPS_COMPUTER && (picks[i] = pickAt(rand)));
  return { ...m, phase: 'pick', picks, until: now + RPS_THROW_MS };
}

/** Both picks are in (or the clock ran out): show them. */
function reveal(m: RpsMatch, now: number, rand: () => number): RpsMatch {
  const auto: [boolean, boolean] = [m.picks[0] === null || m.seats[0] === RPS_COMPUTER, m.picks[1] === null || m.seats[1] === RPS_COMPUTER];
  const hands: [Hand, Hand] = [m.picks[0] ?? pickAt(rand), m.picks[1] ?? pickAt(rand)];
  let win = throwWinner(hands[0], hands[1]);
  let coin: true | undefined;
  let ties = m.ties;
  if (win === null) {
    if (ties >= RPS_MAX_TIES) {
      win = rand() < 0.5 ? 0 : 1;
      coin = true;
    } else ties++;
  }
  const wins: [number, number] = [...m.wins];
  if (win !== null) {
    wins[win]++;
    ties = 0;
  }
  const t: RpsThrow = { hands, win, auto, ...(coin ? { coin } : {}) };
  return { ...m, phase: 'reveal', picks: [null, null], throws: [...m.throws, t], wins, ties, until: now + RPS_REVEAL_MS };
}

/** The reveal is over: the match is won, or the next throw opens. */
function afterReveal(m: RpsMatch, now: number, rand: () => number): RpsMatch {
  const w = m.wins[0] >= RPS_TO_WIN ? 0 : m.wins[1] >= RPS_TO_WIN ? 1 : null;
  if (w !== null) return { ...m, phase: 'over', winner: m.seats[w] };
  return open(m, now, rand);
}

const newMatch = (a: string, b: string): RpsMatch => ({ seats: [a, b], wins: [0, 0], phase: 'pick', picks: [null, null], throws: [], ties: 0, until: 0, winner: null, left: null });

/** A round of these players: an odd one out gets a bye (not `lastBye` again if anyone else can), the rest pair off in order. */
function pairUp(seats: string[], lastBye: string | null, rand: () => number): RpsRound {
  const keys = [...seats];
  let bye: string | null = null;
  if (keys.length === 1) keys.push(RPS_COMPUTER);
  else if (keys.length % 2 === 1) {
    const pool = keys.filter((k) => k !== lastBye);
    bye = pool[Math.floor(rand() * pool.length)]!;
    keys.splice(keys.indexOf(bye), 1);
  }
  const matches: RpsMatch[] = [];
  for (let i = 0; i < keys.length; i += 2) matches.push(newMatch(keys[i]!, keys[i + 1]!));
  return { matches, bye };
}

/** Who goes on from a round: its winners in match order, then the bye. */
function through(r: RpsRound, players: string[]): string[] {
  const on = r.matches.map((m) => m.winner).filter((k): k is string => k !== null);
  if (r.bye) on.push(r.bye);
  return on.filter((k) => k === RPS_COMPUTER || players.includes(k));
}

/** A match is over: the loser goes out, with the games they won. */
function knockOut(d: RpsData, m: RpsMatch): RpsData {
  if (m.phase !== 'over') return d;
  const round = d.rounds.length - 1;
  const out = { ...d.out };
  m.seats.forEach((s, i) => {
    if (s !== m.winner && s !== RPS_COMPUTER && d.players.includes(s) && !out[s]) out[s] = { round, games: m.wins[i]! };
  });
  return { ...d, out };
}

/** Every match done: the next round, or the winner. */
function settle(d: RpsData, now: number, rand: () => number): RpsData {
  if (d.pairs && !d.pairs.won && sideGone(d.pairs)) return { ...d, phase: 'shown', until: now + RPS_CHAMP_MS, pairs: decide(d.pairs, rand) };
  if (d.phase !== 'play') return d;
  const r = current(d);
  if (r.matches.some((m) => m.phase !== 'over')) return d;
  if (d.pairs) return { ...d, phase: 'shown', until: now + RPS_CHAMP_MS, pairs: decide(d.pairs, rand) };
  const on = through(r, d.players);
  if (on.length <= 1) {
    const champion = on[0] ?? null;
    return { ...d, phase: 'shown', until: now + RPS_CHAMP_MS, champion };
  }
  return { ...d, phase: 'through', until: now + RPS_THROUGH_MS };
}

/** Sets match `i` of the round on now. */
function withMatch(d: RpsData, i: number, m: RpsMatch): RpsData {
  const r = current(d);
  const rounds = [...d.rounds.slice(0, -1), { ...r, matches: r.matches.map((x, j) => (j === i ? m : x)) }];
  // Half against half, a match won is one for their side, and nobody's out.
  if (d.pairs) return { ...d, rounds, ...(m.phase === 'over' && { pairs: settleMatch(d.pairs, i, m.winner === m.seats[0] ? 'a' : 'b', m.until) }) };
  return knockOut({ ...d, rounds }, m);
}

/** The round's matches all open their first throw. */
function play(d: RpsData, now: number, rand: () => number): RpsData {
  const r = current(d);
  const rounds = [...d.rounds.slice(0, -1), { ...r, matches: r.matches.map((m) => (m.phase === 'over' ? m : open(m, now, rand))) }];
  return settle({ ...d, phase: 'play', rounds }, now, rand);
}

/** Ranks every player: the winner, then later rounds out, then games won. */
function standing(d: RpsData, k: string): [number, number] {
  if (k === d.champion) return [Infinity, 0];
  const o = d.out[k];
  return o ? [o.round, o.games] : [d.rounds.length, 0];
}

const game: Minigame<RpsData, RpsMessage> = {
  id: 'rps',
  name: 'Rock Paper Scissors',
  how: 'Best of 3, in pairs. Win and you play another winner, until one is left.',
  controls: 'Tap Rock, Paper or Scissors',
  tips: [
    'Rock beats Scissors, Scissors beats Paper, and Paper beats Rock.',
    'You have 5 seconds to pick. Out of time, it picks for you at random.',
    'A tie doesn’t count: throw again. After 3 ties in a row, a coin toss decides.',
    'Nobody sees your pick until you’ve both picked.',
    'Go out later and you place higher. Games won break a tie.',
  ],
  // One is enough (The Library): they play the computer.
  players: { min: 1, max: 24 },
  round: true,
  duel: true,
  runsOn: 'server',

  start(players, ctx, sides) {
    if (sides) {
      const pairs = pairOff(sides, ctx.rand);
      return {
        players: players.map((p) => p.key),
        rounds: [{ matches: pairs.matches.map((m) => newMatch(m.a ?? RPS_COMPUTER, m.b ?? RPS_COMPUTER)), bye: null }],
        out: {},
        phase: 'round',
        until: ctx.now.getTime() + RPS_ROUND_MS,
        champion: null,
        pairs,
      };
    }
    const keys = players.map((p) => p.key);
    // Shuffle, so who meets whom is down to chance.
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.rand() * (i + 1));
      [keys[i], keys[j]] = [keys[j]!, keys[i]!];
    }
    return {
      players: players.map((p) => p.key),
      rounds: [pairUp(keys, null, ctx.rand)],
      out: {},
      phase: 'round',
      until: ctx.now.getTime() + RPS_ROUND_MS,
      champion: null,
    };
  },

  parse(raw) {
    const m = raw as { t?: unknown; hand?: unknown };
    return m?.t === 'pick' && HANDS.includes(m.hand as Hand) ? { t: 'pick', hand: m.hand as Hand } : null;
  },

  apply(d, seat, msg, ctx) {
    if (!d.players.includes(seat)) return { error: 'You’re not in this one.' };
    // A tap between throws, a second tap, or one from someone with a bye or out: let go quietly.
    if (d.phase !== 'play') return { data: d };
    const r = current(d);
    const i = matchOf(r, seat);
    const m = r.matches[i];
    if (!m || m.phase !== 'pick') return { data: d };
    const side = m.seats.indexOf(seat) as 0 | 1;
    if (m.picks[side] !== null) return { data: d };
    const picks: [Hand | null, Hand | null] = [...m.picks];
    picks[side] = msg.hand;
    const now = ctx.now.getTime();
    const next = picks[0] && picks[1] ? reveal({ ...m, picks }, now, ctx.rand) : { ...m, picks };
    return { data: withMatch(d, i, next) };
  },

  leave(d, seat, ctx) {
    if (!d.players.includes(seat)) return d;
    const now = ctx.now.getTime();
    let next: RpsData = { ...d, players: d.players.filter((k) => k !== seat) };
    const { [seat]: _, ...out } = next.out;
    next.out = out;
    if (d.pairs) next.pairs = { ...leavePairs(d.pairs, seat), matches: d.pairs.matches };
    if (d.phase === 'shown' || d.phase === 'done') return { ...next, champion: next.champion === seat ? null : next.champion };
    const r = current(next);
    if (r.bye === seat) next = { ...next, rounds: [...next.rounds.slice(0, -1), { ...r, bye: null }] };
    const i = matchOf(r, seat);
    const m = r.matches[i];
    if (m && m.phase !== 'over') {
      const other = m.seats.find((s) => s !== seat)!;
      // The other one goes through, unless they've gone too.
      const winner = other === RPS_COMPUTER || next.players.includes(other) ? other : null;
      next = withMatch(next, i, { ...m, phase: 'over', picks: [null, null], winner, left: seat, ...(d.pairs && { until: now }) });
    } else if (m && m.winner === seat && !d.pairs) {
      // Gone after winning: nobody goes on from this match.
      next = withMatch(next, i, { ...m, winner: null, left: seat });
    }
    return settle(next, now, ctx.rand);
  },

  deadline(d) {
    if (d.phase === 'done') return null;
    if (d.phase !== 'play') return d.until;
    const dues = current(d)
      .matches.filter((m) => m.phase !== 'over')
      .map((m) => m.until);
    return dues.length ? Math.min(...dues) : null;
  },

  timeout(d, ctx) {
    const now = ctx.now.getTime();
    if (d.phase === 'done') return null;
    if (d.phase !== 'play') {
      if (now < d.until) return null;
      if (d.phase === 'round') return play(d, now, ctx.rand);
      if (d.phase === 'shown') return { ...d, phase: 'done' };
      // 'through': the next round, its pairs in the order their matches were.
      const r = current(d);
      const next = { ...d, rounds: [...d.rounds, pairUp(through(r, d.players), r.bye, ctx.rand)], phase: 'round' as const, until: now + RPS_ROUND_MS };
      return next;
    }
    let next = d;
    current(d).matches.forEach((m, i) => {
      if (m.phase === 'over' || now < m.until) return;
      next = withMatch(next, i, m.phase === 'pick' ? reveal(m, now, ctx.rand) : afterReveal(m, now, ctx.rand));
    });
    return next === d ? null : settle(next, now, ctx.rand);
  },

  view(d, looking): RpsView {
    const now = looking.now;
    const r = current(d);
    const me = looking.seat;
    const mine = me === null ? -1 : matchOf(r, me);
    const side = mine >= 0 ? (r.matches[mine]!.seats.indexOf(me!) as 0 | 1) : null;
    const pick = mine >= 0 && side !== null ? r.matches[mine]!.picks[side] : null;
    const size = r.matches.length * 2 + (r.bye ? 1 : 0);
    const stages: RpsStage[] = d.rounds.map((x, i) => ({ label: stageLabel(x.matches.length * 2 + (x.bye ? 1 : 0), i), players: x.matches.length * 2 + (x.bye ? 1 : 0) }));
    for (let n = Math.ceil(size / 2); n >= 2; n = Math.ceil(n / 2)) stages.push({ label: stageLabel(n, stages.length), players: n });
    const beaten = (k: string) => r.matches.some((m) => m.phase === 'over' && m.seats.includes(k) && m.winner !== k);
    const inNow = [...r.matches.flatMap((m) => m.seats), ...(r.bye ? [r.bye] : [])].filter((k) => k !== RPS_COMPUTER && d.players.includes(k) && !beaten(k));
    return {
      phase: d.phase,
      round: d.rounds.length - 1,
      stages,
      matches: r.matches.map((m) => ({
        seats: m.seats,
        wins: m.wins,
        phase: m.phase,
        picked: [m.picks[0] !== null, m.picks[1] !== null],
        throws: m.throws,
        endsIn: d.phase === 'play' && m.phase === 'pick' ? Math.max(0, m.until - now) : null,
        winner: m.winner,
        left: m.left,
      })),
      bye: r.bye,
      in: d.phase === 'shown' || d.phase === 'done' ? (d.champion && d.champion !== RPS_COMPUTER ? [d.champion] : []) : inNow,
      out: Object.entries(d.out)
        .map(([seat, o]) => ({ seat, round: o.round }))
        .sort((a, b) => b.round - a.round),
      mine: mine >= 0 ? mine : null,
      side,
      pick: pick ?? null,
      champion: d.champion,
      endsIn: d.phase === 'play' ? 0 : Math.max(0, d.until - now),
      ...(d.pairs && { pairs: pairsView(d.pairs) }),
    };
  },

  result(d) {
    if (d.phase !== 'done') return null;
    if (d.pairs) return sidePlaces(d.pairs, d.pairs.won!.side);
    const places = rankBy(d.players, (a, b) => {
      const [ra, ga] = standing(d, a);
      const [rb, gb] = standing(d, b);
      return ra !== rb ? (rb > ra ? 1 : -1) : gb - ga;
    });
    return { winners: d.champion && d.players.includes(d.champion) ? [d.champion] : [], places };
  },
};

export const rps: Minigame<RpsData, RpsMessage> = {
  ...game,
  halves: asHalves(game, {
    how: 'You play a best of 3 against someone on the other side. The side that wins the most matches wins.',
    tips: [
      'Rock beats Scissors, Scissors beats Paper, and Paper beats Rock.',
      'You have 5 seconds to pick. Out of time, it picks for you at random.',
      'With uneven sides, the computer plays for anyone the smaller side is missing.',
      'Level on matches? The side that got there first wins.',
    ],
  }),
};
