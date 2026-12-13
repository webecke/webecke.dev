/**
 * Tack: tic-tac-toe for two people on one phone, or against the computer.
 * The whole game runs here in the browser; scores last until the page is closed.
 * It was its own app at tack.webecke.dev, which now forwards here.
 */
import { Button, Card, CardContent, Container, cn } from '@webecke/ui';
import { ArrowLeft, Bot, RotateCcw, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EMPTY_BOARD, computerMove, nextMark, outcome, play, type Board, type Mark } from '../../../shared/tack';
import { Link } from '../../router';

type Mode = 'friend' | 'computer';
/** Against the computer, you're X and it's O. */
const COMPUTER: Mark = 'O';

export function TackPlay() {
  const [mode, setMode] = useState<Mode>('friend');
  const [board, setBoard] = useState<Board>(EMPTY_BOARD);
  const [score, setScore] = useState({ X: 0, O: 0, draw: 0 });

  const result = outcome(board);
  const turn = nextMark(board);
  const computersTurn = mode === 'computer' && turn === COMPUTER && !result;

  /** Plays a cell and, if that ends the game, adds it to the score. */
  function move(cell: number) {
    const next = play(board, cell);
    if (next === board) return;
    setBoard(next);
    const done = outcome(next);
    if (done) setScore((s) => ({ ...s, [done.winner]: s[done.winner] + 1 }));
  }

  // The computer answers after a short pause, so it feels like a turn.
  useEffect(() => {
    if (!computersTurn) return;
    const t = setTimeout(() => {
      const cell = computerMove(board);
      if (cell !== null) move(cell);
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computersTurn, board]);

  function newGame() {
    setBoard(EMPTY_BOARD);
  }

  function switchMode(m: Mode) {
    if (m === mode) return;
    setMode(m);
    setBoard(EMPTY_BOARD);
    setScore({ X: 0, O: 0, draw: 0 });
  }

  const names: Record<Mark, string> = mode === 'computer' ? { X: 'You', O: 'Computer' } : { X: 'X', O: 'O' };
  const status = !result
    ? computersTurn
      ? 'Computer is thinking…'
      : mode === 'computer'
        ? 'Your turn'
        : `${turn}’s turn`
    : result.winner === 'draw'
      ? 'It’s a draw!'
      : mode === 'computer'
        ? result.winner === COMPUTER
          ? 'The computer wins'
          : 'You win!'
        : `${result.winner} wins!`;
  const winning: number[] = result && result.winner !== 'draw' ? result.line : [];

  return (
    <Container className="flex flex-1 flex-col items-center gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6 sm:py-8">
      <div className="flex w-full max-w-sm items-center gap-2">
        <Link href="/" aria-label="All games" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="text-xl font-bold">Tack</h2>
      </div>

      <div className="bg-muted grid w-full max-w-sm grid-cols-2 gap-1 rounded-lg p-1" role="group" aria-label="Who you play against">
        <Button variant={mode === 'friend' ? 'default' : 'ghost'} aria-pressed={mode === 'friend'} onClick={() => switchMode('friend')}>
          <Users /> Two players
        </Button>
        <Button variant={mode === 'computer' ? 'default' : 'ghost'} aria-pressed={mode === 'computer'} onClick={() => switchMode('computer')}>
          <Bot /> Vs computer
        </Button>
      </div>

      <p className="text-2xl font-bold" aria-live="polite">
        {status}
      </p>

      <div className="grid w-full max-w-sm grid-cols-3 gap-2" role="grid" aria-label="Board">
        {board.map((cell, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Square ${i + 1}${cell ? `, ${cell}` : ', empty'}`}
            disabled={!!cell || !!result || computersTurn}
            onClick={() => move(i)}
            className={cn(
              'bg-card shadow-card flex aspect-square items-center justify-center rounded-lg border text-6xl font-bold transition-colors',
              'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
              !cell && !result && !computersTurn && 'active:bg-muted',
              cell === 'X' && 'text-primary',
              cell === 'O' && 'text-foreground',
              winning.includes(i) && 'bg-highlight text-highlight-foreground',
            )}
          >
            {cell}
          </button>
        ))}
      </div>

      <Button size="lg" className="w-full max-w-sm" variant={result ? 'default' : 'outline'} onClick={newGame}>
        <RotateCcw /> New game
      </Button>

      <Card className="w-full max-w-sm">
        <CardContent className="grid grid-cols-3 text-center">
          {([['X', names.X], ['draw', 'Draws'], ['O', names.O]] as const).map(([key, label]) => (
            <div key={key} className="flex flex-col">
              <span className="text-muted-foreground text-sm">{label}</span>
              <span className="text-2xl font-bold tabular-nums">{score[key]}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </Container>
  );
}
