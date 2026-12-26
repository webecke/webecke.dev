/**
 * The spaces-to-go count over a walking piece on the TV: right from when the die lands to
 * the last space, at every stop on the way, in real turns on every map, and after a reload
 * or a second Quest; drawn without HTML inside the map, which Safari can lose; and clear of a fork's signs. The TV's own
 * playback (`usePlayback`) runs here on a pretend clock, with just enough of a page for React.
 */
import { act, createElement, type ComponentType, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActivityCtx, Looking } from '../shared/party/activity';
import { MAP_IDS, type MapId } from '../shared/quest/map';
import { MAPS } from '../shared/quest/maps/index';
import { apply, deadline, DEFAULT_SETTINGS, ROLL_SHOW_MS, rollerOf, showMs, start, timeout, view, type QuestData, type QuestMessage, type QuestView } from '../shared/quest/rules';
import { BUBBLE_R, bubbleAt } from '../src/games/quest/board/camera';
import { AIR } from '../src/games/quest/board/motion';
import { forkSigns, mapForks } from '../src/games/quest/ways';
import { holdScreens } from '../src/party/clock';

// Loaded by paths tsc doesn't follow: the tests' tsconfig has no JSX or DOM.
const PLAYBACK = '../src/games/quest/usePlayback';
const PAGES = '../src/games/quest/QuestPages';
const SCREENS = '../src/party/screens/quest';
interface Play {
  at: { from: number; to: number; t: number }[];
  steps: { piece: number; left: number } | null;
  die: { event: { n: number; piece: number; roll: number[] }; rolling: boolean } | null;
  hopping: number | null;
}
const { usePlayback } = (await import(/* @vite-ignore */ PLAYBACK)) as { usePlayback: (v: QuestView) => Play };
const { StepsLeft } = (await import(/* @vite-ignore */ PAGES)) as { StepsLeft: ComponentType<Record<string, unknown>> };
const screens = ((await import(/* @vite-ignore */ SCREENS)) as { default: { Tv: (p: Record<string, unknown>) => ReactElement } }).default;

// ---------- A TV, as far as its playback goes ----------

const FRAME = 20;
const page = globalThis as unknown as Record<string, unknown>;
let root: Root | null = null;
let play: Play;
let onDraw: (p: Play) => void = () => {};
function Tv({ v }: { v: QuestView }) {
  play = usePlayback(v);
  onDraw(play);
  return null;
}
const show = (v: QuestView) => act(async () => root!.render(createElement(Tv, { v })));
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
function open() {
  const node: Record<string, unknown> = { nodeType: 1, nodeName: 'DIV', tagName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml', addEventListener() {}, removeEventListener() {} };
  node.ownerDocument = { nodeType: 9, addEventListener() {}, removeEventListener() {}, activeElement: null, defaultView: null };
  root = createRoot(node as never);
}
async function close() {
  if (root) await act(async () => root!.unmount());
  root = null;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'], now: Date.parse('2026-12-26T19:00:00Z') });
  page.window = globalThis;
  page.HTMLIFrameElement = class {};
  page.IS_REACT_ACT_ENVIRONMENT = true;
  page.requestAnimationFrame = (fn: () => void) => setTimeout(fn, FRAME);
  page.cancelAnimationFrame = (id: never) => clearTimeout(id);
  onDraw = () => {};
});
afterEach(async () => {
  holdScreens(false);
  await close();
  for (const k of ['window', 'HTMLIFrameElement', 'IS_REACT_ACT_ENVIRONMENT', 'requestAnimationFrame', 'cancelAnimationFrame']) delete page[k];
  vi.useRealTimers();
});

// ---------- A Quest, on the same clock ----------

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
function quest(map: MapId, seed: number) {
  const rand = seeded(seed);
  const ctx = (): ActivityCtx => ({ now: new Date(), rand });
  const ok = (c: { data: QuestData } | { error: string }) => {
    if ('error' in c) throw new Error(c.error);
    return c.data;
  };
  const names = ['Ann', 'Ben', 'Cat'];
  let d = ok(start(names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null })), { ...DEFAULT_SETTINGS, map, rounds: 6 }, ctx()));
  const say = (who: string, m: QuestMessage) => (d = ok(apply(d, who, who === 'ann', m, ctx())));
  say('ann', { t: 'go' });
  const tv = (): Looking => ({ seat: null, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: true, runner: false, now: Date.now() });
  return {
    rand,
    say,
    get d() {
      return d;
    },
    set d(x) {
      d = x;
    },
    view: () => view(d, tv()),
    who: () => rollerOf(d.pieces[d.turn!.piece]!)!,
    /** Time's up on this phase. */
    async out() {
      const ms = deadline(d)! - Date.now() + 1;
      if (ms > 0) await pass(ms);
      d = timeout(d, ctx()) ?? d;
    },
  };
}
/** How long the TV takes to show everything after event `n`. */
const showing = (d: QuestData, n: number) => d.events.filter((e) => e.n > n).reduce((sum, e) => sum + showMs(e), 0) + 200;

