/**
 * The TV never gives away where a roll ends: the rules have the goat at the Shop (or a duel,
 * or the Box) as soon as the die is rolled, but the TV's panel and top bar wait until it has
 * shown the die land and the goat walk there. The real TV screen, drawn to HTML at each step
 * of the playback.
 */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ActivityCtx, Looking } from '../shared/party/activity';
import { DEFAULT_AUDIO, type RoomView } from '../shared/party/online';
import { MAPS } from '../shared/quest/maps/index';
import { apply, DEFAULT_SETTINGS, showMs, start, view, type QuestData, type QuestView } from '../shared/quest/rules';

// Just enough of a page for the TV's full screen button.
vi.stubGlobal('document', { fullscreenElement: null, documentElement: {} });

let play: Record<string, unknown> = {};
vi.mock('../src/games/quest/usePlayback', () => ({ usePlayback: () => play }));
// Loaded by a path tsc doesn't follow: the tests' tsconfig has no JSX or DOM.
const PAGES = '../src/games/quest/QuestPages';
const { QuestTv, phaseSound } = (await import(/* @vite-ignore */ PAGES)) as { QuestTv: ComponentType<Record<string, unknown>>; phaseSound: (phase: string, there: boolean) => { key: string; cue: string | null } };

const t = Date.parse('2026-12-26T19:00:00Z');
const ctx: ActivityCtx = { now: new Date(t), rand: () => 0.4 };
const ok = (c: { data: QuestData } | { error: string }) => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};
const tv: Looking = { seat: null, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: true, runner: false, now: t };
const room: RoomView = { code: 'BRKLIB', host: 'ann', hostName: 'Ann', seats: [], you: null, tv: true, runner: false, tvs: 1, watching: 0, activity: null, signup: null, choice: 'quest', shelf: {}, history: [], canTakeHost: false, audio: DEFAULT_AUDIO, kicked: false };

const map = MAPS[DEFAULT_SETTINGS.map];
const spot = (kind: string) => map.spaces.find((s) => s.kind === kind)!.id;

/** Ann's turn, stopped in `phase` at `at` as the rules have it. */
function stopped(phase: 'shop' | 'duel' | 'box', at: number): QuestView {
  let d = ok(start(['Ann', 'Ben'].map((name) => ({ key: name.toLowerCase(), name, picture: null })), DEFAULT_SETTINGS, ctx));
  d = ok(apply(d, 'ann', true, { t: 'go' }, ctx));
  const turn = { piece: 0, die: 'plain', rolled: true, left: 2, path: [at], extra: false } as unknown as QuestData['turn'];
  d = { ...d, phase, turn, until: t + 30_000, pieces: d.pieces.map((p, i) => ({ ...p, marbles: 25, at: i === 0 ? at : map.start })) };
  return view(d, tv);
}

const cases = [
  ['the Shop', 'shop', spot('shop'), 'is at the Shop', 'is shopping'],
  ['a duel', 'duel', spot('duel'), 'Duel!', 'is picking a rival'],
  ['the Box', 'box', map.boxSpots[0]!, 'can buy the Box', 'buy the Box for'],
] as const;

describe('what someone lands on or passes', () => {
  for (const [name, phase, at, panel, words] of cases)
    it(`shows ${name} on the TV only once their goat is there`, () => {
      const v = stopped(phase, at);
      const before = map.spaces.find((s) => s.next.includes(at))!.id;
      const die = { event: { n: 1, piece: 0, t: 'roll', die: 'plain', roll: [3] }, rolling: false };
      const base = { hopping: null, showing: null, die, counts: v.pieces.map(() => ({ marbles: 25, boxes: 0 })), box: v.box.space, steps: { piece: 0, left: 2 }, trip: null };
      const goats = (from: number, to: number, k: number) => [{ from, to, t: k }, { from: map.start, to: map.start, t: 1 }];
      const draw = (p: Record<string, unknown>) => {
        play = { ...base, ...p };
        return renderToStaticMarkup(createElement(QuestTv, { view: v, room, connected: true, corner: null }));
      };
      for (const [step, p] of Object.entries({
        'the view just in': { at: goats(before, before, 1) },
        'die tumbling': { at: goats(before, before, 1), die: { ...die, rolling: true } },
        'die landed': { at: goats(before, before, 1) },
        'on its way': { at: goats(before, at, 0.5), hopping: 0 },
        'a 0 rolled standing there': { at: goats(at, at, 1), die: { ...die, rolling: true } },
      })) {
        const html = draw(p);
        expect(html, step).not.toContain(panel);
        expect(html, step).not.toContain(words);
      }
      const html = draw({ at: goats(before, at, 1) });
      expect(html).toContain(panel);
      expect(html).toContain(words);
    });
});

it('plays the duel sound as the goat lands on it, not as the die is rolled', () => {
  const coming = phaseSound('duel', false);
  expect(coming.cue).toBeNull();
  // The sound plays when the key changes: as the goat gets there.
  expect(phaseSound('duel', true)).toEqual({ key: 'duel', cue: 'duel' });
  expect(coming.key).not.toBe('duel');
  expect(phaseSound('faceoff', true).cue).toBe('duel');
  expect(phaseSound('moved', true).cue).toBeNull();
});

describe('a Shield turning a duel down', () => {
  it('fills the TV, instead of a line over the map', () => {
    const v = { ...stopped('duel', spot('duel')), phase: 'moved' as const };
    const e = { n: 2, piece: 0, t: 'duel', other: 1, stakes: 'marbles', outcome: 'shield', amount: 0 } as const;
    play = { at: v.pieces.map((p) => ({ from: p.at, to: p.at, t: 1 })), hopping: null, showing: e, die: null, counts: v.pieces.map(() => ({ marbles: 25, boxes: 0 })), box: v.box.space, steps: null, trip: null };
    const draw = () => renderToStaticMarkup(createElement(QuestTv, { view: v, room, connected: true, corner: null }));
    const html = draw();
    expect(html).toContain('Blocked!');
    expect(html).toContain('aria-label="Ben’s Shield turns down Ann’s duel"');
    expect(html).not.toContain('quest-toast');
    // Long enough to see it.
    expect(showMs(e)).toBeGreaterThanOrEqual(3_000);
    play = { ...play, showing: { ...e, outcome: 'tie' } };
    expect(draw()).not.toContain('Blocked!');
  });
});
