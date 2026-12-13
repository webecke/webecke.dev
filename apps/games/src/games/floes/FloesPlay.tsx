/**
 * One round of Floes: the board, the clock, lives, undo, clear and hints. The board,
 * clock and lives are saved on this phone as you go, so you can leave and come back.
 *
 * In lives mode (the default) every penguin is checked as it's placed: a wrong one
 * slips off, the square gets a ×, and it costs one of three lives. Run out and the
 * level starts over. Relaxed mode has no lives; rule breaks show in red instead.
 */
import { Button, Container, Dialog } from '@webecke/ui';
import { ArrowLeft, Eraser, Lightbulb, RotateCcw, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LIVES, MARK, PENGUIN, checkPlacement, clashes as findClashes, emptyBoard, hint as findHint, isSolved, type Square } from '../../../shared/floes';
import { navigate } from '../../router';
import { Board } from './Board';
import { Lives } from './Lives';
import { levelRound, puzzleFor, type Round } from './levels';
import { Penguin } from './Penguin';
import { Scene } from './Scene';
import { Snow } from './Snow';
import { clock, loadGame, loadMode, loadProgress, recordSolve, saveGame, type Mode } from './storage';

const HINT_TEXT = {
  'wrong-penguin': 'That penguin is in the wrong spot.',
  'wrong-mark': 'A penguin belongs on that marked square.',
  'penguin-here': 'A penguin goes there.',
} as const;

