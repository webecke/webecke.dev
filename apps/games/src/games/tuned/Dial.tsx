/**
 * Tuned In's dial: a half-circle radio tuner from the channel's left end (notch 0) to its
 * right end (notch 100). It shows, as the game allows, the signal (as a beam, and at the
 * reveal the bands that score around it), the person's own needle (dragged, nudged with ‹ ›, or moved with the arrow keys), and everyone's
 * needles at the reveal, with their faces round the outside. No numbers anywhere: a needle just points.
 */
import { Avatar, Button, cn } from '@webecke/ui';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { BANDS, DIAL_MAX, TOP_POINTS, type NeedleResult } from '../../../shared/tuned/online';
import { CX, CY, H, R, W, facePlaces, point, roomFor } from './geometry';

/** A wedge of the dial from notch `a` to notch `b` (fractions allowed), out to radius `r`. */
function wedge(a: number, b: number, r: number): string {
  const p = point(a, r);
  const q = point(b, r);
  return `M${CX} ${CY}L${p.x} ${p.y}A${r} ${r} 0 0 1 ${q.x} ${q.y}Z`;
}

/** Each band's color, closest first: bright amber at the bullseye, out to cool blue static. */
export const BAND_COLORS: Record<number, string> = {
  5: '#ffd166',
  3: '#ff9f43',
  2: '#35cdb9',
  1: '#5b7fe0',
  0: '#64748b',
};

/** The color for a clue's points: the band its middle needle was in. */
export const clueColor = (points: number) => BAND_COLORS[BANDS.find((b) => b.points <= Math.ceil(points / 2))?.points ?? 0];

/** Colors for everyone's needles at the reveal, in turn. */
export const NEEDLE_COLORS = ['#7dd3fc', '#f0abfc', '#86efac', '#fda4af', '#c4b5fd', '#fcd34d', '#5eead4', '#fdba74'];

type Needle = NeedleResult & { color: string; picture?: string | null };

const SWEEP_STOPS = 6;
const SWEEP_STOP_MS = 260;

/**
 * Where to draw the signal while a swapped prompt tunes in: when `swaps` changes, it jumps
 * back and forth across the dial at random and settles on the new spot. It goes straight
 * there for people who reduce motion.
 */
