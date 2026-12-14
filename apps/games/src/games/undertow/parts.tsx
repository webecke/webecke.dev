/** Pieces Undertow's pages share: the page frame, a panel, the clock, and a helmet mark. */
import { Container, cn } from '@webecke/ui';
import { ArrowLeft, Timer } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from '../../router';

/** An Undertow page: a back link, a title, and the page, wide on a desktop. */
export function UndertowPage({ title, action, children, back = '/undertow', backLabel = 'Back to Undertow' }: { title: ReactNode; action?: ReactNode; children: ReactNode; back?: string; backLabel?: string }) {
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

/** The time now, updated every `ms`. */
export function useNow(ms = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Milliseconds left of something the game said had `timeLeft` left when `stamp` arrived. */
export function useLeft(timeLeft: number | null, stamp: number): number | null {
  const got = useRef({ stamp, at: Date.now() });
  if (got.current.stamp !== stamp) got.current = { stamp, at: Date.now() };
  const now = useNow(250);
  return timeLeft === null ? null : Math.max(0, got.current.at + timeLeft - now);
}

/** A countdown in minutes and seconds. */
export function Clock({ timeLeft, stamp, className }: { timeLeft: number | null; stamp: number; className?: string }) {
  const left = useLeft(timeLeft, stamp);
  if (left === null) return null;
  const secs = Math.ceil(left / 1000);
  return (
    <span className={cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 10 && 'text-(--mimic)', className)} role="timer" aria-label={`${secs} seconds left`}>
      <Timer className="size-4" aria-hidden />
      {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
    </span>
  );
}

/** An empty diving helmet, for reports. */
export function HelmetMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="11" r="8" />
      <circle cx="13" cy="11" r="4" />
      <path d="M11 9l2 2-1 1.5" />
      <path d="M6 20h12" />
    </svg>
  );
}
