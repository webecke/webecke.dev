/**
 * A map of Conductor being played: the railway on a canvas, drawn every frame. The rules are in
 * shared/conductor.ts; this runs the clock, draws, and passes your taps in.
 *
 * Tap a waiting train to send it; swipe a train, waiting or going, to make it faster. On a
 * keyboard each track has a number: the number sends its train, and with Shift (or pressed
 * again once it's off) speeds it up. The clock stops while the page is hidden.
 */
import { Button } from '@webecke/ui';
import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { conductorGame, newSeed, type ConductorMap } from '../../../shared/arcade';
import { WORLD_H, WORLD_W, boost, dirAt, newRun, send, start, step, trackOf, trainNear, type Point, type StopEvent, type StopState, type Train } from '../../../shared/conductor';
import { Fit } from '../../components/PlayFrame';
import { trackPlay } from '../../plays';
import { ArcadePage, RunOver, finishRun, useKeys, type FinishedRun } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { DAY, NIGHT, across, advanceFx, bang, draw, freshFx, steam, type Fx } from './draw';
import { stopSounds } from './sound';

const SOUND_KEY = 'games:conductor:v1:sound';
function loadSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

const matches = (query: string) => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
const DARK = '(prefers-color-scheme: dark)';

/** How far a finger moves before a tap is a swipe, and how near a train it has to be, in CSS pixels. */
const SWIPE = 18;
const REACH = 38;

