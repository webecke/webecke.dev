/**
 * Parry's page: the arena on a canvas, drawn every frame. The rules are in
 * shared/parry.ts; this runs the clock, draws, and passes your parries in.
 *
 * Parry with the arrow keys or WASD, or tap the side of the arena an attacker is coming
 * from. The clock stops while the page is hidden, while you pick a boon, and on Pause
 * (Escape or P).
 */
import { Button } from '@webecke/ui';
import { Pause, Play, Shield } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { newSeed } from '../../../shared/arcade';
import { BOONS, choose, newRun, parry, step, type BoonId, type Dir, type ParryEvent, type ParryState } from '../../../shared/parry';
import { Fit } from '../../components/PlayFrame';
import { ArcadePage, BoonPick, Overlay, OverlayButton, RunOver, RunStatus, finishRun, keyDirection, useKeys, type FinishedRun } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { draw, effects, freshFx, type Fx } from './draw';
import { trackPlay } from '../../plays';

export function ParryPlay() {
  const sim = useRef<ParryState>(newRun(newSeed()));
  const fx = useRef<Fx>(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<number | null>(null);
  const [mode, setMode] = useState<'ready' | 'play' | 'paused'>('ready');
  // A run starts when the page leaves 'ready' (Start, tap, Enter), and with each Play
  // again; carrying on after a pause isn't a new one.
  const wasMode = useRef(mode);
  useEffect(() => {
    if (mode === 'play' && wasMode.current === 'ready') trackPlay('parry');
    wasMode.current = mode;
  }, [mode]);
  const [, setTick] = useState(0);
  const [over, setOver] = useState<{ run: FinishedRun; newBest: boolean } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [best, setBest] = useState(() => loadBest('parry'));
  const rerender = () => setTick((n) => n + 1);
  const s = sim.current;
  const running = mode === 'play' && s.phase === 'play';

  /** What just happened: sparks, words, buzzes, and the end of the run. */
  function show(events: ParryEvent[]) {
    if (!events.length) return;
    effects(fx.current, events, canvas.current?.clientWidth ?? 360);
    for (const e of events) if (e.type === 'hurt') haptic(sim.current.phase === 'dead' ? 'buzz' : 'tick');
    rerender();
  }

  /** You parry: catch the clock up to this moment first, so the timing is exact. */
  function press(dir: Dir) {
    if (!running) return;
    const now = performance.now();
    if (last.current !== null) step(s, Math.min(50, now - last.current));
    last.current = now;
    const before = s.events;
    parry(s, dir);
    show([...before, ...s.events]);
  }

  // The clock: a frame at a time while playing. Effects keep fading even when it's stopped.
  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    const frame = (now: number) => {
      const s = sim.current;
      const ms = prev === null ? 0 : Math.min(50, now - prev);
      prev = now;
      if (running && last.current !== null) {
        step(s, Math.min(50, now - last.current));
        show(s.events);
      }
      last.current = now;
      draw(canvas.current, s, fx.current, ms);
      raf = requestAnimationFrame(frame);
    };
    last.current = null;
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // A hidden page pauses the run.
  useEffect(() => {
    const hide = () => {
      if (document.hidden && mode === 'play' && sim.current.phase === 'play') setMode('paused');
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [mode]);

  // The run's over.
  useEffect(() => {
    if (s.phase !== 'dead' || over) return;
    const run = { score: s.score, reached: s.parries, seconds: s.t / 1000 };
    const newBest = finishRun('parry', run);
    setOver({ run, newBest });
    setBest(loadBest('parry'));
    setRefresh((n) => n + 1);
  });

  function again() {
    sim.current = newRun(newSeed());
    fx.current = freshFx();
    setOver(null);
    setMode('play');
    trackPlay('parry');
  }

  useKeys((e) => {
    if (over) return;
    if (mode === 'ready' && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      setMode('play');
      return;
    }
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (mode === 'play' && s.phase === 'play') setMode('paused');
      else if (mode === 'paused') setMode('play');
      return;
    }
    const dir = keyDirection(e.key);
    if (dir !== null && !e.repeat) {
      e.preventDefault();
      press(dir);
    }
  });

  function tap(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    if (mode === 'ready') return setMode('play');
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2;
    const y = e.clientY - box.top - box.height / 2;
    press(Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y > 0 ? 2 : 0);
  }

  return (
    <ArcadePage
      game="parry"
      best={best}
      refresh={refresh}
      status={
        <RunStatus
          hearts={s.hearts}
          maxHearts={s.maxHearts}
          score={s.score}
          detail={`${s.parries} parried`}
          extra={
            <>
              {s.guard > 0 && (
                <span className="flex items-center gap-0.5 text-sm font-semibold text-[#0ea5e9]" aria-label={`${s.guard} shield`}>
                  <Shield className="size-4 fill-current" aria-hidden />
                  {s.guard > 1 && s.guard}
                </span>
              )}
              {running || mode === 'paused' ? (
                <Button variant="ghost" size="icon" className="-my-2" aria-label={mode === 'paused' ? 'Carry on' : 'Pause'} onClick={() => setMode(mode === 'paused' ? 'play' : 'paused')}>
                  {mode === 'paused' ? <Play /> : <Pause />}
                </Button>
              ) : null}
            </>
          }
        />
      }
      stage={
        <Fit ratio={1} reserve="12rem" minWidth="16rem">
          <canvas ref={canvas} className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none" onPointerDown={tap} aria-label="The arena. Parry with the arrow keys, or tap the side an attacker comes from." role="img" />
          {mode === 'ready' && !over && (
            <Overlay>
              <p className="text-lg font-bold text-white">Ready?</p>
              <p className="max-w-64 text-center text-sm text-white/80">Parry each attacker just as it reaches the gate in front of you.</p>
              <OverlayButton onClick={() => setMode('play')}>
                <Play /> Start
              </OverlayButton>
            </Overlay>
          )}
          {mode === 'paused' && s.phase === 'play' && (
            <Overlay>
              <p className="text-lg font-bold text-white">Paused</p>
              <OverlayButton onClick={() => setMode('play')}>
                <Play /> Carry on
              </OverlayButton>
            </Overlay>
          )}
          {s.phase === 'boon' && (
            <BoonPick
              title={`${s.parries} parries! Pick one:`}
              boons={s.offer.map((id) => ({ id, ...BOONS[id] }))}
              onPick={(id) => {
                choose(s, id as BoonId);
                last.current = null;
                rerender();
              }}
            />
          )}
          {over && <RunOver game="parry" run={over.run} newBest={over.newBest} onAgain={again} />}
        </Fit>
      }
      howTo={
        <>
          <p>
            Attackers rush you down four lanes. <b>Parry</b> each one, in its direction, just as it reaches the <b>gate</b> in front of you: the arrow keys (or <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>), or tap that side of the arena.
          </p>
          <p>
            Spot on is <b>perfect</b> (25 points), a little off is <b>good</b> (10). Every 10 parries in a row adds to your multiplier, up to ×5. Parry at nothing and you <b>stagger</b> for a moment.
          </p>
          <p>
            Miss one and you lose a heart. Yellow darts are quick; big purple brutes take two parries. Every 20 parries, pick a boon. <kbd>Esc</kbd> pauses.
          </p>
        </>
      }
    />
  );
}
