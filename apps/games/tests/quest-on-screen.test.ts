/** A phone's minigame starts all on the screen: its buttons were below the fold, with 3 seconds a move. */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { rps } from '../shared/quest/minigames/rps';

// Loaded by paths tsc doesn't follow: the tests' tsconfig has no JSX or DOM.
const ON_SCREEN = '../src/games/quest/onScreen';
const RPS = '../src/games/quest/minigames/rps';
type Bring = (box: object, page: object) => (() => void) | undefined;
const { bringOnScreen } = (await import(/* @vite-ignore */ ON_SCREEN)) as { bringOnScreen: Bring };
const screens = ((await import(/* @vite-ignore */ RPS)) as { default: { Phone: ComponentType<Record<string, unknown>> } }).default;

const box = (top: number, bottom: number) => ({ getBoundingClientRect: () => ({ top, bottom }) });
const page = (scrollY: number) => ({ innerHeight: 740, scrollY, scrollTo: vi.fn() });

describe('a minigame on a phone', () => {
  it('comes up under the bar when its buttons are off the bottom, and the page goes back after', () => {
    const p = page(30);
    const back = bringOnScreen(box(267, 910), p);
    expect(p.scrollTo).toHaveBeenLastCalledWith(0, 30 + 267 - 68);
    back!();
    expect(p.scrollTo).toHaveBeenLastCalledWith(0, 30);
  });

  it('comes back down to its top when the page was scrolled past it, and stays there', () => {
    const p = page(500);
    expect(bringOnScreen(box(-40, 600), p)).toBeUndefined();
    expect(p.scrollTo).toHaveBeenLastCalledWith(0, 500 - 40 - 68);
  });

  it('stays put when it all fits', () => {
    const p = page(0);
    expect(bringOnScreen(box(267, 700), p)).toBeUndefined();
    expect(p.scrollTo).not.toHaveBeenCalled();
  });
});

describe('Rock Paper Scissors with two sides', () => {
  const RED = '#c22b38';
  const BLUE = '#1f5fc4';
  const seats = ['ann', 'ben', 'cat', 'dot'].map((key) => ({ key, name: key, picture: null }));

  it('draws your hand in your side’s color on your phone, and theirs in theirs', () => {
    let t = 1_000_000;
    const ctx = () => ({ now: new Date(t), rand: () => 0.3 });
    const game = rps.halves!;
    let d = game.start(seats, ctx(), { shape: 'half', a: ['ann', 'ben'], b: ['cat', 'dot'] });
    while (d.phase !== 'play') {
      t = game.deadline(d)!;
      d = game.timeout(d, ctx())!;
    }
    for (const { key } of seats) {
      const next = game.apply(d, key, { t: 'pick', hand: key === 'ann' || key === 'ben' ? 'rock' : 'scissors' }, ctx());
      if ('error' in next) throw new Error(next.error);
      d = next.data;
    }
    /** Just the hands: the score strip has both colors, red first. */
    const hands = (you: string) => {
      const looking = { seat: you, host: { key: 'ann', name: 'Ann' }, online: new Set<string>(), tv: false, runner: false, now: t };
      const html = renderToStaticMarkup(createElement(screens.Phone, { view: game.view(d, looking), people: {}, players: seats.map((s) => s.key), you, send: () => {}, disabled: false }));
      return html.slice(html.indexOf('You’re playing'));
    };
    const [ann, cat] = [hands('ann'), hands('cat')];
    expect(ann.indexOf(RED)).toBeGreaterThan(-1);
    expect(ann.indexOf(BLUE)).toBeGreaterThan(ann.indexOf(RED));
    expect(cat.indexOf(BLUE)).toBeGreaterThan(-1);
    expect(cat.indexOf(RED)).toBeGreaterThan(cat.indexOf(BLUE));
  });
});
