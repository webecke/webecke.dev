/**
 * Waddles Race on the phones and the TV (shared/quest/minigames/waddles.ts): Waddles' own
 * board and rules, relaxed (no lives: rule breaks show in red), on the board made from the
 * race's seed. The colors come from the seed too, so everyone's looks the same.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { PENGUIN, clashes, emptyBoard, isSolved, seededRandom, type Square } from '../../../../shared/waddle';
import { WADDLES_SIZE, waddlesPuzzle } from '../../../../shared/quest/minigames/waddles';
import { Board } from '../../waddle/Board';
import { haptic } from '../../waddle/haptics';
import { randomView } from '../../waddle/view';
import { puzzleRaceScreens, type PuzzlePlayProps } from '../kits/race';

function Play({ seed, playing, onProgress, onSolve }: PuzzlePlayProps) {
  const puzzle = useMemo(() => waddlesPuzzle(seed), [seed]);
  const colors = useMemo(() => randomView(WADDLES_SIZE, seededRandom(seed)).colors, [seed]);
  const [board, setBoard] = useState<Square[]>(() => emptyBoard(WADDLES_SIZE));
  const solved = isSolved(puzzle, board);
  const told = useRef(false);

  useEffect(() => {
    onProgress(board.filter((s) => s === PENGUIN).length / WADDLES_SIZE);
    if (!solved || told.current) return;
    told.current = true;
    haptic('celebrate');
    onSolve(board.flatMap((s, i) => (s === PENGUIN ? [i] : [])));
    // Only the board's changes matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  return (
    <div className="mx-auto w-full max-w-sm">
      <Board
        puzzle={puzzle}
        colors={colors}
        board={board}
        clashes={clashes(puzzle, board)}
        done={solved}
        locked={!playing}
        onChange={(next) => {
          told.current = false;
          setBoard(next);
        }}
        onCommit={() => {}}
      />
    </div>
  );
}

export default puzzleRaceScreens({ Play });
