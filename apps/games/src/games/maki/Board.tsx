/**
 * Maki Loop's board: the bento boxes above and below a loop of sushi belt, drawn in SVG.
 * The rules only know the belt as a ring of cells (shared/maki.ts); this turns each cell
 * and each box's compartment into a place on the page. Every piece is one element, keyed
 * by its id, that slides from place to place with a CSS transition, so a piece glides
 * from its box onto the belt, round the loop and into another box.
 *
 * Tapping happens on buttons laid over the boxes (on iPhones with vibration on, labels for
 * a hidden switch, so each tap ticks: see src/games/waddle/haptics.ts).
 */
import { cn } from '@webecke/ui';
import { BEND, BOX_SIZE, TICK_MS, beltFor, rows, type State } from '../../../shared/maki';
import { asSwitch, startTap, takeTick, tapThroughWanted } from '../waddle/haptics';
import { SUSHI, SushiPiece } from './Sushi';

/** A belt cell's length, in SVG units. */
const P = 36;
const BOX_W = 66;
const CELL_H = 38;
const BOX_H = BOX_SIZE * CELL_H + 10;
/** From a box's open end to the middle of the belt. */
const GAP = 24;
const BELT_W = 34;
const MARGIN = 8;
const R = (BEND * P) / Math.PI;
const IN_BOX = 0.88;
const ON_BELT = 0.84;

export interface Geometry {
  width: number;
  height: number;
  belt: string;
  cell: (c: number) => { x: number; y: number };
  /** A box's rectangle and which side of the belt it's on. */
  box: (i: number) => { x: number; y: number; w: number; h: number; side: 'top' | 'bottom' };
  /** The middle of compartment `k` (0: the first in, furthest from the belt) of box `i`. */
  slot: (i: number, k: number) => { x: number; y: number };
}

export function geometry(boxes: number): Geometry {
  const { top } = rows(boxes);
  const S = top * 2;
  const x0 = MARGIN + R + BELT_W / 2;
  const yTop = MARGIN + BOX_H + GAP;
  const yBot = yTop + 2 * R;
  const width = x0 + S * P + R + BELT_W / 2 + MARGIN;
  const height = yBot + GAP + BOX_H + MARGIN;
  const shift = top - (boxes - top);

  function cell(c: number) {
    if (c < S) return { x: x0 + (c + 0.5) * P, y: yTop };
    if (c < S + BEND) {
      const a = ((c - S + 0.5) * P) / R;
      return { x: x0 + S * P + R * Math.sin(a), y: yTop + R - R * Math.cos(a) };
    }
    if (c < 2 * S + BEND) return { x: x0 + S * P - (c - S - BEND + 0.5) * P, y: yBot };
    const a = ((c - 2 * S - BEND + 0.5) * P) / R;
    return { x: x0 - R * Math.sin(a), y: yTop + R + R * Math.cos(a) };
  }

  function box(i: number) {
    if (i < top) return { x: x0 + (2 * i + 0.5) * P - BOX_W / 2, y: yTop - GAP - BOX_H, w: BOX_W, h: BOX_H, side: 'top' as const };
    const j = i - top;
    return { x: x0 + (2 * j + shift + 0.5) * P - BOX_W / 2, y: yBot + GAP, w: BOX_W, h: BOX_H, side: 'bottom' as const };
  }

  function slot(i: number, k: number) {
    const b = box(i);
    const x = b.x + b.w / 2;
    return b.side === 'top' ? { x, y: b.y + 5 + (k + 0.5) * CELL_H } : { x, y: b.y + b.h - 5 - (k + 0.5) * CELL_H };
  }

  const belt = `M${x0} ${yTop}H${x0 + S * P}A${R} ${R} 0 0 1 ${x0 + S * P} ${yBot}H${x0}A${R} ${R} 0 0 1 ${x0} ${yTop}Z`;
  return { width, height, belt, cell, box, slot };
}

/** What a screen reader hears for a box. Boxes are numbered in reading order: the top row, then the bottom, left to right. */
export function boxLabel(i: number, state: State): string {
  const b = state.boxes[i]!;
  const n = `Box ${i + 1}`;
  if (b.closed) return `${n}, done: ${SUSHI[b.pieces[0]!.kind]!.name}`;
  if (!b.pieces.length) return `${n}, empty`;
  const top = b.pieces[b.pieces.length - 1]!;
  return `${n}, ${b.pieces.length} of ${BOX_SIZE}, ${SUSHI[top.kind]!.name} on top`;
}

