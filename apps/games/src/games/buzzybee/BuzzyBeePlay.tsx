/**
 * Buzzy Bee's page: the meadow on a canvas, drawn every frame. The rules are in
 * shared/buzzybee.ts; this runs the clock, draws, and passes your taps in.
 *
 * Tap anywhere on the meadow, or press Space or the up arrow, to flap. The bee bobs
 * gently until the first tap. The clock stops while the page is hidden.
 */
import { Button } from '@webecke/ui';
import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { newSeed } from '../../../shared/arcade';
import { WORLD_H, WORLD_W, flap, newRun, step, type BeeEvent, type BeeState } from '../../../shared/buzzybee';
import { Fit } from '../../components/PlayFrame';
import { ArcadePage, RunOver, finishRun, useKeys, type FinishedRun } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { DAY, NIGHT, advanceFx, draw, freshFx, puff, type Fx } from './draw';
import { beeSounds } from './sound';
import { trackPlay } from '../../plays';

const SOUND_KEY = 'games:buzzybee:v1:sound';
function loadSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

const isNight = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export function BuzzyBeePlay() {
  const sim = useRef<BeeState>(newRun(newSeed()));
  const fx = useRef<Fx>(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const sounds = useRef<ReturnType<typeof beeSounds> | null>(null);
  const [night, setNight] = useState(isNight);
  const [, setTick] = useState(0);
  const [over, setOver] = useState<{ run: FinishedRun; newBest: boolean } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [best, setBest] = useState(() => loadBest('buzzybee'));
  const [sound, setSound] = useState(loadSound);
  const soundOn = useRef(sound);
  soundOn.current = sound;
  const hidden = useRef(false);
  const overAt = useRef(0);
  const rerender = () => setTick((n) => n + 1);
  const s = sim.current;

  function play(kind: 'flap' | 'bonk') {
    if (!soundOn.current) return;
    sounds.current ??= beeSounds();
    sounds.current[kind]();
  }

  /** What just happened: puffs, petals, sounds, buzzes. */
  function show(events: BeeEvent[]) {
    if (!events.length) return;
    const f = fx.current;
    const cur = sim.current;
    for (const e of events) {
      if (e.type === 'flap') {
        f.flapPulse = 1;
        puff(f, 92, cur.y + 12, 4, 50);
        play('flap');
      } else if (e.type === 'score') {
        puff(f, e.x + 4, cur.y, 16, 120, true);
        f.labels.push({ x: e.x + 10, y: cur.y - 26, life: 1 });
        // No sound for a trunk: a chime on every one was too much.
        haptic('tick');
      } else if (e.type === 'bonk') {
        f.shake = 1;
        puff(f, 104, cur.y, 10, 90, true);
        play('bonk');
        haptic('buzz');
        overAt.current = performance.now();
      }
    }
    rerender();
  }

  function tap() {
    const cur = sim.current;
    if (cur.phase === 'over') return;
    cur.events.length = 0;
    // The first flap starts the run, and the go.
    if (cur.phase === 'ready') trackPlay('buzzybee');
    flap(cur);
    show([...cur.events]);
  }

  // Follow light and dark mode.
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const on = () => setNight(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // The clock: a frame at a time. It stops while the page is hidden.
  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    const frame = (now: number) => {
      const cur = sim.current;
      const ms = prev === null ? 0 : Math.min(50, now - prev);
      prev = now;
      if (!hidden.current) {
        cur.events.length = 0;
        step(cur, ms);
        show([...cur.events]);
        advanceFx(fx.current, ms / 1000, cur.phase !== 'over');
      }
      draw(canvas.current, cur, fx.current, night ? NIGHT : DAY);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const vis = () => {
      hidden.current = document.hidden;
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', vis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [night]);

  // The run's over: show the card after a moment, once the bee has tumbled down.
  useEffect(() => {
    if (s.phase !== 'over' || over) return;
    const id = window.setTimeout(() => {
      const run = { score: s.score, reached: s.score, seconds: s.t / 1000 };
      const newBest = finishRun('buzzybee', run);
      setOver({ run, newBest });
      setBest(loadBest('buzzybee'));
      setRefresh((n) => n + 1);
    }, 900);
    return () => window.clearTimeout(id);
  });

  function again() {
    sim.current = newRun(newSeed());
    fx.current = freshFx();
    setOver(null);
  }

  useKeys((e) => {
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'Spacebar') {
      const t = e.target as HTMLElement | null;
      if (over && t?.tagName === 'BUTTON') return;
      e.preventDefault();
      if (e.repeat) return;
      if (over) {
        if (performance.now() - overAt.current > 1300) again();
        return;
      }
      tap();
    } else if (over && e.key === 'Enter' && (e.target as HTMLElement | null)?.tagName !== 'BUTTON') {
      again();
    }
  });

  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    tap();
  }

  function toggleSound() {
    const on = !sound;
    setSound(on);
    try {
      localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    } catch {
      // It just won't remember.
    }
  }

  const ready = s.phase === 'ready';

  return (
    <ArcadePage
      game="buzzybee"
      best={best}
      refresh={refresh}
      status={
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground text-sm">
            Score <span className="text-foreground text-xl font-bold tabular-nums">{s.score}</span>
          </span>
          <Button variant="ghost" size="icon" className="-my-2 ml-auto" aria-label={sound ? 'Turn sound off' : 'Turn sound on'} aria-pressed={sound} onClick={toggleSound}>
            {sound ? <Volume2 /> : <VolumeX />}
          </Button>
        </div>
      }
      stage={
        <Fit ratio={WORLD_W / WORLD_H} reserve="13rem" minWidth="14rem">
          <canvas
            ref={canvas}
            className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
            onPointerDown={down}
            role="img"
            aria-label="Buzzy Bee flying through a meadow. Tap to flap, or press Space or the up arrow."
          />
          {ready && (
            <div className="pointer-events-none absolute inset-x-0 top-[58%] flex flex-col items-center gap-1 text-center" aria-hidden>
              <p className="rounded-full bg-white/85 px-4 py-1.5 text-lg font-bold text-[#7a4a12] shadow-md">Tap to fly</p>
              <p className="rounded-full bg-white/70 px-3 py-0.5 text-xs font-semibold text-[#7a4a12]">or press Space</p>
            </div>
          )}
          {over && <RunOver game="buzzybee" run={over.run} newBest={over.newBest} onAgain={again} />}
        </Fit>
      }
      howTo={
        <>
          <p>
            Buzzy Bee bobs in the meadow until you start. <b>Tap</b> anywhere on the meadow, or press <kbd>Space</kbd> or <kbd>↑</kbd>, to flap. She floats down between flaps.
          </p>
          <p>
            Fly through the gap between each pair of <b>tree trunks</b> covered in flowers. Every pair you pass is <b>one point</b>.
          </p>
          <p>Bump a trunk or the grass and the flight is over. Try to beat your best!</p>
        </>
      }
    />
  );
}

