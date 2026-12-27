/**
 * The TV's camera on a Quest board: what part of the map to show. On a turn it moves in
 * close on that goat, a little ahead of it down the way; at a fork it shows the goat and
 * every way's arrow; while the Box is delivered it shows the trip; otherwise the whole map,
 * as it is on a turn when whoever's choosing asks for it on their phone (`wide`).
 * Plain math in map units (MAP_W × MAP_H), no React: `useCamera` glides between the views.
 */
import { MAP_H, MAP_W, type QuestMap } from '../../../../shared/quest/map';
import { BADGE_R, forkWays } from '../ways';
import type { XY } from './geometry';

/** A part of the map, in map units. A camera's view is always the map's shape (16:9). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What the camera should show. */
export interface Shot {
  /** What must be in view, every part of it clear of the TV's header and standings. */
  show: Rect[];
  /** What to put in the middle of the clear part of the TV; left out, the middle of `show`. */
  at?: XY;
  /** How close at most: 1 is the whole map, 2 half as wide. Less when `show` needs the room. */
  zoom: number;
}

/**
 * The part of the board the TV leaves clear, as fractions of it across and down: the
 * header runs across the top, the standings down the right 17%, and toasts pop up at the
 * bottom. The map itself keeps spaces out from under the standings (`MOUNTAIN_SAFE`).
 */
