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
import { useRef } from 'react';
import { BEND, BOX_SIZE, TICK_MS, beltFor, rows, straightFor, type State } from '../../../shared/maki';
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
const MARGIN = 14;
const R = (BEND * P) / Math.PI;
const IN_BOX = 0.86;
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
  const S = straightFor(boxes);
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
    if (i < top) return { x: x0 + (2 * i + 1.5) * P - BOX_W / 2, y: yTop - GAP - BOX_H, w: BOX_W, h: BOX_H, side: 'top' as const };
    const j = i - top;
    return { x: x0 + (2 * j + shift + 1.5) * P - BOX_W / 2, y: yBot + GAP, w: BOX_W, h: BOX_H, side: 'bottom' as const };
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
  const moving = !covered && state.status === 'playing';

  // Pieces that have just dropped into a box get a little pop: remember where each piece
  // was, and when it last landed.
  const onBeltBefore = useRef(new Set<number>());
  const landedAt = useRef(new Map<number, number>());
  const nowOnBelt = new Set(state.belt.flatMap((p) => (p ? [p.id] : [])));
  for (const id of onBeltBefore.current) if (!nowOnBelt.has(id)) landedAt.current.set(id, state.tick);
  onBeltBefore.current = nowOnBelt;

  // Every piece, wherever it is.
  const pieces: { id: number; kind: number; x: number; y: number; s: number; pop: boolean }[] = [];
  state.boxes.forEach((b, i) => {
    b.pieces.forEach((p, k) => {
      const at = g.slot(i, k);
      // A piece waiting to be lifted leans out toward the belt.
      const lifting = !b.closed && k >= b.pieces.length - state.pending[i]!;
      const lean = lifting ? (g.box(i).side === 'top' ? 7 : -7) : 0;
      const landed = landedAt.current.get(p.id);
      pieces.push({ id: p.id, kind: p.kind, x: at.x, y: at.y + lean, s: IN_BOX, pop: landed !== undefined && state.tick - landed <= 2 });
    });
  });
  state.belt.forEach((p, c) => {
    if (!p) return;
    const at = g.cell(c);
    pieces.push({ id: p.id, kind: p.kind, x: at.x, y: at.y, s: ON_BELT, pop: false });
  });
  // The same order every render, so React moves nothing in the DOM and transitions run.
  pieces.sort((a, b) => a.id - b.id);

  return (
    <div className="relative w-full touch-manipulation select-none" style={{ aspectRatio: `${g.width} / ${g.height}` }}>
      <svg viewBox={`0 0 ${g.width} ${g.height}`} className="absolute inset-0 size-full" aria-hidden>
        <Counter width={g.width} height={g.height} />

        {/* The belt: steel rails either side of a run of dark plates that moves along. */}
        <path d={g.belt} fill="#9aa1ab" stroke="#6f7782" strokeWidth={BELT_W + 9} strokeLinejoin="round" />
        <path d={g.belt} fill="none" stroke="#dde2e8" strokeWidth={BELT_W + 6} strokeLinejoin="round" />
        <path d={g.belt} fill="none" stroke="#a9b0b9" strokeWidth={BELT_W + 2} strokeLinejoin="round" />
        <path d={g.belt} fill="none" stroke="#2c3038" strokeWidth={BELT_W - 2} strokeLinejoin="round" />
        <path
          d={g.belt}
          fill="none"
          stroke="#3e444e"
          strokeWidth={BELT_W - 4}
          strokeDasharray={`${P / 2 - 2} 2`}
          className={cn('maki-belt', !moving && 'maki-belt-still')}
          style={{ animationDuration: `${TICK_MS / 2}ms`, ['--maki-step' as string]: `-${P / 2}` }}
        />
        <path
          d={g.belt}
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.07"
          strokeWidth={BELT_W - 18}
          strokeDasharray={`${P / 2 - 6} 6`}
          className={cn('maki-belt', !moving && 'maki-belt-still')}
          style={{ animationDuration: `${TICK_MS / 2}ms`, ['--maki-step' as string]: `-${P / 2}` }}
        />

        {/* Each box's steel chute to its stop on the belt, with an arrow the way a piece goes. */}
        {state.boxes.map((_, i) => {
          const b = g.box(i);
          const at = g.cell(stops[i]!);
          const y1 = b.side === 'top' ? b.y + b.h - 2 : at.y + BELT_W / 2 + 3;
          const y2 = b.side === 'top' ? at.y - BELT_W / 2 - 3 : b.y + 2;
          const mid = (y1 + y2) / 2;
          const d = b.side === 'top' ? 1 : -1;
          return (
            <g key={i}>
              <rect x={at.x - 14} y={y1} width={28} height={y2 - y1} fill="#7d8590" />
              <rect x={at.x - 11} y={y1} width={22} height={y2 - y1} fill="#c3c9d1" />
              <path d={`M${at.x - 5} ${mid - 3 * d}l5 ${5 * d} 5 ${-5 * d}`} stroke="#6f7782" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
        })}

        {state.boxes.map((_, i) => {
          const b = g.box(i);
          return (
            <g key={`box-${i}-${shake?.box === i ? shake.n : 0}`} className={cn(shake?.box === i && shake.n > 0 && 'maki-shake')} style={{ transformOrigin: `${b.x + b.w / 2}px ${b.y + b.h / 2}px` }}>
              <Bento i={i} g={g} />
            </g>
          );
        })}

        {pieces.map((p) => (
          <g key={p.id} className="maki-piece" style={{ transform: `translate(${p.x}px, ${p.y}px) scale(${p.s})`, transitionDuration: `${TICK_MS}ms` }}>
            <g className={cn(p.pop && 'maki-pop')}>
              <SushiPiece kind={p.kind} />
            </g>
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

/** The board sits on a pale hinoki counter with a darker edge and a faint grain. */
function Counter({ width, height }: { width: number; height: number }) {
  const grain = [];
  for (let y = 14, i = 0; y < height - 6; y += 11 + ((i * 7) % 6), i++) {
    const w = (i % 3) - 1;
    grain.push(
      <path
        key={i}
        d={`M6 ${y}C${width * 0.3} ${y + 3 * w} ${width * 0.6} ${y - 3 * w} ${width - 6} ${y + w}`}
        stroke="#b8885a"
        strokeWidth={i % 4 === 0 ? 1.4 : 0.8}
        opacity={i % 4 === 0 ? 0.28 : 0.18}
        fill="none"
      />,
    );
  }
  return (
    <g>
      <rect width={width} height={height} rx="16" fill="#b98b5a" />
      <rect x="2.5" y="2.5" width={width - 5} height={height - 5} rx="14" fill="#ead2a8" />
      <rect x="2.5" y="2.5" width={width - 5} height="5" rx="2.5" fill="#ffffff" opacity="0.25" />
      {grain}
    </g>
  );
}

/** An open bento box: black lacquer with a gold line, and four red-lacquer compartments. */
function Bento({ i, g }: { i: number; g: Geometry }) {
  const b = g.box(i);
  return (
    <g>
      <rect x={b.x} y={b.y + 2.5} width={b.w} height={b.h} rx="10" fill="#000000" opacity="0.28" />
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="10" fill="#17110f" />
      <rect x={b.x + 1.5} y={b.y + 1.5} width={b.w - 3} height={b.h - 3} rx="8.5" fill="none" stroke="#ffffff" strokeOpacity="0.1" />
      <rect x={b.x + 3.5} y={b.y + 3.5} width={b.w - 7} height={b.h - 7} rx="7" fill="#5c0f0f" stroke="#c9a227" strokeOpacity="0.75" strokeWidth="1.2" />
      {Array.from({ length: BOX_SIZE }, (_, k) => {
        const at = g.slot(i, k);
        const y = at.y - CELL_H / 2 + 1.5;
        return (
          <g key={k}>
            <rect x={b.x + 6.5} y={y} width={b.w - 13} height={CELL_H - 3} rx="5" fill="#9e2222" />
            <rect x={b.x + 6.5} y={y} width={b.w - 13} height="4" rx="2" fill="#000000" opacity="0.22" />
            <rect x={b.x + 9} y={y + CELL_H - 6} width={b.w - 18} height="1.2" rx="0.6" fill="#ffffff" opacity="0.12" />
          </g>
        );
      })}
    </g>
  );
}

/** A closed box's lid: black lacquer, a gold border and cord with a knot, and what's inside on a seal. Sparkles as it shuts. */
function Lid({ x, y, w, h, kind }: { x: number; y: number; w: number; h: number; kind: number }) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  return (
    <g>
      <g className="maki-lid" style={{ transformOrigin: `${cx}px ${cy}px` }}>
        <rect x={x - 2} y={y} width={w + 4} height={h + 3} rx="11" fill="#000000" opacity="0.3" />
        <rect x={x - 2} y={y - 2} width={w + 4} height={h + 4} rx="11" fill="#141010" />
        <path d={`M${x + 4} ${y + 10}Q${cx} ${y - 1} ${x + w - 4} ${y + 10}`} stroke="#ffffff" strokeOpacity="0.14" strokeWidth="5" fill="none" strokeLinecap="round" />
        <rect x={x + 2} y={y + 2} width={w - 4} height={h - 4} rx="8" fill="none" stroke="#d4af37" strokeWidth="1.4" />
        <rect x={cx - 2} y={y - 2} width="4" height={h + 4} fill="#c9a227" />
        <rect x={cx - 0.6} y={y - 2} width="1.2" height={h + 4} fill="#f3d36b" />
        {/* The knot, above the seal. */}
        <g transform={`translate(${cx} ${cy - 30})`}>
          <ellipse cx="-8" cy="0" rx="8" ry="4.5" fill="none" stroke="#c9a227" strokeWidth="3" />
          <ellipse cx="8" cy="0" rx="8" ry="4.5" fill="none" stroke="#c9a227" strokeWidth="3" />
          <circle r="3.6" fill="#e0b83c" />
        </g>
        <circle cx={cx} cy={cy + 6} r="18" fill="#f7f1e3" stroke="#d4af37" strokeWidth="2" />
        <g transform={`translate(${cx} ${cy + 6}) scale(0.72)`}>
          <SushiPiece kind={kind} shadow={false} />
        </g>
      </g>
      {[0, 1, 2, 3, 4, 5].map((n) => {
        const a = (n / 6) * Math.PI * 2 + 0.4;
        return (
          <path
            key={n}
            className="maki-sparkle"
            d="M0 -5L1.3 -1.3 5 0 1.3 1.3 0 5-1.3 1.3-5 0-1.3-1.3z"
            fill="#ffe27a"
            style={{
              ['--sx' as string]: `${cx}px`,
              ['--sy' as string]: `${cy}px`,
              ['--dx' as string]: `${Math.cos(a) * (w * 0.75)}px`,
              ['--dy' as string]: `${Math.sin(a) * (h * 0.45)}px`,
              animationDelay: `${n * 25}ms`,
            }}
          />
        );
      })}
    </g>
  );
}
