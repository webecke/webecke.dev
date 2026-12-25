/**
 * Speed Tack on the phones and the TV (shared/quest/minigames/tack.ts): Tack's own chalk
 * (`tack/chalk.tsx`) on its slate. With only 3 seconds a move, a press plays the square at
 * once. A tied board is wiped and drawn fresh, with the ties so far beside it.
 */
import { cn } from '@webecke/ui';
import type { KeyboardEvent } from 'react';
import { markOf, TACK_BOARDS, type TackView } from '../../../../shared/quest/minigames/tack';
import { Thumbnail } from '../../tack/Board';
import { ChalkDefs, ChalkGrid, ChalkMark, StrikeLine } from '../../tack/chalk';
import { speedDuelScreens, type DuelBoardProps } from '../kits/duel';

/** Tack's chalk blue and pink (`.chalk` in styles.css), for X and O. */
const X_COLOR = '#8fd3ff';
const O_COLOR = '#ff9db5';

function Board({ view, you, toAct, onMove, disabled }: DuelBoardProps) {
  const v = view as TackView;
  const g = v.game;
  const yours = you !== null && toAct.includes(you) && !disabled;
  const last = g.moves.at(-1);
  const line = g.result && g.result.winner !== 'draw' ? g.result.line : null;
  const play = (cell: number) => yours && g.cells[cell] === null && onMove?.({ cell });
  const onKey = (cell: number) => (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    play(cell);
  };
  const note = v.tied.length ? `Tie! Board ${v.tied.length + 1} of ${TACK_BOARDS}` : null;
  return (
    // Sized by its own width (cqw), so it looks the same on a phone, the TV and a round's small boards.
    <div className="@container">
      <div className="chalk flex flex-col gap-[4cqw] rounded-2xl p-[5cqw] shadow-lg">
        <ChalkDefs />
        {/* Keyed by the board, so a fresh one after a tie comes in on its own. */}
        <div key={v.tied.length} className={cn('relative aspect-square w-full', v.tied.length > 0 && 'zoom-in')} role="group" aria-label="Board">
          <ChalkGrid wobble={v.tied.length} className="text-foreground/85" />
          <div className="relative grid size-full grid-cols-3 grid-rows-3 gap-[6%] p-[1%]">
            {g.cells.map((c, cell) => {
              const mark = c && <ChalkMark mark={c} draw={cell === last} className="size-full" />;
              if (you === null)
                return (
                  <span key={cell} className="flex items-center justify-center">
                    {mark}
                  </span>
                );
              const can = yours && !c;
              return (
                <button
                  key={cell}
                  type="button"
                  aria-label={`Square ${cell + 1}, ${c ?? 'empty'}`}
                  aria-disabled={!can}
                  className={cn('focus-visible:ring-ring flex touch-manipulation items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:outline-none', can && 'cursor-pointer hover:bg-white/8 active:bg-white/12')}
                  // Played on the press: every bit of 3 seconds counts.
                  onPointerDown={(e) => {
                    if (!can) return;
                    e.preventDefault();
                    play(cell);
                  }}
                  onKeyDown={onKey(cell)}
                >
                  {mark}
                </button>
              );
            })}
          </div>
          {line && <StrikeLine line={line} />}
        </div>
        {(you !== null || note) && (
          <div className="flex min-h-[9cqw] items-center justify-between gap-[3cqw]">
            <span className="chalk-text font-heading flex items-center gap-[2cqw] text-[6cqw] leading-none font-bold">
              {you !== null && (
                <>
                  You’re <ChalkMark mark={markOf(v, you)} className="size-[9cqw]" />
                </>
              )}
              {note && <span className={cn(you !== null && 'text-muted-foreground text-[4.5cqw]')}>{note}</span>}
            </span>
            {v.tied.length > 0 && (
              <span className="flex gap-[2cqw]" aria-hidden>
                {v.tied.map((t, i) => (
                  <Thumbnail key={i} game={t} className="w-[11cqw] opacity-60" />
                ))}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** The seats' colors follow their marks, which swap after a tie. */
const seatColors = (view: unknown) => [0, 1].map((s) => (markOf(view as TackView, s) === 'X' ? X_COLOR : O_COLOR));

// A square board, with room under it for the ties.
export default speedDuelScreens({ Board, seatColors, aspect: 0.88 });
