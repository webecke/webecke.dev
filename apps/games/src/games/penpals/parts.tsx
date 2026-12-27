/** Bits Pen Pals' pages share: the page frame, a panel, names, a small drawing and the replay. */
import { useUser } from '@webecke/sdk/react';
import type { WebeckePerson } from '@webecke/sdk';
import { Button, Container, cn } from '@webecke/ui';
import { ArrowLeft, LogIn } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { SKETCH_SIZE, type Sketch } from '../../../shared/sketch';
import { Link } from '../../router';
import { clear, lengthOf, marksOf, paint, pen } from '../../sketch/paint';
import { LetterArt } from './art';

export function Frame({ title, back, backLabel, aside, children }: { title: ReactNode; back: string; backLabel: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-5">
      <div className="flex items-center gap-2">
        <Link
          href={back}
          aria-label={backLabel}
          className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
        {aside}
      </div>
      {children}
    </Container>
  );
}

export function Panel({ title, children, className }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4 sm:p-5', className)}>
      {title && <h3 className="font-heading text-lg font-bold">{title}</h3>}
      {children}
    </section>
  );
}

export function SignIn({ children }: { children: ReactNode }) {
  const { login } = useUser();
  return (
    <Panel className="mx-auto w-full max-w-md items-center text-center">
      <LetterArt className="w-28" />
      <p>{children}</p>
      <Button size="lg" onClick={() => login()}>
        <LogIn /> Sign in
      </Button>
    </Panel>
  );
}

/** Someone's first name, or words for someone who can't be looked up. */
export const nameOf = (people: Record<string, WebeckePerson>, id: string | null) => (id && people[id]?.name.split(' ')[0]) || 'Your pen pal';

/** About how long a drawing takes to draw itself: a few seconds, longer for a busy one. */
export const replayMs = (sketch: Sketch) => Math.min(12_000, 1500 + sketch.reduce((n, s) => n + s[2].length, 0) * 2 + sketch.length * 60);

const THUMB = 320;
let shared: HTMLCanvasElement | null = null;

/** A finished drawing, small: painted full size on one canvas they all share, then shrunk, so a whole sketchbook stays light on a phone. */
export function Thumb({ sketch, className }: { sketch: Sketch; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const out = ref.current?.getContext('2d');
    const ctx = pen((shared ??= document.createElement('canvas')));
    if (!out || !ctx) return;
    const marks = marksOf(sketch);
    clear(ctx);
    paint(ctx, marks, 0, lengthOf(marks));
    out.imageSmoothingQuality = 'high';
    out.drawImage(shared, 0, 0, SKETCH_SIZE, SKETCH_SIZE, 0, 0, THUMB, THUMB);
  }, [sketch]);
  return <canvas ref={ref} width={THUMB} height={THUMB} aria-hidden className={cn('block aspect-square w-full bg-[#fffdf7]', className)} />;
}
