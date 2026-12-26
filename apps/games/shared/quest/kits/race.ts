/**
 * The race kits (docs/quest.md, "Minigames"): everyone plays the same game on their own
 * phone at once, from one seed, so the same seed gives everyone the same run or puzzle.
 *
 * - **Score race** (`scoreRace`): an arcade run for a set time. Phones report their score
 *   as they go (taken on their word, as a family game) and the TV shows it live.
 *   One life each: a run ends when the game says you're out (no tries again), and the race
 *   ends as soon as one player is left. The last one in first, then everyone else by how
 *   long they lasted; those still in at time's up, by score. Played alone (The Library),
 *   it runs until you're out or time's up.
 *   With `byScore` (Tiles Race, where each player's run starts when they tap, and Dash Race,
 *   where standing still is safe) places go by score alone, in or out: the last one in plays on until they've passed everyone else's
 *   score, and how long anyone lasted doesn't matter.
 * - **Puzzle race** (`puzzleRace`): a small puzzle. Phones report how far along they are,
 *   then their answer, which the server checks against the puzzle it builds from the same
 *   seed, so a win can't be faked. First to solve it first. It ends once everyone but one
 *   has solved it, so nobody waits on the last; played alone, once you've solved it.
 *
 * Both go: a countdown (everyone sees the game, GO together), play, then the places on
 * screen. They know no game. No React.
 */
import { rankBy, type Minigame } from '../minigame';

/** The 3, 2, 1 before GO. */
export const RACE_COUNT_MS = 3_000;
/** After time's up, for the last scores to arrive. */
export const RACE_GRACE_MS = 1_500;
/** The places on screen before the minigame ends. */
export const RACE_SHOWN_MS = 5_000;

export interface RaceData {
  players: string[];
  seed: number;
  phase: 'count' | 'play' | 'shown' | 'done';
  /** When GO is, and when time's up (phones stop then; the server waits a moment more). */
  goAt: number;
  endAt: number;
  /** When the phase ends. */
  until: number;
  /** Score races: each player's best score so far. Puzzle races: how far along (0 to 1). */
  scores: Record<string, number>;
  /** Out of the race: a score race's run over, a puzzle race's answer in (with its time). */
  finished: { seat: string; ms: number }[];
  /** It started with one player (The Library): nobody to be the last one left, so it runs until they're done. */
  alone?: true;
}

export interface RaceView {
  phase: RaceData['phase'];
  seed: number;
  /** ms until GO (in 'count'), or until time's up (in 'play'). */
  goIn: number;
  endsIn: number;
  runMs: number;
  /** The most wins, not the last one in (`ScoreRace.byScore`). */
  byScore?: true;
  scores: { seat: string; score: number; finished: number | null }[];
  /** Your score (or progress), and whether you're out. */
  you: { score: number; finished: boolean } | null;
}

interface Race {
  id: string;
  name: string;
  how: string;
  controls: string;
  tips?: string[];
  runMs: number;
  /** See `ScoreRace`. */
  byScore?: true;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const toNumber = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : null);

function base(race: Race, rank: (d: RaceData) => string[][], winners: (d: RaceData, places: string[][]) => string[]) {
  const settle = (d: RaceData, now: number): RaceData => ({ ...d, phase: 'shown', until: now + RACE_SHOWN_MS });
  const going = (d: RaceData) => d.players.filter((k) => !d.finished.some((f) => f.seat === k));
  // By score, the last one in still has to pass everyone else (a tie isn't enough). Someone
  // who left is out of `players`, so theirs is no longer a score to beat.
  const won = (d: RaceData, seat: string) => !race.byScore || d.players.every((k) => k === seat || (d.scores[k] ?? 0) < (d.scores[seat] ?? 0));
  // As soon as one is left (and has won): there's nobody left to race. After time's up,
  // everyone's last word is still arriving, so then only once they all have. A race begun
  // alone goes on until that one is done.
  const over = (d: RaceData, now: number) => {
    const left = going(d);
    return left.length === 0 || (left.length === 1 && now < d.endAt && !d.alone && won(d, left[0]!));
  };
  const done = (d: RaceData, now: number) => (d.phase === 'play' && over(d, now) ? settle(d, now) : d);

  const kit: Omit<Minigame<RaceData, unknown>, 'parse' | 'apply'> = {
    id: race.id,
    name: race.name,
    how: race.how,
    controls: race.controls,
    tips: race.tips,
    // One is enough (The Library); Quest's rounds take two at least.
    players: { min: 1, max: 24 },
    round: true,
    duel: true,
    runsOn: 'server',
    start(players, ctx) {
      const now = ctx.now.getTime();
      const goAt = now + RACE_COUNT_MS;
      return {
        ...(players.length === 1 ? { alone: true as const } : {}),
        players: players.map((p) => p.key),
        seed: Math.floor(ctx.rand() * 2 ** 31),
        phase: 'count',
        goAt,
        endAt: goAt + race.runMs,
        until: goAt,
        scores: {},
        finished: [],
      };
    },
    leave(d, seat, ctx) {
      return done({ ...d, players: d.players.filter((k) => k !== seat) }, ctx.now.getTime());
    },
    deadline: (d) => (d.phase === 'done' ? null : d.until),
    timeout(d, ctx) {
      const now = ctx.now.getTime();
      if (d.phase === 'done' || now < d.until) return null;
      if (d.phase === 'count') return { ...d, phase: 'play', until: d.endAt + RACE_GRACE_MS };
      if (d.phase === 'play') return settle(d, now);
      return { ...d, phase: 'done' };
    },
    view(d, looking): RaceView {
      const now = looking.now;
      const me = looking.seat !== null && d.players.includes(looking.seat) ? looking.seat : null;
      const fin = (k: string) => d.finished.find((f) => f.seat === k)?.ms ?? null;
      return {
        phase: d.phase,
        seed: d.seed,
        goIn: Math.max(0, d.goAt - now),
        endsIn: Math.max(0, d.endAt - now),
        runMs: race.runMs,
        ...(race.byScore ? { byScore: true as const } : {}),
        scores: d.players.map((k) => ({ seat: k, score: d.scores[k] ?? 0, finished: fin(k) })),
        you: me ? { score: d.scores[me] ?? 0, finished: fin(me) !== null } : null,
      };
    },
    result(d) {
      if (d.phase !== 'done') return null;
      const places = rank(d);
      return { winners: winners(d, places), places };
    },
  };
  return { kit, done };
}

