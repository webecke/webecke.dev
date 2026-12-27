/**
 * The screens while the room practices (src/games/quest/Library.tsx, QuestPages.tsx): the
 * minigame's own, on the phones and the TV, as in a real round, with the Practice mode banner
 * on every one and End practice on the phones; then its places. Rendered to HTML, no browser.
 */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import { DEFAULT_AUDIO, type RoomView } from '../shared/party/online';
import type { Minigame } from '../shared/quest/minigame';
import { MINIGAMES } from '../shared/quest/minigames/index';
import { DEFAULT_SETTINGS, apply, start, view, type QuestData, type QuestMessage } from '../shared/quest/rules';

// The page's code is checked by tsconfig.json; the tests' tsconfig has no JSX or DOM, so the
// screens load by a path tsc doesn't follow.
const SCREENS = '../src/games/quest/Library';
const { LibraryPhone, LibraryTv } = (await import(/* @vite-ignore */ SCREENS)) as Record<'LibraryPhone' | 'LibraryTv', ComponentType<Record<string, unknown>>>;

// Each minigame's screens are their own download: here before they're drawn, as on a page a moment later.
const LIST = '../src/games/quest/minigames/index';
const { loadMinigame } = (await import(/* @vite-ignore */ LIST)) as { loadMinigame(id: string): Promise<unknown> };
await loadMinigame('stopclock');

const t = Date.parse('2026-12-26T19:00:00Z');
let seed = 5;
const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646 });
const seats = (...names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null }));
const looking = (seat: string | null): Looking => ({ seat, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: seat === null, runner: false, now: t });
const ok = <D,>(c: { data: D } | { error: string }): D => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};
const send = (d: QuestData, seat: string, msg: QuestMessage) => ok(apply(d, seat, seat === 'ann', msg, ctx(), 1));

const room = (you: string | null): RoomView => ({
  code: 'BRKLIB',
  host: 'ann',
  hostName: 'Ann',
  seats: [],
  you,
  tv: you === null,
  runner: false,
  tvs: 1,
  watching: 0,
  activity: null,
  signup: null,
  choice: 'quest',
  shelf: {},
  history: [],
  canTakeHost: false,
  audio: DEFAULT_AUDIO,
  kicked: false,
});

/** A phone's screen, as HTML. */
const phone = (d: QuestData, you: string) => renderToStaticMarkup(createElement(LibraryPhone, { v: view(d, looking(you)), room: room(you), send: () => {}, disabled: false }));
const tv = (d: QuestData) =>
  renderToStaticMarkup(
    createElement(LibraryTv, {
      v: view(d, looking(null)),
      room: room(null),
      connected: true,
      corner: null,
      sound: { on: true, blocked: false, toggle: () => {}, play: () => {} },
      full: { can: false, on: false, toggle: () => {} },
    }),
  );

/** The Library with Ann (the host), Ben and Cat, on Stop the Clock's intro card, Ben ready. */
function intro(): QuestData {
  let d = ok(start(seats('Ann', 'Ben', 'Cat'), DEFAULT_SETTINGS, ctx()));
  d = send(d, 'ann', { t: 'library' });
  d = send(d, 'ann', { t: 'play', id: 'stopclock' });
  return send(d, 'ben', { t: 'ready' });
}

/** Whether the button with this text is disabled. */
function disabled(html: string, text: string): boolean {
  const at = html.indexOf(text);
  expect(at, text).toBeGreaterThan(0);
  const tag = html.slice(html.lastIndexOf('<button', at), at);
  return /<button[^>]* disabled=""/.test(tag);
}

describe('The Library practicing, on every screen', () => {
  it('before: the intro card, Practice for those playing, no banner', () => {
    const d = intro();
    for (const k of ['ann', 'ben', 'cat']) {
      const html = phone(d, k);
      expect(html).toContain('</svg> Practice</button>');
      expect(html).not.toContain('End practice');
    }
    expect(disabled(phone(d, 'ann'), 'Back to Quest setup')).toBe(false);
    expect(tv(d)).not.toContain('Practice mode');
  });

  it('during: every phone has the banner with End practice, and the minigame, and the TV shows it under Practice mode', () => {
    const card = intro();
    const d = send(card, 'cat', { t: 'practice' });
    for (const k of ['ann', 'ben', 'cat']) {
      const html = phone(d, k);
      expect(html, k).toContain('aria-label="Practice"');
      expect(html, k).toContain('End practice');
      expect(html, k).not.toContain('</svg> Practice</button>');
    }
    expect(phone(d, 'cat')).toContain('You started it.');
    expect(phone(d, 'ann')).toContain('Cat started it.');
    // The host can't leave the card for setup until practice ends.
    expect(disabled(phone(d, 'ann'), 'Back to Quest setup')).toBe(true);
    const screen = tv(d);
    expect(screen).toContain('Practice mode');
    expect(screen).not.toContain('Tap Ready on your phone');
    // Below the banner, it's what the TV shows in the real one.
    const real = tv(send(card, 'ann', { t: 'start' }));
    expect(real).not.toContain('Practice mode');
    const stage = (html: string) => html.slice(html.indexOf('quest-card'));
    expect(stage(screen)).toContain('Round 1 of');
    expect(stage(screen)).toBe(stage(real));
  });

  it('a duel: the one sitting it out gets the banner and watches', () => {
    const was = MINIGAMES.quickdraw;
    (MINIGAMES as Record<string, Minigame>).quickdraw = { ...was, round: false };
    try {
      let d = ok(start(seats('Ann', 'Ben', 'Cat'), DEFAULT_SETTINGS, ctx()));
      d = send(d, 'ann', { t: 'library' });
      d = send(d, 'ann', { t: 'play', id: 'quickdraw', two: ['ben', 'cat'] });
      d = send(d, 'ben', { t: 'practice' });
      const html = phone(d, 'ann');
      expect(html).toContain('End practice');
      expect(html).toContain('sitting this one out');
      expect(phone(d, 'cat')).not.toContain('sitting this one out');
    } finally {
      (MINIGAMES as Record<string, Minigame>).quickdraw = was;
    }
  });

  it('after the run: its places everywhere, still Practice mode', () => {
    const on = send(intro(), 'cat', { t: 'practice' });
    const d: QuestData = { ...on, phase: 'practiced', until: t + 8000, mg: { ...on.mg!, data: null }, last: { id: 'stopclock', places: [['cat'], ['ann', 'ben']], players: ['ann', 'ben', 'cat'] } };
    for (const html of [phone(d, 'ann'), tv(d)]) {
      expect(html).toContain('Practice mode');
      expect(html).toContain('nothing counts');
      expect(html).toContain('1st');
      expect(html).not.toContain('Play again');
    }
  });

  it('after End practice: back to the intro card everywhere, Ben still ready', () => {
    const d = send(send(intro(), 'cat', { t: 'practice' }), 'ann', { t: 'endPractice' });
    for (const k of ['ann', 'ben', 'cat']) {
      const html = phone(d, k);
      expect(html, k).not.toContain('End practice');
      expect(html, k).toContain('1 of 3 ready');
    }
    expect(tv(d)).toContain('Tap Ready on your phone · 1 of 3 ready');
  });
});
