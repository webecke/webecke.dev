/**
 * The watch kit (docs/quest.md, "Minigames"): the TV shows something, phones answer, in a
 * few rounds. Follow the Box (where's the marble?), Count the Flock (how many goats?),
 * Copycat (what was the order?) and Stop the Clock (let go at 10.00) are each this kit and
 * a few lines of their own.
 *
 * A round goes: a moment to get ready, the **show** on the TV (the same for everyone, from
 * the round's seed), then the **answer** on the phones, then the **reveal**: the right
 * answer and everyone's points. Most games answer after the show; one whose answer is a
 * moment in the show (Stop the Clock) takes answers during it (`answerDuring`). Points add
 * up over the rounds, most first. A game knows nothing of Quest. No React.
 *
 * The right answer (`truth`) reaches no page before the reveal. What the TV draws during
 * the show (`clue`) goes to phones too, unless the game gives phones a `playerClue` of their
 * own: a game whose show the answer could be worked out from (Copycat's order, Follow the
 * Box's swaps, Count the Flock's runners) gives phones just what they need to answer, and
 * only TVs get the `clue`.
 */
import { rankBy, type Minigame } from '../minigame';

/** "Round 2 of 3" before each show. */
export const WATCH_READY_MS = 2_500;
/** After the answer window, for the last answers to arrive. */
export const WATCH_GRACE_MS = 800;
/** The right answer and the points on screen. */
export const WATCH_REVEAL_MS = 4_500;
/** Everyone's points at the end, before the minigame is over. */
export const WATCH_FINAL_MS = 4_500;

export interface WatchGame<Q, A> {
  id: string;
  name: string;
  how: string;
  controls: string;
  tips?: string[];
  rounds: number;
  /** The round's question, from the minigame's seed and the round (0 first): the same on every page. */
  question(seed: number, round: number): Q;
  /** How long "Round 2 of 3" stays up before each show (`WATCH_READY_MS` if left out): shorter for a show that opens with a get-ready of its own (Stop the Clock's Ready, Set, Go). */
  readyMs?: number;
  /** How long the TV's show runs. */
  showMs(q: Q): number;
  /** How long phones have to answer after the show (with `answerDuring`, ignored); a question's own if a function. */
  answerMs: number | ((q: Q) => number);
  /** Answers come in during the show (the answer is a moment in it), not after. */
  answerDuring?: boolean;
  /** How long the reveal stays up (`WATCH_REVEAL_MS` if left out), for a game with more to show; a question's own if a function. */
  revealMs?: number | ((q: Q) => number);
  parseAnswer(raw: unknown): A | null;
  /** An answer's points (more is better; 0 for a miss). `ms`: how long after answering opened it came. */
  score(q: Q, answer: A, ms: number): number;
  /** The right answer, shown at the reveal. */
  truth(q: Q): unknown;
  /** What the TV and phones get to draw the show with (all of the question if left out). */
  clue?(q: Q): unknown;
  /** What every page but a TV gets instead of `clue`, for a show that gives the answer away. */
  playerClue?(q: Q): unknown;
}

export interface WatchAnswer {
  answer: unknown;
  ms: number;
  points: number;
}

export interface WatchData {
  players: string[];
  seed: number;
  round: number;
  phase: 'ready' | 'show' | 'answer' | 'reveal' | 'final' | 'done';
  /** When this round's show starts and ends (answers close at `answerEnd`). */
  showAt: number;
  showEnd: number;
  answerEnd: number;
  /** When the phase ends. */
  until: number;
  /** This round's answers. */
  answers: Record<string, WatchAnswer>;
  /** Points so far, rounds before this one. */
  totals: Record<string, number>;
}

export type WatchMessage = { t: 'answer'; answer: unknown };

export interface WatchView {
  phase: WatchData['phase'];
  round: number;
  rounds: number;
  answerDuring: boolean;
  /** What to draw the show with, from the show on (null before). */
  clue: unknown;
  /** The right answer, at the reveal and after (null before). */
  truth: unknown;
  /** ms until the show starts (0 once it has), until it ends, and until answers close. */
  showIn: number;
  /** ms until this phase ends. */
  endsIn: number;
  showEndsIn: number;
  answerEndsIn: number;
  showMs: number;
  /** Who has answered this round. */
  answered: string[];
  /** Everyone's answers and points this round, at the reveal (null before). */
  answers: { seat: string; answer: unknown; points: number }[] | null;
  /** Points so far, this round's counted from the reveal on, most first. */
  totals: { seat: string; points: number }[];
  you: { answered: boolean; points: number | null } | null;
}

