/** Half against half on the TV: red's player is on the left of every board, and so are their score and corner. */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DuelView } from '../shared/quest/kits/duel';
import { MINIGAMES } from '../shared/quest/minigames/index';

// Loaded by paths tsc doesn't follow: the tests' tsconfig has no JSX or DOM.
const screensOf = async (id: string) => ((await import(/* @vite-ignore */ `../src/games/quest/minigames/${id}`)) as { default: { Tv: ComponentType<Record<string, unknown>> } }).default;
const seats = ['Ann', 'Ben', 'Cat', 'Dot'].map((name) => ({ key: name.toLowerCase(), name, picture: null }));
const people = Object.fromEntries(seats.map((s) => [s.key, s]));

describe.each(['filler', 'dots'] as const)('Speed %s', (id) => {
  it('has red’s score on the left, whoever goes first', async () => {
    const { Tv } = await screensOf(id);
    const game = MINIGAMES[id].halves!;
    const firsts = new Set<string>();
    for (let n = 1; n <= 12; n++) {
      let seed = n * 7919;
      const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
      const now = 1_000_000;
      const data = game.start(seats, { now: new Date(now), rand }, { shape: 'half', a: ['ann', 'ben'], b: ['cat', 'dot'] });
      const v = game.view(data, { seat: null, host: { key: 'ann', name: 'Ann' }, online: new Set<string>(), tv: true, runner: false, now }) as DuelView;
      // Scores nobody could mix up: whoever goes first has 7, on every board.
      if (id === 'dots') for (const t of v.tables) (t.view as { score: number[] }).score = [7, 3];
      const html = renderToStaticMarkup(createElement(Tv, { view: v, people, players: seats.map((s) => s.key), you: null, send: () => {}, disabled: false }));
      const labels = id === 'dots' ? [...html.matchAll(/aria-label="(\d) to (\d), \d+ wins"/g)] : [...html.matchAll(/aria-label="(\w+) \d+, (\w+) \d+\. \d+ to win\."/g)];
      expect(labels).toHaveLength(2);
      v.tables.forEach((t, i) => {
        firsts.add(t.sides![0]);
        if (id === 'dots') expect(labels[i]!.slice(1)).toEqual(t.sides![0] === 'a' ? ['7', '3'] : ['3', '7']);
        else expect(['Ann', 'Ben']).toContain(labels[i]![1]);
      });
    }
    expect([...firsts].sort()).toEqual(['a', 'b']);
  });
});
