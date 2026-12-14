/**
 * Tack's board, for both games.
 *
 * Classic is a plain 3×3. Ultimate's 9×9 is too small to tap on a phone (about 36px a
 * square at 375px wide), so on phones it zooms: the whole board shows while it's not
 * your move, and when you're sent to a small board it zooms into it, with a mini map of
 * the whole board beside it (what's won, and which board you're in). When you can play
 * anywhere, tap a board to zoom in. After your move it zooms back out, so you see where
 * you sent the other player. From `sm` up, the whole board is big enough to play on.
 */
import { Button, cn } from '@webecke/ui';
import { Grid3x3 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { playableBoards, type Game, type Mark } from '../../../shared/tack/rules';

export const BOARD_NAMES = ['top-left', 'top', 'top-right', 'left', 'middle', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const;
/** Each small board zooms out of its own corner. */
const ORIGINS = ['origin-top-left', 'origin-top', 'origin-top-right', 'origin-left', 'origin-center', 'origin-right', 'origin-bottom-left', 'origin-bottom', 'origin-bottom-right'];
const markColor = (m: Mark) => (m === 'X' ? 'text-tack-x' : 'text-tack-o');

/** An X or an O, drawn (so it looks the same everywhere), in its own color. */
export function MarkIcon({ mark, className }: { mark: Mark; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn(markColor(mark), className)} aria-hidden fill="none" stroke="currentColor" strokeLinecap="round">
      {mark === 'X' ? <path d="M24 24 76 76M76 24 24 76" strokeWidth="15" /> : <circle cx="50" cy="50" r="28" strokeWidth="14" />}
    </svg>
  );
}

interface BoardProps {
  game: Game;
  /** The person looking may move now. */
  canPlay: boolean;
  onPlay: (cell: number) => void;
}

export function TackBoard(props: BoardProps) {
  return props.game.variant === 'classic' ? <ClassicBoard {...props} /> : <UltimateBoard {...props} />;
}

function squareLabel(game: Game, cell: number): string {
  const c = game.cells[cell];
  const where = game.variant === 'classic' ? `Square ${cell + 1}` : `${cap(BOARD_NAMES[Math.floor(cell / 9)]!)} board, square ${(cell % 9) + 1}`;
  return `${where}, ${c ?? 'empty'}`;
}
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

function ClassicBoard({ game, canPlay, onPlay }: BoardProps) {
  const line: readonly number[] = game.result && game.result.winner !== 'draw' ? game.result.line : [];
  return (
    <div className="grid w-full max-w-sm grid-cols-3 gap-2" role="grid" aria-label="Board">
      {game.cells.map((c, i) => {
        const open = canPlay && !c && !game.result;
        return (
          <button
            key={i}
            type="button"
            aria-label={squareLabel(game, i)}
            disabled={!open}
            onClick={() => onPlay(i)}
            className={cn(
              'bg-card shadow-card flex aspect-square items-center justify-center rounded-lg border transition-colors',
              'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
              open && 'active:bg-muted',
              line.includes(i) && 'bg-highlight',
            )}
          >
            {c && <MarkIcon mark={c} className="mark-in size-3/4" />}
          </button>
        );
      })}
    </div>
  );
}

/** True from `sm` (640px) up, where the whole ultimate board is big enough to tap. */
function useWide(): boolean {
  const query = '(min-width: 640px)';
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const update = () => setWide(m.matches);
    m.addEventListener('change', update);
    return () => m.removeEventListener('change', update);
  }, []);
  return wide;
}

