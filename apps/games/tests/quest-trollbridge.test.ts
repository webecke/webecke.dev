/**
 * Troll Bridge (shared/quest/minigames/trollbridge.ts): the ridges, whose turn it is to hide,
 * how many must cross, secrets and people leaving; then its phone and TV screens, drawn to
 * HTML, and its icon.
 */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import { TROLL_CLOSE_MS, TROLL_END_MS, TROLL_FIRST_MS, TROLL_PICK_MS, TROLL_REVEAL_MS, bridgesAt, goatsNeeded, trollbridge as game, type TrollData, type TrollView } from '../shared/quest/minigames/trollbridge';

const T0 = Date.parse('2026-12-27T19:00:00Z');
let t = T0;
let rand = () => 0;
const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => rand() });
const seats = (keys: string[]): ActivitySeat[] => keys.map((key) => ({ key, name: key.toUpperCase(), picture: null }));
const looking = (seat: string | null): Looking => ({ seat, host: { key: 'x', name: 'X' }, online: new Set(), tv: seat === null, runner: false, now: t });
const view = (d: TrollData, seat: string | null) => game.view(d, looking(seat)) as TrollView;

function begin(a: string[], b: string[]): TrollData {
  t = T0;
  rand = () => 0;
  return game.start(seats([...a, ...b]), ctx(), { shape: 'few', a, b });
}
function pick(d: TrollData, picks: Record<string, number>): TrollData {
  for (const [k, bridge] of Object.entries(picks)) {
    const c = game.apply(d, k, { t: 'pick', bridge }, ctx());
    if ('error' in c) throw new Error(c.error);
    d = c.data;
  }
  return d;
}
const wait = (d: TrollData): TrollData => {
  t = d.until;
  return game.timeout(d, ctx())!;
};
/** A whole ridge with these picks: through its reveal. */
const ridge = (d: TrollData, picks: Record<string, number>) => wait(wait(pick(d, picks)));

describe('crossing the ridges', () => {
  it('has fewer bridges on each ridge, and the goats who weren’t flung go on', () => {
    expect(bridgesAt(4)).toEqual([5, 4, 3, 2]);
    expect(bridgesAt(2)).toEqual([5, 4, 3]);
    let d = begin(['t'], ['a', 'b', 'c']);
    expect(view(d, null).bridges[d.ridge]).toBe(5);
    d = wait(pick(d, { t: 2, a: 2, b: 0, c: 4 }));
    expect(d.phase).toBe('reveal');
    expect(d.out).toEqual({ a: 0 });
    d = wait(d);
    expect([d.phase, d.ridge, d.bridges[d.ridge]]).toEqual(['pick', 1, 4]);
    expect(view(d, null).up).toEqual(['b', 'c']);
    // Nobody's last pick follows them.
    expect(d.picks).toEqual({});
    expect(d.until - t).toBe(TROLL_PICK_MS);
  });

  it('is the goats’ when enough cross the last ridge, and every goat shares it, flung or not', () => {
    let d = begin(['t'], ['a', 'b', 'c']);
    d = ridge(d, { t: 0, a: 0, b: 1, c: 1 });
    for (let i = 1; i < 4; i++) d = ridge(d, { t: 0, b: 1, c: 1 });
    expect([d.phase, d.winner]).toEqual(['end', 'b']);
    expect(game.result(d)).toBeNull();
    t += 1;
    expect(d.until).toBe(t - 1 + TROLL_END_MS);
    d = wait(d);
    expect(game.result(d)).toEqual({ winners: ['a', 'b', 'c'], places: [['a', 'b', 'c'], ['t']], side: 'b' });
    expect(game.deadline(d)).toBeNull();
  });

  it('is the troll’s as soon as too few goats are left', () => {
    expect([2, 5, 6, 10, 11, 22].map(goatsNeeded)).toEqual([1, 1, 2, 2, 3, 5]);
    const goats = ['a', 'b', 'c', 'd', 'e', 'f'];
    // One of six is left, and two were needed.
    const d = ridge(begin(['t'], goats), { t: 3, a: 3, b: 3, c: 3, d: 3, e: 3, f: 1 });
    expect([d.phase, d.winner, d.ridge]).toEqual(['end', 'a', 0]);
    expect(game.result(wait(d))!.winners).toEqual(['t']);
  });

  it('gives two trolls a ridge each in turn, and only the one hiding picks', () => {
    let d = begin(['t', 'u'], ['a', 'b', 'c', 'd']);
    const who: string[] = [];
    while (d.phase === 'pick') {
      who.push(d.troll);
      const resting = d.troll === 't' ? 'u' : 't';
      expect(pick(d, { [resting]: 1 })).toEqual(d);
      d = ridge(d, { [d.troll]: 0, a: 1, b: 1, c: 1, d: 1 });
    }
    expect(who).toEqual(['t', 'u', 't', 'u']);
  });

  it('picks at random for anyone who didn’t', () => {
    let d = begin(['t'], ['a', 'b', 'c']);
    d = pick(d, { t: 4, a: 4 });
    const rolls = [0.99, 0.1];
    rand = () => rolls.shift()!;
    d = wait(d);
    expect(d.picks).toEqual({ t: 4, a: 4, b: 4, c: 0 });
    expect(Object.keys(d.out).sort()).toEqual(['a', 'b']);
  });

  it('lets a pick change until time’s up, and closes a moment after the last one', () => {
    let d = begin(['t'], ['a', 'b']);
    expect(d.until).toBe(T0 + TROLL_FIRST_MS);
    d = pick(d, { t: 0, a: 0 });
    expect(d.until).toBe(T0 + TROLL_FIRST_MS);
    d = pick(d, { b: 0 });
    expect(d.until).toBe(T0 + TROLL_CLOSE_MS);
    t += 1000;
    d = pick(d, { b: 3 });
    // Changing it doesn't start the moment over.
    expect(d.until).toBe(T0 + TROLL_CLOSE_MS);
    expect(wait(d).out).toEqual({ a: 0 });
  });

  it('refuses junk, and lets a pick that isn’t there or is too late go quietly', () => {
    for (const m of [null, 5, { t: 'pick' }, { t: 'pick', bridge: 5 }, { t: 'pick', bridge: -1 }, { t: 'pick', bridge: 1.5 }]) expect(game.parse(m)).toBeNull();
    let d = begin(['t'], ['a', 'b', 'c']);
    expect(game.apply(d, 'zed', { t: 'pick', bridge: 0 }, ctx())).toHaveProperty('error');
    d = ridge(d, { t: 0, a: 0, b: 1, c: 1 });
    expect(pick(d, { b: 4 })).toEqual(d);
    expect(pick(d, { a: 1 })).toEqual(d);
    d = wait(d);
    expect(pick(d, { b: 1 })).toEqual(d);
  });
});

