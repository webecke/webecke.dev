/**
 * Where the TV draws each piece this frame, from where `usePlayback` says it is (`GoatAt`):
 * the point on the ground under it, following the way between spaces as the board draws
 * it, and its pose (`motion.ts`). Pieces sharing a space stand side by side in the order
 * they got there, and shuffle over smoothly to make room: before a piece lands where it'll
 * stand, so it lands in its own spot, and after one leaves.
 *
 * Where the Box sits on its tile (`box`: its space, or both ends while it's delivered) they
 * stand either side of it, and a piece hopping past goes round it, beside it, not through.
 * On Goat Mountain the Box waits past the summit's tile, so they stand on the tile as anywhere.
 *
 * People who reduce motion get the same places without the in-between: no arcs or squash,
 * no shuffling.
 */
import { useEffect, useReducer, useRef } from 'react';
import type { QuestMap } from '../../../../shared/quest/map';
import type { XY } from './geometry';
import type { PieceAt } from './motion';
import { screenPerf } from '../../../party/clock';
import { arrange, besideBox, ceilingAt, hopAlong, hopPose, joined, slidePose, slotOffsets, standsOn, STANDING, wayPoint, type Pose } from './motion';

export interface PieceSpot {
  /** The ground under the piece, in map units. */
  x: number;
  y: number;
  pose: Pose;
}

/** How long pieces on a space take to shuffle over (ms). */
export const SHUFFLE_MS = 300;

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerp = (a: XY, b: XY, t: number): XY => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const same = (a: XY, b: XY) => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;
const ZERO: XY = { x: 0, y: 0 };

interface Track {
  /** The offset from its space's middle it was last drawn at. */
  shown: XY;
  /** Where it's shuffling to, from where, since when. */
  aim: XY;
  from: XY;
  since: number;
  /** The leg it's moving along, and the offset it left from. */
  leg: string | null;
  launch: XY;
}

export function usePieces(map: QuestMap, at: PieceAt[], reduce: boolean, box: readonly number[] = []): PieceSpot[] {
  const order = useRef(new Map<number, number[]>());
  const tracks = useRef<Track[]>([]);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  // The screens' clock, so a shuffle holds while the game is paused.
  const now = screenPerf();

  // Who stands where, keeping each space's order.
  order.current = arrange(order.current, at.map(standsOn));
  const slot = (i: number, space: number | null): XY => {
    if (space === null) return ZERO;
    const list = order.current.get(space) ?? [i];
    const k = Math.max(0, list.indexOf(i));
    const s = map.spaces[space];
    if (s && box.includes(space)) return besideBox(list.length, s)[k] ?? ZERO;
    return slotOffsets(list.length, s?.x)[k] ?? ZERO;
  };
  /** Where a piece passes over a space it doesn't stop on: its middle, or beside the Box. */
  const passing = (space: number): XY => {
    const s = map.spaces[space];
    return s && box.includes(space) ? besideBox(1, s)[0]! : ZERO;
  };

  let moving = false;
  const out = at.map((p, i): PieceSpot => {
    const a = map.spaces[p.from];
    const b = map.spaces[p.to];
    if (!a || !b) return { x: 0, y: 0, pose: STANDING };
    const target = slot(i, standsOn(p));
    // A piece seen for the first time is already in its spot.
    const tr = (tracks.current[i] ??= { shown: target, aim: target, from: target, since: now, leg: null, launch: target });

    if (p.t >= 1 || p.from === p.to) {
      // Standing: shuffle over to its spot.
      tr.leg = null;
      if (!same(target, tr.aim)) {
        tr.from = tr.shown;
        tr.aim = target;
        tr.since = now;
      }
      const k = reduce ? 1 : Math.min(1, (now - tr.since) / SHUFFLE_MS);
      if (k < 1) moving = true;
      tr.shown = lerp(tr.from, tr.aim, ease(k));
      return { x: b.x + tr.shown.x, y: b.y + tr.shown.y, pose: STANDING };
    }

    // On the move: from the spot it left to the one it'll land in (the middle, passing by).
    const leg = `${p.from}>${p.to}`;
    if (tr.leg !== leg) {
      tr.leg = leg;
      tr.launch = tr.shown;
    }
    const end = p.stop ? target : passing(p.to);
    tr.aim = end;
    tr.from = end;
    const slide = p.t < 0;
    const along = slide ? -p.t : hopAlong(p.t);
    // Blown by a gust (or between spaces with no way): straight across.
    const blown = slide && (!!p.blown || !joined(map, p.from, p.to));
    const on = blown ? lerp(a, b, along) : wayPoint(map, p.from, p.to, along);
    const off = lerp(tr.launch, end, slide ? along : ease(along));
    tr.shown = off;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    let pose: Pose;
    if (reduce) pose = STANDING;
    else if (slide) {
      // Which way it's heading here, from the way's own curve, so a lean carries round bends.
      const ahead = wayPoint(map, p.from, p.to, Math.min(1, along + 0.04));
      const back = wayPoint(map, p.from, p.to, Math.max(0, along - 0.04));
      const len = Math.hypot(ahead.x - back.x, ahead.y - back.y) || 1;
      pose = slidePose(p.slide ?? along, blown ? Math.sign(b.x - a.x) : (ahead.x - back.x) / len, blown, dist, ceilingAt(a.y, b.y));
    } else pose = hopPose(p.t, dist, Math.max(-1, Math.min(1, (b.x - a.x) / 60)), ceilingAt(a.y, b.y));
    return { x: on.x + off.x, y: on.y + off.y, pose };
  });

  // Keep drawing while anyone is shuffling over.
  useEffect(() => {
    if (!moving) return;
    const raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  return out;
}
