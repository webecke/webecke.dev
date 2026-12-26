/**
 * The ways out of a fork, labelled so the TV and the phone match: each way gets a letter
 * and a color, in the order of the fork's `next` (A is `next[0]`, the short way or straight
 * on). The TV draws an arrow down the start of each way with its badge (`board/ForkSigns.tsx`);
 * the phone puts the same badge on each way's button (`QuestPages.tsx`). No React.
 */
import { MAP_H, MAP_W, type QuestMap } from '../../../shared/quest/map';
import { MOUNTAIN_SAFE } from '../../../shared/quest/maps/mountain';
import { legPoint, trailLegs, type TrailLeg, type XY } from './board/geometry';

/**
 * The labels, in `next` order. The letter does the real work; the colors differ in
 * lightness too (light gold, dark blue, mid vermilion), so they stay apart for people who
 * can't tell colors apart. `ink` is the letter's color on it.
 */
export const WAY_LABELS = [
  { letter: 'A', name: 'Gold', fill: '#FFC83D', ink: '#2a1a00' },
  { letter: 'B', name: 'Blue', fill: '#2B5FD9', ink: '#ffffff' },
  { letter: 'C', name: 'Vermilion', fill: '#E8590C', ink: '#1f0a00' },
] as const;

export type WayLabel = (typeof WAY_LABELS)[number];

/** The label for a fork's way `i` (its place in `next`). */
export function wayLabel(i: number): WayLabel {
  const l = WAY_LABELS[i];
  if (!l) throw new Error(`No label for way ${i}`);
  return l;
}

/** "A or B", "A, B or C": what someone picks between at a fork with `n` ways. */
export function wayLetters(n: number): string {
  const ls = WAY_LABELS.slice(0, n).map((l) => l.letter);
  return ls.length < 2 ? (ls[0] ?? '') : `${ls.slice(0, -1).join(', ')} or ${ls.at(-1)}`;
}

/** How far the TV's arrow runs down each way: this many steps, fewer where the way meets another. */
export const ARROW_LEGS = 2;
/** The badge's radius on the board, in map units (1600 across: about 105 pixels wide on a 1080p TV). */
export const BADGE_R = 44;
/** Where the arrow stops on its last leg, short of the space's tile. */
const ARROW_END = 0.7;

export interface ForkWay {
  /** Its place in the fork's `next`. */
  i: number;
  label: WayLabel;
  /** The spaces the arrow runs along: the fork, then the first steps down this way. */
  spaces: number[];
  /** The arrow's line, from the fork's middle to its tip, in map units. */
  points: XY[];
  /** Where the arrow's tip points: the way it's heading there, in degrees (0 is right, 90 down). */
  angle: number;
  /** The badge's middle, beside the arrow, clear of every space, the goats at the fork and the other way's arrow and badge. */
  badge: XY;
  /** The point on the arrow the badge hangs from. */
  anchor: XY;
}

/** The spaces that lead to each space. */
function ins(map: QuestMap): number[] {
  const n = map.spaces.map(() => 0);
  for (const s of map.spaces) for (const to of s.next) n[to]! += 1;
  return n;
}

/** The first steps down a way: up to `ARROW_LEGS`, stopping on a space where ways meet or split. */
function waySpaces(map: QuestMap, fork: number, first: number, into: number[]): number[] {
  const out = [fork, first];
  while (out.length <= ARROW_LEGS) {
    const at = map.spaces[out.at(-1)!]!;
    if (into[at.id]! > 1 || at.next.length !== 1) break;
    out.push(at.next[0]!);
  }
  return out;
}

/** The leg between two spaces as the board draws it: a curve on the trail and the isles, straight down a station corridor. */
function legOf(map: QuestMap, legs: TrailLeg[], from: number, to: number): TrailLeg {
  if (map.shape !== 'grid') {
    const l = legs.find((x) => x.from === from && x.to === to);
    if (l) return l;
  }
  const a = map.spaces[from]!;
  const b = map.spaces[to]!;
  const p = (k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  return { from, to, d: '', steep: false, curve: [p(0), p(1 / 3), p(2 / 3), p(1)] };
}

const dist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);

/** Where a badge mustn't go on the TV: under the top bar, the standings, the die or off the edge. */
function onScreen(map: QuestMap, p: XY): boolean {
  const right = map.id === 'mountain' ? MOUNTAIN_SAFE.x : MAP_W * 0.83;
  if (p.x < BADGE_R + 12 || p.x > right - BADGE_R - 12) return false;
  if (p.y < 70 + BADGE_R || p.y > MAP_H - BADGE_R - 12) return false;
  // The die, in the top left while a turn plays.
  if (p.x < 230 + BADGE_R && p.y < 300 + BADGE_R) return false;
  return true;
}

/** How near a badge may come to a space's middle, and to an arrow's line. */
const CLEAR_SPACE = BADGE_R + 40;
const CLEAR_ARROW = BADGE_R + 28;
/** And from the middle of an arrow's head, which is wider. */
const CLEAR_HEAD = BADGE_R + 52;

/**
 * Each way out of a fork, with its label, its arrow and where its badge goes. Ways are in
 * `next` order, so way 0 is always A.
 */
