/**
 * The board. Tap a square to cycle it (empty → mark → penguin → empty). Drag across
 * squares to mark them all, or start on a mark and drag to rub marks out. Penguins
 * are never changed by a drag.
 */
import { cn } from '@webecke/ui';
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { EMPTY, MARK, PENGUIN, nextSquare, type Puzzle, type Square } from '../../../shared/floes';
import { Mark, Penguin } from './Penguin';

const COLS: Record<number, string> = {
  4: 'grid-cols-4 grid-rows-4',
  5: 'grid-cols-5 grid-rows-5',
  6: 'grid-cols-6 grid-rows-6',
  7: 'grid-cols-7 grid-rows-7',
  8: 'grid-cols-8 grid-rows-8',
  9: 'grid-cols-9 grid-rows-9',
  10: 'grid-cols-10 grid-rows-10',
};
const FLOE = ['floe-0', 'floe-1', 'floe-2', 'floe-3', 'floe-4', 'floe-5', 'floe-6', 'floe-7', 'floe-8', 'floe-9'];
const NAMES = ['pink', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'gray', 'tan', 'lilac'];

interface Props {
  puzzle: Puzzle;
  board: Square[];
  clashes: Set<number>;
  /** A square to point at (a hint). */
  flash?: number | null;
  /** A square where a wrong penguin just slipped off (lives mode). */
  oops?: number | null;
  /** Solved: the board stops taking taps and the penguins dance. */
  done?: boolean;
  /** Out of lives: the board stops taking taps. */
  locked?: boolean;
  /** The board as it is now, while a tap or drag is under way. */
  onChange: (board: Square[]) => void;
  /** A tap or drag finished: the board before it (for undo) and after it. */
  onCommit: (before: Square[], after: Square[]) => void;
}

export function Board({ puzzle, board, clashes, flash, oops, done, locked, onChange, onCommit }: Props) {
  const { size, regions } = puzzle;
  const grid = useRef<HTMLDivElement>(null);
  const current = useRef(board);
  current.current = board;
  const drag = useRef<{ start: number; last: number; mode: 'mark' | 'erase' | 'none' | null; before: Square[] } | null>(null);

  /** A penguin that's breaking a rule itself (not just standing in a striped row). */
  function clashingPenguin(cell: number): boolean {
    return board[cell] === PENGUIN && clashes.has(cell);
  }

  function cellAt(e: PointerEvent): number | null {
    const box = grid.current!.getBoundingClientRect();
    const col = Math.floor(((e.clientX - box.left) / box.width) * size);
    const row = Math.floor(((e.clientY - box.top) / box.height) * size);
    return row >= 0 && row < size && col >= 0 && col < size ? row * size + col : null;
  }

  function paint(cells: number[], mode: 'mark' | 'erase' | 'none') {
    const from = mode === 'mark' ? EMPTY : MARK;
    const to = mode === 'mark' ? MARK : EMPTY;
    if (mode === 'none' || !cells.some((c) => current.current[c] === from)) return;
    const next = [...current.current];
    for (const c of cells) if (next[c] === from) next[c] = to;
    update(next);
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (done || locked || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const cell = cellAt(e);
    if (cell === null) return;
    e.preventDefault();
    grid.current!.setPointerCapture(e.pointerId);
    drag.current = { start: cell, last: cell, mode: null, before: current.current };
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const cell = cellAt(e);
    if (cell === null || cell === d.last) return;
    if (d.mode === null) {
      const s = current.current[d.start];
      d.mode = s === EMPTY ? 'mark' : s === MARK ? 'erase' : 'none';
      paint([d.start, cell], d.mode);
    } else {
      paint([cell], d.mode);
    }
    d.last = cell;
  }

  function up() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.mode === null) tap(d.start);
    onCommit(d.before, current.current);
  }

  function tap(cell: number) {
    const next = [...current.current];
    next[cell] = nextSquare(next[cell]!);
    update(next);
  }

  // Kept here too, so a tap's commit sees the new board before React re-renders.
  function update(next: Square[]) {
    current.current = next;
    onChange(next);
  }

  // Keyboards: arrow keys move between squares, Enter or Space cycles one.
  function key(e: KeyboardEvent<HTMLButtonElement>, cell: number) {
    const r = Math.floor(cell / size);
    const c = cell % size;
    const to: Record<string, number | null> = {
      ArrowUp: r > 0 ? cell - size : null,
      ArrowDown: r < size - 1 ? cell + size : null,
      ArrowLeft: c > 0 ? cell - 1 : null,
      ArrowRight: c < size - 1 ? cell + 1 : null,
    };
    if (e.key in to) {
      e.preventDefault();
      const n = to[e.key];
      if (n != null) grid.current!.querySelectorAll<HTMLButtonElement>('button')[n]?.focus();
    } else if ((e.key === 'Enter' || e.key === ' ') && !done && !locked) {
      e.preventDefault();
      const before = current.current;
      tap(cell);
      onCommit(before, current.current);
    }
  }

  return (
    <div className="sea-frame rounded-2xl p-1.5">
    <div
      ref={grid}
      role="grid"
      aria-label={`${size} by ${size} board`}
      className={cn('grid aspect-square w-full touch-none overflow-hidden rounded-xl select-none', COLS[size])}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {board.map((square, cell) => {
        const row = Math.floor(cell / size);
        const col = cell % size;
        const region = regions[cell]!;
        const edgeRight = col < size - 1 && regions[cell + 1] !== region;
        const edgeBottom = row < size - 1 && regions[cell + size] !== region;
        const label = `Row ${row + 1}, column ${col + 1}, ${NAMES[region]}${square === PENGUIN ? ', penguin' : square === MARK ? ', marked' : ''}`;
        return (
          <button
            key={cell}
            type="button"
            role="gridcell"
            tabIndex={cell === 0 ? 0 : -1}
            aria-label={label}
            onKeyDown={(e) => key(e, cell)}
            className={cn(
              'ice relative flex items-center justify-center outline-none focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-slate-900 focus-visible:ring-inset',
              FLOE[region],
              col < size - 1 && (edgeRight ? 'edge-r' : 'line-r'),
              row < size - 1 && (edgeBottom ? 'edge-b' : 'line-b'),
              clashes.has(cell) && 'clash',
              flash === cell && 'flash',
              oops === cell && 'oops',
            )}
          >
            {square === PENGUIN && (
              <Penguin
                mood={done ? 'happy' : clashes.has(cell) && clashingPenguin(cell) ? 'cross' : 'calm'}
                className={cn(
                  'relative size-[80%]',
                  done ? cn('motion-safe:animate-[hop_0.7s_ease-in-out_infinite]', HOP_DELAY[row % HOP_DELAY.length]) : clashingPenguin(cell) ? 'shake' : 'pop',
                )}
              />
            )}
            {square === MARK && <Mark className={cn('relative size-[40%]', oops === cell ? 'text-red-700' : 'text-[#0d4a66]/70')} />}
            {oops === cell && <Penguin mood="cross" className="slip absolute size-[80%]" />}
          </button>
        );
      })}
    </div>
    </div>
  );
}

const HOP_DELAY = ['[animation-delay:0ms]', '[animation-delay:90ms]', '[animation-delay:180ms]', '[animation-delay:270ms]', '[animation-delay:360ms]'];