/** To the first turn, with `at` as where its piece stands and the die loaded to `roll`. */
async function turnAt(map: MapId, at: number, seed = 3) {
  const q = quest(map, seed);
  await q.out();
  expect(q.d.phase).toBe('roll');
  const i = q.d.turn!.piece;
  q.d = { ...q.d, pieces: q.d.pieces.map((p, j) => (j === i ? { ...p, at, marbles: 0 } : p)) };
  return q;
}
/** A piece short of `fork`, that rolls past it. */
async function toFork(map: MapId, fork: number) {
  const before = MAPS[map].spaces.find((s) => s.next.length === 1 && s.next[0] === fork)!.id;
  for (let seed = 3; ; seed++) {
    const q = await turnAt(map, before, seed);
    const start = q.view();
    q.say(q.who(), { t: 'roll' });
    if (q.d.phase === 'fork' && q.d.turn!.left >= 3) return { q, start };
  }
}

describe('the count on the TV', () => {
  for (const map of MAP_IDS)
    it(`is right at every hop and every stop, turn after turn, on ${map}`, async () => {
      const q = quest(map, 11);
      // Every power-up, and marbles for the Shop and the Box, often.
      const stock = () => (q.d = { ...q.d, pieces: q.d.pieces.map((p, i) => ({ ...p, items: ['double', 'gamble', 'extra'], marbles: i === 0 ? 0 : Math.max(p.marbles, 20) })) });
      open();
      await show(q.view());

      // What the count must be, from where the pieces are drawn: the roll, less every walked leg touched down on.
      let roll = -1;
      let total = 0;
      let done = 0;
      let leg = '';
      let down = false;
      let hops = 0;
      const wrong: string[] = [];
      onDraw = (p) => {
        if (!p.die) return;
        const { event, rolling } = p.die;
        if (event.n !== roll) {
          roll = event.n;
          total = event.roll.reduce((a, b) => a + b, 0);
          done = 0;
          leg = '';
        }
        const at = p.at[event.piece]!;
        if (!rolling && p.hopping === event.piece && at.t > 0 && at.from !== at.to) {
          const now = `${at.from}>${at.to}`;
          if (now !== leg) {
            // The leg before was finished, whether or not a frame fell in its last moments.
            if (leg && !down) done++;
            leg = now;
            down = false;
          }
          if (!down && at.t >= AIR[1] - 1e-9) {
            down = true;
            done++;
            hops++;
          }
        } else if (p.hopping === null) {
          leg = '';
          down = false;
        }
        // Between a leg's frame and its count there's a draw or two; `settled` below checks them once they're in.
      };
      const settled = (where: string) => {
        if (!play.die || play.die.rolling) return;
        const want = total - done;
        const got = play.steps?.left ?? 0;
        if (got !== want || (got > 0 && play.steps!.piece !== play.die.event.piece)) wrong.push(`${where}: shows ${got}, ${want} to go (roll ${total})`);
      };
      const stops: Record<string, number> = {};
      let turns = 0;
      for (let i = 0; i < 600 && turns < 45 && q.d.phase !== 'over'; i++) {
        const n = q.d.events.at(-1)?.n ?? 0;
        const { phase } = q.d;
        const had = q.d;
        if (phase === 'roll') {
          turns++;
          stock();
          const item = (['double', 'gamble', 'extra', null] as const)[Math.floor(q.rand() * 4)]!;
          if (item && !q.d.turn!.used) q.say(q.who(), { t: 'use', item });
          q.say(q.who(), { t: 'roll' });
        } else if (phase === 'fork') q.say(q.who(), { t: 'way', i: q.rand() < 0.5 ? 0 : 1 });
        else if (phase === 'shop') q.say(q.who(), { t: 'done' });
        else if (phase === 'box') q.say(q.who(), { t: 'box', buy: q.rand() < 0.5 });
        else if (phase === 'duel') q.say(q.who(), { t: 'pass' });
        else if (phase === 'round' || phase === 'moved') await q.out();
        // No minigames here: straight to the next round.
        else q.d = { ...q.d, phase: 'round', order: [0, 1, 2], turnAt: 0, turn: null, mg: null, wheel: null, until: Date.now() + 100 };
        await show(q.view());
        if (q.d === had || q.d.events.at(-1)?.n === n) continue;
        for (let left = showing(q.d, n); left > 0; left -= FRAME) {
          await pass(FRAME);
          settled(`turn ${turns}, ${q.d.phase}`);
        }
        // Everything shown: just what the game says, waiting for a choice or not.
        const t = q.d.turn!;
        expect(play.steps, `turn ${turns}, waiting at ${q.d.phase}`).toEqual(t.left > 0 ? { piece: t.piece, left: t.left } : null);
        if (t.left > 0) stops[q.d.phase] = (stops[q.d.phase] ?? 0) + 1;
      }
      expect(wrong).toEqual([]);
      expect(turns).toBe(45);
      expect(hops).toBeGreaterThan(100);
      expect(stops.fork).toBeGreaterThan(5);
    }, 60_000);

  it('is there on a TV that opens or reloads while someone’s choosing, and counts on from there', async () => {
    const { q } = await toFork('isles', 8);
    const { piece, left } = q.d.turn!;
    await pass(20_000);
    open();
    await show(q.view());
    expect(play.steps).toEqual({ piece, left });
    const n = q.d.events.at(-1)!.n;
    q.say(q.who(), { t: 'way', i: 0 });
    await show(q.view());
    const seen = new Set<number>();
    onDraw = (p) => void seen.add(p.steps?.left ?? 0);
    for (let ms = showing(q.d, n); ms > 0; ms -= FRAME) await pass(FRAME);
    expect([...seen]).toEqual(Array.from({ length: left + 1 }, (_, i) => left - i).filter((x) => x >= q.d.turn!.left));
  });

  it('keeps its pace after a pause', async () => {
    const { q, start } = await toFork('isles', 8);
    open();
    await show(start);
    await show(q.view());
    await pass(300);
    holdScreens(true);
    await pass(60_000);
    expect(play.die?.rolling).toBe(true);
    holdScreens(false);
    // Well into its first hop: still in the air, not hurrying to make up the minute.
    await pass(ROLL_SHOW_MS - 300 + 200);
    expect(play.hopping).toBe(q.d.turn!.piece);
    expect(play.steps?.left).toBe(q.d.turn!.left + 1);
  });

  it('starts over with each Quest: Play again goes straight from one to the next, and its events count from 1', () => {
    const tv = (game: number) => screens.Tv({ view: {}, room: { activity: { game } }, connected: true, corner: null });
    expect(tv(1).key).not.toBe(tv(2).key);
    expect(tv(2).key).toBe(tv(2).key);
  });
});