export function forkWays(map: QuestMap, fork: number): ForkWay[] {
  const here = map.spaces[fork];
  if (!here || here.next.length < 2) return [];
  const into = ins(map);
  const legs = map.shape === 'grid' ? [] : trailLegs(map);
  const ways = here.next.map((first, i) => {
    const spaces = waySpaces(map, fork, first, into);
    const points: XY[] = [];
    for (let k = 1; k < spaces.length; k++) {
      const leg = legOf(map, legs, spaces[k - 1]!, spaces[k]!);
      const last = k === spaces.length - 1;
      const n = 16;
      for (let j = k === 1 ? 0 : 1; j <= n; j++) points.push(legPoint(leg, (j / n) * (last ? ARROW_END : 1)));
    }
    const a = points.at(-2)!;
    const b = points.at(-1)!;
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    return { i, label: wayLabel(i), spaces, points, angle };
  });
  // Every arrow's line and head, so no badge sits on one.
  const lines = [...ways.flatMap((w) => w.points), ...ways.map(headOf)];
  const placed: XY[] = [];
  return ways.map((w) => {
    const { badge, anchor } = placeBadge(map, here, w.points, lines, placed);
    placed.push(badge);
    return { ...w, badge, anchor };
  });
}

/**
 * A spot beside the arrow for its badge: tried all along the arrow, either side, at a few
 * distances out. Of the clear ones, the nearest the arrow and its middle wins; if none is
 * clear, the one with the most room.
 */
function placeBadge(map: QuestMap, fork: XY, points: XY[], lines: XY[], others: XY[]): { badge: XY; anchor: XY } {
  let best: { badge: XY; anchor: XY; cost: number } | null = null;
  let roomiest: { badge: XY; anchor: XY; room: number } | null = null;
  const last = points.length - 1;
  for (const off of [BADGE_R + 34, BADGE_R + 52, BADGE_R + 72, BADGE_R + 96]) {
    for (let k = 2; k <= last - 2; k++) {
      const p = points[k]!;
      const a = points[k - 1]!;
      const b = points[k + 1]!;
      const len = dist(a, b) || 1;
      const nx = -(b.y - a.y) / len;
      const ny = (b.x - a.x) / len;
      for (const side of [1, -1]) {
        const c = { x: p.x + nx * off * side, y: p.y + ny * off * side };
        const room = roomFor(map, fork, c, lines, others);
        const cost = off + 120 * Math.abs(k / last - 0.55);
        if (room >= 0 && (!best || cost < best.cost)) best = { badge: c, anchor: p, cost };
        if (!roomiest || room > roomiest.room) roomiest = { badge: c, anchor: p, room };
      }
    }
  }
  return best ?? roomiest!;
}

/** The middle of an arrow's head: a little back from its tip. Marked so `roomFor` keeps further from it. */
function headOf(w: { points: XY[]; angle: number }): XY & { head: true } {
  const tip = w.points.at(-1)!;
  const a = (w.angle * Math.PI) / 180;
  return { x: tip.x - Math.cos(a) * 20, y: tip.y - Math.sin(a) * 20, head: true };
}

/** What a fork's signs cover, for the step-count bubble to keep clear of: each badge and arrowhead, as circles. */
export function forkSigns(map: QuestMap, fork: number): (XY & { r: number })[] {
  return forkWays(map, fork).flatMap((w) => {
    const { x, y } = headOf(w);
    return [{ ...w.badge, r: BADGE_R + 8 }, { x, y, r: 48 }];
  });
}

/** Where the goats waiting at a fork stand: side by side, drawn upward from the space. */
const goatsAt = (fork: XY): XY[] => [-60, 0, 60].flatMap((dx) => [40, 90].map((up) => ({ x: fork.x + dx, y: fork.y - up })));

/** How much room a badge has at `c`: below zero, it's too close to something (or off screen). */
function roomFor(map: QuestMap, fork: XY, c: XY, lines: XY[], others: XY[]): number {
  let room = onScreen(map, c) ? Infinity : -1000;
  for (const g of goatsAt(fork)) room = Math.min(room, dist(c, g) - BADGE_R - 30);
  for (const s of map.spaces) room = Math.min(room, dist(c, s) - CLEAR_SPACE);
  for (const p of lines) room = Math.min(room, dist(c, p) - ('head' in p ? CLEAR_HEAD : CLEAR_ARROW));
  for (const o of others) room = Math.min(room, dist(c, o) - BADGE_R * 2 - 16);
  return room;
}

/** Can a badge go here (for tests): on screen, clear of spaces, the goats at the fork, arrows and other badges. */
export function badgeIsClear(map: QuestMap, ways: ForkWay[], i: number): boolean {
  const lines = [...ways.flatMap((w) => w.points), ...ways.map(headOf)];
  const others = ways.filter((_, j) => j !== i).map((w) => w.badge);
  return roomFor(map, ways[i]!.points[0]!, ways[i]!.badge, lines, others) >= 0;
}

/** Every fork on a map, with its ways. */
export function mapForks(map: QuestMap): { fork: number; ways: ForkWay[] }[] {
  return map.spaces.filter((s) => s.next.length > 1).map((s) => ({ fork: s.id, ways: forkWays(map, s.id) }));
}
