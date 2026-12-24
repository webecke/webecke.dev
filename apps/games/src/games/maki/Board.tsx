/**
 * Maki Loop's board: bento boxes beside a sushi belt, drawn in SVG. The rules only know
 * the belt as a ring of cells (shared/maki.ts); `track.ts` lays it out in the level's
 * shape and turns each cell and each box's compartment into a place on the page.
 *
 * React draws what's there; a frame loop here moves it. Every frame the seats go to where
 * the belt is between one tick and the next (`progress`), following its turns, and every
 * piece goes to its place: a box's compartment, its box's opening while it waits for a
 * seat, or its seat. When a piece changes place it hops from where it was drawn to the new
 * place (onto a seat as it goes by, off a seat into a box), so nothing jumps.
 *
 * Tapping happens on buttons laid over the boxes (on iPhones with vibration on, labels for
 * a hidden switch, so each tap ticks: see src/games/waddle/haptics.ts).
 */
import { cn } from '@webecke/ui';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BOX_SIZE, seatCell, type State, type Track } from '../../../shared/maki';
import { asSwitch, startTap, takeTick, tapThroughWanted } from '../waddle/haptics';
import { SUSHI, SushiPiece } from './Sushi';
import { BELT_W, BOX_H, BOX_W, CELL_H, GAP, geometry, spreadFor, type BoardSize, type Geometry, type Point } from './track';

/** How big a piece is in a box and on the belt. */
const IN_BOX = 0.92;
const ON_BELT = 0.84;
/** A seat on the belt: a little wider than the piece in it. */
const SEAT_R = 16;
/** How long a piece takes to hop from one place to the next. */
const HOP_MS = 220;

/** Where a piece is drawn, and how big. */
interface Spot extends Point {
  s: number;
}
/** Where a piece belongs: somewhere fixed, or in a seat (which moves). */
type Place = { at: Spot } | { seat: number };

function samePlace(a: Place, b: Place): boolean {
  if ('seat' in a || 'seat' in b) return 'seat' in a && 'seat' in b && a.seat === b.seat;
  return a.at.x === b.at.x && a.at.y === b.at.y && a.at.s === b.at.s;
}

