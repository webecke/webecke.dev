/**
 * The watch kit's rules (shared/quest/kits/watch.ts), on two made-up games: one answered
 * after the show (guess a number), one during it (tap at the right moment).
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import { WATCH_GRACE_MS, WATCH_READY_MS, WATCH_REVEAL_MS, watchGame, type WatchData, type WatchGame, type WatchView } from '../shared/quest/kits/watch';

let t = Date.parse('2026-12-25T19:00:00Z');
const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => 0.5 });
const seats = (...names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null, accountId: null }) as ActivitySeat);
const looking = (seat: string | null): Looking => ({ seat, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: seat === null, runner: false, now: t });
const ok = (c: { data: WatchData } | { error: string }): WatchData => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};

/** The number is the round plus 5; 3 for exact, 1 for one off. */
const guessGame: WatchGame<{ n: number; hidden: string }, number> = {
  id: 'guess',
  name: 'Guess',
  how: '',
  controls: '',
  rounds: 2,
  question: (_seed, round) => ({ n: round + 5, hidden: 'secret' }),
  showMs: () => 3_000,
  answerMs: 5_000,
  parseAnswer: (raw) => (typeof raw === 'number' && Number.isInteger(raw) ? raw : null),
  score: (q, a) => (a === q.n ? 3 : Math.abs(a - q.n) === 1 ? 1 : 0),
  truth: (q) => q.n,
  clue: () => ({ shown: true }),
};
const guess = watchGame(guessGame);

/** Tap during the show: quicker is better. */
const tapper = watchGame<null, true>({
  id: 'tap',
  name: 'Tap',
  how: '',
  controls: '',
  rounds: 1,
  question: () => null,
  showMs: () => 4_000,
  answerMs: 0,
  answerDuring: true,
  parseAnswer: (raw) => (raw === true ? true : null),
  score: (_q, _a, ms) => Math.max(0, 4 - Math.floor(ms / 1000)),
  truth: () => 'go',
});

const step = (d: WatchData) => {
  t = Math.max(t, guess.deadline(d)!);
  return guess.timeout(d, ctx()) ?? d;
};
const answer = (g: typeof guess | typeof tapper, d: WatchData, seat: string, a: unknown) => ok(g.apply(d, seat, g.parse({ t: 'answer', answer: a })!, ctx()));