describe('secrets', () => {
  it('shows nobody a pick but its picker until the reveal', () => {
    const d = pick(begin(['t', 'u'], ['a', 'b', 'c', 'd']), { t: 3, a: 2 });
    for (const k of ['a', 'b', 'u', null]) {
      const v = view(d, k);
      expect(v.shown).toBeNull();
      expect(v.picked.sort()).toEqual(['a', 't']);
      expect(v.mine).toBe(k === 'a' ? 2 : null);
      expect(v).not.toHaveProperty('picks');
    }
    expect(view(d, 't').mine).toBe(3);
    expect(view(wait(d), null).shown).toEqual({ troll: 3, goats: expect.objectContaining({ a: 2 }) });
  });
});

describe('leaving', () => {
  it('hands the hiding over to the other troll, whose pick starts fresh', () => {
    let d = pick(begin(['t', 'u'], ['a', 'b', 'c']), { t: 1, a: 1 });
    d = game.leave(d, 't', ctx());
    expect([d.troll, d.phase]).toEqual(['u', 'pick']);
    expect(d.picks).toEqual({ a: 1 });
  });

  it('is the goats’ when no troll is left, and the trolls’ when no goat is', () => {
    let d = game.leave(begin(['t'], ['a', 'b']), 't', ctx());
    expect([d.phase, d.winner]).toEqual(['end', 'b']);
    expect(game.result(wait(d))!.places).toEqual([['a', 'b']]);
    d = begin(['t'], ['a', 'b']);
    d = game.leave(game.leave(d, 'a', ctx()), 'b', ctx());
    expect([d.phase, d.winner]).toEqual(['end', 'a']);
  });

  it('closes when the only one still thinking leaves, and asks for fewer to cross', () => {
    let d = pick(begin(['t'], ['a', 'b', 'c', 'd', 'e', 'f']), { t: 0, a: 1, b: 1, c: 1, d: 1, e: 1 });
    expect(view(d, null).need).toBe(2);
    d = game.leave(d, 'f', ctx());
    expect(d.until).toBe(t + TROLL_CLOSE_MS);
    expect(view(d, null).need).toBe(1);
  });

  it('plays on when someone goes in the middle of a reveal', () => {
    let d = wait(pick(begin(['t', 'u'], ['a', 'b', 'c']), { t: 0, a: 1, b: 1, c: 1 }));
    d = game.leave(d, 't', ctx());
    expect(d.phase).toBe('reveal');
    d = wait(d);
    expect([d.phase, d.troll, d.ridge]).toEqual(['pick', 'u', 1]);
  });
});

// The page's code is checked by tsconfig.json; the tests' tsconfig has no JSX or DOM.
const SCREENS = '../src/games/quest/minigames/trollbridge';
const ART = '../src/games/quest/minigames/trollbridge-art';
interface Spot { x: number; y: number }
const mod = (await import(/* @vite-ignore */ SCREENS)) as {
  default: Record<'Phone' | 'Tv', ComponentType<Record<string, unknown>>>;
  pack(n: number, box: { x: number; y: number; w: number; h: number }, most: number, label?: number): { r: number; at: Spot[] };
  revealAt: Record<string, number>;
};
const art = (await import(/* @vite-ignore */ ART)) as { TrollBridgeIcon: ComponentType<{ className?: string }>; bridgeKind(r: number, i: number): number };

