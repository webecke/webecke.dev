/**
 * Parry Race on the phones (shared/quest/minigames/parry.ts): Parry's own rules
 * (shared/parry.ts) and drawing (src/games/parry/draw.ts), from the race's seed, so
 * everyone gets the same attackers on the same beat. Every 20 parries there's no pick:
 * a heart back, and a breather. No sound.
 */
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { parry, step, type Dir, type ParryEvent, type ParryState } from '../../../../shared/parry';
import { parryRaceRun, parrySkipPick } from '../../../../shared/quest/minigames/parry';
import { keyDirection, useKeys } from '../../arcade/Arcade';
import { draw, effects, freshFx } from '../../parry/draw';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, type ScoreRunProps } from '../kits/race';
import { RunHud } from './hud';

function Run({ seed, playing, onScore, onOut }: ScoreRunProps) {
  const sim = useRef<ParryState>(parryRaceRun(seed));
  const seeded = useRef(seed);
  const fx = useRef(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<number | null>(null);
  const live = useRef(playing);
  live.current = playing;
  const report = useRef({ onScore, onOut });
  report.current = { onScore, onOut };
  const [, setTick] = useState(0);

  if (seeded.current !== seed) {
    seeded.current = seed;
    sim.current = parryRaceRun(seed);
    fx.current = freshFx();
  }

  /** What just happened: sparks and words, a buzz, the score, a pick taken, the end. */
  function after(events: ParryEvent[]) {
    const s = sim.current;
    if (!events.length) return;
    effects(fx.current, events, canvas.current?.clientWidth ?? 360);
    for (const e of events) if (e.type === 'hurt') haptic(s.phase === 'dead' ? 'buzz' : 'tick');
    if (s.phase === 'boon') {
      parrySkipPick(s);
      const size = canvas.current?.clientWidth ?? 360;
      fx.current.labels.push({ text: `${s.parries} parries!`, x: size / 2, y: size * 0.32, life: 1.6, color: '#ffd166', size: 24 });
    }
    report.current.onScore(s.score);
    if (s.phase === 'dead') report.current.onOut();
    setTick((n) => n + 1);
  }

  /** You parry: catch the clock up to this moment first, so the timing is exact. */
  function press(dir: Dir) {
    const s = sim.current;
    if (!live.current || s.phase !== 'play') return;
    const now = performance.now();
    if (last.current !== null) step(s, Math.min(50, now - last.current));
    last.current = now;
    const before = s.events;
    parry(s, dir);
    after([...before, ...s.events]);
  }

  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    const frame = (now: number) => {
      const s = sim.current;
      const ms = prev === null ? 0 : Math.min(50, now - prev);
      prev = now;
      if (live.current && s.phase === 'play' && last.current !== null) {
        step(s, Math.min(50, now - last.current));
        after(s.events);
      }
      last.current = now;
      draw(canvas.current, s, fx.current, ms);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useKeys((e) => {
    const dir = keyDirection(e.key);
    if (dir === null || e.repeat) return;
    e.preventDefault();
    press(dir);
  });

  function tap(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2;
    const y = e.clientY - box.top - box.height / 2;
    press(Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y > 0 ? 2 : 0);
  }

  const s = sim.current;
  return (
    <div className="relative mx-auto" style={{ width: 'min(100%, calc(100svh - 18rem))' }}>
      <RunHud hearts={s.hearts} max={s.maxHearts} detail={`${s.parries} parried`} />
      <canvas
        ref={canvas}
        className="block aspect-square w-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
        onPointerDown={tap}
        role="img"
        aria-label="The arena. Tap the side an attacker comes from just as it reaches the gate, or use the arrow keys."
      />
    </div>
  );
}

export default scoreRaceScreens({ Run });
