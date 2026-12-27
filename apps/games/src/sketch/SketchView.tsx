/**
 * Shows a drawing. With `playMs` it draws itself, line by line, in about that long; when
 * lines are added to one already showing (someone's drawing live), only the new ones play.
 * People who reduce motion get it all at once.
 */
import { cn } from '@webecke/ui';
import { useEffect, useRef } from 'react';
import type { Sketch } from '../../shared/sketch';
import { clear, lengthOf, marksOf, paint, pen } from './paint';

const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const pageNow = () => performance.now();

export function SketchView({
  sketch,
  label,
  playMs = 0,
  now = pageNow,
  onDone,
  className,
}: {
  sketch: Sketch;
  /** What it's called, for screen readers. */
  label: string;
  playMs?: number;
  /** The clock it plays on: a party's holds while it's paused (`screenNow`). */
  now?: () => number;
  /** It's all on the paper. */
  onDone?: () => void;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef<{ sketch: Sketch; upTo: number }>({ sketch: [], upTo: 0 });
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const ctx = canvas.current && pen(canvas.current);
    if (!ctx) return;
    const marks = marksOf(sketch);
    const total = lengthOf(marks);
    const before = shown.current;
    const grew = before.upTo > 0 && before.sketch.length <= sketch.length && before.sketch.every((s, i) => s[2] === sketch[i]![2] && s[0] === sketch[i]![0] && s[1] === sketch[i]![1]);
    let at = grew ? Math.min(before.upTo, total) : 0;
    if (!grew) clear(ctx);
    const reach = (to: number) => {
      paint(ctx, marks, at, to);
      at = to;
      shown.current = { sketch, upTo: at };
    };
    if (!playMs || still()) {
      reach(total);
      done.current?.();
      return;
    }
    const [from, started] = [at, now()];
    let frame = 0;
    const step = () => {
      const to = Math.min(total, from + Math.floor(((total - from) * (now() - started)) / playMs));
      if (to > at) reach(to);
      if (at < total) frame = requestAnimationFrame(step);
      else done.current?.();
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [sketch, playMs, now]);

  return <canvas ref={canvas} role="img" aria-label={label} className={cn('block aspect-square w-full rounded-lg bg-[#fffdf7]', className)} />;
}