// ---------- Score races ----------

export interface ScoreRace extends Race {
  /** The highest score a run this long could reach, so a typo can't win it. */
  maxScore: number;
  /**
   * Places go by score alone, and the last one in plays on until they've passed everyone
   * else. For a run where lasting longest says nothing: it starts when each player does, or
   * nothing happens until they move.
   */
  byScore?: true;
}

export type ScoreMessage = { t: 'score'; score: number; out?: boolean };

export function scoreRace(race: ScoreRace): Minigame<RaceData, ScoreMessage> {
  // Still in first, then whoever went out later; those out at the same moment (or still in
  // at time's up) by score. `byScore`: only the score.
  const rank = (d: RaceData) => {
    const lasted = (k: string) => {
      const ms = d.finished.find((f) => f.seat === k)?.ms;
      // Out at time's up (the phones' last word) is still in.
      return ms === undefined || ms >= race.runMs ? Infinity : ms;
    };
    const score = (k: string) => d.scores[k] ?? 0;
    if (race.byScore) return rankBy(d.players, (a, b) => score(b) - score(a));
    return rankBy(d.players, (a, b) => (lasted(a) === lasted(b) ? score(b) - score(a) : lasted(b) > lasted(a) ? 1 : -1));
  };
  const { kit, done } = base(race, rank, (d, places) => {
    // Nobody played: nobody won.
    const first = places[0] ?? [];
    return places.length > 1 || first.some((k) => (d.scores[k] ?? 0) > 0) ? first : [];
  });
  return {
    ...kit,
    parse(raw) {
      const m = raw as { t?: unknown; score?: unknown; out?: unknown };
      const score = toNumber(m?.score);
      return m?.t === 'score' && score !== null && score >= 0 ? { t: 'score', score: Math.floor(score), out: m.out === true } : null;
    },
    apply(d, seat, m, ctx) {
      const now = ctx.now.getTime();
      if (!d.players.includes(seat)) return { error: 'You’re not in this one.' };
      // Scores count from GO until the last ones are in.
      if (d.phase !== 'play' || d.finished.some((f) => f.seat === seat)) return { data: d };
      const score = Math.max(d.scores[seat] ?? 0, Math.min(m.score, race.maxScore));
      const finished = m.out || now >= d.endAt ? [...d.finished, { seat, ms: Math.min(now, d.endAt) - d.goAt }] : d.finished;
      return { data: done({ ...d, scores: { ...d.scores, [seat]: score }, finished }, now) };
    },
  };
}

// ---------- Puzzle races ----------

export interface PuzzleRace<P, A> extends Race {
  /** The puzzle from a seed: the same on every phone and the server. */
  make(seed: number): P;
  parseAnswer(raw: unknown): A | null;
  check(puzzle: P, answer: A): boolean;
}

export type PuzzleMessage<A> = { t: 'progress'; p: number } | { t: 'solve'; answer: A };

export function puzzleRace<P, A>(race: PuzzleRace<P, A>): Minigame<RaceData, PuzzleMessage<A>> {
  // The server builds each seed's puzzle once.
  const made = new Map<number, P>();
  const puzzleOf = (seed: number) => {
    let p = made.get(seed);
    if (p === undefined) {
      p = race.make(seed);
      made.set(seed, p);
      if (made.size > 16) made.delete(made.keys().next().value!);
    }
    return p;
  };
  const { kit, done } = base(
    race,
    (d) => {
      const fin = (k: string) => d.finished.find((f) => f.seat === k)?.ms;
      // Solved first, quickest first; then everyone else, furthest along first.
      const key = (k: string) => (fin(k) !== undefined ? -1e9 + fin(k)! : -(d.scores[k] ?? 0));
      return rankBy(d.players, (a, b) => key(a) - key(b));
    },
    (d) => (d.finished[0] ? [d.finished[0].seat] : []),
  );
  return {
    ...kit,
    parse(raw) {
      const m = raw as { t?: unknown; p?: unknown; answer?: unknown };
      if (m?.t === 'progress') {
        const p = toNumber(m.p);
        return p === null ? null : { t: 'progress', p: clamp01(p) };
      }
      if (m?.t === 'solve') {
        const answer = race.parseAnswer(m.answer);
        return answer === null ? null : { t: 'solve', answer };
      }
      return null;
    },
    apply(d, seat, m, ctx) {
      const now = ctx.now.getTime();
      if (!d.players.includes(seat)) return { error: 'You’re not in this one.' };
      if (d.phase !== 'play' || d.finished.some((f) => f.seat === seat)) return { data: d };
      if (m.t === 'progress') return { data: { ...d, scores: { ...d.scores, [seat]: Math.min(0.99, m.p) } } };
      if (now > d.endAt + RACE_GRACE_MS) return { data: d };
      if (!race.check(puzzleOf(d.seed), m.answer)) return { error: 'Not quite: keep going.' };
      const next = { ...d, scores: { ...d.scores, [seat]: 1 }, finished: [...d.finished, { seat, ms: Math.max(0, now - d.goAt) }] };
      return { data: done(next, now) };
    },
  };
}
