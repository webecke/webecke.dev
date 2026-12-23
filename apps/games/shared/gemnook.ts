/**
 * Gem Nook: sort round gems into a picture. Each socket has a target color, shown by
 * its tint. A gem already on its own color stays put. Tap a misplaced gem and its
 * connected group of the same color (only the misplaced ones) goes into the holding
 * tray, as many as fit. Tap an empty socket to pull a matching gem from the tray.
 *
 * No React. Levels are in gemnook-levels.ts.
 */

export const GEM_COLORS = 6;

/** Neighbor steps: up, down, left, right. */
const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

export interface Level {
  n: number;
  name: string;
  rows: number;
  cols: number;
  /** Holding-tray slots. Two rows on the page. */
  traySize: number;
  /** Target color of each cell, 0 where there is no socket. */
  target: number[];
  /** Starting gem in each cell, 0 where the cell has no socket. */
  start: number[];
}

export interface Play {
  gems: number[];
  tray: number[];
}

export interface Snapshot {
  gems: number[];
  tray: number[];
}

export const idx = (level: Level, r: number, c: number) => r * level.cols + c;
export const rowOf = (level: Level, i: number) => Math.floor(i / level.cols);
export const colOf = (level: Level, i: number) => i % level.cols;

export const isSocket = (level: Level, i: number) => (level.target[i] ?? 0) > 0;

export function neighbors(level: Level, i: number): number[] {
  const r = rowOf(level, i);
  const c = colOf(level, i);
  const out: number[] = [];
  for (const [dr, dc] of DIRS) {
    const rr = r + dr;
    const cc = c + dc;
    if (rr < 0 || cc < 0 || rr >= level.rows || cc >= level.cols) continue;
    const j = idx(level, rr, cc);
    if (isSocket(level, j)) out.push(j);
  }
  return out;
}

/** A gem sitting on a socket of a different color. */
export function misplaced(level: Level, gems: number[], i: number): boolean {
  const gem = gems[i] ?? 0;
  return gem > 0 && gem !== level.target[i];
}

export function correct(level: Level, gems: number[], i: number): boolean {
  const gem = gems[i] ?? 0;
  return gem > 0 && gem === level.target[i];
}

/**
 * The connected misplaced gems of the same color as cell `i`, in breadth-first order
 * from `i`. Empty if `i` is not a misplaced gem.
 */
export function misplacedGroup(level: Level, gems: number[], i: number): number[] {
  if (!misplaced(level, gems, i)) return [];
  const color = gems[i]!;
  const seen = new Set<number>([i]);
  const order = [i];
  for (let k = 0; k < order.length; k++) {
    for (const j of neighbors(level, order[k]!)) {
      if (seen.has(j)) continue;
      if (gems[j] === color && misplaced(level, gems, j)) {
        seen.add(j);
        order.push(j);
      }
    }
  }
  return order;
}

export function startPlay(level: Level): Play {
  return { gems: level.start.slice(), tray: [] };
}

export function clonePlay(play: Play): Play {
  return { gems: play.gems.slice(), tray: play.tray.slice() };
}

export function trayFree(level: Level, play: Play): number {
  return Math.max(0, level.traySize - play.tray.length);
}

/**
 * Move a misplaced group into the tray. If the tray cannot fit the whole group, the
 * gems nearest the tap go first. Returns null when nothing can move.
 */
export function pickup(level: Level, play: Play, i: number): Play | null {
  const group = misplacedGroup(level, play.gems, i);
  if (!group.length) return null;
  const room = trayFree(level, play);
  if (room <= 0) return null;
  const take = group.slice(0, room);
  const next = clonePlay(play);
  for (const cell of take) {
    next.tray.push(next.gems[cell]!);
    next.gems[cell] = 0;
  }
  return next;
}

/** First tray gem of `color`, or -1. */
export function trayIndex(play: Play, color: number): number {
  return play.tray.findIndex((g) => g === color);
}

/**
 * Pull one matching gem from the tray into an empty socket. The socket's target color
 * must match. Returns null when the tap cannot place anything.
 */
export function place(level: Level, play: Play, i: number): Play | null {
  if (!isSocket(level, i) || (play.gems[i] ?? 0) !== 0) return null;
  const color = level.target[i]!;
  const at = trayIndex(play, color);
  if (at < 0) return null;
  const next = clonePlay(play);
  next.tray.splice(at, 1);
  next.gems[i] = color;
  return next;
}

/** Tap a board cell: pick up a misplaced group, or pull a matching gem into an empty socket. */
export function tapBoard(level: Level, play: Play, i: number): Play | null {
  if (!isSocket(level, i)) return null;
  if ((play.gems[i] ?? 0) === 0) return place(level, play, i);
  return pickup(level, play, i);
}

export function isWon(level: Level, play: Play): boolean {
  for (let i = 0; i < level.target.length; i++) {
    if (!isSocket(level, i)) continue;
    if (play.gems[i] !== level.target[i]) return false;
  }
  return play.tray.length === 0;
}

