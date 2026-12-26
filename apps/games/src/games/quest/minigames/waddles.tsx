/**
 * Waddles Race on the phones and the TV (shared/quest/minigames/waddles.ts): Waddles' own
 * board and rules, played as Waddles plays by default, on the board made from the race's
 * seed. Tap for ×, double-tap for a penguin, hold for ?, drag to mark lots; Undo and Clear
 * as in Waddles (no hints in a race). Every penguin is checked as it's placed: a wrong one
 * slips off (the square gets a ×) and costs one of 3 lives, and losing all three starts the
 * board over. Super penguin is on for everyone: each penguin marks × on the squares it rules
 * out. The colors come from the seed, so everyone's looks the same. The board is kept on the
 * phone while the race is on (kits/saved.ts), so a reload carries on. The rules for a move
 * are waddles-board.ts.
 */
import { Button } from '@webecke/ui';
import { Eraser, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PENGUIN, clashes, feelFor, isSolved, seededRandom, type Square } from '../../../../shared/waddle';
import { WADDLES_SIZE, waddlesPuzzle } from '../../../../shared/quest/minigames/waddles';
import { Board } from '../../waddle/Board';
import { Lives } from '../../waddle/Lives';
import { haptic } from '../../waddle/haptics';
import { randomView } from '../../waddle/view';
import { puzzleRaceScreens, type PuzzlePlayProps } from '../kits/race';
import { loadPuzzle, useSavedPuzzle } from '../kits/saved';
import { clear, clearable, commit, freshGo, place, readGo, undo, type WaddlesGo } from './waddles-board';

function Play({ seed, playing, onProgress, onSolve }: PuzzlePlayProps) {
  const puzzle = useMemo(() => waddlesPuzzle(seed), [seed]);
  const colors = useMemo(() => randomView(puzzle, seededRandom(seed)).colors, [puzzle, seed]);
  const [go, setGoState] = useState<WaddlesGo>(() => readGo(loadPuzzle('waddles', seed), WADDLES_SIZE) ?? freshGo(WADDLES_SIZE));
  // The latest go, for a tap's commit before React has drawn its change.
  const latest = useRef(go);
  const setGo = (next: WaddlesGo) => {
    latest.current = next;
    setGoState(next);
  };
  const [oops, setOops] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  // Set when a change cost a life (or the board), so finishing that tap keeps its message
  // and, after a fresh board, adds no undo step back to the old one.
  const splashed = useRef<'life' | 'reset' | null>(null);
  const oopsTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(oopsTimer.current), []);
  const { board, lives } = go;
  const solved = isSolved(puzzle, board);
  const told = useRef(false);
  const saved = useMemo(() => ({ board, lives }), [board, lives]);
  useSavedPuzzle('waddles', seed, saved);

  useEffect(() => {
    onProgress(board.filter((s) => s === PENGUIN).length / WADDLES_SIZE);
    if (!solved || told.current) return;
    told.current = true;
    onSolve(board.flatMap((s, i) => (s === PENGUIN ? [i] : [])));
    // Only the board's changes matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  function change(next: Square[]) {
    const before = latest.current.board;
    const { go: after, wrong, reset } = place(puzzle, latest.current, next);
    setGo(after);
    // Buzz here, while the tap is being handled: phones only allow it then.
    const feel = feelFor(before, after.board, { wrong: wrong.length, solved: isSolved(puzzle, after.board) });
    if (feel) haptic(feel);
    if (wrong.length === 0) return;
    setOops(wrong[0]!);
    clearTimeout(oopsTimer.current);
    oopsTimer.current = setTimeout(() => setOops(null), 900);
    splashed.current = reset ? 'reset' : 'life';
    setMessage(reset ? 'Splash! Out of lives: the board starts over.' : `Splash! No penguin goes there. ${after.lives === 1 ? '1 life' : `${after.lives} lives`} left.`);
  }

  function finish(before: Square[], _after: Square[], double?: boolean) {
    const splash = splashed.current;
    splashed.current = null;
    if (splash !== 'reset') setGo(commit(latest.current, before, double));
    if (!splash) setMessage(null);
  }

  const canUndo = playing && !solved && go.history.length > 0;
  const canClear = playing && !solved && clearable(go);

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-2">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <Lives left={lives} />
        <p className={`text-right text-sm ${message ? 'text-destructive font-medium' : 'text-muted-foreground'}`} aria-live="polite">
          {message ?? 'Tap for ×, double-tap for a penguin'}
        </p>
      </div>
      <Board
        puzzle={puzzle}
        colors={colors}
        board={board}
        clashes={clashes(puzzle, board)}
        oops={oops}
        done={solved}
        locked={!playing}
        onChange={change}
        onCommit={finish}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => (setGo(undo(puzzle, latest.current)), setMessage(null))} disabled={!canUndo}>
          <Undo2 /> Undo
        </Button>
        <Button variant="outline" onClick={() => (setGo(clear(puzzle, latest.current)), setMessage(null))} disabled={!canClear}>
          <Eraser /> Clear
        </Button>
      </div>
      <p className="text-muted-foreground text-center text-sm">Super penguin is on: each penguin crosses off the squares it rules out.</p>
    </div>
  );
}

export default puzzleRaceScreens({ Play });
