/**
 * Tack's board, for both games, drawn in chalk.
 *
 * Classic is a plain 3×3. Ultimate's 9×9 is too small to tap on a phone (about 36px a
 * square at 375px wide), so on phones it zooms: the whole board shows while it's not
 * your move, and when you're sent to a small board it zooms into it, with a mini map of
 * the whole board beside it (what's won, and which board you're in). When you can play
 * anywhere, tap a board to zoom in. After your move it zooms back out, so you see where
 * you sent the other player. From `sm` up, the whole board is big enough to play on.
 *
 * The newest mark draws itself in; three in a row gets a yellow chalk strike.
 */
import { Button, cn } from '@webecke/ui';
import { Grid3x3 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { playableBoards, type Game } from '../../../shared/tack/rules';
import { ChalkGrid, ChalkMark, StrikeLine } from './chalk';

export const BOARD_NAMES = ['top-left', 'top', 'top-right', 'left', 'middle', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const;
/** Each small board zooms out of its own corner. */
const ORIGINS = ['origin-top-left', 'origin-top', 'origin-top-right', 'origin-left', 'origin-center', 'origin-right', 'origin-bottom-left', 'origin-bottom', 'origin-bottom-right'];
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

interface BoardProps {
  game: Game;
  /** The person looking may move now. */
  canPlay: boolean;
  onPlay: (cell: number) => void;
  /** The game ended before the board did (someone forfeited): nothing glows. */
  ended?: boolean;
}

export function TackBoard(props: BoardProps) {
  return props.game.variant === 'classic' ? <ClassicBoard {...props} /> : <UltimateBoard {...props} />;
}

function squareLabel(game: Game, cell: number): string {
  const c = game.cells[cell];
  const where = game.variant === 'classic' ? `Square ${cell + 1}` : `${cap(BOARD_NAMES[Math.floor(cell / 9)]!)} board, square ${(cell % 9) + 1}`;
  return `${where}, ${c ?? 'empty'}`;
}

/**
 * One 3×3 of squares over hand-drawn lines: a classic board, a zoomed-in small board,
 * or one small board of the whole ultimate board. With `onPlay`, open squares are
 * buttons; without it, they're just drawings.
 */
function Squares({ game, board, open, onPlay, wobble, small = false, label }: { game: Game; board: number; open: boolean; onPlay?: (cell: number) => void; wobble: number; small?: boolean; label: string }) {
  const last = game.moves.at(-1);
  const won = game.boards[board];
  const line = game.boardLines[board];
  return (
    <div className="relative aspect-square w-full" role="group" aria-label={label}>
      <ChalkGrid wobble={wobble} className={small ? 'text-foreground/55' : 'text-foreground/85'} />
      <div className={cn('relative grid size-full grid-cols-3 grid-rows-3', small ? 'gap-[7%] p-[2%]' : 'gap-[6%] p-[1%]')}>
        {Array.from({ length: 9 }, (_, s) => {
          const cell = board * 9 + s;
          const c = game.cells[cell];
          const mark = c && <ChalkMark mark={c} draw={cell === last} className={cn('size-full', won && won !== 'draw' && game.variant === 'ultimate' && 'opacity-30')} />;
          if (!onPlay) return <span key={s} className="flex items-center justify-center">{mark}</span>;
          const can = open && !c;
          return (
            <button
              key={s}
              type="button"
              aria-label={squareLabel(game, cell)}
              disabled={!can}
              onClick={() => onPlay(cell)}
              className={cn(
                'flex items-center justify-center transition-colors',
                small ? 'rounded-[3px]' : 'rounded-lg',
                'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
                can && 'hover:bg-white/8 active:bg-white/12 cursor-pointer',
              )}
            >
              {mark}
            </button>
          );
        })}
      </div>
      {line && <StrikeLine line={line} className={game.variant === 'ultimate' ? 'opacity-70' : undefined} />}
    </div>
  );
}

function ClassicBoard({ game, canPlay, onPlay }: BoardProps) {
  return (
    <div className="w-full max-w-[22rem] sm:max-w-[26rem]">
      <Squares game={game} board={0} open={canPlay && !game.result} onPlay={onPlay} wobble={0} label="Board" />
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

function UltimateBoard(props: BoardProps) {
  const { game, canPlay, onPlay } = props;
  const wide = useWide();
  /** The small board zoomed into (phones only), or null for the whole board. */
  const [focus, setFocus] = useState<number | null>(null);
  const first = useRef(true);
  const playable = new Set(props.ended ? [] : playableBoards(game));

  // Zoom to where the move goes when it's yours; otherwise show the whole board. After
  // a move, zoom out first, so everyone sees where the next move was sent.
  const target = canPlay && !game.result && !props.ended && game.active !== null ? game.active : null;
  useEffect(() => {
    if (wide) return;
    if (first.current) {
      first.current = false;
      setFocus(target);
      return;
    }
    // When the game ends, show the whole board at once.
    const out = setTimeout(() => setFocus(null), game.result || props.ended ? 0 : 320);
    const into = target === null ? undefined : setTimeout(() => setFocus(target), 1000);
    return () => {
      clearTimeout(out);
      clearTimeout(into);
    };
  }, [wide, target, game.moves.length, game.result, props.ended]);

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
    <div className="flex w-full max-w-[22rem] flex-col gap-3">
      <div className="flex items-center gap-3">
        <MiniMap game={game} focus={focus} playable={playable} onBoard={canPlay && game.active === null ? setFocus : undefined} />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <p className="chalk-text font-heading text-lg font-bold">{cap(BOARD_NAMES[focus]!)} board</p>
          <p className="text-muted-foreground text-sm">{hint}</p>
          <Button variant="outline" className="mt-1 bg-transparent" onClick={() => setFocus(null)}>
            <Grid3x3 /> All boards
          </Button>
        </div>
      </div>
      <div key={focus} className={cn('zoom-in rounded-xl p-1', here && 'bg-chalk-yellow/6', ORIGINS[focus])}>
        <Squares game={game} board={focus} open={here} onPlay={onPlay} wobble={focus} label={`${cap(BOARD_NAMES[focus]!)} board`} />
      </div>
    </div>
  );
}

/**
 * The whole 9×9. With `onCell`, squares are tapped to play (wide screens); with
 * `onBoard`, small boards are tapped to zoom in (phones).
 */
function Overview({ game, playable, canPlay, onCell, onBoard }: { game: Game; playable: Set<number>; canPlay: boolean; onCell?: (cell: number) => void; onBoard?: (b: number) => void }) {
  const bigLine = game.result && game.result.winner !== 'draw' ? game.result.line : null;
  return (
    <div className="relative aspect-square w-full max-w-[22rem] sm:max-w-[32rem]" role="grid" aria-label="Board">
      <ChalkGrid thick wobble={1} className="text-foreground/90" />
      <div className="relative grid size-full grid-cols-3 grid-rows-3">
        {game.boards.map((result, b) => {
          const next = playable.has(b) && !game.result;
          const won = result === 'X' || result === 'O' ? result : null;
          const label = `${cap(BOARD_NAMES[b]!)} board${won ? `, won by ${won}` : result === 'draw' ? ', full' : next ? ', next move goes here' : ''}`;
          const inner = (
            <>
              <Squares game={game} board={b} open={canPlay && next} onPlay={onCell} wobble={b} small label={label} />
              {won && (
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <ChalkMark mark={won} draw={game.moves.at(-1) !== undefined && Math.floor(game.moves.at(-1)! / 9) === b} className="size-[92%]" />
                </span>
              )}
            </>
          );
          const cls = cn('relative m-[9%] rounded-lg p-[3%] transition-colors', next && 'tack-next bg-chalk-yellow/6', result === 'draw' && 'opacity-40');
          if (onBoard && result === null)
            return (
              <button key={b} type="button" className={cn(cls, 'focus-visible:ring-ring cursor-pointer focus-visible:ring-2 focus-visible:outline-none')} aria-label={`${label}. Zoom in`} onClick={() => onBoard(b)}>
                {inner}
              </button>
            );
          return (
            <div key={b} className={cls}>
              {inner}
            </div>
          );
        })}
      </div>
      {bigLine && <StrikeLine line={bigLine} />}
    </div>
  );
}

/** The whole board, small: what's won and which board you're in. Tap a board to move there when you can play anywhere. */
export function MiniMap({ game, focus, playable, onBoard, className }: { game: Game; focus?: number; playable?: Set<number>; onBoard?: (b: number) => void; className?: string }) {
  return (
    <div className={cn('relative grid aspect-square w-[8.5rem] shrink-0 grid-cols-3 gap-1', className)} role="group" aria-label="The whole board">
      {game.boards.map((result, b) => {
        const won = result === 'X' || result === 'O' ? result : null;
        const cls = cn(
          'relative grid aspect-square grid-cols-3 gap-px rounded-[4px] border border-foreground/30 p-px',
          playable?.has(b) && !game.result && 'tack-next',
          // An outline, not a ring: the glow on the next board is a box-shadow too.
          b === focus && 'outline-foreground z-10 outline-2 outline-offset-1',
          result === 'draw' && 'opacity-40',
        );
        const inner = (
          <>
            {Array.from({ length: 9 }, (_, s) => {
              const c = game.cells[b * 9 + s];
              return <span key={s} className={cn('rounded-[1px]', c === 'X' ? 'bg-tack-x' : c === 'O' ? 'bg-tack-o' : 'bg-white/6', won && 'opacity-30')} />;
            })}
            {won && (
              <span className="absolute inset-0 flex items-center justify-center">
                <ChalkMark mark={won} className="size-full" />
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

/** A small picture of a game in progress, for lists: the classic board, or ultimate's mini map. */
export function Thumbnail({ game, className }: { game: Game; className?: string }) {
  if (game.variant === 'ultimate') return <MiniMap game={game} className={cn('w-14', className)} />;
  return (
    <div className={cn('w-14 shrink-0', className)} aria-hidden>
      <Squares game={game} board={0} open={false} wobble={2} small label="" />
    </div>
  );
}