/** True when a tray gem can go into some empty socket of its color. */
export function canPlaceAny(level: Level, play: Play): boolean {
  if (!play.tray.length) return false;
  const have = new Set(play.tray);
  for (let i = 0; i < level.target.length; i++) {
    if (isSocket(level, i) && (play.gems[i] ?? 0) === 0 && have.has(level.target[i]!)) return true;
  }
  return false;
}

export function canPickupAny(level: Level, play: Play): boolean {
  if (trayFree(level, play) <= 0) return false;
  for (let i = 0; i < play.gems.length; i++) if (misplaced(level, play.gems, i)) return true;
  return false;
}

/** Tray full and no tray gem can be placed: the level needs a restart (or an undo). */
export function isStuck(level: Level, play: Play): boolean {
  if (isWon(level, play)) return false;
  return trayFree(level, play) <= 0 && !canPlaceAny(level, play);
}

export function colorCounts(cells: number[]): number[] {
  const counts = Array(GEM_COLORS + 1).fill(0) as number[];
  for (const c of cells) if (c > 0 && c <= GEM_COLORS) counts[c]!++;
  return counts;
}

/** Same number of gems as sockets of each color, counting the tray. */
export function countsMatch(level: Level, play: Play = startPlay(level)): boolean {
  const need = colorCounts(level.target);
  const have = colorCounts(play.gems);
  for (const g of play.tray) if (g > 0 && g <= GEM_COLORS) have[g]!++;
  for (let c = 1; c <= GEM_COLORS; c++) if (need[c] !== have[c]) return false;
  for (let i = 0; i < level.target.length; i++) {
    const socket = isSocket(level, i);
    if (socket && (level.start[i] ?? 0) <= 0) return false;
    if (!socket && ((level.start[i] ?? 0) !== 0 || (play.gems[i] ?? 0) !== 0)) return false;
  }
  return true;
}

export function startsUnsolved(level: Level): boolean {
  return !isWon(level, startPlay(level));
}

function keyOf(play: Play): string {
  return play.gems.join('') + '|' + play.tray.slice().sort((a, b) => a - b).join('');
}

/**
 * Breadth-first search for a win. Tray order does not matter, so the tray is stored
 * sorted in the visited set. `limit` caps how many states to try.
 */