export interface Clear {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export const TV_CLEAR: Clear = { left: 0.01, top: 0.1, right: 0.82, bottom: 0.92 };

/** How close the camera comes on a turn. */
export const TURN_ZOOM = 1.8;

/**
 * How far down the map the header reaches when the camera is in close on a turn at the
 * map's top, as it is on Goat Mountain's last stretch: nothing a turn shows may be above it.
 */
export const HEADER_LINE = (TV_CLEAR.top * MAP_H) / TURN_ZOOM;

/** The bubble counting the steps a walk has left: its radius, in map units (with its outline, 4 more). */
export const BUBBLE_R = 34;

/** The step-count bubble's middle, and how far round to which side of its goat it is. */
export interface Bubble {
  cx: number;
  cy: number;
  s: number;
  side: 1 | -1;
}

/**
 * Where the step-count bubble goes for a goat standing (or lifted, mid-hop) at `x`, `y`, a
 * piece `tall` units high and `half` its width across: over its head; near the map's top
 * it eases round to its side, pointing at it (`s` 0 to 1 of the way round, on `side`), so
 * it stays under the header. At a fork it goes round as far as it must, on the nearer
 * side, to be clear of the signs (`avoid`: each badge or arrowhead's middle and radius).
 */
export function bubbleAt(x: number, y: number, tall: number, half: number, avoid: readonly (XY & { r: number })[] = []): Bubble {
  const over = y - tall - BUBBLE_R - 10;
  // A fork's view is wider than a turn's, so the header reaches further down it: as far as on the whole map, at most.
  const top = (avoid.length ? TV_CLEAR.top * MAP_H : HEADER_LINE) + BUBBLE_R + 12;
  const s = Math.min(1, Math.max(0, (top - over) / 80));
  const side = x > MAP_W - 240 ? -1 : 1;
  const round = (k: number, to: 1 | -1): Bubble => ({ cx: x + to * k * (half + BUBBLE_R + 8), cy: Math.max(over + (k - s) * 80, top), s: k, side: to });
  let best = round(s, side);
  if (!avoid.length) return best;
  /** How far it is from the nearest sign. */
  const room = (b: Bubble) => Math.min(...avoid.map((a) => Math.hypot(b.cx - a.x, b.cy - a.y) - a.r)) - BUBBLE_R - 6;
  for (let k = s; k < 1.001; k += 0.1) {
    for (const to of [side, side === 1 ? -1 : 1] as const) {
      const b = round(Math.min(1, k), to);
      if (room(b) >= 0) return b;
      if (room(b) > room(best)) best = b;
    }
  }
  return best;
}

export const WHOLE: Rect = { x: 0, y: 0, w: MAP_W, h: MAP_H };

const ASPECT = MAP_H / MAP_W;
const EPS = 0.5;

/** One rectangle round all of them. */
export function bounds(rects: Rect[]): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of rects) {
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.w);
    y1 = Math.max(y1, r.y + r.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The clear part of the TV when it shows `view`, in map units. */
export function clearPart(view: Rect, clear: Clear = TV_CLEAR): Rect {
  return {
    x: view.x + clear.left * view.w,
    y: view.y + clear.top * view.h,
    w: (clear.right - clear.left) * view.w,
    h: (clear.bottom - clear.top) * view.h,
  };
}

/** Whether `inner` is wholly inside `outer`. */
export function inside(inner: Rect, outer: Rect): boolean {
  return inner.x >= outer.x - EPS && inner.y >= outer.y - EPS && inner.x + inner.w <= outer.x + outer.w + EPS && inner.y + inner.h <= outer.y + outer.h + EPS;
}

/** `r` with `f` of its width and height taken off each side. */
function shrink(r: Rect, f: number): Rect {
  return { x: r.x + r.w * f, y: r.y + r.h * f, w: r.w * (1 - 2 * f), h: r.h * (1 - 2 * f) };
}

/** Holding still, what it shows must stay this far in from the clear part's sides (a share of it), clear of the die and toasts. */
const HOLD_MARGIN = 0.12;

/** A view kept on the map: never past its edges, never wider than it. */
export function clampView(view: Rect): Rect {
  const w = Math.min(MAP_W, Math.max(1, view.w));
  const h = w * ASPECT;
  return { x: Math.min(MAP_W - w, Math.max(0, view.x)), y: Math.min(MAP_H - h, Math.max(0, view.y)), w, h };
}

/**
 * The view for a shot: as close as `zoom` allows with everything in `show` inside the clear
 * part of the TV, centred on `at` where it can be, and never past the map's edges. Nothing
 * to show (or no shot) is the whole map. `show` is first cut to what the whole map shows
 * clear, so a goat by the map's edge doesn't push the camera out to the whole map.
 *
 * `hold`: the view now. If it's as close as this shot wants and already shows everything
 * well inside the clear part, it stays (for people who reduce motion: the view cuts only when it must).
 */
export function frame(shot: Shot | null, clear: Clear = TV_CLEAR, hold?: Rect): Rect {
  if (!shot || shot.show.length === 0 || shot.zoom <= 1) return WHOLE;
  const room = clearPart(WHOLE, clear);
  const b0 = bounds(shot.show);
  const x0 = Math.max(room.x, b0.x);
  const y0 = Math.max(room.y, b0.y);
  const x1 = Math.min(room.x + room.w, b0.x + b0.w);
  const y1 = Math.min(room.y + room.h, b0.y + b0.h);
  if (x1 <= x0 || y1 <= y0) return WHOLE;
  const b: Rect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };

  const cw = clear.right - clear.left;
  const ch = clear.bottom - clear.top;
  // Wide enough for `show` across and down, but no closer than `zoom`.
  const least = Math.max(MAP_W / shot.zoom, b.w / cw, b.h / ch / ASPECT);
  if (least >= MAP_W - EPS) return WHOLE;

  if (hold && Math.abs(hold.w - least) < 2 && inside(b, shrink(clearPart(hold, clear), HOLD_MARGIN))) return hold;

  const at = shot.at ?? { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const cu = (clear.left + clear.right) / 2;
  const cv = (clear.top + clear.bottom) / 2;
  // Right by the map's edge, the clamp can push `show` under the standings or the header:
  // then step back a little at a time until it's clear.
  for (let w = least; w < MAP_W; w *= 1.08) {
    const h = w * ASPECT;
    let x = at.x - cu * w;
    let y = at.y - cv * h;
    // Keep all of `show` in the clear part.
    x = Math.min(x, b.x - clear.left * w);
    x = Math.max(x, b.x + b.w - clear.right * w);
    y = Math.min(y, b.y - clear.top * h);
    y = Math.max(y, b.y + b.h - clear.bottom * h);
    const view = clampView({ x, y, w, h });
    if (inside(b, clearPart(view, clear))) return view;
  }
  return WHOLE;
}

// ---------- What a Quest turn shows ----------

/** Where a goat is drawn (usePlayback's `at`): a space, or partway between two. */
export interface GoatAt {
  from: number;
  to: number;
  t: number;
}

/** How far the camera looks ahead of a goat down its way, in map units, and how far toward that it leans. */
const AHEAD = 260;
const LEAN = 0.4;

/** A goat's box on the board: its piece stands about 135 units tall over its space, about 90 wide. */
export function goatBox(p: XY, pad = 0): Rect {
  return { x: p.x - 48 - pad, y: p.y - 140 - pad, w: 96 + pad * 2, h: 152 + pad * 2 };
}

/** Where a goat stands, flat (without its hop's arc, so the camera doesn't bob). */
export function goatSpot(map: QuestMap, at: GoatAt): XY | null {
  const a = map.spaces[at.from];
  const b = map.spaces[at.to];
  if (!a || !b) return null;
  const t = Math.min(1, Math.abs(at.t));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** The point `AHEAD` units on from a goat down the way it walks (where ways split, between them). */
export function aheadOf(map: QuestMap, at: GoatAt): XY | null {
  const here = goatSpot(map, at);
  if (!here) return null;
  // Sliding (back down the mountain, a rockslide): no way to look down.
  if (at.t < 0) return here;
  const pts: XY[] = [here];
  let ids = [at.to];
  for (let i = 0; i < 4; i++) {
    const s = ids.map((id) => map.spaces[id]!).filter(Boolean);
    if (!s.length) break;
    if (i > 0) pts.push({ x: s.reduce((n, q) => n + q.x, 0) / s.length, y: s.reduce((n, q) => n + q.y, 0) / s.length });
    else pts.push({ x: s[0]!.x, y: s[0]!.y });
    // Follow one way on (the first), so a split doesn't snowball into the whole map.
    ids = s.length === 1 ? s[0]!.next : [...new Set(s.flatMap((q) => q.next.slice(0, 1)))];
    if (!ids.length) break;
  }
  let left = AHEAD;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d >= left) return { x: a.x + ((b.x - a.x) * left) / d, y: a.y + ((b.y - a.y) * left) / d };
    left -= d;
  }
  return pts.at(-1)!;
}

