/**
 * On your turn, your phone can zoom the TV out to the whole map (`{ t: 'look' }`,
 * shared/quest/rules.ts): who may and when, that it changes nothing else, that it goes back
 * in close by itself, and the phone's button for it. Rendered to HTML, no browser.
 */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import { questActivity } from '../shared/quest/activity';
import { MAPS } from '../shared/quest/maps/index';
import { DEFAULT_SETTINGS, apply, deadline, leave, start, timeout, view, type Phase, type QuestData, type QuestMessage, type QuestSettings } from '../shared/quest/rules';
import { frame, questShot, WHOLE } from '../src/games/quest/board/camera';

// Loaded by a path tsc doesn't follow: the tests' tsconfig has no JSX or DOM.
const SCREENS = '../src/games/quest/QuestPages';
const { PhaseCard } = (await import(/* @vite-ignore */ SCREENS)) as Record<'PhaseCard', ComponentType<Record<string, unknown>>>;

let t = 0;
let seed = 0;
/** How many random numbers have been drawn. */
let drawn = 0;
const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => (drawn++, (seed = (seed * 16807) % 2147483647) - 1) / 2147483646 });
const seats = (...names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null }));
const looking = (seat: string | null): Looking => ({ seat, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: seat === null, runner: false, now: t });
const ok = <D,>(c: { data: D } | { error: string }): D => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};
const send = (d: QuestData, seat: string, msg: QuestMessage) => ok(apply(d, seat, seat === 'ann', msg, ctx(), 1));
const wait = (d: QuestData): QuestData => {
  t = Math.max(t, deadline(d)!) + 1;
  return timeout(d, ctx())!;
};
const out: QuestMessage = { t: 'look', wide: true };
const close: QuestMessage = { t: 'look', wide: false };

/** The first turn, on the piece with Ann on it, about to roll. */
function turn(settings: Partial<QuestSettings> = {}, names = ['Ann', 'Ben', 'Cat']): QuestData {
  t = Date.parse('2026-12-26T19:00:00Z');
  seed = 5;
  drawn = 0;
  const d = send(ok(start(seats(...names), { ...DEFAULT_SETTINGS, ...settings }, ctx())), 'ann', { t: 'go' });
  const mine = d.pieces.findIndex((p) => p.players.includes('ann'));
  return wait({ ...d, order: [mine, ...d.order.filter((i) => i !== mine)] });
}

const map = MAPS.isles;
/** Ann's turn, stopped on a space to choose (`phase`) with steps left. */
function at(phase: 'fork' | 'shop' | 'box' | 'duel'): QuestData {
  const d = turn({ map: 'isles' });
  const kind = phase === 'box' ? null : phase;
  const space = kind ? map.spaces.find((s) => (kind === 'fork' ? s.next.length > 1 : s.kind === kind))!.id : d.box.space;
  const i = d.turn!.piece;
  return { ...d, phase, until: t + 30_000, pieces: d.pieces.map((p, j) => (j === i ? { ...p, at: space, marbles: 40 } : p)), turn: { ...d.turn!, rolled: true, left: phase === 'duel' ? 0 : 2, path: [space] } };
}