export function solve(level: Level, from: Play = startPlay(level), limit = 80_000): Play[] | null {
  if (isWon(level, from)) return [clonePlay(from)];
  const start = clonePlay(from);
  const queue: Play[] = [start];
  const prev = new Map<string, { from: string; play: Play }>();
  const seen = new Set<string>([keyOf(start)]);
  const startKey = keyOf(start);

  const moves = (play: Play): Play[] => {
    const out: Play[] = [];
    const seenPickup = new Set<string>();
    for (let i = 0; i < play.gems.length; i++) {
      if (!misplaced(level, play.gems, i)) continue;
      const next = pickup(level, play, i);
      if (!next) continue;
      const k = keyOf(next);
      if (seenPickup.has(k)) continue;
      seenPickup.add(k);
      out.push(next);
    }
    for (let i = 0; i < play.gems.length; i++) {
      if (!isSocket(level, i) || play.gems[i] !== 0) continue;
      const next = place(level, play, i);
      if (next) out.push(next);
    }
    return out;
  };

  while (queue.length && seen.size < limit) {
    const play = queue.shift()!;
    const here = keyOf(play);
    for (const next of moves(play)) {
      const k = keyOf(next);
      if (seen.has(k)) continue;
      seen.add(k);
      prev.set(k, { from: here, play: next });
      if (isWon(level, next)) {
        const path: Play[] = [next];
        let walk = k;
        while (walk !== startKey) {
          const step = prev.get(walk)!;
          walk = step.from;
          const found = walk === startKey ? start : prev.get(walk)!.play;
          path.push(found);
        }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

export function solvable(level: Level, limit = 80_000): boolean {
  return solve(level, startPlay(level), limit) !== null;
}

/** Tiny seeded RNG so a scramble is the same every time. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function socketsOf(level: Pick<Level, 'target'>): number[] {
  const out: number[] = [];
  for (let i = 0; i < level.target.length; i++) if ((level.target[i] ?? 0) > 0) out.push(i);
  return out;
}

function touchesMisplaced(level: Level, gems: number[], cells: number[], color: number): boolean {
  const set = new Set(cells);
  for (const i of cells) {
    for (const j of neighbors(level, i)) {
      if (set.has(j)) continue;
      if (gems[j] === color && misplaced(level, gems, j)) return true;
    }
  }
  return false;
}

/** Empty sockets that can take `color` as a misplaced gem, breadth-first from `start`. */
function wrongHoleGroup(level: Level, gems: number[], start: number, color: number): number[] {
  if (gems[start] !== 0 || level.target[start] === color || !isSocket(level, start)) return [];
  const group = [start];
  const seen = new Set(group);
  for (let k = 0; k < group.length; k++) {
    for (const j of neighbors(level, group[k]!)) {
      if (seen.has(j) || gems[j] !== 0 || level.target[j] === color) continue;
      seen.add(j);
      group.push(j);
    }
  }
  return group;
}

export type Move = { kind: 'pickup' | 'place'; at: number };

export function applyMove(level: Level, play: Play, move: Move): Play | null {
  return move.kind === 'pickup' ? pickup(level, play, move.at) : place(level, play, move.at);
}

/** Play `moves` from the start. Null if any tap is illegal. */
export function replay(level: Level, moves: Move[], from: Play = startPlay(level)): Play | null {
  let play = clonePlay(from);
  for (const move of moves) {
    const next = applyMove(level, play, move);
    if (!next) return null;
    play = next;
  }
  return play;
}

/**
 * Mix a solved picture by reversing legal moves, so playing those moves backward
 * finishes the level. Lift correctly placed gems into the tray, then set tray gems
 * down as isolated misplaced groups the tray can hold. Ends with an empty tray and
 * every socket filled.
 */
export function scramble(level: Omit<Level, 'start'> & { start?: number[] }, seed: number, rounds: number): number[] {
  return scrambleWithSolution(level, seed, rounds).start;
}

export function scrambleWithSolution(
  level: Omit<Level, 'start'> & { start?: number[] },
  seed: number,
  rounds: number,
): { start: number[]; solution: Move[] } {
  const rand = rng(seed);
  const gems = level.target.slice();
  const tray: number[] = [];
  const proto: Level = { n: level.n, name: level.name, rows: level.rows, cols: level.cols, traySize: level.traySize, target: level.target, start: gems.slice() };
  const sockets = socketsOf(proto);

  /** Reverse of a place: lift a correctly seated gem into the tray. */
  const reversePlace = (color?: number): number | null => {
    if (tray.length >= proto.traySize) return null;
    const choices = sockets.filter((i) => gems[i]! > 0 && gems[i] === proto.target[i] && (color === undefined || gems[i] === color));
    if (!choices.length) return null;
    const i = choices[Math.floor(rand() * choices.length)]!;
    tray.push(gems[i]!);
    gems[i] = 0;
    return i;
  };

  const seatedColors = () => [...new Set(sockets.filter((i) => gems[i]! > 0 && gems[i] === proto.target[i]).map((i) => gems[i]!))];

  /** Reverse of a pickup: set an isolated misplaced group down from the tray. */
  const reversePickup = (): number | null => {
    if (!tray.length) return null;
    const colors = shuffle([...new Set(tray)], rand);
    const holes = shuffle(
      sockets.filter((i) => gems[i] === 0),
      rand,
    );
    for (const color of colors) {
      const have = tray.filter((g) => g === color).length;
      for (const hole of holes) {
        const region = wrongHoleGroup(proto, gems, hole, color);
        if (!region.length) continue;
        const take = region.slice(0, Math.min(have, proto.traySize, region.length));
        if (!take.length || touchesMisplaced(proto, gems, take, color)) continue;
        for (const cell of take) {
          tray.splice(tray.indexOf(color), 1);
          gems[cell] = color;
        }
        return take[0]!;
      }
    }
    return null;
  };

  const reverseLog: Move[] = [];
  const snapshot = () => ({ gems: gems.slice(), tray: tray.slice(), log: reverseLog.length });
  const restore = (s: { gems: number[]; tray: number[]; log: number }) => {
    gems.splice(0, gems.length, ...s.gems);
    tray.splice(0, tray.length, ...s.tray);
    reverseLog.length = s.log;
  };

  for (let r = 0; r < rounds; r++) {
    const before = snapshot();
    const colors = shuffle(seatedColors(), rand);
    if (colors.length < 2) break;
    const a = colors[0]!;
    const b = colors[1]!;
    const half = Math.max(1, Math.floor(proto.traySize / 2));
    const lifts = 1 + Math.floor(rand() * half);
    const liftsA = lifts;
    const liftsB = lifts;
    for (let k = 0; k < liftsA; k++) {
      const at = reversePlace(a);
      if (at === null) break;
      reverseLog.push({ kind: 'place', at });
    }
    for (let k = 0; k < liftsB; k++) {
      const at = reversePlace(b);
      if (at === null) break;
      reverseLog.push({ kind: 'place', at });
    }
    let guard = 0;
    while (tray.length && guard++ < 40) {
      const at = reversePickup();
      if (at === null) break;
      reverseLog.push({ kind: 'pickup', at });
    }
    // This round must end with an empty tray and a full board, or it is undone.
    if (tray.length || sockets.some((i) => gems[i] === 0)) restore(before);
  }

  const start = gems.slice();
  const solution: Move[] = reverseLog.slice().reverse();
  const protoLevel: Level = { ...proto, start };
  const end = replay(protoLevel, solution);
  if (!end || !isWon(protoLevel, end)) {
    return { start: proto.target.slice(), solution: [] };
  }
  return { start, solution };
}

/** Parse a picture written as rows of digits, `.` for no socket. */
export function parsePicture(lines: string[]): { rows: number; cols: number; target: number[] } {
  const cols = Math.max(...lines.map((l) => l.length));
  const target: number[] = [];
  for (const line of lines) {
    for (let c = 0; c < cols; c++) {
      const ch = line[c] ?? '.';
      target.push(ch === '.' || ch === '0' ? 0 : Number(ch));
    }
  }
  return { rows: lines.length, cols, target };
}
