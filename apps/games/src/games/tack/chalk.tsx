/**
 * Tack's chalkboard drawing kit: the chalk texture (an SVG filter, `ChalkDefs`, put
 * once on each page), marks that draw themselves in, hand-drawn grid lines, the strike
 * through three in a row, and confetti of X's and O's.
 *
 * Everything is drawn in a 0–100 (marks) or 0–300 (grids) viewBox, so the chalk
 * texture looks the same at any size. The page's colors come from `.chalk` in
 * styles.css.
 */
import { cn } from '@webecke/ui';
import { useEffect, useState, type CSSProperties } from 'react';
import type { Line, Mark } from '../../../shared/tack/rules';

/** The id of the chalk texture filter; `ChalkDefs` defines it. */
const CHALK = 'tack-chalk';
const chalkFilter = `url(#${CHALK})`;

/**
 * The chalk texture: strokes wobble a little (displacement) and are grainy, with
 * gaps where the chalk skipped. Rendered once per page, out of sight.
 */
export function ChalkDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      {/* The region is in each drawing's own units (0–100 or 0–300), not its box: a
          straight up-and-down or across line has a box with no width or height, and a
          filter sized to the box would hide it. */}
      <filter id={CHALK} filterUnits="userSpaceOnUse" x="-50" y="-50" width="400" height="400">
        <feTurbulence type="fractalNoise" baseFrequency="0.45" numOctaves="2" seed="4" result="wobble" />
        <feDisplacementMap in="SourceGraphic" in2="wobble" scale="3.5" xChannelSelector="R" yChannelSelector="G" result="rough" />
        <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="1" seed="9" result="grain" />
        <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.75" result="dust" />
        <feComposite in="rough" in2="dust" operator="in" />
      </filter>
    </svg>
  );
}

export const markColor = (m: Mark) => (m === 'X' ? 'text-tack-x' : 'text-tack-o');

/**
 * An X or an O in chalk, in its color. With `draw`, it draws itself in, stroke by
 * stroke (the newest move); otherwise it's just there.
 */
export function ChalkMark({ mark, draw = false, className }: { mark: Mark; draw?: boolean; className?: string }) {
  const stroke = (extra = '') => cn(draw && 'chalk-draw', extra);
  return (
    <svg viewBox="0 0 100 100" className={cn(markColor(mark), className)} aria-hidden fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <g filter={chalkFilter}>
        {mark === 'X' ? (
          <>
            <path d="M25 23 C42 41 58 58 77 78" strokeWidth="12" pathLength={1} className={stroke()} />
            <path d="M76 24 C60 41 41 59 23 77" strokeWidth="12" pathLength={1} className={stroke(draw ? 'chalk-draw-2' : '')} />
          </>
        ) : (
          // A hand-drawn O: not quite round, and the ends overlap a little.
          <path d="M52 21 C72 21 80 37 79 52 C78 69 65 80 49 79 C32 78 21 66 22 49 C23 33 35 22 55 23" strokeWidth="11" pathLength={1} className={stroke()} />
        )}
      </g>
    </svg>
  );
}

/**
 * A tic-tac-toe grid's four lines, hand-drawn, filling its box (put it behind the
 * squares). `wobble` picks one of a few slightly different hands, so the small boards
 * don't all look stamped.
 */
const GRIDS = [
  'M101 8 C99 90 103 200 100 292 M200 10 C202 100 198 210 201 290 M8 99 C90 102 210 97 292 101 M10 201 C100 198 200 203 290 199',
  'M99 10 C102 100 98 190 101 290 M202 8 C199 110 202 200 199 292 M10 102 C100 98 190 103 290 99 M8 199 C110 202 200 197 292 202',
  'M102 9 C98 110 101 200 99 291 M199 9 C202 90 199 210 202 291 M9 100 C110 97 200 102 291 98 M9 202 C90 199 210 203 291 200',
];
export function ChalkGrid({ wobble = 0, thick = false, className }: { wobble?: number; thick?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 300 300" className={cn('pointer-events-none absolute inset-0 size-full', className)} aria-hidden fill="none" stroke="currentColor" strokeLinecap="round">
      <path d={GRIDS[wobble % GRIDS.length]} strokeWidth={thick ? 7 : 5} filter={chalkFilter} />
    </svg>
  );
}

/** Where a square's middle is, in a 0–300 grid. */
const middle = (square: number) => [(square % 3) * 100 + 50, Math.floor(square / 3) * 100 + 50] as const;

/** A chalk strike through three in a row (squares or small boards 0–8), over its 3×3 box. */
export function StrikeLine({ line, className }: { line: Line; className?: string }) {
  const [x1, y1] = middle(line[0]);
  const [x2, y2] = middle(line[2]);
  // Run a little past the end squares' middles.
  const dx = (x2 - x1) * 0.18;
  const dy = (y2 - y1) * 0.18;
  return (
    <svg viewBox="0 0 300 300" className={cn('pointer-events-none absolute inset-0 size-full text-chalk-yellow', className)} aria-hidden fill="none" stroke="currentColor" strokeLinecap="round">
      <path d={`M${x1 - dx} ${y1 - dy} L${x2 + dx} ${y2 + dy}`} strokeWidth="14" pathLength={1} className="chalk-strike" filter={chalkFilter} />
    </svg>
  );
}

interface Piece {
  id: number;
  mark: Mark;
  size: number;
  style: CSSProperties;
}

/**
 * Confetti: X's and O's falling across the screen once, then gone. Hidden for people who
 * reduce motion (styles.css). Change `burst` to throw another handful.
 */
export function Confetti({ burst }: { burst: number | string }) {
  const [pieces, setPieces] = useState<Piece[]>([]);
  useEffect(() => {
    const made: Piece[] = Array.from({ length: 46 }, (_, id) => {
      const duration = 2.4 + Math.random() * 1.8;
      return {
        id,
        mark: Math.random() < 0.5 ? 'X' : 'O',
        size: 18 + Math.random() * 22,
        style: {
          left: `${Math.random() * 100}%`,
          animationDuration: `${duration}s`,
          animationDelay: `${Math.random() * 0.6}s`,
          '--drift': `${(Math.random() - 0.5) * 160}px`,
          '--spin': `${(Math.random() - 0.5) * 900}deg`,
        } as CSSProperties,
      };
    });
    setPieces(made);
    const done = setTimeout(() => setPieces([]), 5000);
    return () => clearTimeout(done);
  }, [burst]);
  if (pieces.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden>
      {pieces.map((p) => (
        <span key={p.id} className="confetti-piece" style={{ ...p.style, width: p.size, height: p.size }}>
          <ChalkMark mark={p.mark} className="size-full" />
        </span>
      ))}
    </div>
  );
}