function UltimateBoard({ game, canPlay, onPlay }: BoardProps) {
  const wide = useWide();
  /** The small board zoomed into (phones only), or null for the whole board. */
  const [focus, setFocus] = useState<number | null>(null);
  const first = useRef(true);
  const playable = new Set(playableBoards(game));

  // Zoom to where the move goes when it's yours; otherwise show the whole board. After
  // a move, zoom out first, so everyone sees where the next move was sent.
  const target = canPlay && !game.result && game.active !== null ? game.active : null;
  useEffect(() => {
    if (wide) return;
    if (first.current) {
      first.current = false;
      setFocus(target);
      return;
    }
    // When the game ends, show the whole board at once.
    const out = setTimeout(() => setFocus(null), game.result ? 0 : 320);
    const into = target === null ? undefined : setTimeout(() => setFocus(target), 1000);
    return () => {
      clearTimeout(out);
      clearTimeout(into);
    };
  }, [wide, target, game.moves.length, game.result]);

  if (wide || focus === null) {
    return (
      <Overview
        game={game}
        playable={playable}
        canPlay={canPlay}
        onCell={wide ? onPlay : undefined}
        onBoard={wide ? undefined : (b) => game.boards[b] === null && setFocus(b)}
      />
    );
  }

  const here = canPlay && playable.has(focus);
  const hint = !canPlay
    ? 'Just looking.'
    : here
      ? game.active === null
        ? 'Play anywhere open: here, or pick another board.'
        : 'You were sent here.'
      : 'You can’t play here. See all boards to pick another.';
  return (
    <div className="flex w-full max-w-sm flex-col gap-3">
      <div className="flex items-center gap-3">
        <MiniMap game={game} focus={focus} playable={playable} onBoard={canPlay && game.active === null ? setFocus : undefined} />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <p className="font-semibold">{cap(BOARD_NAMES[focus]!)} board</p>
          <p className="text-muted-foreground text-sm">{hint}</p>
          <Button variant="outline" className="mt-1" onClick={() => setFocus(null)}>
            <Grid3x3 /> All boards
          </Button>
        </div>
      </div>
      <div key={focus} className={cn('zoom-in grid grid-cols-3 gap-2', ORIGINS[focus])} role="grid" aria-label={`${cap(BOARD_NAMES[focus]!)} board`}>
        {Array.from({ length: 9 }, (_, s) => {
          const cell = focus * 9 + s;
          const c = game.cells[cell];
          const open = here && !c;
          return (
            <button
              key={s}
              type="button"
              aria-label={squareLabel(game, cell)}
              disabled={!open}
              onClick={() => onPlay(cell)}
              className={cn(
                'bg-card shadow-card flex aspect-square items-center justify-center rounded-lg border transition-colors',
                'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
                open && 'active:bg-muted',
                cell === game.moves.at(-1) && 'ring-foreground/40 ring-2',
              )}
            >
              {c && <MarkIcon mark={c} className="mark-in size-3/4" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The whole 9×9. With `onCell`, squares are tapped to play (wide screens); with
 * `onBoard`, small boards are tapped to zoom in (phones).
 */
function Overview({ game, playable, canPlay, onCell, onBoard }: { game: Game; playable: Set<number>; canPlay: boolean; onCell?: (cell: number) => void; onBoard?: (b: number) => void }) {
  const bigLine: readonly number[] = game.result && game.result.winner !== 'draw' ? game.result.line : [];
  const last = game.moves.at(-1);
  return (
    <div className="bg-border grid w-full max-w-sm grid-cols-3 gap-1.5 rounded-xl p-1.5 sm:max-w-[30rem] sm:gap-2 sm:p-2" role="grid" aria-label="Board">
      {game.boards.map((result, b) => {
        const next = playable.has(b) && !game.result;
        const won = result === 'X' || result === 'O' ? result : null;
        const inner = (
          <>
            {Array.from({ length: 9 }, (_, s) => {
              const cell = b * 9 + s;
              const c = game.cells[cell];
              const cls = cn(
                'bg-muted flex aspect-square items-center justify-center rounded-[4px] sm:rounded-md',
                cell === last && 'ring-foreground/50 ring-2',
              );
              const mark = c && <MarkIcon mark={c} className="mark-in size-4/5" />;
              if (!onCell) return <span key={s} className={cls}>{mark}</span>;
              const open = canPlay && next && !c;
              return (
                <button
                  key={s}
                  type="button"
                  aria-label={squareLabel(game, cell)}
                  disabled={!open}
                  onClick={() => onCell(cell)}
                  className={cn(cls, 'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none', open && 'hover:bg-card active:bg-card')}
                >
                  {mark}
                </button>
              );
            })}
            {won && (
              <span className="bg-card/80 absolute inset-0 flex items-center justify-center rounded-lg">
                <MarkIcon mark={won} className="mark-in size-[90%]" />
              </span>
            )}
          </>
        );
        const cls = cn(
          'bg-card relative grid grid-cols-3 gap-0.5 rounded-lg p-0.5 sm:gap-1 sm:p-1',
          next && 'tack-next',
          bigLine.includes(b) && 'bg-highlight',
          result === 'draw' && 'opacity-45',
        );
        const label = `${cap(BOARD_NAMES[b]!)} board${won ? `, won by ${won}` : result === 'draw' ? ', full' : next ? ', next move goes here' : ''}`;
        if (onBoard && result === null)
          return (
            <button key={b} type="button" className={cn(cls, 'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none')} aria-label={`${label}. Zoom in`} onClick={() => onBoard(b)}>
              {inner}
            </button>
          );
        return (
          <div key={b} className={cls} role="group" aria-label={label}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}

/** The whole board, small: what's won and which board you're in. Tap a board to move there when you can play anywhere. */
function MiniMap({ game, focus, playable, onBoard }: { game: Game; focus: number; playable: Set<number>; onBoard?: (b: number) => void }) {
  return (
    <div className="bg-border grid w-[8.5rem] shrink-0 grid-cols-3 gap-[3px] rounded-md p-[3px]" role="group" aria-label="The whole board">
      {game.boards.map((result, b) => {
        const won = result === 'X' || result === 'O' ? result : null;
        const cls = cn(
          'bg-card relative grid aspect-square grid-cols-3 gap-px rounded-[3px] p-px',
          playable.has(b) && !game.result && 'tack-next',
          // An outline, not a ring: the glow on the next board is a box-shadow too.
          b === focus && 'outline-foreground z-10 outline-2 outline-offset-1',
          result === 'draw' && 'opacity-45',
        );
        const inner = (
          <>
            {Array.from({ length: 9 }, (_, s) => {
              const c = game.cells[b * 9 + s];
              return <span key={s} className={cn('rounded-[1px]', c === 'X' ? 'bg-tack-x' : c === 'O' ? 'bg-tack-o' : 'bg-muted')} />;
            })}
            {won && (
              <span className="bg-card/85 absolute inset-0 flex items-center justify-center">
                <MarkIcon mark={won} className="size-full" />
              </span>
            )}
          </>
        );
        if (onBoard && result === null && b !== focus)
          return (
            <button key={b} type="button" className={cls} aria-label={`Go to the ${BOARD_NAMES[b]} board`} onClick={() => onBoard(b)}>
              {inner}
            </button>
          );
        return (
          <div key={b} className={cls} aria-hidden>
            {inner}
          </div>
        );
      })}
    </div>
  );
}