export function ConductorPlay({ map }: { map: ConductorMap }) {
  const game = conductorGame(map);
  const sim = useRef<StopState>(newRun(map, newSeed()));
  const fx = useRef<Fx>(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const sounds = useRef<ReturnType<typeof stopSounds> | null>(null);
  const [night, setNight] = useState(() => matches(DARK));
  const [keyboard, setKeyboard] = useState(() => matches('(hover: hover) and (pointer: fine)'));
  const [, setTick] = useState(0);
  const [over, setOver] = useState<{ run: FinishedRun; newBest: boolean } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [best, setBest] = useState(() => loadBest(game));
  const [sound, setSound] = useState(loadSound);
  const soundOn = useRef(sound);
  soundOn.current = sound;
  /** Each finger down: where it started, and the train it's on. */
  const fingers = useRef(new Map<number, { from: Point; train: number | null; done: boolean }>());
  const s = sim.current;

  function play(kind: keyof ReturnType<typeof stopSounds>) {
    if (!soundOn.current) return;
    sounds.current ??= stopSounds();
    sounds.current[kind]();
  }

  /** What just happened: steam, sounds, buzzes. */
  function show(events: StopEvent[]) {
    const f = fx.current;
    const cur = sim.current;
    const boosted = new Set(events.flatMap((e) => (e.type === 'boost' ? [e.train] : [])));
    for (const e of events) {
      if (e.type === 'go') {
        steam(f, cur, e.train, 5);
        if (!boosted.has(e.train)) play('go');
        if (!e.byItself) haptic('tick');
      } else if (e.type === 'boost') {
        steam(f, cur, e.train, 9);
        play('boost');
      } else if (e.type === 'urgent') play('urgent');
      else if (e.type === 'across') {
        across(f, trackOf(cur, e.track));
        play('across');
      } else if (e.type === 'opened') {
        f.flash.set(e.track, 2.5);
        play('opened');
      } else {
        bang(f, e.at);
        play('crash');
        haptic('buzz');
      }
    }
    if (events.some((e) => e.type === 'across' || e.type === 'crash')) setTick((n) => n + 1);
  }

  /** Does something to the run, and shows what came of it. */
  function act(fn: (s: StopState) => void) {
    const cur = sim.current;
    cur.events.length = 0;
    fn(cur);
    show(cur.events.splice(0));
  }

  function begin() {
    if (sim.current.phase !== 'ready') return;
    trackPlay('conductor');
    // Wakes the sound up from a real tap, as phones ask.
    play('go');
    start(sim.current);
    setTick((n) => n + 1);
  }

  function again() {
    sim.current = newRun(map, newSeed());
    fx.current = freshFx();
    fingers.current.clear();
    setOver(null);
    begin();
  }

  /** A finger's place on the map, and how far REACH is there. */
  function place(e: PointerEvent<HTMLCanvasElement>): { at: Point; unit: number } {
    const box = e.currentTarget.getBoundingClientRect();
    const unit = WORLD_W / box.width;
    return { at: { x: (e.clientX - box.left) * unit, y: (e.clientY - box.top) * unit }, unit };
  }

  const pointer = {
    onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
      e.preventDefault();
      if (e.button !== 0) return;
      if (sim.current.phase === 'ready') return begin();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      const { at, unit } = place(e);
      // A waiting train first: it's what a tap near one means, even with another going by.
      const can = (t: Train) => !t.boosted;
      const train = trainNear(sim.current, at, REACH * unit, (t) => t.state !== 'going') ?? trainNear(sim.current, at, REACH * unit, can);
      fingers.current.set(e.pointerId, { from: at, train: train?.id ?? null, done: false });
    },
    onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
      const f = fingers.current.get(e.pointerId);
      if (!f || f.done) return;
      const { at, unit } = place(e);
      const [dx, dy] = [at.x - f.from.x, at.y - f.from.y];
      const far = Math.hypot(dx, dy);
      if (far < SWIPE * unit) return;
      // Only a train going roughly the finger's way: so a swipe where two are close picks the right one.
      const along = (t: Train) => {
        const d = dirAt(trackOf(sim.current, t.track), t.head);
        return !t.boosted && (dx * d.x + dy * d.y) / far > 0.5;
      };
      const mine = sim.current.trains.find((t) => t.id === f.train && along(t));
      // A finger that started on open ground can still run into a train.
      const train = mine ?? trainNear(sim.current, f.from, REACH * unit, along) ?? trainNear(sim.current, at, REACH * 0.7 * unit, along);
      if (!train) return;
      f.done = true;
      act((cur) => boost(cur, train.id));
    },
    onPointerUp(e: PointerEvent<HTMLCanvasElement>) {
      const f = fingers.current.get(e.pointerId);
      fingers.current.delete(e.pointerId);
      if (!f || f.done || f.train === null) return;
      const { at, unit } = place(e);
      // A swipe the wrong way isn't a tap.
      if (Math.hypot(at.x - f.from.x, at.y - f.from.y) < SWIPE * unit) act((cur) => send(cur, f.train!));
    },
    onPointerCancel(e: PointerEvent<HTMLCanvasElement>) {
      fingers.current.delete(e.pointerId);
    },
  };

  useKeys((e) => {
    const cur = sim.current;
    if (cur.phase === 'over' || e.repeat) return;
    const onButton = (e.target as HTMLElement | null)?.closest?.('button, a');
    if (cur.phase === 'ready') {
      if ((e.key === ' ' || e.key === 'Enter') && !onButton) {
        e.preventDefault();
        begin();
      }
      return;
    }
    // The key itself, since Shift and a number types a symbol.
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
    if (!n) return;
    e.preventDefault();
    setKeyboard(true);
    const track = Number(n) - 1;
    const mine = cur.trains.filter((t) => t.track === track && t.head > 0);
    const next = mine.find((t) => t.state !== 'going');
    const going = mine.filter((t) => t.state === 'going' && !t.boosted).at(-1);
    act(() => {
      if (next && !e.shiftKey) send(cur, next.id);
      else if (next ?? going) boost(cur, (next ?? going)!.id);
    });
  });

  // Follow light and dark mode.
  useEffect(() => {
    const mq = window.matchMedia?.(DARK);
    if (!mq) return;
    const on = () => setNight(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // The clock: a frame at a time. It stops while the page is hidden.
  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    const palette = night ? NIGHT : DAY;
    const frame = (now: number) => {
      const cur = sim.current;
      const ms = prev === null ? 0 : Math.min(50, now - prev);
      prev = now;
      if (!document.hidden) {
        cur.events.length = 0;
        step(cur, ms);
        show(cur.events.splice(0));
        advanceFx(fx.current, ms / 1000, cur, palette);
      }
      draw(canvas.current, cur, fx.current, palette, keyboard);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [night, keyboard]);

  // The run's over: show the card once you've seen the crash.
  const crashed = s.phase === 'over';
  useEffect(() => {
    if (!crashed) return;
    const id = window.setTimeout(() => {
      const cur = sim.current;
      const run = { score: cur.score, reached: cur.score, seconds: cur.t / 1000 };
      const newBest = finishRun(game, run);
      setOver({ run, newBest });
      setBest(loadBest(game));
      setRefresh((n) => n + 1);
    }, 1100);
    return () => window.clearTimeout(id);
  }, [crashed, game]);

  function toggleSound() {
    const on = !sound;
    setSound(on);
    try {
      localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    } catch {
      // It just won't remember.
    }
  }

  return (
    <ArcadePage
      game={game}
      back={{ href: '/conductor', label: 'All maps' }}
      best={best}
      refresh={refresh}
      status={
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground text-sm">
            Trains across <span className="text-foreground text-xl font-bold tabular-nums">{s.score}</span>
          </span>
          <Button variant="ghost" size="icon" className="-my-2 ml-auto" aria-label={sound ? 'Turn sound off' : 'Turn sound on'} onClick={toggleSound}>
            {sound ? <Volume2 /> : <VolumeX />}
          </Button>
        </div>
      }
      stage={
        <Fit ratio={WORLD_W / WORLD_H} reserve="13rem" minWidth="15rem">
          <canvas
            ref={canvas}
            className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
            {...pointer}
            role="img"
            aria-label="Train tracks crossing each other, with trains waiting at the edges. Tap a train to send it, swipe it to speed it up, or press its track's number, with Shift for faster."
          />
          {s.phase === 'ready' && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-center" aria-hidden>
              <p className="rounded-full bg-white/90 px-5 py-2 text-lg font-bold text-[#14502f] shadow-md">Tap to start</p>
              <p className="rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-[#14502f]">tap a train to send it · swipe to go faster</p>
            </div>
          )}
          {over && <RunOver game={game} run={over.run} newBest={over.newBest} onAgain={again} />}
        </Fit>
      }
      howTo={
        <>
          <p>
            Trains roll up to the edge and wait. <b>Tap</b> one to send it across. <b>Swipe</b> one the way it’s going, waiting or already moving, to make it <b>faster</b>: once each, and there’s no slowing down.
          </p>
          <p>
            The ring by a train is how long it will wait. When it turns red the train is about to go <b>by itself</b>, ready or not.
          </p>
          <p>Little shunters, blue locals, quick expresses and long, slow freights all take a different time to clear a crossing. Trains on the same track never hit each other, and a <b>bridge</b> keeps the two tracks on it apart.</p>
          <p>More tracks open as you go, and trains come quicker. One crash ends the run: your score is how many got across. Each map has its own leaderboard.</p>
          <p>
            On a keyboard, each track has a number on its ring: press <kbd>1</kbd> to <kbd>7</kbd> to send its train, and again (or with <kbd>Shift</kbd>) to speed it up.
          </p>
        </>
      }
    />
  );
}
