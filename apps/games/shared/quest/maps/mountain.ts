/** Stand-in for Goat Mountain until the board's art lands: the same shape, plain places. */
import type { QuestMap, Space } from '../map';

// 0 start … 4 fork (steep 5-6 / easy 7-9) → 10 … 14 fork (steep 15 / easy 16-18) → 19 … 22 summit.
const s = (id: number, kind: Space['kind'], next: number[]): Space => ({ id, kind, x: 80 + id * 60, y: 820 - id * 32, next });
export const MOUNTAIN: QuestMap = {
  id: 'mountain',
  name: 'Goat Mountain',
  shape: 'line',
  start: 0,
  boxSpots: [22],
  spaces: [
    s(0, 'start', [1]), s(1, 'marbles', [2]), s(2, 'powerup', [3]), s(3, 'marbles', [4]), s(4, 'fork', [5, 7]),
    s(5, 'thorns', [6]), s(6, 'marbles', [10]), s(7, 'marbles', [8]), s(8, 'surprise', [9]), s(9, 'marbles', [10]),
    s(10, 'shop', [11]), s(11, 'duel', [12]), s(12, 'marbles', [13]), s(13, 'thorns', [14]), s(14, 'fork', [15, 16]),
    s(15, 'thorns', [19]), s(16, 'marbles', [17]), s(17, 'powerup', [18]), s(18, 'marbles', [19]), s(19, 'surprise', [20]),
    s(20, 'duel', [21]), s(21, 'marbles', [22]), s(22, 'summit', []),
  ],
};
