/**
 * Turkey Trot Race on the phones (shared/quest/minigames/turkeytrot.ts): Turkey Trot's own
 * rules (shared/turkeytrot.ts), drawing and controls (src/games/turkeytrot/), from the
 * race's seed, so everyone runs the same farm. Fred sets off by himself at GO. One hit and
 * he's out: no second try. No sound.
 */
import { useEffect, useRef, useState } from 'react';
import { WORLD_H, WORLD_W, newRun, press, release, setDown, start, step, type TrotEvent, type TrotState } from '../../../../shared/turkeytrot';
import { useTrotControls } from '../../turkeytrot/controls';
import { DAY, NIGHT, advanceFx, draw, freshFx, puff } from '../../turkeytrot/draw';
import { DuckButton } from '../../turkeytrot/parts';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, type ScoreRunProps } from '../kits/race';

const isNight = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

function Run({ seed, playing, onScore, onOut }: ScoreRunProps) {
  const sim = useRef<TrotState>(newRun(seed));
  const seeded = useRef(seed);
  const fx = useRef(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(playing);
  live.current = playing;
  const report = useRef({ onScore, onOut });
  report.current = { onScore, onOut };
  const [night] = useState(isNight);
  const [, setTick] = useState(0);

  if (seeded.current !== seed) {
    seeded.current = seed;
    sim.current = newRun(seed);
    fx.current = freshFx();
  }

  // GO: Fred sets off by himself, so everyone is on the same course at the same moment.
  useEffect(() => {
    if (playing) start(sim.current);
  }, [playing]);

  /** What just happened: dust, feathers, buzzes, and the score so far. */
  function show(events: TrotEvent[]) {
    const f = fx.current;
    const cur = sim.current;
    for (const e of events) {
      if (e.type === 'jump') puff(f, 70, 246, 5, 50);
      else if (e.type === 'land') {
        f.squash = 1;
        puff(f, 74, 246, 6, 60);
      } else if (e.type === 'milestone') {
        f.labels = [{ text: `${e.metres} m`, life: 1 }];
        haptic('tick');
      } else if (e.type === 'hit') {
        f.shake = 1;
        puff(f, 84, 246 - 24 - cur.y, 18, 110, true);
        haptic('buzz');
        report.current.onScore(cur.score);
        report.current.onOut();
      }
    }
    if (events.length) setTick((n) => n + 1);
  }

  const controls = useTrotControls({
    jump: (on) => {
      const cur = sim.current;
      if (!on) return release(cur);
      if (!live.current || cur.phase !== 'play') return;
      cur.events.length = 0;
      press(cur);
      show([...cur.events]);
    },
    duck: (on) => {
      if (on && (!live.current || sim.current.phase !== 'play')) return;
      setDown(sim.current, on);
      setTick((n) => n + 1);
    },
  });

  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    let reported = -1;
    const frame = (now: number) => {
      const cur = sim.current;
      const ms = prev === null ? 0 : Math.min(50, now - prev);
      prev = now;
      // Before GO he waits at the start; once time's up he stops where he is.
      if (live.current || cur.phase !== 'play') {
        cur.events.length = 0;
        step(cur, ms);
        show([...cur.events]);
        advanceFx(fx.current, ms / 1000, cur);
      }
      if (cur.phase === 'play' && cur.score !== reported) {
        reported = cur.score;
        report.current.onScore(cur.score);
      }
      draw(canvas.current, cur, fx.current, night ? NIGHT : DAY);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [night]);

  const s = sim.current;
  return (
    <div className="flex flex-col gap-3">
      <div className="relative mx-auto w-full" style={{ maxWidth: `calc((100svh - 21rem) * ${WORLD_W} / ${WORLD_H})`, aspectRatio: `${WORLD_W} / ${WORLD_H}` }}>
        <canvas
          ref={canvas}
          className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
          {...controls.field}
          role="img"
          aria-label="Fred the turkey running across a farm. Tap or press Space to jump, hold for higher; swipe down, hold Duck or press the down arrow to duck."
        />
      </div>
      <DuckButton {...controls.duckButton} pressed={s.down} disabled={s.phase === 'over'} />
    </div>
  );
}

export default scoreRaceScreens({ Run, unit: 'metres' });
