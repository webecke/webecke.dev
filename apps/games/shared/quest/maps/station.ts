/**
 * Star Station (docs/quest.md, "Maps after this one"): a grid. Corridors run one way
 * each, joined at airlocks in four columns and three rows, and five of the airlocks are
 * forks where you pick a way. Round the outside it's clockwise (the top east, down the
 * east side, the bottom west, up the west side); the middle row runs west, and the two
 * middle shafts run down (the west one) and up (the east one), so every space can reach
 * every other.
 *
 * A fork's `next[0]` carries straight on where it can and `next[1]` turns; the phone names
 * them by where they go (left, right, up, down). The Box is beamed into one of four rooms:
 * the observatory half way up the west side, the bridge on the top, the engine room in the
 * south-east corner and the lab on the bottom (none in the top-left corner, under the TV's
 * die). Once someone buys it, it's beamed into another. A room without the Box pays marbles.
 *
 * Positions are in map units (MAP_W × MAP_H), on a grid: airlocks every 360 across and
 * 260 down. No React.
 */
import type { QuestMap, Space, SpaceKind } from '../map';

// [kind, x, y, next]
const SPACES: [SpaceKind, number, number, number[]][] = [
  // Round the outside, from the docking bay: up the west side, then the top heading east.
  ['start', 160, 790, [1]], // 0: the docking bay
  ['marbles', 160, 660, [2]], // 1
  ['boxspot', 160, 530, [3]], // 2: the observatory
  ['powerup', 160, 400, [4]], // 3
  ['duel', 160, 270, [5]], // 4
  ['marbles', 280, 270, [6]], // 5
  ['surprise', 400, 270, [7]], // 6
  ['fork', 520, 270, [8, 26]], // 7: east, or down the middle
  ['marbles', 640, 270, [9]], // 8
  ['thorns', 760, 270, [10]], // 9
  ['boxspot', 880, 270, [11]], // 10: the bridge
  ['duel', 1000, 270, [12]], // 11
  ['marbles', 1120, 270, [13]], // 12
  // Down the east side, then the bottom heading west.
  ['surprise', 1240, 270, [14]], // 13
  ['powerup', 1240, 400, [15]], // 14
  ['fork', 1240, 530, [16, 29]], // 15: on down, or west along the middle
  ['thorns', 1240, 660, [17]], // 16
  ['boxspot', 1240, 790, [18]], // 17: the engine room
  ['marbles', 1120, 790, [19]], // 18
  ['duel', 1000, 790, [20]], // 19
  ['fork', 880, 790, [21, 36]], // 20: west, or up
  ['powerup', 760, 790, [22]], // 21
  ['thorns', 640, 790, [23]], // 22
  ['boxspot', 520, 790, [24]], // 23: the lab
  ['marbles', 400, 790, [25]], // 24
  ['surprise', 280, 790, [0]], // 25
  // The middle: the west shaft down, the middle row west, and the east shaft up.
  ['shop', 520, 400, [27]], // 26
  ['fork', 520, 530, [28, 34]], // 27: on down, or west
  ['thorns', 520, 660, [23]], // 28
  ['marbles', 1120, 530, [30]], // 29
  ['shop', 1000, 530, [31]], // 30
  ['fork', 880, 530, [32, 37]], // 31: west, or up
  ['thorns', 760, 530, [33]], // 32
  ['marbles', 640, 530, [27]], // 33
  ['surprise', 400, 530, [35]], // 34
  ['marbles', 280, 530, [2]], // 35
  ['surprise', 880, 660, [31]], // 36
  ['thorns', 880, 400, [10]], // 37
];

const spaces: Space[] = SPACES.map(([kind, x, y, next], id) => ({ id, kind, x, y, next }));

export const STATION: QuestMap = {
  id: 'station',
  name: 'Star Station',
  shape: 'grid',
  spaces,
  start: 0,
  boxSpots: [2, 10, 17, 23],
  boxMoves: true,
};