export function useTuningIn(signal: number, swaps: number): number {
  const [at, setAt] = useState(signal);
  const shown = useRef(signal);
  const last = useRef(swaps);
  useEffect(() => {
    const swapped = last.current !== swaps;
    last.current = swaps;
    const show = (v: number) => {
      shown.current = v;
      setAt(v);
    };
    if (!swapped || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return show(signal);
    // One side, then the other, and at the end the signal.
    const start = shown.current;
    const stops = Array.from({ length: SWEEP_STOPS }, (_, i) => {
      const left = start > DIAL_MAX / 2 === (i % 2 === 0);
      return (left ? 0 : DIAL_MAX * 0.55) + Math.random() * DIAL_MAX * 0.45;
    });
    const path = [start, ...stops, signal];
    const began = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.max(0, now - began) / SWEEP_STOP_MS;
      const i = Math.floor(t);
      if (i >= path.length - 1) return show(signal);
      const ease = (1 - Math.cos((t - i) * Math.PI)) / 2;
      show(path[i]! + (path[i + 1]! - path[i]!) * ease);
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [signal, swaps]);
  return at;
}

export interface DialProps {
  /** Where the signal is, or null when it's hidden. */
  signal: number | null;
  /** Show the bands that score around the signal (the default). Off until it's time to score. */
  bands?: boolean;
  /** This person has seen the signal all along (they gave the clue): at the reveal its beam stays put while the answer comes up. */
  known?: boolean;
  /** The person's own needle, or null for none. */
  needle: number | null;
  /** Called with a new notch as the person tunes; leave out for a dial that only shows. */
  onTune?: (v: number) => void;
  /** Everyone's needles, at the reveal. */
  needles?: Needle[];
  left: string;
  right: string;
  className?: string;
  /** For a TV: bigger end labels, as big as fits the screen's height, and always room for a layer of faces, so it only shrinks at the reveal for a tall stack. */
  big?: boolean;
  /** Show the two ends' names under the dial (the default). */
  ends?: boolean;
}

export function Dial({ signal, bands = true, known, needle, onTune, needles, left, right, className, big, ends = true }: DialProps) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const live = !!onTune;
  const faces = facePlaces(needles ?? []);
  const pad = big || needles ? roomFor(faces) : { left: 0, right: 0, top: 0 };
  // A TV has width to spare: keep the dial in the middle.
  if (big) pad.left = pad.right = Math.max(pad.left, pad.right);
  const box = { w: W + pad.left + pad.right, h: H + pad.top };

  const tuneTo = (v: number) => {
    if (!onTune) return;
    const n = Math.max(0, Math.min(DIAL_MAX, Math.round(v)));
    if (n !== needle) {
      onTune(n);
      if (n % 5 === 0) navigator.vibrate?.(3);
    }
  };

  /** The notch under the pointer. */
  const fromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const box = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W - CX;
    const y = CY - ((e.clientY - box.top) / box.height) * H;
    // Below the dial's middle, the nearer end.
    const a = y < 0 ? (x < 0 ? Math.PI : 0) : Math.atan2(y, x);
    return ((Math.PI - a) / Math.PI) * DIAL_MAX;
  };

  const onKey = (e: KeyboardEvent) => {
    if (!onTune) return;
    const at = needle ?? DIAL_MAX / 2;
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowDown: -1,
      ArrowRight: 1,
      ArrowUp: 1,
      PageDown: -10,
      PageUp: 10,
    };
    if (e.key in step) tuneTo(at + step[e.key]!);
    else if (e.key === 'Home') tuneTo(0);
    else if (e.key === 'End') tuneTo(DIAL_MAX);
    else return;
    e.preventDefault();
  };

  const toward = (v: number) => (v < 45 ? `toward ${left}` : v > 55 ? `toward ${right}` : 'in the middle');

  return (
    <div className={cn('flex flex-col gap-2', className)} style={big ? { maxWidth: `calc((100svh - 24rem) * ${((box.w / box.h) * 0.96).toFixed(3)})` } : undefined}>
      <div className="relative">
      <svg
        ref={svg}
        viewBox={`${-pad.left} ${-pad.top} ${box.w} ${box.h}`}
        className={cn('tuned-dial block w-full touch-none select-none', live && 'cursor-grab active:cursor-grabbing focus-visible:outline-none')}
        role={live ? 'slider' : 'img'}
        tabIndex={live ? 0 : undefined}
        aria-label={live ? `Your needle, between ${left} and ${right}` : `A dial from ${left} to ${right}`}
        aria-valuemin={live ? 0 : undefined}
        aria-valuemax={live ? DIAL_MAX : undefined}
        aria-valuenow={live ? (needle ?? DIAL_MAX / 2) : undefined}
        aria-valuetext={live ? toward(needle ?? DIAL_MAX / 2) : undefined}
        onKeyDown={onKey}
        onPointerDown={(e) => {
          if (!live) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          tuneTo(fromPointer(e));
        }}
        onPointerMove={(e) => dragging.current && tuneTo(fromPointer(e))}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <defs>
          <radialGradient id={`${id}-face`} cx="50%" cy="100%" r="100%">
            <stop offset="0" stopColor="#24215a" />
            <stop offset="0.7" stopColor="#141236" />
            <stop offset="1" stopColor="#0b0a22" />
          </radialGradient>
          {/* In the drawing's own units: sized by the line itself, a straight up one has no width and isn't drawn at all. */}
          <filter id={`${id}-glow`} filterUnits="userSpaceOnUse" x={-W} y={-W} width={3 * W} height={3 * W}>
            <feGaussianBlur stdDeviation="2.5" />
          </filter>
        </defs>
        {/* The face, its rim and the stars on it. */}
        <path d={wedge(0, DIAL_MAX, R + 8)} fill="#2d2a6b" />
        <path d={wedge(0, DIAL_MAX, R + 4)} fill={`url(#${id}-face)`} />
        {[
          [62, 120, 1.2],
          [102, 70, 0.9],
          [148, 52, 1.4],
          [210, 64, 1],
          [250, 112, 1.2],
          [190, 110, 0.8],
          [122, 128, 0.8],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#ffffff" opacity="0.55" />
        ))}

        {/* The signal's bands, widest first. */}
        {signal !== null && bands && (
          <g className="tuned-bands">
            {[...BANDS].reverse().map((b) => (
              <path
                key={b.points}
                d={wedge(Math.max(0, signal - b.within - 0.5), Math.min(DIAL_MAX, signal + b.within + 0.5), R)}
                fill={BAND_COLORS[b.points]}
                opacity={b.points === 5 ? 1 : 0.85}
              />
            ))}
          </g>
        )}

        {/* Ticks round the rim: every 5 notches, longer every 25. */}
        {Array.from({ length: DIAL_MAX / 5 + 1 }, (_, i) => i * 5).map((v) => {
          const long = v % 25 === 0;
          const a = point(v, R + 4);
          const b = point(v, long ? R - 10 : R - 5);
          return <line key={v} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#c7c3ff" strokeOpacity={long ? 0.7 : 0.35} strokeWidth={long ? 2 : 1.2} />;
        })}

        {/* Everyone's needles at the reveal. */}
        {needles?.map((n) => {
          const face = faces.places.get(n.key)!;
          return (
            <g key={n.key} className="tuned-needle">
              <line x1={CX} y1={CY} x2={face.x} y2={face.y} stroke="#0b0a22" strokeWidth="4.5" strokeLinecap="round" />
              <path d={`M${CX} ${CY}L${face.x} ${face.y}`} stroke={n.color} strokeWidth="2.5" strokeLinecap="round" />
            </g>
          );
        })}

        {/* The signal as its giver sees it: a beam, and a spark on the rim. It stays at their reveal, until the answer lands on top of it. */}
        {signal !== null && (!bands || known) && (
          <g>
            <line x1={CX} y1={CY} x2={point(signal, R - 2).x} y2={point(signal, R - 2).y} stroke="#ffbf47" strokeWidth="9" strokeLinecap="round" opacity="0.5" filter={`url(#${id}-glow)`} />
            <line x1={CX} y1={CY} x2={point(signal, R + 10).x} y2={point(signal, R + 10).y} stroke="#ffe3a3" strokeWidth="3" strokeLinecap="round" />
            <circle cx={point(signal, R + 10).x} cy={point(signal, R + 10).y} r="4.5" fill="#ffffff" />
          </g>
        )}

        {/* The answer, when it's time to score: the brightest thing here, over everyone's needles, with the points. */}
        {signal !== null && bands && (
          <>
            <g className="tuned-points">
              {BANDS.filter((b) => b.points !== TOP_POINTS).flatMap((b) =>
                [signal - (b.within - 2), signal + (b.within - 2)]
                  .filter((v) => v >= 1 && v <= DIAL_MAX - 1)
                  .map((v) => (
                    <text key={`${b.points}-${v}`} x={point(v, R - 16).x} y={point(v, R - 16).y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#0b0a22">
                      {b.points}
                    </text>
                  )),
              )}
            </g>
            {/* Drawn pointing straight up from the dial's middle, then turned to the signal. */}
            <g transform={`rotate(${(signal / DIAL_MAX) * 180 - 90} ${CX} ${CY})`}>
              <g className="tuned-answer">
                <line x1={CX} y1={CY} x2={CX} y2={CY - R} stroke="#ffd166" strokeWidth="20" strokeLinecap="round" opacity="0.9" filter={`url(#${id}-glow)`} className="tuned-pulse" />
                <line x1={CX} y1={CY} x2={CX} y2={CY - R - 6} stroke="#0b0a22" strokeWidth="9" />
                <line x1={CX} y1={CY} x2={CX} y2={CY - R - 6} stroke="#ffffff" strokeWidth="6" />
                <path d={`M${CX} ${CY - R + 3}l-11 -22h22z`} fill="#ffffff" stroke="#0b0a22" strokeWidth="2" strokeLinejoin="round" />
              </g>
            </g>
            <g className="tuned-points">
              <circle cx={point(signal, R - 20).x} cy={point(signal, R - 20).y} r="10" fill={BAND_COLORS[TOP_POINTS]} stroke="#ffffff" strokeWidth="2.5" />
              <text x={point(signal, R - 20).x} y={point(signal, R - 20).y + 4.8} textAnchor="middle" fontSize="14" fontWeight="800" fill="#0b0a22">
                {TOP_POINTS}
              </text>
            </g>
          </>
        )}

        {/* Your needle. */}
        {needle !== null && (
          <g>
            {(() => {
              const tip = point(needle, R - 4);
              return (
                <>
                  <line x1={CX} y1={CY} x2={tip.x} y2={tip.y} stroke="#ffbf47" strokeWidth="7" strokeLinecap="round" opacity="0.5" filter={`url(#${id}-glow)`} />
                  <line x1={CX} y1={CY} x2={tip.x} y2={tip.y} stroke="#0b0a22" strokeWidth="6.5" strokeLinecap="round" />
                  <line x1={CX} y1={CY} x2={tip.x} y2={tip.y} stroke="#ffe3a3" strokeWidth="3.5" strokeLinecap="round" />
                </>
              );
            })()}
          </g>
        )}
        <circle cx={CX} cy={CY} r="13" fill="#2d2a6b" stroke="#c7c3ff" strokeOpacity="0.5" strokeWidth="2" />
        <circle cx={CX} cy={CY} r="5" fill="#ffbf47" />
      </svg>
        {needles?.map((n) => {
          const p = faces.places.get(n.key)!;
          return (
            <span
              key={n.key}
              title={n.name}
              className="tuned-face absolute aspect-square -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full"
              style={{ left: `${((p.x + pad.left) / box.w) * 100}%`, top: `${((p.y + pad.top) / box.h) * 100}%`, width: `${(faces.size / box.w) * 100}%`, border: `max(2px, 0.18em) solid ${n.color}` }}
            >
              <Avatar name={n.name} src={n.picture ?? null} className="size-full" />
            </span>
          );
        })}
      </div>

      {ends && (
        <div className={cn('grid grid-cols-[1fr_auto_1fr] items-start gap-2', big && 'text-2xl')}>
          <span className="text-left font-semibold">
            <span aria-hidden>← </span>
            {left}
          </span>
          {live ? (
            <span className="flex gap-1">
              <Button variant="outline" size="icon" aria-label={`Tune toward ${left}`} onClick={() => tuneTo((needle ?? DIAL_MAX / 2) - 1)}>
                <ChevronLeft />
              </Button>
              <Button variant="outline" size="icon" aria-label={`Tune toward ${right}`} onClick={() => tuneTo((needle ?? DIAL_MAX / 2) + 1)}>
                <ChevronRight />
              </Button>
            </span>
          ) : (
            <span />
          )}
          <span className="text-right font-semibold">
            {right}
            <span aria-hidden> →</span>
          </span>
        </div>
      )}
    </div>
  );
}

/** Who's who at the reveal: each needle's color, name, band and points. */
export function NeedleKey({ needles }: { needles: Needle[] }) {
  if (!needles.length) return <p className="text-muted-foreground text-sm">Nobody locked in a needle.</p>;
  return (
    <ul className="grid gap-2 text-left sm:grid-cols-2">
      {[...needles]
        .sort((a, b) => b.points - a.points)
        .map((n) => (
          <li key={n.key} className="bg-muted/60 flex min-h-11 items-center gap-2 rounded-xl px-3 py-1.5">
            <span className="size-3 shrink-0 rounded-full" style={{ background: n.color }} aria-hidden />
            <Avatar name={n.name} src={n.picture ?? null} className="size-7" />
            <span className="min-w-0 flex-1 truncate font-semibold">{n.name}</span>
            <span className="text-muted-foreground text-sm">{bandLabel(n.points)}</span>
            <span className="font-heading min-w-8 text-right text-lg font-bold tabular-nums" style={{ color: BAND_COLORS[n.points] }}>
              +{n.points}
            </span>
          </li>
        ))}
    </ul>
  );
}

const bandLabel = (points: number) => BANDS.find((b) => b.points === points)?.name ?? 'No signal';