export function watchGame<Q, A>(game: WatchGame<Q, A>): Minigame<WatchData, WatchMessage> {
  // Each round's question, built once per seed and round.
  const made = new Map<string, Q>();
  const questionOf = (d: Pick<WatchData, 'seed' | 'round'>) => {
    const key = `${d.seed}:${d.round}`;
    let q = made.get(key);
    if (q === undefined) {
      q = game.question(d.seed, d.round);
      made.set(key, q);
      if (made.size > 32) made.delete(made.keys().next().value!);
    }
    return q;
  };

  const round = (d: WatchData, r: number, now: number): WatchData => {
    const showAt = now + (game.readyMs ?? WATCH_READY_MS);
    const q = questionOf({ seed: d.seed, round: r });
    const showEnd = showAt + game.showMs(q);
    const answerEnd = game.answerDuring ? showEnd : showEnd + (typeof game.answerMs === 'function' ? game.answerMs(q) : game.answerMs);
    return { ...d, round: r, phase: 'ready', showAt, showEnd, answerEnd, until: showAt, answers: {} };
  };
  const revealMs = (q: Q) => (typeof game.revealMs === 'function' ? game.revealMs(q) : (game.revealMs ?? WATCH_REVEAL_MS));
  const reveal = (d: WatchData, now: number): WatchData => ({ ...d, phase: 'reveal', until: now + revealMs(questionOf(d)) });
  const counted = (d: WatchData) => {
    const t = { ...d.totals };
    for (const [k, a] of Object.entries(d.answers)) t[k] = (t[k] ?? 0) + a.points;
    return t;
  };
  const open = (d: WatchData) => d.phase === 'answer' || (game.answerDuring === true && d.phase === 'show');
  /** Everyone's in: on to the reveal. */
  const allIn = (d: WatchData, now: number) => (open(d) && d.players.every((k) => k in d.answers) ? reveal(d, now) : d);

  return {
    id: game.id,
    name: game.name,
    how: game.how,
    controls: game.controls,
    tips: game.tips,
    // One is enough (The Library); Quest's rounds take two at least.
    players: { min: 1, max: 24 },
    round: true,
    duel: true,
    runsOn: 'server',

    start(players, ctx) {
      const d: WatchData = {
        players: players.map((p) => p.key),
        seed: Math.floor(ctx.rand() * 2 ** 31),
        round: 0,
        phase: 'ready',
        showAt: 0,
        showEnd: 0,
        answerEnd: 0,
        until: 0,
        answers: {},
        totals: {},
      };
      return round(d, 0, ctx.now.getTime());
    },
    parse(raw) {
      const m = raw as { t?: unknown; answer?: unknown };
      if (m?.t !== 'answer') return null;
      const answer = game.parseAnswer(m.answer);
      return answer === null ? null : { t: 'answer', answer };
    },
    apply(d, seat, m, ctx) {
      const now = ctx.now.getTime();
      if (!d.players.includes(seat)) return { error: 'You’re not in this one.' };
      // One answer a round, while answers are open (each phase runs a moment past its time,
      // for the trip here).
      if (!open(d) || seat in d.answers) return { data: d };
      const opened = game.answerDuring ? d.showAt : d.showEnd;
      const ms = Math.max(0, now - opened);
      const points = Math.max(0, game.score(questionOf(d), m.answer as A, ms));
      return { data: allIn({ ...d, answers: { ...d.answers, [seat]: { answer: m.answer, ms, points } } }, now) };
    },
    leave(d, seat, ctx) {
      const { [seat]: _gone, ...answers } = d.answers;
      return allIn({ ...d, players: d.players.filter((k) => k !== seat), answers }, ctx.now.getTime());
    },
    deadline: (d) => (d.phase === 'done' ? null : d.until),
    timeout(d, ctx) {
      const now = ctx.now.getTime();
      if (d.phase === 'done' || now < d.until) return null;
      switch (d.phase) {
        case 'ready':
          return { ...d, phase: 'show', until: d.showEnd + (game.answerDuring ? WATCH_GRACE_MS : 0) };
        case 'show':
          return game.answerDuring ? reveal(d, now) : { ...d, phase: 'answer', until: d.answerEnd + WATCH_GRACE_MS };
        case 'answer':
          return reveal(d, now);
        case 'reveal': {
          const next = { ...d, totals: counted(d), answers: {} };
          return d.round + 1 < game.rounds ? round(next, d.round + 1, now) : { ...next, phase: 'final', until: now + WATCH_FINAL_MS };
        }
        case 'final':
          return { ...d, phase: 'done' };
      }
    },
    view(d, looking): WatchView {
      const now = looking.now;
      const q = questionOf(d);
      const shown = d.phase !== 'ready';
      const revealed = d.phase === 'reveal' || d.phase === 'final' || d.phase === 'done';
      const totals = d.phase === 'reveal' ? counted(d) : d.totals;
      const me = looking.seat !== null && d.players.includes(looking.seat) ? looking.seat : null;
      return {
        phase: d.phase,
        round: d.round,
        rounds: game.rounds,
        answerDuring: game.answerDuring === true,
        clue: shown ? (!looking.tv && game.playerClue ? game.playerClue(q) : game.clue ? game.clue(q) : q) : null,
        truth: revealed ? game.truth(q) : null,
        showIn: Math.max(0, d.showAt - now),
        endsIn: Math.max(0, d.until - now),
        showEndsIn: Math.max(0, d.showEnd - now),
        answerEndsIn: Math.max(0, d.answerEnd - now),
        showMs: d.showEnd - d.showAt,
        answered: d.players.filter((k) => k in d.answers),
        answers: d.phase === 'reveal' ? d.players.filter((k) => k in d.answers).map((k) => ({ seat: k, answer: d.answers[k]!.answer, points: d.answers[k]!.points })) : null,
        totals: d.players.map((k) => ({ seat: k, points: totals[k] ?? 0 })).sort((a, b) => b.points - a.points),
        you: me ? { answered: me in d.answers, points: d.phase === 'reveal' ? (d.answers[me]?.points ?? 0) : null } : null,
      };
    },
    result(d) {
      if (d.phase !== 'done') return null;
      const places = rankBy(d.players, (a, b) => (d.totals[b] ?? 0) - (d.totals[a] ?? 0));
      const top = places[0];
      return { winners: top && (d.totals[top[0]!] ?? 0) > 0 ? top : [], places };
    },
  };
}