describe('asking for the whole map on your turn', () => {
  it('reads only a yes or a no', () => {
    expect(questActivity.parse(out)).toEqual(out);
    expect(questActivity.parse(close)).toEqual(close);
    for (const raw of [{ t: 'look' }, { t: 'look', wide: 1 }, { t: 'look', wide: 'yes' }]) expect(questActivity.parse(raw)).toBeNull();
  });

  it('goes out and back in, wherever you have a choice to make, and changes nothing else', () => {
    for (const d of [turn(), at('fork'), at('shop'), at('box'), at('duel')]) {
      const before = drawn;
      t += 3_000;
      const wide = send(d, 'ann', out);
      expect(view(wide, looking(null)).turn!.wide, d.phase).toBe(true);
      // The clock, the dice, the events and everything else stay as they were.
      expect({ ...wide, turn: d.turn }).toEqual(d);
      expect({ ...wide.turn, wide: undefined }).toEqual({ ...d.turn, wide: undefined });
      expect(drawn).toBe(before);
      // Asked again (a double tap): nothing changes.
      expect(send(wide, 'ann', out)).toBe(wide);
      expect(view(send(wide, 'ann', close), looking(null)).turn!.wide).toBe(false);
    }
  });

  it('is refused when it’s not your turn, even for the host, and for someone watching', () => {
    const d = turn();
    for (const k of ['ben', 'cat', 'nobody']) expect(apply(d, k, false, out, ctx())).toEqual({ error: 'It’s not your turn.' });
    expect(apply(d, 'ben', true, out, ctx())).toEqual({ error: 'It’s not your turn.' });
  });

  it('is refused when there’s nothing to choose', () => {
    const d = turn();
    for (const phase of ['moved', 'faceoff'] as Phase[]) expect(apply({ ...d, phase }, 'ann', true, out, ctx()), phase).toEqual({ error: 'Not now.' });
    for (const phase of ['round', 'wheel', 'intro', 'payout', 'bonus', 'over'] as Phase[]) expect(apply({ ...d, phase, turn: null }, 'ann', true, out, ctx()), phase).toHaveProperty('error');
    expect(apply(ok(start(seats('Ann', 'Ben'), DEFAULT_SETTINGS, ctx())), 'ann', true, out, ctx())).toHaveProperty('error');
  });

  it('anyone on the piece can, whoever is rolling', () => {
    const d = turn({ teams: 'pairs' }, ['Ann', 'Ben', 'Cat', 'Dan']);
    const p = d.pieces[d.turn!.piece]!;
    expect(p.players).toHaveLength(2);
    for (const k of p.players) expect(send(d, k, out).turn!.wide).toBe(true);
  });

  it('goes back in close by itself when the goat moves on, whatever the choice was', () => {
    const moves: [QuestData, QuestMessage][] = [
      [turn(), { t: 'roll' }],
      [at('fork'), { t: 'way', i: 1 }],
      [at('shop'), { t: 'done' }],
      [at('box'), { t: 'box', buy: true }],
      [at('box'), { t: 'box', buy: false }],
      [at('duel'), { t: 'pass' }],
    ];
    for (const [d, msg] of moves) {
      expect(send(send(d, 'ann', out), 'ann', msg).turn!.wide, `${d.phase} ${msg.t}`).toBeFalsy();
      // Time running out, too.
      t = d.until! - 1;
      expect(wait(send(d, 'ann', out)).turn!.wide, `${d.phase} time’s up`).toBeFalsy();
    }
  });

  it('stays out while you pick a power-up or shop', () => {
    const d = turn();
    const rich: QuestData = { ...d, pieces: d.pieces.map((p) => ({ ...p, items: ['double'] })) };
    const used = send(send(rich, 'ann', out), 'ann', { t: 'use', item: 'double' });
    expect(used.turn!.wide).toBe(true);
    expect(send(used, 'ann', { t: 'unuse' }).turn!.wide).toBe(true);
    expect(send(send(at('shop'), 'ann', out), 'ann', { t: 'buy', item: 'steady' }).turn!.wide).toBe(true);
  });

  it('is off for an extra roll, the next piece’s turn, and the turn of a piece whose people left', () => {
    const base = turn();
    const extra: QuestData = { ...base, turn: { ...base.turn!, extra: true, used: 'extra' } };
    let d = send(send(extra, 'ann', out), 'ann', { t: 'roll' });
    const piece = d.turn!.piece;
    for (let i = 0; i < 10 && !(d.phase === 'roll' && !d.turn!.rolled); i++) d = wait(d);
    expect(d.turn).toMatchObject({ piece, extra: false });
    expect(d.turn!.wide).toBeFalsy();
    d = send(d, 'ann', out);
    for (let i = 0; i < 10 && d.turn!.piece === piece; i++) d = wait(d);
    expect(d.turn!.piece).not.toBe(piece);
    expect(d.turn!.wide).toBeFalsy();
    expect(wait(leave(send(turn(), 'ann', out), 'ann', ctx())).turn!.wide).toBeFalsy();
  });

  it('is off in a game saved before there was one', () => {
    const saved = JSON.parse(JSON.stringify(turn())) as QuestData;
    expect(saved.turn).not.toHaveProperty('wide');
    expect((questActivity.view(saved, looking(null)) as ReturnType<typeof view>).turn!.wide).toBeFalsy();
    const c = questActivity.apply(saved, { seat: 'ann', host: true }, out, ctx());
    expect(ok(c).turn!.wide).toBe(true);
  });
});

describe('the camera when asked for the whole map', () => {
  it('shows all of it, at a fork too, but still follows a delivery', () => {
    const fork = map.spaces.find((s) => s.next.length > 1)!.id;
    const c = { at: [{ from: fork, to: fork, t: 1 }], piece: 0, fork, deliver: null };
    expect(frame(questShot(map, c))).not.toEqual(WHOLE);
    expect(frame(questShot(map, { ...c, wide: true }))).toEqual(WHOLE);
    const deliver = { from: map.boxSpots[0]!, to: map.boxSpots[1]! };
    expect(questShot(map, { ...c, deliver, wide: true })).toEqual(questShot(map, { ...c, deliver }));
  });
});

describe('the phone’s button', () => {
  const phone = (d: QuestData, you: string) => renderToStaticMarkup(createElement(PhaseCard, { v: view(d, looking(you)), room: { you, host: 'ann' }, send: () => {}, disabled: false, host: you === 'ann' }));

  it('is there for every choice on your turn, and says what a tap does next', () => {
    for (const d of [turn(), at('fork'), at('shop'), at('box'), at('duel')]) {
      expect(phone(d, 'ann'), d.phase).toContain('See whole map');
      expect(phone(d, 'ben'), d.phase).not.toContain('See whole map');
      const wide = phone(send(d, 'ann', out), 'ann');
      expect(wide, d.phase).toContain('Zoom back in');
      expect(wide).toContain('The TV shows the whole map.');
      expect(wide).not.toContain('See whole map');
    }
  });

  it('is on a teammate’s phone too, and gone while the goat moves', () => {
    const d = turn({ teams: 'pairs' }, ['Ann', 'Ben', 'Cat', 'Dan']);
    for (const k of d.pieces[d.turn!.piece]!.players) expect(phone(d, k)).toContain('See whole map');
    expect(phone({ ...turn(), phase: 'moved' }, 'ann')).not.toContain('whole map');
  });
});
