/**
 * Marble Jar (shared/quest/minigames/marblejar.ts): rounds, the middle guess, who's closer,
 * secrets, leaving, that it ends by itself and is near even; then its phone and TV screens,
 * drawn to HTML, and its icon.
 */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import {
  JAR_CLOSE_MS,
  JAR_COUNTS,
  JAR_GUESS_MS,
  JAR_H,
  JAR_KINDS,
  JAR_MAX,
  JAR_R,
  JAR_REVEAL_MS,
  JAR_SHOW_MS,
  JAR_W,
  layOut,
  lookMs,
  marblejar as game,
  middle,
  type JarData,
  type JarView,
} from '../shared/quest/minigames/marblejar';

// Loaded by a name TypeScript can't follow: the tests' typecheck has no JSX.
type Screen = ComponentType<Record<string, unknown>>;
const SCREENS = '../src/games/quest/minigames/marblejar';
const ART = '../src/games/quest/minigames/marblejar-art';
const { default: screens, lineEnds, revealAt, stack, typed } = (await import(/* @vite-ignore */ SCREENS)) as {
  default: Record<'Phone' | 'Tv', Screen>;
  lineEnds(n: number, guesses: number[]): { lo: number; hi: number };
  revealAt: Record<'land' | 'landed' | 'crowd' | 'eyes' | 'count' | 'told', number>;
  stack(guesses: [string, number][], x: (n: number) => number, r: number): { k: string; row: number }[];
  typed(now: string, key: string): string;
};
const { MarbleJarIcon } = (await import(/* @vite-ignore */ ART)) as Record<'MarbleJarIcon', Screen>;

const T0 = Date.parse('2026-12-27T19:00:00Z');
let t = T0;
let seed = 5;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const ctx = (): ActivityCtx => ({ now: new Date(t), rand });
const seats = (keys: string[]): ActivitySeat[] => keys.map((key) => ({ key, name: key.toUpperCase(), picture: null }));
const looking = (seat: string | null, tv = seat === null): Looking => ({ seat, host: { key: 'x', name: 'X' }, online: new Set(), tv, runner: false, now: t });
const view = (d: JarData, seat: string | null) => game.view(d, looking(seat)) as JarView;

function begin(a: string[], b: string[]): JarData {
  t = T0;
  return game.start(seats([...a, ...b]), ctx(), { shape: 'few', a, b });
}
const wait = (d: JarData): JarData => {
  t = d.until;
  return game.timeout(d, ctx())!;
};
function until(d: JarData, phase: JarData['phase']): JarData {
  for (let i = 0; i < 50 && d.phase !== phase; i++) d = wait(d);
  expect(d.phase).toBe(phase);
  return d;
}
function say(d: JarData, guesses: Record<string, number>): JarData {
  for (const [k, n] of Object.entries(guesses)) {
    const c = game.apply(d, k, { t: 'guess', n }, ctx());
    if ('error' in c) throw new Error(c.error);
    d = c.data;
  }
  return d;
}
/** A whole round, everyone this far off, through its reveal. */
function round(d: JarData, off: Record<string, number>): JarData {
  d = until(d, 'guess');
  const n = d.picture.at.length;
  return wait(until(say(d, Object.fromEntries(Object.entries(off).map(([k, o]) => [k, n + o]))), 'reveal'));
}

describe('the picture', () => {
  it('has as many things as the round says, none touching, all inside, in every kind', () => {
    for (const kind of JAR_KINDS) {
      for (const [lo, hi] of JAR_COUNTS) {
        for (const n of [lo, hi, hi]) {
          const { at } = layOut(kind, n, rand);
          expect(at).toHaveLength(n);
          at.forEach(([x, y], i) => {
            expect(x >= JAR_R && x <= JAR_W - JAR_R && y >= JAR_R && y <= JAR_H - JAR_R, `${kind} ${x},${y}`).toBe(true);
            for (const [ox, oy] of at.slice(i + 1)) expect(Math.hypot(ox - x, oy - y)).toBeGreaterThanOrEqual(JAR_R * 2 - 1.5);
          });
        }
      }
    }
  });

  it('has more each round, and starts with the jar', () => {
    let d = begin(['e'], ['a', 'b']);
    expect(d.kinds[0]).toBe('marbles');
    expect(new Set(d.kinds)).toEqual(new Set(JAR_KINDS));
    for (const [lo, hi] of JAR_COUNTS.slice(0, 4)) {
      const n = d.picture.at.length;
      expect(n >= lo && n <= hi).toBe(true);
      // Taking turns, so it goes to the end.
      d = round(d, d.round % 2 ? { e: 0, a: 5, b: 5 } : { e: 5, a: 0, b: 0 });
    }
    expect(d.round).toBe(4);
  });
});

