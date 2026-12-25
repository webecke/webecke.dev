/**
 * Moves the TV's camera on a Quest board (`camera.ts` says where to): a ref for the `<g>`
 * holding the whole board, which it pans and zooms by setting its transform straight on
 * the element, every frame while it glides, without drawing the board again in React.
 * It glides like a critically damped spring, so it eases in and out and follows a hopping
 * goat smoothly (about 0.8 seconds to settle). For people who reduce motion it cuts
 * instead, and only when what it must show would leave the view.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MAP_W } from '../../../../shared/quest/map';
import { clampView, frame, WHOLE, type Rect, type Shot } from './camera';

/** About how long a glide takes to settle is three times this, in seconds. */
const SMOOTH = 0.27;

interface Axis {
  at: number;
  v: number;
}

/** One step of a critically damped spring toward `to` (Unity's SmoothDamp). */
function damp(a: Axis, to: number, dt: number): Axis {
  const omega = 2 / SMOOTH;
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = a.at - to;
  const temp = (a.v + omega * change) * dt;
  return { at: to + (change + temp) * exp, v: (a.v - omega * temp) * exp };
}

function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduce, setReduce] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const m = matchMedia(query);
    const on = () => setReduce(m.matches);
    m.addEventListener?.('change', on);
    return () => m.removeEventListener?.('change', on);
  }, []);
  return reduce;
}

function place(g: SVGGElement | null, r: Rect) {
  if (!g) return;
  const s = MAP_W / r.w;
  if (Math.abs(s - 1) < 1e-3 && Math.abs(r.x) < 0.05 && Math.abs(r.y) < 0.05) g.removeAttribute('transform');
  else g.setAttribute('transform', `matrix(${s.toFixed(5)} 0 0 ${s.toFixed(5)} ${(-r.x * s).toFixed(2)} ${(-r.y * s).toFixed(2)})`);
}

/** The camera for `shot` (null: the whole map). Put the ref on the `<g>` round everything drawn in map units. */
export function useCamera(shot: Shot | null) {
  const g = useRef<SVGGElement>(null);
  const reduce = useReducedMotion();
  const shown = useRef<Rect>(WHOLE);
  const goal = useRef<Rect>(WHOLE);
  const axes = useRef<{ x: Axis; y: Axis; w: Axis } | null>(null);
  const raf = useRef(0);
  const last = useRef(0);

  // Where to look: with reduced motion, hold still while everything still shows.
  const target = frame(shot, undefined, reduce ? goal.current : undefined);
  goal.current = target;

  useLayoutEffect(() => {
    if (reduce) {
      cancelAnimationFrame(raf.current);
      raf.current = 0;
      axes.current = null;
      shown.current = target;
      place(g.current, target);
      return;
    }
    if (raf.current) return;
    const s = shown.current;
    if (Math.abs(s.x - target.x) < 0.3 && Math.abs(s.y - target.y) < 0.3 && Math.abs(s.w - target.w) < 0.3) return;
    axes.current ??= { x: { at: s.x, v: 0 }, y: { at: s.y, v: 0 }, w: { at: s.w, v: 0 } };
    last.current = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, Math.max(0.001, (now - last.current) / 1000));
      last.current = now;
      const a = axes.current!;
      const to = goal.current;
      a.x = damp(a.x, to.x, dt);
      a.y = damp(a.y, to.y, dt);
      a.w = damp(a.w, to.w, dt);
      const settled =
        Math.abs(a.x.at - to.x) < 0.3 && Math.abs(a.y.at - to.y) < 0.3 && Math.abs(a.w.at - to.w) < 0.3 && Math.abs(a.x.v) + Math.abs(a.y.v) + Math.abs(a.w.v) < 3;
      const r = settled ? to : clampView({ x: a.x.at, y: a.y.at, w: a.w.at, h: 0 });
      shown.current = r;
      place(g.current, r);
      if (settled) {
        axes.current = null;
        raf.current = 0;
      } else raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, [target.x, target.y, target.w, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    },
    [],
  );

  return g;
}
