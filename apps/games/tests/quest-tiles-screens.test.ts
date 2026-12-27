/**
 * Tiles Race's and Dash Race's screens (src/games/quest/kits/race.tsx, `byScore`): the score
 * and its unit, what the last one in needs, and a shared win. Rendered to HTML, no browser.
 */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { RaceView } from '../shared/quest/kits/race';

// By a path tsc doesn't follow: the tests' tsconfig has no JSX or DOM.
const screens = async (id: string) => ((await import(/* @vite-ignore */ `../src/games/quest/minigames/${id}`)) as { default: Record<'Phone' | 'Tv', ComponentType<Record<string, unknown>>> }).default;
const tiles = await screens('tiles');
const dash = await screens('dash');
const parry = await screens('parry');

const view = (phase: RaceView['phase'], scores: [seat: string, score: number, finished: number | null][], you: string | null, byScore = true): RaceView => {
  const rows = scores.map(([seat, score, finished]) => ({ seat, score, finished }));
  const me = rows.find((r) => r.seat === you);
  return { phase, seed: 7, goIn: 0, endsIn: 12_000, runMs: 40_000, ...(byScore ? { byScore: true as const } : {}), scores: rows, you: me ? { score: me.score, finished: me.finished !== null } : null };
};
const people = { ann: { name: 'Ann', picture: null }, ben: { name: 'Ben', picture: null }, cat: { name: 'Cat', picture: null } };
const html = (Screen: ComponentType<Record<string, unknown>>, v: RaceView, you: string | null) =>
  renderToStaticMarkup(createElement(Screen, { view: v, people, players: v.scores.map((s) => s.seat), you, send: () => {}, disabled: false }));

describe('Tiles Race on the screens', () => {
  const behind = (you: string | null) => view('play', [['ann', 30, 15_000], ['ben', 12, null]], you);

  it('says what the last one in needs, on the TV and both phones', () => {
    expect(html(tiles.Tv, behind(null), null)).toContain('Ben needs 31 tiles to win');
    expect(html(tiles.Tv, behind(null), null)).toContain('30 tiles');
    expect(html(tiles.Phone, behind('ben'), 'ben')).toContain('31 to win');
    expect(html(tiles.Phone, behind('ann'), 'ann')).toContain('Ben needs 31 tiles to win');
  });

  it('crowns whoever hit the most, though they were out first', () => {
    const v = (you: string | null) => view('shown', [['ben', 25, 20_000], ['ann', 30, 15_000]], you);
    expect(html(tiles.Tv, v(null), null)).toContain('Ann wins!');
    expect(html(tiles.Phone, v('ann'), 'ann')).toContain('You came 1st');
    expect(html(tiles.Phone, v('ben'), 'ben')).toContain('You came 2nd');
  });

  it('shares a win between the same counts', () => {
    const v = (you: string | null) => view('shown', [['ann', 30, 15_000], ['ben', 30, 20_000], ['cat', 4, 9_000]], you);
    expect(html(tiles.Tv, v(null), null)).toContain('Ann and Ben tie!');
    expect(html(tiles.Phone, v('ben'), 'ben')).toContain('You tied for 1st');
    expect(html(tiles.Phone, v('cat'), 'cat')).toContain('You came 3rd');
  });

  it('leaves the other score races as they were', () => {
    expect(html(parry.Tv, view('play', [['ann', 30, 15_000], ['ben', 12, null]], null, false), null)).toContain('1 still in');
    expect(html(parry.Tv, view('shown', [['ann', 30, 15_000], ['ben', 12, null]], null, false), null)).toContain('Ben wins!');
  });
});

describe('Dash Race on the screens', () => {
  it('says the points the last one in needs, on the TV and both phones', () => {
    const v = (you: string | null) => view('play', [['ann', 312, 15_000], ['ben', 7, null]], you);
    expect(html(dash.Tv, v(null), null)).toContain('Ben needs 313 points to win');
    expect(html(dash.Phone, v('ben'), 'ben')).toContain('313 to win');
    expect(html(dash.Phone, v('ann'), 'ann')).toContain('Ben needs 313 points to win');
  });

  it('crowns the most points, not the last one alive', () => {
    const v = (you: string | null) => view('shown', [['ben', 7, 40_000], ['ann', 312, 15_000]], you);
    expect(html(dash.Tv, v(null), null)).toContain('Ann wins!');
    expect(html(dash.Phone, v('ann'), 'ann')).toContain('You came 1st');
    expect(html(dash.Phone, v('ben'), 'ben')).toContain('You came 2nd');
  });

  it('shares a win between the same points', () => {
    expect(html(dash.Tv, view('shown', [['ann', 312, 15_000], ['ben', 312, 20_000]], null), null)).toContain('Ann and Ben tie!');
  });
});