export interface TurnCamera {
  /** Where each goat is drawn. */
  at: GoatAt[];
  /** The goat to follow (whose turn it is, or the one hopping), or null. */
  piece: number | null;
  /** The fork its goat stands at, picking a way, or null. */
  fork: number | null;
  /** A bought Box on its way between two spots, or null. */
  deliver: { from: number; to: number } | null;
  /** A goat sliding from one space to another (back down the mountain, a rockslide, a gust): both ends show. */
  trip?: { from: number; to: number } | null;
  /** Whoever's turn it is asked to see the whole map, and their goat is standing still. */
  wide?: boolean;
}

/** What the TV's camera shows on a Quest board now: null for the whole map. */
export function questShot(map: QuestMap, c: TurnCamera): Shot | null {
  if (c.deliver) {
    // The Box stands up from its spot's tile; show both spots, each with room round it, and the water or space between.
    const spot = (id: number): Rect | null => {
      const s = map.spaces[id];
      return s ? { x: s.x - 180, y: s.y - 190, w: 360, h: 230 } : null;
    };
    const show = [spot(c.deliver.from), spot(c.deliver.to)].filter((r): r is Rect => !!r);
    return show.length ? { show, zoom: TURN_ZOOM } : null;
  }
  if (c.trip) {
    // A slide is quick and can cross the map: frame where it starts and where it ends, and all between.
    const show = [c.trip.from, c.trip.to].filter((id) => map.spaces[id]).map((id) => goatBox(map.spaces[id]!, 60));
    return show.length ? { show, zoom: TURN_ZOOM } : null;
  }
  if (c.piece === null || c.wide) return null;
  const at = c.at[c.piece];
  if (!at) return null;
  const here = goatSpot(map, at);
  if (!here) return null;
  if (c.fork !== null && map.spaces[c.fork]) {
    // The goat, with room over it for its step count, and the start of every way: each arrow and its badge.
    const show: Rect[] = [goatBox(here, 70)];
    for (const w of forkWays(map, c.fork)) {
      for (const p of w.points) show.push({ x: p.x - 60, y: p.y - 60, w: 120, h: 120 });
      const r = BADGE_R + 30;
      show.push({ x: w.badge.x - r, y: w.badge.y - r, w: r * 2, h: r * 2 });
    }
    return { show, zoom: TURN_ZOOM };
  }
  const ahead = aheadOf(map, at) ?? here;
  const mid = { x: here.x, y: here.y - 60 };
  return {
    show: [goatBox(here, 70)],
    at: { x: mid.x + (ahead.x - here.x) * LEAN, y: mid.y + (ahead.y - here.y) * LEAN },
    zoom: TURN_ZOOM,
  };
}
