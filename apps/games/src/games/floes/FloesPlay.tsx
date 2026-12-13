/**
 * One round of Floes: the board, the clock, undo, clear and hints. The board and clock
 * are saved on this phone as you go, so you can leave and come back.
 */
import { Button, Container, Dialog } from '@webecke/ui';
import { ArrowLeft, Eraser, Lightbulb, RotateCcw, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PENGUIN, clashes as findClashes, emptyBoard, hint as findHint, isSolved, type Square } from '../../../shared/floes';
import { navigate } from '../../router';
import { Board } from './Board';
import { levelRound, puzzleFor, type Round } from './levels';
import { Penguin } from './Penguin';
import { clock, loadGame, loadProgress, recordSolve, saveGame } from './storage';

const HINT_TEXT = {
  'wrong-penguin': 'That penguin is in the wrong spot.',
  'wrong-mark': 'A penguin belongs on that marked square.',
  'penguin-here': 'A penguin goes there.',
} as const;

export function FloesPlay({ round }: { round: Round }) {
  const puzzle = useMemo(() => puzzleFor(round), [round]);
  const saved = useMemo(() => loadGame(round.key, round.size), [round]);
  const [board, setBoard] = useState<Square[]>(saved?.board ?? emptyBoard(round.size));
  const [seconds, setSeconds] = useState(saved?.seconds ?? 0);
  const [done, setDone] = useState(saved?.done ?? false);
  const [history, setHistory] = useState<Square[][]>([]);
  const [won, setWon] = useState(false);
  const [best, setBest] = useState<number | undefined>(() => loadProgress().best[round.key]);
  const [flash, setFlash] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const clashes = useMemo(() => findClashes(puzzle, board), [puzzle, board]);
  const placed = board.filter((s) => s === PENGUIN).length;

  // The clock runs while you play and the page is on screen.
  useEffect(() => {
    if (done) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') setSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [done]);

  useEffect(() => saveGame(round.key, { board, seconds, done }), [round.key, board, seconds, done]);

  // Solved: stop the clock, keep the time, unlock the next level.
  useEffect(() => {
    if (done || !isSolved(puzzle, board)) return;
    setDone(true);
    setWon(true);
    setFlash(null);
    setMessage(null);
    setBest(recordSolve(round.key, seconds, round.level).best[round.key]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  useEffect(() => () => clearTimeout(flashTimer.current), []);

  function commit(before: Square[], after: Square[]) {
    if (after.some((s, i) => s !== before[i])) setHistory((h) => [...h.slice(-199), before]);
    setMessage(null);
  }

  function undo() {
    const last = history.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    setBoard(last);
    setMessage(null);
  }

  function clear() {
    if (!board.some(Boolean)) return;
    setHistory((h) => [...h, board]);
    setBoard(emptyBoard(round.size));
    setMessage(null);
  }

  function playAgain() {
    setBoard(emptyBoard(round.size));
    setHistory([]);
    setSeconds(0);
    setDone(false);
    setWon(false);
  }

  function showHint() {
    const h = findHint(puzzle, board);
    if (!h) return;
    setFlash(h.cell);
    setMessage(HINT_TEXT[h.kind]);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 2400);
  }

  const next = round.level !== undefined ? levelRound(round.level + 1) : null;
  const status = done
    ? `Solved in ${clock(seconds)}`
    : (message ?? (clashes.size > 0 ? 'Two penguins are fighting over the ice.' : `${placed} of ${round.size} penguins`));

  return (
    <Container className="flex flex-1 flex-col items-center gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <div className="flex w-full max-w-md items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Back to Floes" onClick={() => navigate('/floes')}>
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl font-bold">{round.title}</h2>
          <p className="text-muted-foreground text-sm">
            {round.size}×{round.size}
            {best !== undefined && ` · best ${clock(best)}`}
          </p>
        </div>
        <p className="bg-muted rounded-md px-3 py-1.5 text-lg font-semibold tabular-nums" aria-label={`Time ${clock(seconds)}`}>
          {clock(seconds)}
        </p>
      </div>

      <div className="w-full max-w-md">
        <Board puzzle={puzzle} board={board} clashes={clashes} flash={flash} done={done} onChange={setBoard} onCommit={commit} />
      </div>

      <p className={`min-h-6 text-center font-medium ${clashes.size > 0 && !done && !message ? 'text-destructive' : ''}`} aria-live="polite">
        {status}
      </p>

      {done ? (
        <div className="grid w-full max-w-md grid-cols-2 gap-2">
          <Button variant="outline" onClick={playAgain}>
            <RotateCcw /> Play again
          </Button>
          {next ? (
            <Button onClick={() => navigate(`/floes/${next.level}`)}>Next level</Button>
          ) : (
            <Button onClick={() => navigate('/floes')}>More puzzles</Button>
          )}
        </div>
      ) : (
        <div className="grid w-full max-w-md grid-cols-3 gap-2">
          <Button variant="outline" onClick={undo} disabled={history.length === 0}>
            <Undo2 /> Undo
          </Button>
          <Button variant="outline" onClick={clear} disabled={!board.some(Boolean)}>
            <Eraser /> Clear
          </Button>
          <Button variant="outline" onClick={showHint}>
            <Lightbulb /> Hint
          </Button>
        </div>
      )}

      <p className="text-muted-foreground max-w-md text-center text-sm">
        One penguin in every row, column and color. Penguins can’t touch, not even corners. Tap once for ×, twice for a
        penguin; drag to mark lots of squares.
      </p>

      <Dialog
        open={won}
        onClose={() => setWon(false)}
        title="You did it!"
        description={`${round.title} in ${clock(seconds)}${best !== undefined && best < seconds ? ` (best ${clock(best)})` : best === seconds ? ', your best yet' : ''}.`}
        footer={
          next ? (
            <>
              <Button variant="outline" onClick={() => setWon(false)}>
                Look at it
              </Button>
              <Button onClick={() => navigate(`/floes/${next.level}`)}>Next level</Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setWon(false)}>
                Look at it
              </Button>
              <Button onClick={() => navigate('/floes')}>Done</Button>
            </>
          )
        }
      >
        <div className="flex items-end justify-center gap-1 py-4" aria-hidden>
          {[0, 1, 2].map((i) => (
            <Penguin
              key={i}
              className={`${i === 1 ? 'size-24' : 'size-16'} motion-safe:animate-[hop_0.7s_ease-in-out_infinite] ${['', '[animation-delay:120ms]', '[animation-delay:240ms]'][i]}`}
            />
          ))}
        </div>
      </Dialog>
    </Container>
  );
}
