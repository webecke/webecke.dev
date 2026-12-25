/**
 * Treasure Isles (docs/quest.md, "The other maps"): a loop. The goats sail clockwise
 * round a ring of islands: up the west side from the harbour, over the top past the
 * volcano, down the east side and home along the south.
 *
 * Thirty steps round the long ways, twenty-six the short ones. Each fork's `next[0]` is the
 * short cut through the reef (two spaces, a Thorns among them) and `next[1]` the long way
 * round an island (four spaces, more Marbles, and a beach); both meet the ring again a step
 * later. The Box washes up on one of six beaches; once someone buys it, it's delivered to
 * another, at most `boxAhead` steps ahead of a goat who could buy it next, so it stays in
 * reach of the pack going round.
 *
 * Positions are in map units (MAP_W × MAP_H). No React.
 */
import type { QuestMap, Space, SpaceKind } from '../map';

// [kind, x, y, next]
const SPACES: [SpaceKind, number, number, number[]][] = [
  // The harbour, and up the west side.
  ['start', 336, 806, [1]], // 0
  ['marbles', 228, 764, [2]], // 1
  ['surprise', 160, 678, [3]], // 2
  ['boxspot', 146, 574, [4]], // 3: Palm Beach
  ['marbles', 166, 470, [5]], // 4
  ['thorns', 206, 372, [6]], // 5
  ['marbles', 278, 292, [7]], // 6
  ['powerup', 384, 244, [8]], // 7
  ['fork', 494, 232, [9, 11]], // 8: the first fork
  // Short: through the reef, south of the volcano.
  ['thorns', 598, 300, [10]], // 9
  ['marbles', 716, 322, [15]], // 10
  // Long: round the north of the volcano, past Lookout Beach.
  ['marbles', 566, 148, [12]], // 11
  ['boxspot', 676, 116, [13]], // 12: Lookout Beach
  ['surprise', 794, 124, [14]], // 13
  ['marbles', 896, 176, [15]], // 14
  // Over the top and down the east side.
  ['shop', 840, 290, [16]], // 15
  ['boxspot', 952, 252, [17]], // 16: Market Beach
  ['duel', 1062, 226, [18]], // 17
  ['marbles', 1170, 254, [19]], // 18
  ['boxspot', 1240, 340, [20]], // 19: Lagoon Beach
  ['thorns', 1254, 446, [21]], // 20
  ['marbles', 1236, 550, [22]], // 21
  ['fork', 1192, 648, [23, 25]], // 22: the second fork
  // Short: over the shoal, past the wreck.
  ['thorns', 1084, 654, [24]], // 23
  ['surprise', 978, 690, [29]], // 24
  // Long: round Turtle Island, past Shell Beach.
  ['marbles', 1214, 754, [26]], // 25
  ['powerup', 1118, 814, [27]], // 26
  ['boxspot', 1008, 832, [28]], // 27: Shell Beach
  ['marbles', 900, 822, [29]], // 28
  // Home along the south.
  ['thorns', 866, 724, [30]], // 29
  ['duel', 758, 764, [31]], // 30
  ['boxspot', 650, 792, [32]], // 31: Harbour Beach
  ['surprise', 542, 806, [33]], // 32
  ['powerup', 438, 818, [0]], // 33
];

const spaces: Space[] = SPACES.map(([kind, x, y, next], id) => ({ id, kind, x, y, next }));

export const ISLES: QuestMap = {
  id: 'isles',
  name: 'Treasure Isles',
  shape: 'loop',
  spaces,
  start: 0,
  boxSpots: [3, 12, 16, 19, 27, 31],
  boxMoves: true,
  boxAhead: 10,
};
