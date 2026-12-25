/**
 * Waddles Race on the phones and the TV (shared/quest/minigames/waddles.ts): Waddles' own
 * board and rules, played as Waddles plays by default, on the board made from the race's
 * seed. Tap for ×, double-tap for a penguin, hold for ?. Every penguin is checked as it's
 * placed: a wrong one slips off (the square gets a ×) and costs one of 3 lives, and losing
 * all three starts the board over. Super penguin is on for everyone: each penguin marks × on
 * the squares it rules out. The colors come from the seed, so everyone's looks the same.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { LIVES, PENGUIN, checkPlacement, clashes, emptyBoard, feelFor, isSolved, seededRandom, superMarks, type Square } from '../../../../shared/waddle';
import { WADDLES_SIZE, waddlesPuzzle } from '../../../../shared/quest/minigames/waddles';
import { Board } from '../../waddle/Board';
import { Lives } from '../../waddle/Lives';
import { haptic } from '../../waddle/haptics';
import { randomView } from '../../waddle/view';
import { puzzleRaceScreens, type PuzzlePlayProps } from '../kits/race';

function Play({ seed, playing, onProgress, onSolve }: PuzzlePlayProps) {
  const puzzle = useMemo(() => waddlesPuzzle(seed), [seed]);
  const colors = useMemo(() => randomView(WADDLES_SIZE, seededRandom(seed)).colors, [seed]);
  const [board, setBoard] = useState<Square[]>(() => emptyBoard(WADDLES_SIZE));
  const [lives, setLives] = useState(LIVES);
  const [oops, setOops] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const latest = useRef(board);
  latest.current = board;
  const livesNow = useRef(lives);
  livesNow.current = lives;
  const oopsTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(oopsTimer.current), []);
  const solved = isSolved(puzzle, board);
  const told = useRef(false);

  useEffect(() => {
    onProgress(board.filter((s) => s === PENGUIN).length / WADDLES_SIZE);
    if (!solved || told.current) return;
    told.current = true;
    onSolve(board.flatMap((s, i) => (s === PENGUIN ? [i] : [])));
    // Only the board's changes matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  function change(next: Square[]) {
    const before = latest.current;
    const { board: placed, wrong } = checkPlacement(puzzle, before, next);
    const checked = superMarks(puzzle, before, placed);
    latest.current = checked;
    setBoard(checked);
    // Buzz here, while the tap is being handled: phones only allow it then.
    const feel = feelFor(before, checked, { wrong: wrong.length, solved: isSolved(puzzle, checked) });
    if (feel) haptic(feel);
    if (wrong.length === 0) {
      // A good move clears the last splash.
      setMessage(null);
      return;
    }
    const left = Math.max(0, livesNow.current - wrong.length);
    setOops(wrong[0]!);
    clearTimeout(oopsTimer.current);
    oopsTimer.current = setTimeout(() => setOops(null), 900);
    if (left > 0) {
      setLives(left);
      setMessage(`Splash! No penguin goes there. ${left === 1 ? '1 life' : `${left} lives`} left.`);
      return;
    }
    // Out of lives: the board starts over, as in Waddles.
    const fresh = emptyBoard(WADDLES_SIZE);
    latest.current = fresh;
    setBoard(fresh);
    setLives(LIVES);
    setMessage('Splash! Out of lives: the board starts over.');
  }

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-2">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <Lives left={lives} />
        <p className="text-muted-foreground text-right text-sm" aria-live="polite">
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
        onCommit={() => {}}
      />
      <p className="text-muted-foreground text-center text-sm">Super penguin is on: each penguin crosses off the squares it rules out.</p>
    </div>
  );
}

export default puzzleRaceScreens({ Play });
