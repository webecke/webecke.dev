/**
 * Tiles Race on the phones and the TV (shared/quest/minigames/tiles.ts): Tiles' own rules
 * (shared/tiles.ts) and drawing (src/games/tiles/draw.ts), from the race's seed, so everyone
 * gets the same tiles. The race counts tiles hit, not Tiles' own points. No sound: a room of phones playing notes at once is a lot.
 */
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { LANES, MAX_HEARTS, newRun, step, tap, type TilesState } from '../../../../shared/tiles';
import { draw, freshFx } from '../../tiles/draw';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, type ScoreRunProps } from '../kits/race';
import { RunHud } from './hud';

const KEYS: Record<string, number> = { d: 0, f: 1, j: 2, k: 3, D: 0, F: 1, J: 2, K: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };

function Run({ seed, playing, onScore, onOut }: ScoreRunProps) {
  const sim = useRef<TilesState>(newRun(seed));
  // The seed the run was dealt from: its own `seed` is its dice, and moves on as rows are dealt.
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
    sim.current = newRun(seed);
    fx.current = freshFx();
  }

  function after() {
    const s = sim.current;
    for (const e of s.events) {
      if (e.type === 'hit') fx.current.hitAt.set(e.row, performance.now());
      if (e.type === 'wrong') {
        fx.current.flashes.push({ lane: e.lane, row: e.row, life: 1, color: '229 72 77' });
        fx.current.shake = 1;
        haptic('tick');
      }
      if (e.type === 'missed') fx.current.shake = 1;
      if (e.type === 'heal') fx.current.heal = 1;
    }
    if (s.events.length) {
      report.current.onScore(s.tiles);
      setTick((n) => n + 1);
    }
    if (s.phase === 'dead') report.current.onOut();
  }

  function press(lane: number, x?: number, y?: number) {
    const s = sim.current;
    if (!live.current || s.phase === 'dead') return;
    const now = performance.now();
    if (s.phase === 'play' && last.current !== null) step(s, Math.min(50, now - last.current));
    last.current = now;
    tap(s, lane);
    if (x !== undefined && y !== undefined) fx.current.ripples.push({ x, y, life: 1 });
    after();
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
        after();
      }
      last.current = now;
      // The big number over the tiles is the race's count too.
      draw(canvas.current, { ...s, score: s.tiles }, fx.current, ms, now);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const lane = KEYS[e.key];
      if (lane === undefined || e.repeat) return;
      e.preventDefault();
      press(lane);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    press(Math.min(LANES - 1, Math.max(0, Math.floor((x / box.width) * LANES))), x, y);
  }

  const s = sim.current;
  return (
    <div className="mx-auto flex flex-col gap-2" style={{ width: 'min(100%, calc(60svh * 2 / 3))' }}>
      <RunHud inline hearts={s.hearts} max={MAX_HEARTS} />
      <div className="aspect-[2/3] w-full">
        <canvas
          ref={canvas}
          className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
          onPointerDown={down}
          role="img"
          aria-label="Four lanes of piano keys. Tap the lane of each dark tile, lowest first, or use D, F, J and K."
        />
      </div>
    </div>
  );
}

export default scoreRaceScreens({ Run, unit: 'tiles' });
