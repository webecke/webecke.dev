/** Pieces Kangaroo Court's pages share: the page frame, cards, faces, the clock, the exhibits. */
import { Avatar, Container, cn } from '@webecke/ui';
import { ArrowLeft, Timer } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PlayerView } from '../../../shared/court/online';
import { Link } from '../../router';

/** A Kangaroo Court page: a back link, a title, and the page, wide on a desktop. */
export function CourtPage({ title, action, children, back = '/court', backLabel = 'Back to Kangaroo Court' }: { title: ReactNode; action?: ReactNode; children: ReactNode; back?: string; backLabel?: string }) {
  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href={back} aria-label={backLabel} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </Container>
  );
}

/** A card with a small heading. */
export function Panel({ title, icon, children, className, action }: { title?: ReactNode; icon?: ReactNode; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={cn('bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4', className)}>
      {title && (
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="flex-1 text-lg font-bold">{title}</h3>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Face({ p, className }: { p: Pick<PlayerView, 'name' | 'picture'>; className?: string }) {
  return <Avatar name={p.name} src={p.picture} className={cn('shrink-0', className)} />;
}

/** "Exhibit A" or "Exhibit B", in its side's color. */
export const EXHIBITS = ['A', 'B'] as const;
export const sideClass = (side: 0 | 1) => (side === 0 ? 'side-a' : 'side-b');

/**
 * The clock, counting down on the page from what the game said was left when it sent
 * the state (`stamp` changes with each state).
 */
export function useSecondsLeft(timeLeft: number | null, stamp: number): number | null {
  const [now, setNow] = useState(() => Date.now());
  const got = useRef({ stamp, at: Date.now() });
  if (got.current.stamp !== stamp) got.current = { stamp, at: Date.now() };
  useEffect(() => {
    if (timeLeft === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [timeLeft, stamp]);
  return timeLeft === null ? null : Math.max(0, Math.ceil((got.current.at + timeLeft - now) / 1000));
}

export function Countdown({ timeLeft, stamp, className }: { timeLeft: number | null; stamp: number; className?: string }) {
  const secs = useSecondsLeft(timeLeft, stamp);
  if (secs === null) return null;
  return (
    <span className={cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 10 && 'text-(--stamp)', className)} role="timer" aria-label={`${secs} seconds left`}>
      <Timer className="size-[1em]" aria-hidden />
      {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
    </span>
  );
}

/** Points, with thousands separated. */
export const pts = (n: number) => n.toLocaleString('en-US');