export function Board({
  state,
  onTap,
  shake,
  covered,
}: {
  state: State;
  /** A box was tapped. Return true if it lifted a piece (an iPhone ticks only then). */
  onTap: (box: number) => boolean;
  /** The last box whose tap did nothing, and a count that changes each time (to shake it again). */
  shake: { box: number; n: number } | null;
  /** Paused: the board is hidden, so a pause can't be used to plan. */
  covered?: boolean;
}) {
  const g = geometry(state.boxes.length);
  const { stops } = beltFor(state.boxes.length);
  const tapThrough = tapThroughWanted();

  // Every piece, wherever it is.
  const pieces: { id: number; kind: number; x: number; y: number; s: number; lifting?: boolean }[] = [];
  state.boxes.forEach((b, i) => {
    b.pieces.forEach((p, k) => {
      const at = g.slot(i, k);
      // A piece waiting to be lifted leans out toward the belt.
      const lifting = !b.closed && k >= b.pieces.length - state.pending[i]!;
      const lean = lifting ? (g.box(i).side === 'top' ? 6 : -6) : 0;
      pieces.push({ id: p.id, kind: p.kind, x: at.x, y: at.y + lean, s: IN_BOX, lifting });
    });
  });
  state.belt.forEach((p, c) => {
    if (!p) return;
    const at = g.cell(c);
    pieces.push({ id: p.id, kind: p.kind, x: at.x, y: at.y, s: ON_BELT });
  });
  // The same order every render, so React moves nothing in the DOM and transitions run.
  pieces.sort((a, b) => a.id - b.id);

  return (
    <div className="relative w-full touch-manipulation select-none" style={{ aspectRatio: `${g.width} / ${g.height}` }}>
      <svg viewBox={`0 0 ${g.width} ${g.height}`} className="absolute inset-0 size-full" aria-hidden>
        {/* The belt: a dark rubber loop with moving slats. */}
        <path d={g.belt} fill="#2a2e35" stroke="#3d4148" strokeWidth={BELT_W} strokeLinejoin="round" />
        <path d={g.belt} fill="none" stroke="#575c66" strokeWidth={BELT_W - 8} strokeLinejoin="round" />
        <path
          d={g.belt}
          fill="none"
          stroke="#6d737e"
          strokeWidth={BELT_W - 8}
          strokeDasharray={`3 ${P / 3 - 3}`}
          className={cn('maki-belt', (covered || state.status !== 'playing') && 'maki-belt-still')}
          style={{ animationDuration: `${TICK_MS * 3}ms` }}
        />
        {/* Each box's chute to its stop on the belt. */}
        {state.boxes.map((_, i) => {
          const b = g.box(i);
          const at = g.cell(stops[i]!);
          const y1 = b.side === 'top' ? b.y + b.h : at.y + BELT_W / 2;
          const y2 = b.side === 'top' ? at.y - BELT_W / 2 : b.y;
          return <rect key={i} x={at.x - 13} y={y1} width={26} height={y2 - y1} rx="3" fill="#2a2f36" opacity="0.6" />;
        })}

        {state.boxes.map((_, i) => {
          const b = g.box(i);
          return (
            <g key={`box-${i}-${shake?.box === i ? shake.n : 0}`} className={cn(shake?.box === i && shake.n > 0 && 'maki-shake')} style={{ transformOrigin: `${b.x + b.w / 2}px ${b.y + b.h / 2}px` }}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="9" fill="#1b1512" />
              <rect x={b.x + 4} y={b.y + 4} width={b.w - 8} height={b.h - 8} rx="6" fill="#8a1c1c" />
              {Array.from({ length: BOX_SIZE - 1 }, (_, k) => {
                const y = b.y + 5 + (k + 1) * CELL_H;
                return <line key={k} x1={b.x + 6} x2={b.x + b.w - 6} y1={y} y2={y} stroke="#5e1010" strokeWidth="2" />;
              })}
            </g>
          );
        })}

        {pieces.map((p) => (
          <g
            key={p.id}
            className="maki-piece"
            style={{ transform: `translate(${p.x}px, ${p.y}px) scale(${p.s})`, transitionDuration: `${TICK_MS}ms` }}
          >
            <SushiPiece kind={p.kind} />
          </g>
        ))}

        {/* Lids sit over the pieces, so they go on top. */}
        {state.boxes.map((box, i) => {
          if (!box.closed) return null;
          const b = g.box(i);
          return <Lid key={i} x={b.x} y={b.y} w={b.w} h={b.h} kind={box.pieces[0]!.kind} />;
        })}
      </svg>

      {tapThrough && <input id="maki-tick" type="checkbox" ref={asSwitch} className="sr-only" tabIndex={-1} aria-hidden />}
      {state.boxes.map((box, i) => {
        const b = g.box(i);
        const at = g.cell(stops[i]!);
        // The tap area: the box and its chute.
        const top = b.side === 'top' ? b.y : at.y - BELT_W / 2;
        const bottom = b.side === 'top' ? at.y + BELT_W / 2 : b.y + b.h;
        const style = {
          left: `${(b.x / g.width) * 100}%`,
          top: `${(top / g.height) * 100}%`,
          width: `${(b.w / g.width) * 100}%`,
          height: `${((bottom - top) / g.height) * 100}%`,
        };
        const label = boxLabel(i, state);
        const className = cn(
          'absolute rounded-xl outline-none focus-visible:ring-4 focus-visible:ring-ring',
          box.closed || covered || state.status !== 'playing' ? 'cursor-default' : 'cursor-pointer',
        );
        if (tapThrough) {
          return (
            <label
              key={i}
              htmlFor="maki-tick"
              role="button"
              tabIndex={covered ? -1 : 0}
              aria-label={label}
              aria-disabled={box.closed}
              className={className}
              style={style}
              onPointerDown={startTap}
              onClick={(e) => {
                onTap(i);
                if (!takeTick()) e.preventDefault();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onTap(i);
                }
              }}
            />
          );
        }
        return (
          <button
            key={i}
            type="button"
            tabIndex={covered ? -1 : 0}
            aria-label={label}
            aria-disabled={box.closed}
            className={className}
            style={style}
            onClick={() => onTap(i)}
          />
        );
      })}
    </div>
  );
}

/** A closed box's lid: black lacquer, a gold cord, and what's inside on top. */
function Lid({ x, y, w, h, kind }: { x: number; y: number; w: number; h: number; kind: number }) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  return (
    <g className="maki-lid" style={{ transformOrigin: `${cx}px ${cy}px` }}>
      <rect x={x - 2} y={y - 2} width={w + 4} height={h + 4} rx="10" fill="#141414" stroke="#3a2a1a" strokeWidth="2" />
      <rect x={cx - 3} y={y - 2} width="6" height={h + 4} fill="#d4a017" />
      <rect x={x - 2} y={cy - 3} width={w + 4} height="6" fill="#d4a017" />
      <g transform={`translate(${cx} ${cy}) scale(0.7)`}>
        <SushiPiece kind={kind} />
      </g>
    </g>
  );
}