describe('the watch kit', () => {
  it('goes ready, show, answer, reveal for each round, then the totals', () => {
    let d = guess.start(seats('Ann', 'Ben', 'Cat'), ctx());
    expect(d.phase).toBe('ready');
    expect(d.until - t).toBe(WATCH_READY_MS);
    d = step(d);
    expect(d.phase).toBe('show');
    // No answers during the show.
    expect(answer(guess, d, 'ann', 5).answers).toEqual({});
    d = step(d);
    expect(d.phase).toBe('answer');
    d = answer(guess, d, 'ann', 5);
    d = answer(guess, d, 'ben', 6);
    // One answer a round.
    expect(answer(guess, d, 'ann', 9).answers.ann!.answer).toBe(5);
    d = step(d);
    expect(d.phase).toBe('reveal');
    const v = guess.view(d, looking('ann')) as WatchView;
    expect(v.truth).toBe(5);
    expect(v.you).toEqual({ answered: true, points: 3 });
    expect(v.totals).toEqual([
      { seat: 'ann', points: 3 },
      { seat: 'ben', points: 1 },
      { seat: 'cat', points: 0 },
    ]);
    d = step(d);
    expect([d.phase, d.round]).toEqual(['ready', 1]);
    d = step(step(d));
    d = answer(guess, d, 'cat', 6);
    d = step(step(d));
    expect(d.phase).toBe('final');
    d = step(d);
    expect(guess.result(d)).toEqual({ winners: ['ann', 'cat'], places: [['ann', 'cat'], ['ben']] });
  });

  it('reveals as soon as everyone has answered', () => {
    let d = step(step(guess.start(seats('Ann', 'Ben'), ctx())));
    d = answer(guess, d, 'ann', 1);
    expect(d.phase).toBe('answer');
    d = answer(guess, d, 'ben', 2);
    expect(d.phase).toBe('reveal');
  });

  it('keeps the right answer from every page until the reveal', () => {
    let d = guess.start(seats('Ann', 'Ben'), ctx());
    for (let i = 0; i < 2; i++) {
      for (const k of ['ann', 'ben', null]) {
        const v = guess.view(d, looking(k)) as WatchView;
        expect(v.truth).toBeNull();
        expect(JSON.stringify(v)).not.toContain('secret');
        expect(v.answers).toBeNull();
      }
      d = step(d);
    }
    expect((guess.view(d, looking(null)) as WatchView).clue).toEqual({ shown: true });
  });

  it('takes answers during the show for a game that answers then, timed from its start', () => {
    let d = tapper.start(seats('Ann', 'Ben'), ctx());
    expect(answer(tapper, d, 'ann', true).answers).toEqual({});
    t = d.until;
    d = tapper.timeout(d, ctx())!;
    expect(d.phase).toBe('show');
    t += 1_500;
    d = answer(tapper, d, 'ann', true);
    expect(d.answers.ann).toMatchObject({ ms: 1_500, points: 3 });
    // The show runs a moment past its end, for answers on their way.
    t = d.showEnd + WATCH_GRACE_MS / 2;
    d = answer(tapper, d, 'ben', true);
    expect(d.phase).toBe('reveal');
    expect(d.answers.ben!.points).toBe(0);
  });

  it('carries on without someone who leaves', () => {
    let d = step(step(guess.start(seats('Ann', 'Ben'), ctx())));
    d = answer(guess, d, 'ann', 5);
    d = guess.leave(d, 'ben', ctx());
    expect(d.phase).toBe('reveal');
    expect(guess.apply(d, 'ben', { t: 'answer', answer: 5 }, ctx())).toEqual({ error: 'You’re not in this one.' });
  });

  it('keeps the reveal up for as long as a game asks, or the kit’s own time', () => {
    const slow = watchGame({ ...guessGame, id: 'slow', revealMs: 9_000 });
    for (const [g, ms] of [[guess, WATCH_REVEAL_MS], [slow, 9_000]] as const) {
      let d = g.start(seats('Ann'), ctx());
      t = d.until;
      d = g.timeout(d, ctx())!;
      t = d.until;
      d = g.timeout(d, ctx())!;
      d = answer(g, d, 'ann', 5);
      expect([d.phase, d.until - t]).toEqual(['reveal', ms]);
    }
  });

  it('turns down answers that make no sense', () => {
    for (const raw of [null, { t: 'answer' }, { t: 'answer', answer: 'five' }, { t: 'answer', answer: 1.5 }]) expect(guess.parse(raw)).toBeNull();
  });
  it('gives phones the playerClue and only TVs the clue, for a show that is the answer', () => {
    const order = watchGame<{ n: number }, number>({
      id: 'order',
      name: 'Order',
      how: '',
      controls: '',
      rounds: 2,
      question: (_seed, round) => ({ n: round + 3 }),
      showMs: (q) => q.n * 1_000,
      answerMs: (q) => q.n * 2_000,
      revealMs: (q) => q.n * 3_000,
      parseAnswer: (raw) => (typeof raw === 'number' ? raw : null),
      score: (q, a) => (a === q.n ? 1 : 0),
      truth: (q) => q.n,
      clue: (q) => ({ secret: q.n }),
      playerClue: () => ({ count: true }),
    });
    let d = order.start(seats('Ann', 'Ben'), ctx());
    // Each question's own show and answer times.
    expect(d.showEnd - d.showAt).toBe(3_000);
    expect(d.answerEnd - d.showEnd).toBe(6_000);
    t = d.until;
    d = order.timeout(d, ctx())!;
    const tv = order.view(d, looking(null)) as WatchView;
    expect(tv.clue).toEqual({ secret: 3 });
    expect(tv.endsIn).toBe(3_000);
    expect((order.view(d, looking('ann')) as WatchView).clue).toEqual({ count: true });
    // A page that isn't a TV gets the player's clue even with no seat.
    expect((order.view(d, { ...looking(null), tv: false }) as WatchView).clue).toEqual({ count: true });
    t = d.until;
    d = order.timeout(d, ctx())!;
    t = d.until + WATCH_GRACE_MS;
    d = order.timeout(d, ctx())!;
    expect(d.phase).toBe('reveal');
    // The reveal is as long as the game asks.
    expect(d.until - t).toBe(9_000);
  });

  it('keeps the reveal at WATCH_REVEAL_MS for a game that doesn’t say', () => {
    let d = step(step(guess.start(seats('Ann'), ctx())));
    d = answer(guess, d, 'ann', 5);
    expect(d.until - t).toBe(WATCH_REVEAL_MS);
  });
});