export function FloesPlay({ round }: { round: Round }) {
  const puzzle = useMemo(() => puzzleFor(round), [round]);
  const saved = useMemo(() => loadGame(round.key, round.size), [round]);
  // An unfinished round keeps the mode it started in; anything else uses today's choice.
  const [mode, setMode] = useState<Mode>(saved && !saved.done ? saved.mode : loadMode());
  const [board, setBoard] = useState<Square[]>(saved?.board ?? emptyBoard(round.size));
  const [seconds, setSeconds] = useState(saved?.seconds ?? 0);
  const [done, setDone] = useState(saved?.done ?? false);
  const [lives, setLives] = useState(saved && !saved.done ? saved.lives : LIVES);
  const [history, setHistory] = useState<Square[][]>([]);
  const [won, setWon] = useState(false);
  const [best, setBest] = useState<number | undefined>(() => loadProgress().best[round.key]);
  const [flash, setFlash] = useState<number | null>(null);
  const [oops, setOops] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const timers = useRef<{ flash?: ReturnType<typeof setTimeout>; oops?: ReturnType<typeof setTimeout> }>({});
  // The latest board, for checking a placement before React has re-rendered.
  const latest = useRef(board);
  latest.current = board;
  // Set when a tap just cost a life, so finishing that tap keeps the "Splash!" message.
  const splashed = useRef(false);
  const [outOpen, setOutOpen] = useState(false);

  const withLives = mode === 'lives';
  const out = withLives && lives === 0 && !done;
  const clashes = useMemo(() => findClashes(puzzle, board), [puzzle, board]);
  const placed = board.filter((s) => s === PENGUIN).length;

  // The clock runs while you play and the page is on screen.
  useEffect(() => {
    if (done || out) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') setSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [done, out]);

  useEffect(() => saveGame(round.key, { board, seconds, done, mode, lives }), [round.key, board, seconds, done, mode, lives]);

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

  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  function change(next: Square[]) {
    if (!withLives) {
      latest.current = next;
      setBoard(next);
      return;
    }
    const { board: checked, wrong } = checkPlacement(puzzle, latest.current, next);
    latest.current = checked;
    setBoard(checked);
    if (wrong.length === 0) return;
    const left = Math.max(0, lives - wrong.length);
    setLives(left);
    if (left === 0) setOutOpen(true);
    splashed.current = true;
    setOops(wrong[0]!);
    clearTimeout(timers.current.oops);
    timers.current.oops = setTimeout(() => setOops(null), 900);
    setMessage(left > 0 ? `Splash! No penguin goes there. ${left === 1 ? '1 life' : `${left} lives`} left.` : 'Splash! That was your last life.');
  }

  function commit(before: Square[], after: Square[]) {
    if (after.some((s, i) => s !== before[i])) setHistory((h) => [...h.slice(-199), before]);
    if (splashed.current) splashed.current = false;
    else setMessage(null);
  }

  /** In lives mode, penguins on the board are all right ones, so they stay put. */
  function keepPenguins(next: Square[]): Square[] {
    return withLives ? next.map((s, i) => (board[i] === PENGUIN ? PENGUIN : s)) : next;
  }

  function undo() {
    const last = history.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    setBoard(keepPenguins(last));
    setMessage(null);
  }

  const clearable = withLives ? board.includes(MARK) : board.some(Boolean);

  function clear() {
    if (!clearable) return;
    setHistory((h) => [...h, board]);
    setBoard(keepPenguins(emptyBoard(round.size)));
    setMessage(null);
  }

  function playAgain() {
    setMode(loadMode());
    setBoard(emptyBoard(round.size));
    setHistory([]);
    setSeconds(0);
    setLives(LIVES);
    setDone(false);
    setWon(false);
    setOutOpen(false);
    setMessage(null);
  }

  function showHint() {
    const h = findHint(puzzle, board);
    if (!h) return;
    setFlash(h.cell);
    setMessage(HINT_TEXT[h.kind]);
    clearTimeout(timers.current.flash);
    timers.current.flash = setTimeout(() => setFlash(null), 2400);
  }

  const next = round.level !== undefined ? levelRound(round.level + 1) : null;
  const status = done
    ? `Solved in ${clock(seconds)}`
    : out
      ? 'Out of lives.'
      : (message ?? (clashes.size > 0 ? 'Those penguins are squabbling!' : `${placed} of ${round.size} penguins`));
  const livesLeft = withLives ? ` with ${lives === 1 ? '1 life' : `${lives} lives`} left` : '';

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
            {!withLives && ' · relaxed'}
            {best !== undefined && ` · best ${clock(best)}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <p className="bg-muted rounded-md px-2.5 py-1 text-lg leading-tight font-semibold tabular-nums" aria-label={`Time ${clock(seconds)}`}>
            {clock(seconds)}
          </p>
          {withLives && <Lives left={lives} />}
        </div>
      </div>

      <div className="w-full max-w-md">
        <Board puzzle={puzzle} board={board} clashes={clashes} flash={flash} oops={oops} done={done} locked={out} onChange={change} onCommit={commit} />
      </div>

      <p
        className={`min-h-6 text-center font-medium ${(clashes.size > 0 && !done && !message) || message?.startsWith('Splash') || out ? 'text-destructive' : ''}`}
        aria-live="polite"
      >
        {status}
      </p>

      {done || out ? (
        <div className="grid w-full max-w-md grid-cols-2 gap-2">
          <Button variant={out ? 'default' : 'outline'} onClick={playAgain}>
            <RotateCcw /> {out ? 'Try again' : 'Play again'}
          </Button>
          {out ? (
            <Button variant="outline" onClick={() => navigate('/floes')}>
              All levels
            </Button>
          ) : next ? (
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
          <Button variant="outline" onClick={clear} disabled={!clearable}>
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
        {withLives && ' A wrong penguin costs a life.'}
      </p>

      <Dialog
        open={won}
        onClose={() => setWon(false)}
        title="You did it!"
        description={`${round.title} in ${clock(seconds)}${livesLeft}${best !== undefined && best < seconds ? ` (best ${clock(best)})` : best === seconds ? ', your best yet' : ''}.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setWon(false)}>
              Look at it
            </Button>
            {next ? <Button onClick={() => navigate(`/floes/${next.level}`)}>Next level</Button> : <Button onClick={() => navigate('/floes')}>Done</Button>}
          </>
        }
      >
        <Scene className="h-44">
          <Snow count={30} />
        </Scene>
      </Dialog>

      <Dialog
        open={outOpen && out}
        onClose={() => setOutOpen(false)}
        title="Out of lives"
        description="Three penguins slipped into the sea. Have another go: it’s the same board."
        footer={
          <>
            <Button variant="outline" onClick={() => navigate('/floes')}>
              All levels
            </Button>
            <Button onClick={playAgain}>
              <RotateCcw /> Try again
            </Button>
          </>
        }
      >
        <div className="floe-5 flex h-36 items-center justify-center rounded-2xl" aria-hidden>
          <Penguin className="size-24" mood="cross" />
        </div>
      </Dialog>
    </Container>
  );
}