describe('the bubble', () => {
  const draw = (left: number) => renderToStaticMarkup(createElement(StepsLeft, { x: 700, y: 500, left, color: '#f00', avoid: [] }));

  it('draws its number as shapes, never HTML inside the map (blank in Safari)', () => {
    const pictures = new Set<string>();
    for (let n = 1; n <= 12; n++) {
      const svg = draw(n);
      expect(svg).toContain(`aria-label="${n} to go"`);
      expect(svg).not.toMatch(/foreignObject|<span|<div/i);
      // Dark strokes on the white circle, one for each digit, evenly either side of the middle.
      const number = svg.match(/<g class="qb-tick" fill="none" stroke="#1e293b".*?<\/g>/)![0];
      const xs = [...number.matchAll(/<path d="M[^"]+" transform="translate\(([-\d.]+) 0\)/g)].map((m) => Number(m[1]));
      expect(xs).toHaveLength(String(n).length);
      expect(xs.reduce((a, b) => a + b, 0)).toBe(0);
      pictures.add(number);
    }
    expect(pictures.size).toBe(12);
  });

  it('is clear of a fork’s letters and arrowheads, on every map', () => {
    for (const id of MAP_IDS)
      for (const { fork } of mapForks(MAPS[id])) {
        const { x, y } = MAPS[id].spaces[fork]!;
        const b = bubbleAt(x, y, 127, 46, forkSigns(MAPS[id], fork));
        for (const s of forkSigns(MAPS[id], fork)) expect(Math.hypot(b.cx - s.x, b.cy - s.y), `${id} ${fork}`).toBeGreaterThan(s.r + BUBBLE_R);
      }
  });
});