describe('a round', () => {
  it('shows it, gives the sharp eyes a longer look, then takes guesses until everyone has, with a moment to change', () => {
    let d = begin(['e'], ['a', 'b', 'c']);
    expect(d.until - t).toBe(JAR_SHOW_MS);
    d = wait(d);
    expect([d.phase, d.until - t]).toEqual(['look', lookMs(1, 3)]);
    // Early guesses count.
    d = wait(say(d, { a: 30 }));
    expect([d.phase, d.until - t]).toEqual(['guess', JAR_GUESS_MS]);
    d = say(d, { b: 31, c: 40 });
    expect(d.until - t).toBe(JAR_GUESS_MS);
    d = say(d, { e: 33 });
    expect(d.until - t).toBe(JAR_CLOSE_MS);
    t += 2_000;
    d = say(d, { e: 34 });
    expect(d.until - t).toBe(JAR_CLOSE_MS);
    // But never past the end.
    t = d.limit - 500;
    d = say(d, { e: 35 });
    expect(d.until).toBe(d.limit);
    d = wait(d);
    expect(d.phase).toBe('reveal');
    expect(view(d, null).shown).toMatchObject({ guesses: { a: 30, b: 31, c: 40, e: 35 }, a: 35, b: 31 });
    // Too late now.
    expect(say(d, { e: 1 }).guesses.e).toBe(35);
  });

  it('goes straight on when everyone guessed during the look', () => {
    const d = wait(say(wait(begin(['e'], ['a', 'b'])), { e: 20, a: 20, b: 20 }));
    expect([d.phase, d.until - t]).toEqual(['guess', JAR_CLOSE_MS]);
  });

  it('takes the middle guess for each side', () => {
    expect(middle([])).toBeNull();
    expect(middle([7])).toBe(7);
    expect(middle([10, 199, 30])).toBe(30);
    expect(middle([10, 20, 31, 199])).toBe(26);
    const d = until(say(until(begin(['e', 'f'], ['a', 'b', 'c']), 'guess'), { e: 20, f: 30, a: 1, b: 24, c: 199 }), 'reveal');
    expect(view(d, null).shown).toMatchObject({ a: 25, b: 24 });
  });

  it('is the closer side’s, nobody’s when it’s level, and saying nothing loses to any guess', () => {
    const won = (off: Record<string, number>) => round(begin(['e'], ['a', 'b']), off).rounds[0]!.won;
    expect(won({ e: 2, a: -3, b: -3 })).toBe('a');
    expect(won({ e: 4, a: -3, b: -3 })).toBe('b');
    expect(won({ e: 3, a: -3, b: -3 })).toBeNull();
    expect(won({ e: 100 })).toBe('a');
    expect(won({ b: 100 })).toBe('b');
    expect(won({})).toBeNull();
  });

  it('takes only whole numbers it could be, and only from players', () => {
    expect(game.parse({ t: 'guess', n: 40, x: 1 })).toEqual({ t: 'guess', n: 40 });
    for (const junk of [null, 'x', { t: 'guess' }, { t: 'guess', n: 0 }, { t: 'guess', n: 2.5 }, { t: 'guess', n: '40' }, { t: 'guess', n: JAR_MAX + 1 }, { t: 'pick', n: 4 }]) expect(game.parse(junk)).toBeNull();
    expect(game.apply(begin(['e'], ['a', 'b']), 'z', { t: 'guess', n: 4 }, ctx())).toHaveProperty('error');
  });
});

