/** The speed duels' move clock on the phones and the TV (src/games/quest/kits/duel.tsx). */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DuelView } from '../shared/quest/kits/duel';
import { MINIGAMES } from '../shared/quest/minigames/index';

// Loaded by paths tsc doesn't follow: the tests' tsconfig has no JSX or DOM.
type Screen = ComponentType<Record<string, unknown>>;
const screensOf = async (id: string) => ((await import(/* @vite-ignore */ `../src/games/quest/minigames/${id}`)) as { default: { Tv: Screen; Phone: Screen } }).default;
const seats = ['Ann', 'Ben'].map((name) => ({ key: name.toLowerCase(), name, picture: null }));
const people = Object.fromEntries(seats.map((s) => [s.key, s]));
const now = 1_000_000;

/** What a page shows with this long left: `you` is who's looking (the mover, the other one, or the TV). */
async function shown(id: 'filler' | 'connect4' | 'dots' | 'tack', who: 'mover' | 'other' | 'tv', ms: number, computer = false) {
  const game = MINIGAMES[id];
  const data = game.start(seats, { now: new Date(now), rand: () => 0.4 });
  const look = (seat: string | null) => game.view(data, { seat, host: { key: 'ann', name: 'Ann' }, online: new Set<string>(), tv: seat === null, runner: false, now }) as DuelView;
  const t = look(null).tables[0]!;
  const mover = t.seats[t.toAct[0]!]!;
  const you = who === 'tv' ? null : who === 'mover' ? mover : seats.find((s) => s.key !== mover)!.key;
  const v = look(you);
  v.tables[0]!.moveEndsIn = ms;
  if (computer) v.tables[0]!.seats = v.tables[0]!.seats.map((s) => (s === mover ? null : s));
  const S = await screensOf(id);
  return renderToStaticMarkup(createElement(who === 'tv' ? S.Tv : S.Phone, { view: v, people, players: seats.map((s) => s.key), you, send: () => {}, disabled: false }));
}
const count = (html: string) => /role="timer" aria-label="(\d) seconds? to move">(\d)</.exec(html)?.slice(1).map(Number) ?? null;

describe.each(['filler', 'connect4', 'dots', 'tack'] as const)('Speed %s’s clock', (id) => {
  it('counts 3, 2, 1 on the phones and the TV, never more or less', async () => {
    for (const who of ['mover', 'other', 'tv'] as const)
      for (const [ms, secs] of [[5000, 3], [3000, 3], [2000, 2], [1001, 2], [1000, 1], [0, 1]] as const) expect(count(await shown(id, who, ms))).toEqual([secs, secs]);
  });

  it('goes round your own board in its color, only on your move', async () => {
    expect(await shown(id, 'mover', 3000)).toContain('outline-emerald-600');
    expect(await shown(id, 'mover', 1500)).toContain('outline-amber-400');
    expect(await shown(id, 'mover', 800)).toMatch(/outline-rose-600 quest-duel-hurry/);
    const other = await shown(id, 'other', 800);
    expect(other).toContain('outline-transparent');
    expect(other).not.toMatch(/outline-rose-600|bg-rose-600/);
  });

  it('shows none for a computer’s move', async () => {
    expect(count(await shown(id, 'tv', 900, true))).toBeNull();
    expect(count(await shown(id, 'other', 900, true))).toBeNull();
  });
});
