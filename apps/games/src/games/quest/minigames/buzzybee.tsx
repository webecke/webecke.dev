/**
 * Buzzy Bee Race on the phones (shared/quest/minigames/buzzybee.ts): Buzzy Bee's own rules
 * (shared/buzzybee.ts) and drawing (src/games/buzzybee/draw.ts), from the race's seed, so
 * everyone flies the same meadow. A bump starts you again at the beginning, and your
 * trunks so far stay counted. No sound.
 */
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { WORLD_H, WORLD_W, flap, newRun, step, type BeeEvent, type BeeState } from '../../../../shared/buzzybee';
import { useKeys } from '../../arcade/Arcade';
import { DAY, NIGHT, advanceFx, draw, freshFx, puff } from '../../buzzybee/draw';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, type ScoreRunProps } from '../kits/race';

/** After a bump, how long the bee tumbles before the next try. */
const AGAIN_MS = 900;

const isNight = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

function Run({ seed, playing, onScore }: ScoreRunProps) {
  const sim = useRef<BeeState>(newRun(seed));
  const seeded = useRef(seed);
  const fx = useRef(freshFx());
  /** Trunks from the tries before this one. */
  const banked = useRef(0);
  const bumpedAt = useRef<number | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(playing);
  live.current = playing;
  const report = useRef(onScore);
  report.current = onScore;
  const [night] = useState(isNight);
  const [tries, setTries] = useState(1);
  const [, setTick] = useState(0);

  if (seeded.current !== seed) {
    seeded.current = seed;
    sim.current = newRun(seed);
    fx.current = freshFx();
    banked.current = 0;
  }

  /** What just happened: puffs, petals, buzzes, and the score so far. */
  function show(events: BeeEvent[]) {
    if (!events.length) return;
    const f = fx.current;
    const cur = sim.current;
    for (const e of events) {
      if (e.type === 'flap') {
        f.flapPulse = 1;
        puff(f, 92, cur.y + 12, 4, 50);
      } else if (e.type === 'score') {
        puff(f, e.x + 4, cur.y, 16, 120, true);
        f.labels.push({ x: e.x + 10, y: cur.y - 26, life: 1 });
        haptic('tick');
        report.current(banked.current + cur.score);
      } else if (e.type === 'bonk') {
        f.shake = 1;
        puff(f, 104, cur.y, 10, 90, true);
        haptic('buzz');
        bumpedAt.current = performance.now();
      }
    }
    setTick((n) => n + 1);
  }

  function tap() {
    const cur = sim.current;
    if (!live.current || cur.phase === 'over') return;
    cur.events.length = 0;
    flap(cur);
    show([...cur.events]);
  }

  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    const frame = (now: number) => {
      let cur = sim.current;
      const ms = prev === null ? 0 : Math.min(50, now - prev);
      prev = now;
      // Before GO she bobs in place; once time's up she stops where she is.
      if (live.current || cur.phase === 'ready') {
        cur.events.length = 0;
        step(cur, ms);
        show([...cur.events]);
        advanceFx(fx.current, ms / 1000, cur.phase !== 'over');
      }
      // Bumped: once she's tumbled down, the meadow starts again from the beginning.
      if (live.current && cur.phase === 'over' && bumpedAt.current !== null && now - bumpedAt.current > AGAIN_MS) {
        banked.current += cur.score;
        bumpedAt.current = null;
        cur = sim.current = newRun(seeded.current);
        fx.current = freshFx();
        setTries((n) => n + 1);
      }
      draw(canvas.current, cur, fx.current, night ? NIGHT : DAY);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [night]);

  useKeys((e) => {
    if (e.key !== ' ' && e.key !== 'ArrowUp' && e.key !== 'Spacebar') return;
    e.preventDefault();
    if (!e.repeat) tap();
  });

  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    tap();
  }

  const ready = playing && sim.current.phase === 'ready';
  return (
    <div className="relative mx-auto" style={{ width: `min(100%, calc((100svh - 19rem) * ${WORLD_W} / ${WORLD_H}))`, aspectRatio: `${WORLD_W} / ${WORLD_H}` }}>
      <canvas
        ref={canvas}
        className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
        onPointerDown={down}
        role="img"
        aria-label="Buzzy Bee flying through a meadow. Tap to flap, or press Space or the up arrow."
      />
      {ready && (
        <div className="pointer-events-none absolute inset-x-0 top-[58%] flex flex-col items-center gap-1 text-center" aria-hidden>
          <p className="rounded-full bg-white/85 px-4 py-1.5 text-lg font-bold text-[#7a4a12] shadow-md">{tries > 1 ? 'Tap to fly again' : 'Tap to fly'}</p>
        </div>
      )}
    </div>
  );
}

export default scoreRaceScreens({ Run, unit: 'trunks' });