describe('winning', () => {
  it('is first to 3', () => {
    let d = begin(['e'], ['a', 'b']);
    for (let i = 0; i < 3; i++) d = round(d, { e: 0, a: 4, b: 4 });
    expect([d.phase, d.winner, d.rounds.length]).toEqual(['end', 'a', 3]);
    expect(game.result(d)).toBeNull();
    d = wait(d);
    expect(game.result(d)).toEqual({ winners: ['e'], places: [['e'], ['a', 'b']], side: 'a' });
    expect(game.deadline(d)).toBeNull();
  });

  it('after 5 rounds goes to who’s ahead, then who was closer overall', () => {
    const [eye, crowd, level] = [{ e: 0, a: 4, b: 4 }, { e: 9, a: 1, b: 1 }, { e: 2, a: 2, b: 2 }];
    const play = (...rounds: Record<string, number>[]) => rounds.reduce(round, begin(['e'], ['a', 'b']));
    expect(play(eye, level, level, level, level)).toMatchObject({ phase: 'end', winner: 'a' });
    // 2 each: the eye missed by 18, the crowd by 10.
    expect(play(eye, crowd, eye, crowd, level)).toMatchObject({ phase: 'end', winner: 'b' });
    expect(play(eye, { e: 5, a: 4, b: 4 }, level, level, level)).toMatchObject({ phase: 'end', winner: 'a' });
  });

  it('ends by itself when nobody does a thing, in under 3 minutes', () => {
    const d = until(begin(['e'], ['a', 'b']), 'done');
    expect(game.result(d)!.winners).toEqual(['a', 'b']);
    expect(t - T0).toBeLessThan(180_000);
  });

  it('is near even, with people who count what they can see and guess the rest', () => {
    const bell = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
    const guess = (n: number, seconds: number, lean: number) => {
      const counted = Math.min(n, Math.max(0, seconds - 1) * (2.2 + rand() * 1.2));
      return Math.min(JAR_MAX, Math.max(1, Math.round(counted + (n - counted) * Math.exp(0.28 * bell() + lean))));
    };
    for (const [a, b] of [[1, 2], [1, 3], [1, 5], [1, 7], [2, 4], [2, 6], [3, 21]] as const) {
      const eyes = Array.from({ length: a }, (_, i) => `e${i}`);
      const crowd = Array.from({ length: b }, (_, i) => `c${i}`);
      let wins = 0;
      const games = 500;
      for (let g = 0; g < games; g++) {
        let d = begin(eyes, crowd);
        while (d.phase !== 'done') {
          if (d.phase === 'guess') {
            const n = d.picture.at.length;
            // Everyone's off the same way some, as people are.
            const lean = -0.08 + 0.12 * bell();
            const all = [...eyes.map((k) => [k, guess(n, (JAR_SHOW_MS + lookMs(a, b)) / 1000, lean)]), ...crowd.map((k) => [k, guess(n, JAR_SHOW_MS / 1000, lean)])];
            d = { ...d, guesses: Object.fromEntries(all) };
          }
          d = wait(d);
        }
        if (d.winner === 'a') wins++;
      }
      expect(wins / games, `${a} against ${b}`).toBeGreaterThan(0.4);
      expect(wins / games, `${a} against ${b}`).toBeLessThan(0.6);
    }
  });
});

describe('secrets', () => {
  it('sends the picture to the TV while it’s up and to the sharp eyes while they can look, and nobody else', () => {
    let d = begin(['e'], ['a', 'b']);
    const sees = () => [view(d, null), view(d, 'e'), view(d, 'a'), game.view(d, looking(null, false)) as JarView].map((v) => !!v.picture);
    expect(sees()).toEqual([true, true, false, false]);
    d = wait(d);
    expect(sees()).toEqual([false, true, false, false]);
    d = wait(d);
    expect(sees()).toEqual([false, false, false, false]);
  });

  it('says how many, and what anyone guessed, only from the reveal: the views differ by nothing before', () => {
    const base = say(until(begin(['e'], ['a', 'b']), 'guess'), { a: 41, e: 42 });
    const other: JarData = { ...base, guesses: { a: 77, e: 78 }, picture: layOut('ducks', 90, rand) };
    for (const k of [null, 'b']) expect(view(base, k)).toEqual(view(other, k));
    expect(view(base, 'a')).toMatchObject({ mine: 41, guessed: ['a', 'e'], shown: null });
    // Nor how many are coming.
    expect(JSON.stringify(view(base, 'b'))).not.toMatch(/4[12]/);
    expect(view(wait(base), 'b').shown).toMatchObject({ n: base.picture.at.length, guesses: { a: 41, e: 42 } });
  });
});

describe('leaving', () => {
  it('a side that has won still has, once everyone on it leaves', () => {
    let d = begin(['e'], ['a', 'b']);
    for (let i = 0; i < 3; i++) d = round(d, { e: 0, a: 4, b: 4 });
    expect(game.result(wait(game.leave(d, 'e', ctx())))).toEqual({ winners: [], places: [['a', 'b']], side: 'a' });
  });

  it('ends it when a side is empty, in any phase', () => {
    for (const phase of ['show', 'look', 'guess', 'reveal'] as const) {
      const d = until(begin(['e'], ['a', 'b']), phase);
      expect(game.leave(d, 'e', ctx())).toMatchObject({ phase: 'end', winner: 'b', eyes: [] });
      const alone = game.leave(game.leave(d, 'a', ctx()), 'b', ctx());
      expect(alone).toMatchObject({ phase: 'end', winner: 'a' });
      expect(game.result(wait(alone))).toEqual({ winners: ['e'], places: [['e']], side: 'a' });
    }
  });

  it('stops waiting for them, and forgets their guess, but not once it’s shown', () => {
    let d = say(until(begin(['e'], ['a', 'b', 'c']), 'guess'), { e: 20, a: 20, b: 20 });
    expect(d.until - t).toBe(JAR_GUESS_MS);
    d = game.leave(d, 'c', ctx());
    expect(d.until - t).toBe(JAR_CLOSE_MS);
    expect(game.leave(d, 'b', ctx()).guesses).toEqual({ e: 20, a: 20 });
    expect(game.leave(wait(d), 'b', ctx()).guesses).toEqual({ e: 20, a: 20, b: 20 });
    // Leaving after it's over changes no winner.
    const over = until(begin(['e'], ['a', 'b']), 'end');
    expect(game.leave(over, 'a', ctx())).toMatchObject({ phase: 'end', winner: over.winner });
  });
});

