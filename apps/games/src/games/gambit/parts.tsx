/**
 * Pieces Gambit Grove's pages share: the coach's speech bubble, the grade of a move, a
 * back link, the move list.
 */
import { cn } from '@webecke/ui';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { GRADE_INFO, type Grade } from '../../../shared/gambit/coach';
import type { Bot } from '../../../shared/gambit/bots';
import { Link } from '../../router';
import { BotFace } from './art';

export function BackLink({ href = '/gambit', children = 'Gambit Grove' }: { href?: string; children?: ReactNode }) {
  return (
    <Link href={href} className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center gap-1.5 self-start rounded-md text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none">
      <ArrowLeft className="size-4" aria-hidden /> {children}
    </Link>
  );
}

const TONE: Record<'good' | 'ok' | 'bad', string> = {
  good: 'bg-[var(--gg-good-bg)] text-[var(--gg-good)]',
  ok: 'bg-[var(--gg-ok-bg)] text-[var(--gg-ok)]',
  bad: 'bg-[var(--gg-bad-bg)] text-[var(--gg-bad)]',
};

export function GradeChip({ grade, className }: { grade: Grade; className?: string }) {
  const info = GRADE_INFO[grade];
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-bold', TONE[info.tone], className)}>{info.label}</span>;
}

/** A dot in the move list for a graded move. */
export function GradeDot({ grade }: { grade: Grade }) {
  const tone = GRADE_INFO[grade].tone;
  return <span className={cn('inline-block size-2 shrink-0 rounded-full', tone === 'good' ? 'bg-[var(--gg-good)]' : tone === 'ok' ? 'bg-[var(--gg-ok)]' : 'bg-[var(--gg-bad)]')} aria-label={GRADE_INFO[grade].label} />;
}

/** A coach saying something. */
export function Speech({ bot, children, busy }: { bot: Bot; children: ReactNode; busy?: boolean }) {
  return (
    <div className="flex items-start gap-3">
      <BotFace bot={bot} className="size-11" />
      <div className="gambit-bubble relative min-w-0 flex-1 rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-[15px] leading-snug" aria-live="polite">
        {busy ? <ThinkingDots /> : children}
      </div>
    </div>
  );
}

export function ThinkingDots({ label = 'Thinking' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 py-1" role="status" aria-label={label}>
      <span className="gambit-dot" />
      <span className="gambit-dot [animation-delay:0.15s]" />
      <span className="gambit-dot [animation-delay:0.3s]" />
    </span>
  );
}

/** Moves in pairs: "1. e4 e5". `marks` puts a grade dot after a move; tap one to look at it. */
export function MoveList({ sans, startPly = 0, marks, current, onPick }: { sans: string[]; startPly?: number; marks?: Record<number, Grade>; current?: number | null; onPick?(i: number): void }) {
  if (!sans.length) return <p className="text-muted-foreground text-sm">No moves yet.</p>;
  const rows: { no: number; cells: (number | null)[] }[] = [];
  // The game may start with black to move (startPly odd).
  for (let i = -(startPly % 2); i < sans.length; i += 2) {
    const no = Math.floor((startPly + Math.max(i, 0)) / 2) + 1;
    rows.push({ no, cells: [i >= 0 ? i : null, i + 1 < sans.length ? i + 1 : null] });
  }
  return (
    <ol className="grid grid-cols-[auto_1fr_1fr] gap-x-2 gap-y-0.5 text-sm tabular-nums">
      {rows.map((r) => (
        <li key={r.no} className="contents">
          <span className="text-muted-foreground py-1 pr-1 text-right">{r.no}.</span>
          {r.cells.map((i, k) =>
            i === null ? (
              <span key={k} className="text-muted-foreground py-1">{k === 0 ? '…' : ''}</span>
            ) : (
              <button
                key={k}
                type="button"
                onClick={() => onPick?.(i)}
                disabled={!onPick}
                className={cn(
                  'focus-visible:ring-ring flex min-h-8 items-center gap-1.5 rounded-md px-1.5 text-left font-medium focus-visible:ring-2 focus-visible:outline-none',
                  onPick && 'hover:bg-muted',
                  current === i && 'bg-primary text-primary-foreground hover:bg-primary',
                )}
              >
                {sans[i]}
                {marks?.[i] && <GradeDot grade={marks[i]!} />}
              </button>
            ),
          )}
        </li>
      ))}
    </ol>
  );
}