function easeOut(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What a screen reader hears for a box. Boxes are numbered row by row (or column by column), left to right and top to bottom. */
export function boxLabel(i: number, state: State): string {
  const b = state.boxes[i]!;
  const n = `Box ${i + 1}`;
  if (b.closed) return `${n}, done: ${SUSHI[b.pieces[0]!.kind]!.name}`;
  if (!b.pieces.length) return `${n}, empty`;
  const top = b.pieces[b.pieces.length - 1]!;
  return `${n}, ${b.pieces.length} of ${BOX_SIZE}, ${SUSHI[top.kind]!.name} on top`;
}

export function Board({
  track,
  state,
  onTap,
  shake,
  covered,
  progress,
  onFrame,
  table,
}: {
  track: Track;
  state: State;
  /** A box was tapped. Return true if it lifted a piece (an iPhone ticks only then). */
  onTap: (box: number) => boolean;
  /** The last box whose tap did nothing, and a count that changes each time (to shake it again). */
  shake: { box: number; n: number } | null;
  /** Paused: the board is hidden, so a pause can't be used to plan. */
  covered?: boolean;
  /** How far the belt is from this tick to the next, 0 to 1. */
  progress: () => number;
  /** Called first in every frame with the milliseconds since the last, to run the belt. */
  onFrame?: (ms: number) => void;
  /** Optional wooden table size in board units; when given, the counter fills it and the belt spreads out to fit. */
  table?: BoardSize;
}) {
  const g = useMemo(() => geometry(track, table ? spreadFor(track, table) : undefined), [track, table]);
  const viewW = table ? Math.max(table.width, g.width) : g.width;
  const viewH = table ? Math.max(table.height, g.height) : g.height;
  const ox = (viewW - g.width) / 2;
  const oy = (viewH - g.height) / 2;
  // Boxes sit inside these loops, so the middle is a wooden station, not a strip of steel.
  const roomy = track.shape === 'island' || track.shape === 'shelves';
  const tapThrough = tapThroughWanted();

  // Pieces that have just dropped into a box get a little pop: remember where each piece
  // was, and when it last landed.
  const onBeltBefore = useRef(new Set<number>());
  const landedAt = useRef(new Map<number, number>());
  const nowOnBelt = new Set(state.belt.flatMap((p) => (p ? [p.id] : [])));
  for (const id of onBeltBefore.current) if (!nowOnBelt.has(id)) landedAt.current.set(id, state.tick);
  onBeltBefore.current = nowOnBelt;

  // Every piece, and where it belongs.
  const pieces: { id: number; kind: number; pop: boolean; wait: boolean }[] = [];
  const places = new Map<number, Place>();
  state.boxes.forEach((b, i) => {
    const waiting = b.closed ? 0 : state.pending[i]!;
    b.pieces.forEach((p, k) => {
      const fromTop = b.pieces.length - 1 - k;
      const landed = landedAt.current.get(p.id);
      // The next piece to go waits at the box's opening; any tapped after it lean out behind it.
      const wait = fromTop === 0 && waiting > 0;
      let at: Spot;
      if (wait) at = { ...g.mouth(i), s: ON_BELT };
      else {
        const slot = g.slot(i, k);
        const lean = fromTop < waiting ? 7 : 0;
        const toward = g.toBelt(i);
        at = { x: slot.x + toward.x * lean, y: slot.y + toward.y * lean, s: IN_BOX };
      }
      places.set(p.id, { at });
      pieces.push({ id: p.id, kind: p.kind, wait, pop: landed !== undefined && state.tick - landed <= 2 });
    });
  });
  state.belt.forEach((p, k) => {
    if (!p) return;
    places.set(p.id, { seat: k });
    pieces.push({ id: p.id, kind: p.kind, wait: false, pop: false });
  });
  // The same order every render, so React moves nothing in the DOM.
  pieces.sort((a, b) => a.id - b.id);

  // What the frame loop draws from, and the elements it moves.
  const seatEls = useRef<(SVGGElement | null)[]>([]);
  const pieceEls = useRef(new Map<number, SVGGElement>());
  const shown = useRef(new Map<number, { spot: Spot; transform: string }>());
  const hops = useRef(new Map<number, { from: Spot; start: number }>());
  const now = useRef({ places, tick: state.tick, seats: state.belt.length, length: track.length, g });
  const props = useRef({ progress, onFrame });
  props.current = { progress, onFrame };

  const draw = useRef((time: number) => {
    const { places, tick, seats, length, g } = now.current;
    const along = props.current.progress();
    const seatAt: Point[] = [];
    for (let k = 0; k < seats; k++) {
      const p = g.along(seatCell(length, seats, k, tick) + along);
      seatAt.push(p);
      seatEls.current[k]?.setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
    }
    for (const [id, place] of places) {
      let spot: Spot = 'seat' in place ? { ...seatAt[place.seat]!, s: ON_BELT } : place.at;
      const hop = hops.current.get(id);
      if (hop) {
        const t = (time - hop.start) / HOP_MS;
        if (t >= 1) hops.current.delete(id);
        else {
          const e = easeOut(Math.max(0, t));
          spot = { x: hop.from.x + (spot.x - hop.from.x) * e, y: hop.from.y + (spot.y - hop.from.y) * e, s: hop.from.s + (spot.s - hop.from.s) * e };
        }
      }
      const transform = `translate(${spot.x.toFixed(2)} ${spot.y.toFixed(2)}) scale(${spot.s.toFixed(3)})`;
      if (shown.current.get(id)?.transform !== transform) pieceEls.current.get(id)?.setAttribute('transform', transform);
      shown.current.set(id, { spot, transform });
    }
  });

  // After each render: a piece that changed place hops there from where it was drawn. Then draw.
  useLayoutEffect(() => {
    const before = now.current;
    const time = performance.now();
    // A restart, or a round put back: everything just goes where it belongs.
    const jumped = state.tick < before.tick || state.tick > before.tick + 1 || before.g !== g;
    if (jumped) {
      hops.current.clear();
      shown.current.clear();
    } else if (!reduceMotion()) {
      for (const [id, place] of places) {
        const old = before.places.get(id);
        const from = shown.current.get(id)?.spot;
        if (old && from && !samePlace(old, place)) hops.current.set(id, { from, start: time });
      }
    }
    now.current = { places, tick: state.tick, seats: state.belt.length, length: track.length, g };
    draw.current(time);
  });

  // The frame loop: run the belt, then draw.
  useEffect(() => {
    let last = performance.now();
    let frame = requestAnimationFrame(function next(time) {
      props.current.onFrame?.(time - last);
      last = time;
      draw.current(time);
      frame = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      className={cn('relative touch-manipulation select-none', table ? 'size-full' : 'w-full')}
      style={table ? undefined : { aspectRatio: `${g.width} / ${g.height}` }}
    >
      <svg viewBox={`0 0 ${viewW} ${viewH}`} className="absolute inset-0 size-full" aria-hidden>
        <Counter width={viewW} height={viewH} />
        <g transform={`translate(${ox} ${oy})`}>

        {/* The belt: steel rails either side of a dark track. */}
        {/* Inside the loop: steel in a narrow one, a darker wooden station where boxes sit inside. */}
        <path d={g.belt} fill={roomy ? '#d6b383' : '#9aa1ab'} stroke="#6f7782" strokeWidth={BELT_W + 9} strokeLinejoin="round" />
        <path d={g.belt} fill="none" stroke="#dde2e8" strokeWidth={BELT_W + 6} strokeLinejoin="round" />
        <path d={g.belt} fill="none" stroke="#a9b0b9" strokeWidth={BELT_W + 2} strokeLinejoin="round" />
        <path d={g.belt} fill="none" stroke="#2c3038" strokeWidth={BELT_W - 2} strokeLinejoin="round" />
        <path d={g.belt} fill="none" stroke="#ffffff" strokeOpacity="0.06" strokeWidth="1.5" strokeDasharray="6 8" />
        {/* The seats: steel plate holders that go round with the belt, the sushi riding in them. */}
        {state.belt.map((_, k) => (
          <g key={k} ref={(el) => void (seatEls.current[k] = el)}>
            <circle r={SEAT_R + 1.5} cy="1.5" fill="#000000" opacity="0.35" />
            <circle r={SEAT_R} fill="#8b939e" stroke="#c7cdd5" strokeWidth="1.5" />
            <circle r={SEAT_R - 4} fill="#5d646f" />
            <circle r={SEAT_R - 4} fill="none" stroke="#000000" strokeOpacity="0.25" strokeWidth="2" />
          </g>
        ))}

        {/* Each box, with its steel chute to its stop on the belt and an arrow the way a piece goes. */}
        {state.boxes.map((_, i) => {
          const b = g.box(i);
          const { at, turn } = g.frame(i);
          return (
            <g key={`box-${i}-${shake?.box === i ? shake.n : 0}`} className={cn(shake?.box === i && shake.n > 0 && 'maki-shake')}>
              <rect x={b.x} y={b.y + 2.5} width={b.w} height={b.h} rx="10" fill="#000000" opacity="0.28" />
              <g transform={`translate(${at.x} ${at.y}) rotate(${turn})`}>
                <Chute />
                <Bento />
              </g>
            </g>
          );
        })}

        {pieces.map((p) => (
          <g
            key={p.id}
            ref={(el) => {
              if (el) pieceEls.current.set(p.id, el);
              else pieceEls.current.delete(p.id);
            }}
          >
            <g className={cn(p.pop && 'maki-pop', p.wait && 'maki-wait')}>
              <SushiPiece kind={p.kind} />
            </g>
          </g>
        ))}

        {/* Lids sit over the pieces, so they go on top. */}
        {state.boxes.map((box, i) => {
          if (!box.closed) return null;
          return <Lid key={i} g={g} i={i} kind={box.pieces[0]!.kind} />;
        })}
        </g>
      </svg>

      {tapThrough && <input id="maki-tick" type="checkbox" ref={asSwitch} className="sr-only" tabIndex={-1} aria-hidden />}
      {state.boxes.map((box, i) => {
        const h = g.hit(i);
        const style = {
          left: `${((h.x + ox) / viewW) * 100}%`,
          top: `${((h.y + oy) / viewH) * 100}%`,
          width: `${(h.w / viewW) * 100}%`,
          height: `${(h.h / viewH) * 100}%`,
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

/** The top of a box in its own frame: it sits above the belt, open end down, centred on x = 0. */
const BOX_TOP = -(GAP + BOX_H);

/** A box's steel chute from its open end to the belt, with an arrow toward the belt. */
function Chute() {
  const y1 = -GAP - 2;
  const y2 = -BELT_W / 2 - 3;
  const mid = (y1 + y2) / 2;
  return (
    <g>
      <rect x={-14} y={y1} width={28} height={y2 - y1} fill="#7d8590" />
      <rect x={-11} y={y1} width={22} height={y2 - y1} fill="#c3c9d1" />
      <path d={`M-5 ${mid - 3}l5 5 5 -5`} stroke="#6f7782" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

/** An open bento box, in its own frame: black lacquer with a gold line, and four red-lacquer compartments. */
function Bento() {
  const x = -BOX_W / 2;
  const y = BOX_TOP;
  return (
    <g>
      <rect x={x} y={y} width={BOX_W} height={BOX_H} rx="9" fill="#17110f" />
      <rect x={x + 1.5} y={y + 1.5} width={BOX_W - 3} height={BOX_H - 3} rx="7.5" fill="none" stroke="#ffffff" strokeOpacity="0.1" />
      <rect x={x + 3} y={y + 3} width={BOX_W - 6} height={BOX_H - 6} rx="6.5" fill="#5c0f0f" stroke="#c9a227" strokeOpacity="0.75" strokeWidth="1.2" />
      {Array.from({ length: BOX_SIZE }, (_, k) => {
        const top = y + 5 + k * CELL_H + 1.5;
        return (
          <g key={k}>
            <rect x={x + 5} y={top} width={BOX_W - 10} height={CELL_H - 3} rx="5" fill="#9e2222" />
            <rect x={x + 5} y={top} width={BOX_W - 10} height="4" rx="2" fill="#000000" opacity="0.22" />
            <rect x={x + 8} y={top + CELL_H - 6} width={BOX_W - 16} height="1.2" rx="0.6" fill="#ffffff" opacity="0.12" />
          </g>
        );
      })}
    </g>
  );
}

/** A closed box's lid: black lacquer, a gold border and cord with a knot, and what's inside on a seal. Sparkles as it shuts. */
function Lid({ g, i, kind }: { g: Geometry; i: number; kind: number }) {
  const { at, turn } = g.frame(i);
  const b = g.box(i);
  const x = -BOX_W / 2;
  const y = BOX_TOP;
  const w = BOX_W;
  const h = BOX_H;
  const cy = y + h / 2;
  return (
    <g>
      <rect x={b.x - 2} y={b.y + 1} width={b.w + 4} height={b.h + 3} rx="11" fill="#000000" opacity="0.3" />
      <g transform={`translate(${at.x} ${at.y}) rotate(${turn})`}>
        <g className="maki-lid">
          <rect x={x - 2} y={y - 2} width={w + 4} height={h + 4} rx="10" fill="#141010" />
          <path d={`M${x + 4} ${y + 10}Q0 ${y - 1} ${x + w - 4} ${y + 10}`} stroke="#ffffff" strokeOpacity="0.14" strokeWidth="5" fill="none" strokeLinecap="round" />
          <rect x={x + 2} y={y + 2} width={w - 4} height={h - 4} rx="7" fill="none" stroke="#d4af37" strokeWidth="1.4" />
          <rect x={-2} y={y - 2} width="4" height={h + 4} fill="#c9a227" />
          <rect x={-0.6} y={y - 2} width="1.2" height={h + 4} fill="#f3d36b" />
          {/* The knot, on the far side of the seal from the belt. */}
          <g transform={`translate(0 ${cy - 34})`}>
            <ellipse cx="-7" cy="0" rx="7" ry="4" fill="none" stroke="#c9a227" strokeWidth="2.6" />
            <ellipse cx="7" cy="0" rx="7" ry="4" fill="none" stroke="#c9a227" strokeWidth="2.6" />
            <circle r="3.2" fill="#e0b83c" />
          </g>
          <circle cx={0} cy={cy + 4} r="18" fill="#f7f1e3" stroke="#d4af37" strokeWidth="2" />
          {/* The sushi on the seal stays upright however the box faces. */}
          <g transform={`translate(0 ${cy + 4}) rotate(${-turn}) scale(0.72)`}>
            <SushiPiece kind={kind} shadow={false} />
          </g>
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
              ['--sx' as string]: `${b.x + b.w / 2}px`,
              ['--sy' as string]: `${b.y + b.h / 2}px`,
              ['--dx' as string]: `${Math.cos(a) * (b.w * 0.75 + 10)}px`,
              ['--dy' as string]: `${Math.sin(a) * (b.h * 0.45 + 10)}px`,
              animationDelay: `${n * 25}ms`,
            }}
          />
        );
      })}
    </g>
  );
}
