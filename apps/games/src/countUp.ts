/**
 * Numbers that move on a TV, in JavaScript rather than CSS: a CSS counter driven by an
 * animated `@property` doesn't redraw in Safari, so a score there sat on 0 until its
 * animation was over, then jumped.
 *
 * `countAt` (count.ts) says what a count-up shows at a moment;
 * `useTimed` keeps any value of the time up to date on screen, re-rendering only when it
 * changes; `useCountUp` is the two together. People who reduce motion get the end at once.
 */
import { useEffect, useRef, useState } from 'react';
import { countAt, countStarted, type Count } from './count';

export { countAt, countStarted, type Count };

const stillPlease = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const same = (a: unknown, b: unknown) => Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b);

/**
 * `of(t)`, where `t` is the seconds since `since` (a `performance.now()`; by default, when
 * this mounted). It's checked every frame until `until` seconds, and the component renders
 * again only when the value changes. People who reduce motion get `of(Infinity)`.
 */
export function useTimed<T>(of: (t: number) => T, until: number, since?: number): T {
  const [mounted] = useState(() => performance.now());
  const start = since ?? mounted;
  const now = () => (stillPlease() ? Infinity : (performance.now() - start) / 1000);
  const value = of(now());
  const shown = useRef(value);
  shown.current = value;
  const fn = useRef(of);
  fn.current = of;
  const [, render] = useState(0);
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      const t = now();
      if (!same(fn.current(t), shown.current)) render((n) => n + 1);
      if (t <= until) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, until]);
  return value;
}

/** A count-up on screen: what it shows now, and whether it has started. */
export function useCountUp(c: Count, since?: number): { n: number; started: boolean } {
  const end = (c.delay ?? 0) + (c.ms ?? 1000) / 1000;
  return useTimed((t) => ({ n: countAt(c, t), started: countStarted(c, t) }), end + 0.05, since);
}
