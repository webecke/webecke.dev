/**
 * Speed Dots on the phones and the TV (shared/quest/minigames/dots.ts): Dots and Boxes' own
 * ink and paper (`dots/draw.tsx`) on its blueprint, with the score under the board. With
 * only 3 seconds a line, one tap draws it (its own page asks for a second tap): each line's
 * diamond is the button, so the diamonds tile the board and every tap lands on a line.
 */
import { type CSSProperties, type KeyboardEvent } from 'react';
import { gridOf, type Seat, type View } from '../../../../shared/dots';
import { Box, Dots, Ink, M, Mark, U, diamond, lineName, sketch } from '../../dots/draw';
import { speedDuelScreens, type DuelBoardProps } from '../kits/duel';

/** Dots' blueprint (its night look): Quest's pages don't have Dots' theme, so the board brings its own. */
const BLUEPRINT = {
  '--dots-paper': '#0f2a38',
  '--dots-grid': 'rgb(140 200 225 / 0.1)',
  '--dots-dot': '#e6f1f4',
  '--dots-ink-0': '#7cc4ff',
  '--dots-ink-1': '#ffa36b',
  '--dots-marker': 'rgb(255 226 110 / 0.3)',
} as CSSProperties;
const SEAT_COLORS = ['#7cc4ff', '#ffa36b'] as const;
/** Half against half, blue's player has the blue ink, whoever draws first. */
const inksFor = (sides?: DuelBoardProps['sides']): readonly string[] => (sides?.[0] === 'a' ? [SEAT_COLORS[1], SEAT_COLORS[0]] : SEAT_COLORS);

/** Under the board: each player's mark and boxes. */
const STRIP = 84;

/** A letter for each player: their initial, or 1 and 2 if those are the same (as Dots' own page does). */
function marksFor(names: string[]): [string, string] {
  const [a, b] = [0, 1].map((i) => [...(names[i]?.trim().toUpperCase() ?? '')][0] ?? '?');
  return a === b ? ['1', '2'] : [a!, b!];
}

function Board({ view, you, toAct, names, onMove, disabled, sides }: DuelBoardProps) {
  const v = view as View;
  const inks = inksFor(sides);
  const grid = gridOf(v.size);
  const marks = marksFor(names);
  const yours = you !== null && toAct.includes(you) && !disabled;
  const over = !!v.places;
  const winner = v.places && v.places[0] !== v.places[1] ? (v.places[0] === 1 ? 0 : 1) : -1;
  const last = v.log.at(-1);
  // Who closed each box, and with which line.
  const boxes = grid.around.map((): { seat: Seat; at: number } | null => null);
  v.log.forEach((e, at) => e.closed.forEach((b) => (boxes[b] = { seat: e.seat, at })));
  const fresh = v.log.length - 1;
  const side = v.size * U + 2 * M;
  const draw = (e: number) => yours && v.lines[e] === null && onMove?.({ edge: e });
  const onKey = (e: number) => (ev: KeyboardEvent) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    draw(e);
  };
  return (
    <div className="dots-paper overflow-hidden rounded-2xl border border-white/10 shadow-lg" style={{ ...BLUEPRINT, '--dots-ink-0': inks[0], '--dots-ink-1': inks[1] } as CSSProperties}>
      <svg viewBox={`${-M} ${-M} ${side} ${side + STRIP}`} className="block w-full touch-manipulation select-none" role="group" aria-label={`The board, ${v.size} by ${v.size} boxes`}>
        {boxes.map((b, i) => b && <Box key={i} box={i} size={v.size} seat={b.seat} mark={marks[b.seat]} fresh={b.at === fresh} faded={winner >= 0 && b.seat !== winner} won={winner === b.seat} />)}
        {last && !over && <path d={sketch(grid, last.edge)} fill="none" stroke="var(--dots-marker)" strokeWidth={26} strokeLinecap="round" />}
        {v.log.map((e, i) => (
          <Ink key={e.edge} d={sketch(grid, e.edge)} seat={e.seat} fresh={i === fresh} />
        ))}
        <Dots size={v.size} />
        {you !== null &&
          grid.lines.map(
            (_, e) =>
              v.lines[e] === null && (
                <polygon
                  key={e}
                  points={diamond(grid, e)}
                  role="button"
                  tabIndex={yours ? 0 : -1}
                  aria-label={lineName(grid, e)}
                  aria-disabled={!yours}
                  fill="transparent"
                  className={yours ? 'cursor-pointer outline-none hover:fill-white/10 focus-visible:fill-white/20' : undefined}
                  // Drawn on the press: every bit of 3 seconds counts.
                  onPointerDown={(ev) => {
                    if (!yours) return;
                    ev.preventDefault();
                    draw(e);
                  }}
                  onKeyDown={onKey(e)}
                />
              ),
          )}
        <Score v={v} marks={marks} left={you === 1 || (you === null && sides?.[0] === 'b') ? 1 : 0} y={v.size * U + M + 6} width={v.size * U} />
      </svg>
    </div>
  );
}

/** Each player's mark and boxes, either end of a strip under the board, on the side their name is above it (you on the left), and how many win. */
function Score({ v, marks, left, y, width }: { v: View; marks: [string, string]; left: Seat; y: number; width: number }) {
  const need = Math.floor(v.boxes.length / 2) + 1;
  return (
    <g transform={`translate(0 ${y})`} aria-label={`${v.score[left]} to ${v.score[left ? 0 : 1]}, ${need} wins`}>
      {([0, 1] as const).map((s) => (
        <g key={s}>
          <g transform={`translate(${s !== left ? width - 60 : -10} -10) scale(0.7)`}>
            <Mark seat={s} mark={marks[s]} />
          </g>
          <text x={s !== left ? width - 72 : 72} y={26} textAnchor={s !== left ? 'end' : 'start'} dominantBaseline="central" fontSize={46} fontWeight={700} fill="var(--dots-dot)" className="font-heading tabular-nums">
            {v.score[s]}
          </text>
        </g>
      ))}
      <text x={width / 2} y={26} textAnchor="middle" dominantBaseline="central" fontSize={24} fill="var(--dots-dot)" opacity={0.6}>
        {need} wins
      </text>
    </g>
  );
}

// The board and the strip under it.
export default speedDuelScreens({ Board, seatColors: (_, sides) => inksFor(sides), aspect: (3 * U + 2 * M) / (3 * U + 2 * M + STRIP) });
