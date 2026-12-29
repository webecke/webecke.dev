/**
 * Speed Connect 4 on the phones and the TV (shared/quest/minigames/connect4.ts): Connect 4's
 * own plate and discs, a whole column to tap, and the newest disc dropping in. With only 3
 * seconds a move, a tap drops the disc at once (no Send).
 */
import { cn } from '@webecke/ui';
import { type CSSProperties } from 'react';
import { CELLS, COLS, cellAt, landing, type View } from '../../../../shared/connect4';
import { SIDES, Disc } from '../../connect4/Disc';
import { H, HOVER_Y, PlateBack, PlateFront, SIDE, W, colX, dropMs, rowY } from '../../connect4/Plate';
import { speedDuelScreens, type DuelBoardProps } from '../kits/duel';

/** Half against half, red's player has the red discs, whoever drops first. */
const discOf = (seat: number, sides?: DuelBoardProps['sides']) => (sides?.[0] === 'b' ? 1 - seat : seat) as 0 | 1;

function Board({ view, you, toAct, onMove, disabled, sides }: DuelBoardProps) {
  const v = view as View;
  const cells = Array<number>(CELLS).fill(-1);
  for (const e of v.log) cells[cellAt(e.col, e.row)] = e.seat;
  const won = new Set(v.lines.flat());
  const last = v.log.at(-1) ?? null;
  const yours = you !== null && toAct.includes(you) && !disabled;
  return (
    <div className="relative w-full" style={{ '--c4-back': '#080d1f' } as CSSProperties}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full select-none" aria-hidden>
        <PlateBack />
        {yours && (
          <g transform={`translate(${colX(3)} ${HOVER_Y})`}>
            {/* The bob moves the inner group, so it doesn't undo the outer one's place. */}
            <g className="c4-bob" opacity={0.9}>
              <Disc seat={discOf(you, sides)} />
            </g>
          </g>
        )}
        {v.log.map((e, i) => (
          <g key={i} transform={`translate(${colX(e.col)} ${rowY(e.row)})`}>
            <g
              className={i === v.log.length - 1 ? 'c4-drop' : undefined}
              style={i === v.log.length - 1 ? ({ '--c4-fall': `${HOVER_Y - rowY(e.row)}px`, animationDuration: `${dropMs(e.row)}ms` } as CSSProperties) : undefined}
            >
              <Disc seat={discOf(e.seat, sides)} />
            </g>
          </g>
        ))}
        <PlateFront cells={cells} won={won} />
        {last && !won.size && <circle cx={colX(last.col)} cy={rowY(last.row)} r={41} fill="none" stroke="#ffffff" strokeWidth={6} />}
        {[...won].map((c) => (
          <circle key={c} className="c4-won" cx={colX(c % COLS)} cy={rowY(Math.floor(c / COLS))} r={42} fill="none" stroke="#ffffff" strokeWidth={9} />
        ))}
      </svg>
      {you !== null && (
        <div className="absolute inset-0 flex" style={{ padding: `0 ${(SIDE / W) * 100}%` }} role="group" aria-label="Columns">
          {Array.from({ length: COLS }, (_, col) => {
            const full = landing(cells, col) < 0;
            const can = yours && !full;
            return (
              <button
                key={col}
                type="button"
                aria-label={`Column ${col + 1}${full ? ', full' : ''}`}
                disabled={!can}
                className={cn('focus-visible:ring-ring min-w-0 flex-1 touch-manipulation rounded-xl focus-visible:ring-4 focus-visible:outline-none', can && 'cursor-pointer active:bg-white/15')}
                style={{ height: '100%' }}
                onPointerDown={(e) => {
                  // Drop on the press: every bit of 3 seconds counts.
                  if (!can) return;
                  e.preventDefault();
                  onMove?.({ col });
                }}
                onKeyDown={(e) => can && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onMove?.({ col }))}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

export default speedDuelScreens({ Board, seatColors: (_, sides) => [0, 1].map((s) => SIDES[discOf(s, sides)].main), aspect: 1.1 });
