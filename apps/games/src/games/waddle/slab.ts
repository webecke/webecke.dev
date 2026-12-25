/**
 * One square's ice on a Waddles board (see `.slab` in styles.css). The ice stops short on
 * each side where the next square is another floe or the board's edge, so water shows
 * between floes; corners round off where two such sides meet. Within a floe, squares
 * join with a seam. The style places the square in the board-wide sheen.
 */
import { cn } from '@webecke/ui';
import type { CSSProperties } from 'react';

const FLOE = ['floe-0', 'floe-1', 'floe-2', 'floe-3', 'floe-4', 'floe-5', 'floe-6', 'floe-7', 'floe-8', 'floe-9', 'floe-10'];

/** `colors[floe]` picks each floe's color; without it, floe N gets color N. */
export function slab(regions: readonly number[], size: number, cell: number, colors?: readonly number[]): { className: string; style: CSSProperties } {
  const row = Math.floor(cell / size);
  const col = cell % size;
  const region = regions[cell]!;
  const same = (r: number, c: number) => r >= 0 && r < size && c >= 0 && c < size && regions[r * size + c] === region;
  const top = !same(row - 1, col);
  const right = !same(row, col + 1);
  const bottom = !same(row + 1, col);
  const left = !same(row, col - 1);
  const at = (i: number) => `${size > 1 ? (i / (size - 1)) * 100 : 0}%`;
  return {
    className: cn(
      'slab',
      FLOE[colors?.[region] ?? region],
      top && 'gap-t',
      right && 'gap-r',
      bottom && 'gap-b',
      left && 'gap-l',
      top && left && 'round-tl',
      top && right && 'round-tr',
      bottom && right && 'round-br',
      bottom && left && 'round-bl',
      !right && 'seam-r',
      !bottom && 'seam-b',
    ),
    style: { '--sx': at(col), '--sy': at(row), '--n': size } as CSSProperties,
  };
}
