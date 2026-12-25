/**
 * The signs at a fork on the TV: a big arrow down the start of each way, with its label's
 * badge (a letter in a colored disc, `WAY_LABELS` in ../ways.ts) beside it, the same badge
 * the phone puts on each way's button. The arrow's body runs under the spaces' tiles so
 * they still show; its head and the badge sit on top. Dots march down each arrow and the
 * badges pulse, both still for people who reduce motion (`style.tsx`).
 */
import { memo, useMemo } from 'react';
import { cn } from '@webecke/ui';
import type { QuestMap } from '../../../../shared/quest/map';
import { BADGE_R, forkWays, type ForkWay, type WayLabel } from '../ways';

/** Each letter as strokes, in a box 100 across centred on 0: drawn, not typed, so it looks the same everywhere. */
const GLYPHS: Record<WayLabel['letter'], string> = {
  A: 'M-20 28L0 -28L20 28M-12 8H12',
  B: 'M-15 -28V28H4C25 28 25 0 4 0H-15M-15 -28H1C19 -28 19 0 1 0',
  C: 'M19 -17C9 -33 -22 -30 -22 0C-22 30 9 33 19 17',
};

/** A way's badge, drawn round (0, 0) at radius `r`. */
export function WayBadgeMark({ label, r = BADGE_R, className }: { label: WayLabel; r?: number; className?: string }) {
  const k = r / 50;
  return (
    <g className={className}>
      <circle r={r + 4} fill="#0b0f19" opacity="0.55" transform={`translate(0 ${r * 0.1})`} />
      <circle r={r} fill="#ffffff" />
      <circle r={r * 0.86} fill={label.fill} stroke="#0b0f19" strokeWidth={r * 0.06} />
      <path d={GLYPHS[label.letter]} transform={`scale(${k})`} fill="none" stroke={label.ink} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

/** A way's badge on its own, for a page (the phone's fork buttons). It says nothing aloud: the button names the way. */
export function WayBadge({ label, className }: { label: WayLabel; className?: string }) {
  return (
    <svg viewBox="-52 -52 104 108" className={cn('inline-block shrink-0', className)} aria-hidden focusable="false">
      <WayBadgeMark label={label} r={48} />
    </svg>
  );
}

const line = (w: ForkWay) => w.points.map((p, i) => `${i ? 'L' : 'M'}${Math.round(p.x * 10) / 10} ${Math.round(p.y * 10) / 10}`).join('');

/** The arrows' bodies, to draw under the spaces. */
export const ForkArrowBodies = memo(function ForkArrowBodies({ map, fork }: { map: QuestMap; fork: number }) {
  const ways = useMemo(() => forkWays(map, fork), [map, fork]);
  return (
    <g aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
      {ways.map((w) => (
        <g key={w.i}>
          <path d={line(w)} stroke="#0b0f19" strokeOpacity="0.6" strokeWidth="48" />
          <path d={line(w)} stroke="#ffffff" strokeWidth="40" />
          <path d={line(w)} stroke={w.label.fill} strokeWidth="30" />
          <path d={line(w)} stroke={w.label.ink} strokeOpacity="0.75" strokeWidth="8" strokeDasharray="0.1 26" className="qb-march" />
        </g>
      ))}
    </g>
  );
});

/** The arrows' heads and badges, to draw over everything. */
export const ForkArrowHeads = memo(function ForkArrowHeads({ map, fork }: { map: QuestMap; fork: number }) {
  const ways = useMemo(() => forkWays(map, fork), [map, fork]);
  return (
    <g aria-hidden strokeLinejoin="round">
      {ways.map((w) => {
        const tip = w.points.at(-1)!;
        return (
          <g key={w.i}>
            {/* The head: its tip where the arrow ends, short of the next tile. */}
            <g transform={`translate(${tip.x} ${tip.y}) rotate(${w.angle})`}>
              <path d="M-50 -42L12 0L-50 42L-38 0Z" fill="#0b0f19" opacity="0.6" transform="translate(2 4)" />
              <path d="M-50 -42L12 0L-50 42L-38 0Z" fill="#ffffff" stroke="#ffffff" strokeWidth="12" />
              <path d="M-50 -42L12 0L-50 42L-38 0Z" fill={w.label.fill} stroke="#0b0f19" strokeWidth="3" />
            </g>
            {/* The badge, on a short stem from its arrow. */}
            <path d={`M${w.anchor.x} ${w.anchor.y}L${w.badge.x} ${w.badge.y}`} stroke="#ffffff" strokeWidth="12" strokeLinecap="round" />
            <path d={`M${w.anchor.x} ${w.anchor.y}L${w.badge.x} ${w.badge.y}`} stroke={w.label.fill} strokeWidth="6" strokeLinecap="round" />
            <g transform={`translate(${w.badge.x} ${w.badge.y})`}>
              <WayBadgeMark label={w.label} className="qb-pulse" />
            </g>
          </g>
        );
      })}
    </g>
  );
});