const props = (d: JarData, you: string | null) => {
  const keys = [...d.eyes, ...d.crowd];
  return { view: view(d, you), people: Object.fromEntries(keys.map((k) => [k, { name: k.toUpperCase(), picture: null }])), players: keys, you, send: () => {}, disabled: false, colors: {} };
};
const phone = (d: JarData, you: string) => renderToStaticMarkup(createElement(screens.Phone, props(d, you)));
const tv = (d: JarData) => renderToStaticMarkup(createElement(screens.Tv, props(d, null)));
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('the screens', () => {
  it('a phone has a keypad for both sides, the picture for a sharp eye only, and a mark once it’s saved', () => {
    let d = begin(['e'], ['a', 'b']);
    expect(phone(d, 'e')).toContain('Some marbles');
    expect(phone(d, 'a')).not.toContain('Some marbles');
    expect(text(phone(d, 'a'))).toContain('Look at the TV!');
    for (const k of ['e', 'a']) expect(phone(d, k).match(/<button/g)).toHaveLength(12);
    d = say(until(d, 'guess'), { a: 44 });
    expect(phone(d, 'a')).toContain('aria-label="Saved"');
    expect(phone(d, 'b')).not.toContain('aria-label="Saved"');
    expect(phone(d, 'e')).not.toContain('Some marbles');
  });

  it('phones wait for the TV to say how a round went', () => {
    let d = until(say(until(begin(['e'], ['a', 'b']), 'guess'), { a: 44, e: 45 }), 'reveal');
    expect(text(phone(d, 'a'))).toContain('Watch the TV! You said 44.');
    expect(text(phone(d, 'a'))).not.toContain(`There were`);
    t += revealAt.told + 50;
    expect(text(phone(d, 'a'))).toContain(`There were ${d.picture.at.length}`);
    d = until(d, 'end');
    expect(text(phone(d, 'e'))).toMatch(/wins!/);
  });

  it('a digit too many starts again, and nothing starts with 0', () => {
    expect([typed('', '4'), typed('4', '7'), typed('19', '9'), typed('47', '5'), typed('', '0'), typed('47', 'back'), typed('4', '0'), typed('20', '0')]).toEqual(['4', '47', '199', '5', '', '4', '40', '']);
  });

  it('the TV shows the picture, covers it, lands every guess, then says how many and who was closer', () => {
    let d = begin(['e'], ['a', 'b']);
    expect(tv(d)).toContain('Some marbles');
    d = until(d, 'guess');
    expect(tv(d)).not.toContain('Some marbles');
    const n = d.picture.at.length;
    d = until(say(d, { e: n, a: n + 9, b: n + 9 }), 'reveal');
    expect(text(tv(d))).toContain('How many marbles were there?');
    expect(tv(d)).toContain('0 of 3 rounds');
    expect(tv(d)).not.toContain('1 of 3 rounds');
    t += revealAt.told + 50;
    expect(text(tv(d))).toContain('E was closer!');
    expect(tv(d)).toContain('1 of 3 rounds');
    expect(revealAt.told).toBeLessThan(JAR_REVEAL_MS - 2_000);
    expect(text(tv(until(d, 'end')))).toMatch(/wins?!/);
  });

  it('stacks guesses that would cover each other, and one wild guess doesn’t squash the line', () => {
    const at = stack([['a', 40], ['b', 40], ['c', 80], ['d', 41]], (n) => n * 10, 30);
    expect(Object.fromEntries(at.map((o) => [o.k, o.row]))).toEqual({ a: 0, b: 1, d: 2, c: 0 });
    expect(lineEnds(40, [38, 199]).hi).toBeLessThanOrEqual(90);
    const { lo, hi } = lineEnds(24, [18, 31]);
    expect(lo).toBeLessThan(18);
    expect(hi).toBeGreaterThan(31);
  });

  it('has an icon that’s one picture with no words', () => {
    const html = renderToStaticMarkup(createElement(MarbleJarIcon, { className: 'size-full' }));
    expect(html.match(/<svg/g)).toHaveLength(1);
    expect(html).toContain('class="size-full"');
    expect(html).not.toContain('<text');
  });
});