const NAMES: Record<string, string> = { t: 'Tess', u: 'Uma', a: 'Ann', b: 'Ben', c: 'Cat', d: 'Dan' };
const props = (d: TrollData, you: string | null) => ({
  view: view(d, you),
  people: Object.fromEntries(Object.entries(NAMES).map(([k, name]) => [k, { name, picture: null }])),
  players: [...d.trolls, ...d.goats],
  you,
  send: () => {},
  disabled: false,
});
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const phone = (d: TrollData, you: string) => renderToStaticMarkup(createElement(mod.default.Phone, props(d, you)));
const tv = (d: TrollData) => renderToStaticMarkup(createElement(mod.default.Tv, props(d, null)));
const buttons = (html: string) => (html.match(/<button/g) ?? []).length;

describe('the phone', () => {
  it('has a button for each bridge, for the troll hiding and the goats crossing, with your own pick marked', () => {
    let d = pick(begin(['t', 'u'], ['a', 'b', 'c']), { a: 1 });
    expect(buttons(phone(d, 'a'))).toBe(5);
    expect(phone(d, 'a').match(/aria-pressed="true"[^>]*aria-label="([^"]+)"/)![1]).toBe('Bridge 2');
    expect(phone(d, 'b')).not.toContain('aria-pressed="true"');
    expect(text(phone(d, 't'))).toContain('Hide under a bridge');
    expect(buttons(phone(d, 'u'))).toBe(0);
    expect(text(phone(d, 'u'))).toContain('Tess’s turn to hide');
    d = ridge(pick(d, { t: 1 }), { b: 0, c: 0 });
    expect(buttons(phone(d, 'b'))).toBe(4);
    expect(text(phone(d, 'a'))).toContain('You were flung at ridge 1');
  });

  it('doesn’t say how a ridge went before the TV has shown it', () => {
    const d = wait(pick(begin(['t'], ['a', 'b', 'c']), { t: 1, a: 1, b: 0, c: 0 }));
    expect(text(phone(d, 'a'))).toContain('Look at the TV!');
    expect(text(phone(d, 'a'))).not.toContain('Flung');
    t += mod.revealAt.told! + 1;
    expect(text(phone(d, 'a'))).toContain('Flung!');
    expect(text(phone(d, 'b'))).toContain('You made it!');
    expect(text(phone(d, 't'))).toContain('You flung 1 goat!');
  });
});

describe('the TV', () => {
  it('shows the ridge, who’s hiding, how many must cross and every bridge’s number, and no pick', () => {
    const d = pick(begin(['t'], ['a', 'b', 'c']), { t: 1, a: 1 });
    const words = text(tv(d));
    for (const s of ['Tess is hiding', 'Ridge 1 of 4', '3 goats left', '1 must make it', 'Ann', 'Ben', 'Cat', '1', '5']) expect(words).toContain(s);
    // The same picture wherever the picks are.
    expect(tv(pick(d, { t: 4, a: 0 }))).toBe(tv(d));
  });

  it('holds back who was flung until it has shown it, for a TV that opens late too', () => {
    const d = wait(pick(begin(['t'], ['a', 'b', 'c']), { t: 1, a: 1, b: 0, c: 0 }));
    expect(text(tv(d))).toContain('3 goats left');
    expect(text(tv(d))).not.toContain('went flying');
    t += mod.revealAt.told! + 1;
    expect(text(tv(d))).toContain('Bridge 2! Ann went flying!');
    expect(text(tv(d))).toContain('2 goats left');
    expect(mod.revealAt.told).toBeLessThan(TROLL_REVEAL_MS - 1_000);
  });

  it('says who won, and draws a game someone’s leaving ended', () => {
    const d = game.leave(begin(['t'], ['a', 'b']), 't', ctx());
    expect(text(tv(d))).toContain('The goats made it!');
  });

  it('fits any crowd in its box without overlapping', () => {
    const box = { x: 100, y: 50, w: 200, h: 310 };
    for (let n = 1; n <= 23; n++) {
      const { r, at } = mod.pack(n, box, 46);
      expect(r).toBeGreaterThan(20);
      for (const [i, p] of at.entries()) {
        expect(p.x - r).toBeGreaterThanOrEqual(box.x - 0.1);
        expect(p.x + r).toBeLessThanOrEqual(box.x + box.w + 0.1);
        expect(p.y - r).toBeGreaterThanOrEqual(box.y - 0.1);
        expect(p.y + r).toBeLessThanOrEqual(box.y + box.h + 0.1);
        for (const q of at.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThanOrEqual(2 * r);
      }
    }
  });
});

describe('the art', () => {
  it('never has two bridges alike on a ridge', () => {
    for (let r = 0; r < 4; r++) expect(new Set([0, 1, 2, 3, 4].map((i) => art.bridgeKind(r, i))).size).toBe(5);
  });
  it('has an icon that’s one picture and takes its size', () => {
    const html = renderToStaticMarkup(createElement(art.TrollBridgeIcon, { className: 'size-full' }));
    expect(html.match(/<svg/g)).toHaveLength(1);
    expect(html).toContain('class="size-full"');
    expect(html).not.toContain('<text');
  });
});
