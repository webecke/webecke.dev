/**
 * Maki Loop's picture of the bar: an indigo noren curtain over a hinoki counter, with a
 * loop of belt and sushi riding round it. On the front page and when a level is cleared.
 * The sushi stays put for people who reduce motion.
 */
import { cn } from '@webecke/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { SushiPiece } from './Sushi';

const W = 400;
const H = 170;
// The loop: a stadium from x 52 to 348, top at y 112, bottom at y 150.
const X1 = 52;
const X2 = 348;
const TOP = 112;
const R = 19;
const LOOP = `M${X1} ${TOP}H${X2}A${R} ${R} 0 0 1 ${X2} ${TOP + 2 * R}H${X1}A${R} ${R} 0 0 1 ${X1} ${TOP}Z`;
const LENGTH = 2 * (X2 - X1) + 2 * Math.PI * R;
const LAP_S = 16;

/** The point `d` along the loop, for sushi that doesn't move. */
function along(d: number): { x: number; y: number } {
  const s = X2 - X1;
  const arc = Math.PI * R;
  d = ((d % LENGTH) + LENGTH) % LENGTH;
  if (d < s) return { x: X1 + d, y: TOP };
  if (d < s + arc) {
    const a = (d - s) / R;
    return { x: X2 + R * Math.sin(a), y: TOP + R - R * Math.cos(a) };
  }
  if (d < 2 * s + arc) return { x: X2 - (d - s - arc), y: TOP + 2 * R };
  const a = (d - 2 * s - arc) / R;
  return { x: X1 - R * Math.sin(a), y: TOP + R + R * Math.cos(a) };
}

function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const q = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!q) return;
    const on = () => setReduce(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return !!reduce;
}

export function KaitenScene({ kinds = [0, 1, 2, 3, 4, 5, 6, 7], className, children }: { kinds?: number[]; className?: string; children?: ReactNode }) {
  const still = useReducedMotion();
  const gap = LENGTH / kinds.length;
  return (
    <div className={cn('overflow-hidden rounded-2xl bg-[#1d3557]', className)}>
      {/* With words, they go on their own strip of noren above, and the picture starts lower. */}
      {children && (
        <div className="maki-noren relative py-4 pr-24 pl-5">
          {children}
          <svg viewBox="-25 -25 50 50" className="absolute top-1/2 right-5 size-16 -translate-y-1/2" aria-hidden>
            <Crest />
          </svg>
        </div>
      )}
      <svg viewBox={children ? `0 64 ${W} ${H - 64}` : `0 0 ${W} ${H}`} className="block h-auto w-full" aria-hidden>
        {/* The noren: indigo panels with slits, and a white wave crest on the right. */}
        <rect width={W} height="96" fill="#1d3557" />
        {[80, 160, 240, 320].map((x) => (
          <path key={x} d={`M${x} 18V96`} stroke="#132644" strokeWidth="3" />
        ))}
        <rect width={W} height="18" fill="#132644" />
        <rect width={W} height="6" y="12" fill="#5a3a1e" />
        {!children && (
          <g transform="translate(358 56)">
            <Crest />
          </g>
        )}
        {/* Warm light under the curtain. */}
        <rect y="86" width={W} height="14" fill="#f4a261" opacity="0.25" />
        {/* The counter. */}
        <rect y="92" width={W} height={H - 92} fill="#d9b88a" />
        <rect y="92" width={W} height="4" fill="#f3dcb5" />
        {[110, 124, 141, 158].map((y, i) => (
          <path key={y} d={`M0 ${y}C130 ${y + (i % 2 ? 3 : -3)} 270 ${y + (i % 2 ? -3 : 3)} ${W} ${y}`} stroke="#b8885a" strokeWidth="1" opacity="0.3" fill="none" />
        ))}
        {/* The belt. */}
        <path d={LOOP} fill="#9aa1ab" stroke="#6f7782" strokeWidth="27" />
        <path d={LOOP} fill="none" stroke="#dde2e8" strokeWidth="24" />
        <path d={LOOP} fill="none" stroke="#2c3038" strokeWidth="18" />
        <path d={LOOP} fill="none" stroke="#3e444e" strokeWidth="16" strokeDasharray="10 2" className={cn('maki-belt', still && 'maki-belt-still')} style={{ animationDuration: `${(12 / LENGTH) * LAP_S * 1000}ms` }} />
        {kinds.map((k, i) => {
          if (still) {
            const at = along(i * gap);
            return (
              <g key={i} transform={`translate(${at.x} ${at.y}) scale(0.62)`}>
                <SushiPiece kind={k} />
              </g>
            );
          }
          return (
            <g key={i}>
              <animateMotion dur={`${LAP_S}s`} repeatCount="indefinite" path={LOOP} begin={`${-(i * LAP_S) / kinds.length}s`} />
              <g transform="scale(0.62)">
                <SushiPiece kind={k} />
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** The noren's emblem: a white wave crest in a ring. */
function Crest() {
  return (
    <g stroke="#f8f1e4" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.85">
      <circle r="22" strokeWidth="2.5" />
      <path d="M-15 8a9 9 0 0 1 15 -6a9 9 0 0 1 15 6" />
      <path d="M-11 -2a7 7 0 0 1 11 -4a7 7 0 0 1 11 4" />
      <path d="M-6 -11a5 5 0 0 1 6 -2a5 5 0 0 1 6 2" />
    </g>
  );
}
