/**
 * Goat Mountain, the first map (docs/quest.md, "Goat Mountain"): a line. The trail
 * zigzags up the mountain's face: right along the meadow, back left across the middle,
 * then right again to the summit, where the Box waits. The summit sits on the slope
 * under the peak, not at the map's top, so the goats there and the Box stay clear of the
 * TV's header (`tests/quest-camera.test.ts`).
 *
 * Twenty steps from the start to the summit the long ways, sixteen the short ones. Each
 * fork's `next[0]` is the short, steep way (two spaces, more Thorns) and `next[1]` the
 * long, easy one (four spaces, more Marbles); both meet the trail again a step later.
 *
 * Positions are in map units (MAP_W × MAP_H). No React.
 */
import type { QuestMap, Space, SpaceKind } from '../map';

/**
 * The part of the field no space is in, for the TV's scoreboard: the right-most 260
 * units (x ≥ MOUNTAIN_SAFE.x), top to bottom. The backdrop still draws there.
 */
export const MOUNTAIN_SAFE = { edge: 'right', x: 1340, width: 260 } as const;

// [kind, x, y, next]
const SPACES: [SpaceKind, number, number, number[]][] = [
  // The meadow, heading right.
  ['start', 112, 800, [1]], // 0
  ['marbles', 236, 818, [2]], // 1
  ['surprise', 362, 806, [3]], // 2
  ['marbles', 486, 778, [4]], // 3
  ['fork', 606, 738, [5, 7]], // 4: the first fork
  // Steep: straight up the rocks.
  ['thorns', 690, 652, [6]], // 5
  ['marbles', 818, 606, [11]], // 6
  // Easy: around the meadow and the lake.
  ['marbles', 724, 800, [8]], // 7
  ['powerup', 852, 812, [9]], // 8
  ['surprise', 976, 786, [10]], // 9
  ['marbles', 1066, 694, [11]], // 10
  // The middle traverse, heading back left.
  ['shop', 960, 566, [12]], // 11
  ['duel', 836, 522, [13]], // 12
  ['marbles', 706, 502, [14]], // 13
  ['fork', 566, 505, [15, 17]], // 14: the second fork
  // Steep: up the cliff.
  ['thorns', 630, 450, [16]], // 15
  ['thorns', 630, 366, [21]], // 16
  // Easy: out around the waterfall.
  ['marbles', 462, 525, [18]], // 17
  ['surprise', 360, 466, [19]], // 18
  ['marbles', 384, 388, [20]], // 19
  ['powerup', 500, 346, [21]], // 20
  // The ridge to the top.
  ['marbles', 690, 312, [22]], // 21
  ['duel', 800, 300, [23]], // 22
  ['thorns', 906, 284, [24]], // 23
  ['summit', 1010, 250, []], // 24
];

const spaces: Space[] = SPACES.map(([kind, x, y, next], id) => ({ id, kind, x, y, next }));

export const MOUNTAIN: QuestMap = {
  id: 'mountain',
  name: 'Goat Mountain',
  shape: 'line',
  spaces,
  start: 0,
  boxSpots: [24],
};
