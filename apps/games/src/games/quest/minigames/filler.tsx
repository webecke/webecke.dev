/**
 * Speed Filler on the phones and the TV (shared/quest/minigames/filler.ts): Filler's own
 * tiles (`filler/Tiles.tsx`), each move spreading from its corner, the score, and on your
 * phone the six colors. With only 3 seconds a pick, a press picks the color at once. Your
 * corner is bottom left, as on Filler's own page (the second player's board turns round).
 */
import { cn } from '@webecke/ui';
import { useMemo, type CSSProperties } from 'react';
import { COLORS, boardAfter, colorOf, legalColors, scoreOf, takes, type Board as Tiled, type View } from '../../../../shared/filler';
import { CANDY, Symbol } from '../../filler/candy';
import { Tiles } from '../../filler/Tiles';
import { speedDuelScreens, type DuelBoardProps } from '../kits/duel';

function Board({ view, you, toAct, names, onMove, disabled, sides }: DuelBoardProps) {
  const v = view as View;
  const n = v.log.length;
  const board = useMemo(() => boardAfter(v, n), [v, n]);
  const before = useMemo(() => (n ? boardAfter(v, n - 1) : null), [v, n]);
  const last = v.log.at(-1) ?? null;
  const lastTook = useMemo(() => (last && before ? new Set(takes(before, last.seat, last.color)) : null), [last, before]);
  const winners = v.places ? [0, 1].filter((i) => v.places![i] === 1) : null;
  const yours = you !== null && toAct.includes(you) && !disabled;
  // You on the left; on the TV, whoever's face is there: red's (kits/duel.tsx).
  const order: [number, number] = you === 1 || (you === null && sides?.[0] === 'b') ? [1, 0] : [0, 1];
  const score = scoreOf(board);
  return (
    // Sized by its own width (cqw), so it looks the same on a phone, the TV and a round's small boards.
    <div className="@container">
      <div className="flex flex-col gap-[3cqw]">
        <ScoreBar board={board} score={score} order={order} names={names} />
        <Tiles
          board={board}
          flip={order[0] === 1}
          before={before}
          move={n}
          last={last}
          lastTook={winners ? null : lastTook}
          preview={null}
          winners={winners}
          active={false}
          onTile={() => {}}
          label={`The board, ${v.cols} by ${v.rows}. ${order.map((i) => `${names[i]}: ${CANDY[colorOf(board, i)]!.name.toLowerCase()}, ${score[i]} tiles`).join('. ')}.`}
        />
        {you !== null && !v.places && <Palette board={board} me={you} active={yours} onPick={(color) => onMove?.({ color })} />}
      </div>
    </div>
  );
}

/** Both scores, yours on the left, each filling from its own end toward the half to pass. */
function ScoreBar({ board, score, order, names }: { board: Tiled; score: [number, number]; order: [number, number]; names: string[] }) {
  const total = board.cells.length;
  const need = Math.floor(total / 2) + 1;
  const [left, right] = order;
  return (
    <div className="flex flex-col gap-1" role="group" aria-label={`${names[left]} ${score[left]}, ${names[right]} ${score[right]}. ${need} to win.`}>
      <div className="flex items-center gap-2" aria-hidden>
        <span className="font-heading min-w-[9cqw] text-[7cqw] leading-none font-bold tabular-nums">{score[left]}</span>
        <span className="bg-muted relative h-[4.5cqw] flex-1 overflow-hidden rounded-full border">
          {order.map((i) => (
            <span
              key={i}
              className={cn('filler-meter absolute inset-y-0', i === right ? 'right-0' : 'left-0')}
              style={{ width: `${(score[i]! / total) * 100}%`, background: CANDY[colorOf(board, i)]!.paint }}
            />
          ))}
          <span className="bg-foreground absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2" />
        </span>
        <span className="font-heading min-w-[9cqw] text-right text-[7cqw] leading-none font-bold tabular-nums">{score[right]}</span>
      </div>
      {/* Faded from the text's own color: muted grey is lost on the TV's dark card. */}
      <p className="text-center text-[3.6cqw] font-semibold opacity-70" aria-hidden>
        {need} to win
      </p>
    </div>
  );
}

/** The six colors: the two in use are blocked, the rest say how many tiles they'd take. */
function Palette({ board, me, active, onPick }: { board: Tiled; me: number; active: boolean; onPick: (color: number) => void }) {
  const legal = legalColors(board);
  const mine = colorOf(board, me);
  return (
    <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Pick a color">
      {Array.from({ length: COLORS }, (_, c) => {
        const { name, paint } = CANDY[c]!;
        const blocked = !legal.includes(c);
        const took = takes(board, me, c).length;
        const can = active && !blocked;
        return (
          <button
            key={c}
            type="button"
            aria-disabled={!can}
            aria-label={blocked ? `${name}, blocked: ${c === mine ? 'your color now' : 'the other player’s color now'}` : `${name}, takes ${took}`}
            className={cn('filler-pick focus-visible:ring-ring flex min-h-11 min-w-0 flex-col items-center gap-1 rounded-2xl pb-0.5 focus-visible:ring-2 focus-visible:outline-none', can ? 'cursor-pointer' : 'cursor-default', !active && !blocked && 'opacity-60')}
            // Picked on the press: every bit of 3 seconds counts.
            onPointerDown={(e) => {
              if (!can) return;
              e.preventDefault();
              onPick(c);
            }}
            onKeyDown={(e) => can && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(c))}
          >
            <span className={cn('filler-drop relative flex aspect-square w-full items-center justify-center', blocked && 'filler-blocked')} style={{ '--paint': paint } as CSSProperties}>
              <svg viewBox="-30 -30 60 60" className="size-3/4" aria-hidden>
                <Symbol color={c} size={38} opacity={blocked ? 0.55 : 0.95} />
                {blocked && <path d="M-24 24L24-24" stroke="var(--foreground)" strokeWidth={5} strokeLinecap="round" />}
              </svg>
            </span>
            <span className={cn('w-full truncate text-center text-xs font-bold tabular-nums', blocked ? 'text-muted-foreground' : 'text-foreground')}>{blocked ? (c === mine ? 'Yours' : 'Theirs') : `+${took}`}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Each seat's color is its land's, which changes with every pick. */
function seatColors(view: unknown): string[] {
  const v = view as View;
  const b = boardAfter(v, v.log.length);
  return [0, 1].map((s) => CANDY[colorOf(b, s)]!.paint);
}

// A square board, with the score over it.
export default speedDuelScreens({ Board, seatColors, aspect: 0.86 });
