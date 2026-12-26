/**
 * Sudoku Race on the phones and the TV (shared/quest/minigames/sudoku.ts): Sudoku's own
 * grid in its own colors (`nf-look`), on the 6×6 made from the race's seed, relaxed: no
 * mistake limit, no notes or hints, and a wrong number just shows red until it's changed.
 * Tap a cell, then a number; with keys, arrows move, numbers fill and Backspace erases.
 * The grid is kept on the phone while the race is on (kits/saved.ts), so a reload carries on.
 */
import { Eraser } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clashes as clashesOf, doneUnits, layoutOf } from '../../../../shared/ninefold';
import { sudokuPuzzle } from '../../../../shared/quest/minigames/sudoku';
import { Grid } from '../../ninefold/Grid';
import { haptic } from '../../waddle/haptics';
import { puzzleRaceScreens, type PuzzlePlayProps } from '../kits/race';
import { loadPuzzle, useSavedPuzzle } from '../kits/saved';

/** A grid saved on this phone, if it's a whole one for this puzzle with its givens in place. */
function savedGrid(raw: unknown, givens: number[], n: number): number[] | null {
  if (!Array.isArray(raw) || raw.length !== givens.length) return null;
  const ok = raw.every((v, i) => Number.isInteger(v) && v >= 0 && v <= n && (!givens[i] || v === givens[i]));
  return ok ? (raw as number[]) : null;
}

function Play({ seed, playing, onProgress, onSolve }: PuzzlePlayProps) {
  const puzzle = useMemo(() => sudokuPuzzle(seed), [seed]);
  const { shape, givens, solution } = puzzle;
  const n = shape.n;
  const [values, setValuesState] = useState(() => savedGrid(loadPuzzle('sudoku', seed), givens, n) ?? givens.slice());
  useSavedPuzzle('sudoku', seed, values);
  const valuesRef = useRef(values);
  const setValues = (next: number[]) => {
    valuesRef.current = next;
    setValuesState(next);
  };
  const [picked, setPickedState] = useState<number | null>(null);
  // Keys read the picked cell and the numbers from refs, so a key straight after a tap goes
  // where it should, even before the page has drawn the tap.
  const pickedRef = useRef<number | null>(null);
  const setPicked = (i: number) => {
    pickedRef.current = i;
    setPickedState(i);
  };
  const [glow, setGlow] = useState<Set<number>>(() => new Set());
  const [shook, setShook] = useState<number | null>(null);
  const unitsDone = useRef(new Set(doneUnits(values, solution, shape)));
  const toFill = givens.filter((v) => v === 0).length;
  const right = values.filter((v, i) => !givens[i] && v === solution[i]).length;
  const solved = right === toFill;
  const clashes = useMemo(() => clashesOf(values, shape), [values, shape]);
  // No notes in a race.
  const notes = useMemo(() => new Array<number>(n * n).fill(0), [n]);
  const told = useRef(false);

  useEffect(() => {
    onProgress(toFill ? right / toFill : 1);
    if (!solved || told.current) return;
    told.current = true;
    haptic('celebrate');
    onSolve(values);
    // Only the grid's changes matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);

  function enter(d: number) {
    const picked = pickedRef.current;
    if (!playing || picked === null || givens[picked]) return;
    const values = valuesRef.current;
    if (values[picked] === d) return;
    const next = values.slice();
    next[picked] = d;
    setValues(next);
    if (d !== solution[picked]) {
      haptic('buzz');
      setShook(picked);
      window.setTimeout(() => setShook(null), 450);
      return;
    }
    haptic('tick');
    // Rows, columns and boxes this number finished glow once.
    const now = doneUnits(next, solution, shape);
    const fresh = now.filter((u) => !unitsDone.current.has(u));
    unitsDone.current = new Set(now);
    if (fresh.length) {
      const L = layoutOf(shape);
      setGlow(new Set(fresh.flatMap((u) => L.units[u]!)));
      window.setTimeout(() => setGlow(new Set()), 700);
    }
  }

  function erase() {
    const picked = pickedRef.current;
    const values = valuesRef.current;
    if (!playing || picked === null || givens[picked] || !values[picked]) return;
    const next = values.slice();
    next[picked] = 0;
    setValues(next);
  }

  // Keys, anywhere on the page: arrows move, numbers fill, Backspace erases.
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    if (!playing || e.altKey || e.ctrlKey || e.metaKey) return;
    const el = e.target instanceof HTMLElement ? e.target : null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable || el.closest('[role=dialog]'))) return;
    const digit = /^Digit([0-9])$|^Numpad([0-9])$/.exec(e.code);
    const d = digit ? Number(digit[1] ?? digit[2]) : NaN;
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (d >= 1 && d <= n) {
      e.preventDefault();
      enter(d);
    } else if (e.key === 'Backspace' || e.key === 'Delete' || d === 0) {
      e.preventDefault();
      erase();
    } else if (moves[e.key]) {
      e.preventDefault();
      const [dr, dc] = moves[e.key]!;
      const at = pickedRef.current ?? 0;
      setPicked(((Math.floor(at / n) + dr + n) % n) * n + (((at % n) + dc + n) % n));
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  // How many of each number are in right, so a number all placed greys out, as in Sudoku.
  const placed = new Array<number>(n + 1).fill(0);
  values.forEach((v, i) => v && v === solution[i] && placed[v]!++);

  return (
    <div className="nf-look mx-auto flex w-full max-w-[min(24rem,calc(100svh_-_13rem))] flex-col gap-3">
      <Grid
        shape={shape}
        givens={givens}
        values={values}
        notes={notes}
        solution={solution}
        picked={solved || !playing ? null : picked}
        onPick={(i) => playing && setPicked(i)}
        clashes={clashes}
        glow={glow}
        hinted={null}
        shook={shook}
        hidden={false}
        done={solved}
      />
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: n }, (_, k) => k + 1).map((d) => {
          const left = n - placed[d]!;
          return (
            <button
              key={d}
              type="button"
              onClick={() => enter(d)}
              disabled={!playing || left === 0}
              aria-label={`Put in ${d}${left ? `, ${left} left` : ', all placed'}`}
              className="nf-key focus-visible:ring-ring flex min-h-14 flex-col items-center justify-center rounded-xl transition-transform focus-visible:ring-2 focus-visible:outline-none active:scale-95 disabled:opacity-30"
            >
              <span className="text-2xl leading-none font-bold">{d}</span>
              <span className="text-[0.65rem] leading-none tabular-nums opacity-60">{left || ''}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={erase}
          disabled={!playing}
          aria-label="Erase"
          className="nf-tool focus-visible:ring-ring flex min-h-14 items-center justify-center rounded-xl transition-transform focus-visible:ring-2 focus-visible:outline-none active:scale-95 disabled:opacity-40 [&_svg]:size-5"
        >
          <Eraser aria-hidden />
        </button>
      </div>
    </div>
  );
}

export default puzzleRaceScreens({ Play });
