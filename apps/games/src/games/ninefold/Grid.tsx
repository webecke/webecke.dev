/**
 * Ninefold's board: the grid in its boxes, the numbers, the notes, and what's lit up
 * around the picked cell (its row, column and box, and every cell with the same number).
 * Tapping a cell picks it; the page handles the keys (arrows, numbers, Backspace…).
 */
import { cn } from '@webecke/ui';
import { memo, type CSSProperties } from 'react';
import { layoutOf, type Shape } from '../../../shared/ninefold';

interface Props {
  shape: Shape;
  givens: number[];
  values: number[];
  notes: number[];
  solution: number[];
  picked: number | null;
  onPick: (i: number) => void;
  /** Cells that clash with another in a row, column or box. */
  clashes: Set<number>;
  /** Cells just finished as part of a row, column or box: they glow once. */
  glow: Set<number>;
  /** A cell a hint just filled. */
  hinted: number | null;
  /** A cell that just took a wrong number: it shakes. */
  shook: number | null;
  /** Covered while paused. */
  hidden: boolean;
  /** Solved: a wave runs across it. */
  done: boolean;
}

const ROW = (i: number, n: number) => Math.floor(i / n);

export const Grid = memo(function Grid({ shape, givens, values, notes, solution, picked, onPick, clashes, glow, hinted, shook, hidden, done }: Props) {
  const L = layoutOf(shape);
  const { n, br, bc } = shape;
  const sel = picked ?? -1;
  const selValue = sel >= 0 ? values[sel]! : 0;
  const boxes = Array.from({ length: n }, (_, b) => L.units[2 * n + b]!);
  const active = sel >= 0 ? `nf-cell-${sel}` : undefined;

  return (
    <div
      className={cn('nf-board relative aspect-square w-full rounded-2xl p-[3px] select-none', done && 'nf-done')}
      style={{ '--n': n, '--bc': bc, '--br': br, gridTemplateColumns: `repeat(${n / bc}, 1fr)` } as CSSProperties}
      role="grid"
      aria-label="Puzzle"
      aria-activedescendant={hidden ? undefined : active}
      tabIndex={hidden ? -1 : 0}
    >
      {hidden ? (
        <div className="nf-cover absolute inset-[3px] rounded-[14px]" aria-hidden />
      ) : (
        boxes.map((cells, b) => (
          <div key={b} className="nf-box grid" style={{ gridTemplateColumns: `repeat(${bc}, 1fr)` }} role="presentation">
            {cells.map((i) => {
              const v = values[i]!;
              const given = givens[i]! > 0;
              const wrong = !given && v > 0 && v !== solution[i];
              const peer = sel >= 0 && i !== sel && (L.rowOf[i] === L.rowOf[sel] || L.colOf[i] === L.colOf[sel] || L.boxOf[i] === L.boxOf[sel]);
              const same = selValue > 0 && v === selValue;
              const label = `Row ${ROW(i, n) + 1}, column ${(i % n) + 1}: ${v ? `${v}${given ? '' : wrong ? ', wrong' : ''}` : notes[i] ? `notes ${digits(notes[i]!, n).join(' ')}` : 'empty'}`;
              return (
                <div
                  key={i}
                  id={`nf-cell-${i}`}
                  role="gridcell"
                  aria-label={label}
                  aria-selected={i === sel}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    (e.currentTarget.closest('[role=grid]') as HTMLElement | null)?.focus({ preventScroll: true });
                    onPick(i);
                  }}
                  className={cn(
                    'nf-cell relative flex items-center justify-center',
                    peer && 'nf-peer',
                    same && 'nf-same',
                    i === sel && 'nf-sel',
                    glow.has(i) && 'nf-glow',
                    hinted === i && 'nf-hinted',
                    shook === i && 'nf-shake',
                  )}
                  style={done ? ({ '--d': `${(ROW(i, n) + (i % n)) * 35}ms` } as CSSProperties) : undefined}
                >
                  {v ? (
                    <span className={cn('nf-digit', given ? 'nf-given' : wrong ? 'nf-wrong' : 'nf-mine', clashes.has(i) && !given && 'nf-clash')}>{v}</span>
                  ) : notes[i] ? (
                    <span className="nf-notes grid h-full w-full" style={{ gridTemplateColumns: `repeat(${bc}, 1fr)` }} aria-hidden>
                      {Array.from({ length: n }, (_, k) => (
                        <span key={k} className={cn('nf-note flex items-center justify-center', selValue === k + 1 && notes[i]! & (1 << k) && 'nf-note-hot')}>
                          {notes[i]! & (1 << k) ? k + 1 : ''}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))
      )}
    </div>
  );
});

function digits(mask: number, n: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < n; k++) if (mask & (1 << k)) out.push(k + 1);
  return out;
}
