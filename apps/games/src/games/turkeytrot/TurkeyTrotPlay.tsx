/**
 * Turkey Trot's page: the farm on a canvas, drawn every frame. The rules are in
 * shared/turkeytrot.ts; this runs the clock, draws, and passes your presses in.
 *
 * Tap the field, hold Jump under it, or press Space or ↑ to jump; hold it for a higher
 * jump. Swipe down on the field, hold Duck, or hold ↓ to duck (or drop fast in the air). Fred waits
 * until the first tap. The clock stops while the page is hidden.
 */
import { Button } from '@webecke/ui';
import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { newSeed } from '../../../shared/arcade';
import { WORLD_H, WORLD_W, newRun, press, release, setDown, step, type TrotEvent, type TrotState } from '../../../shared/turkeytrot';
import { Fit } from '../../components/PlayFrame';
import { trackPlay } from '../../plays';
import { ArcadePage, RunOver, finishRun, type FinishedRun } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { DAY, NIGHT, advanceFx, draw, freshFx, puff, type Fx } from './draw';
import { trotSounds } from './sound';
import { useTrotControls } from './controls';
import { ReadyHint, TrotButtons } from './parts';

const SOUND_KEY = 'games:turkeytrot:v1:sound';
function loadSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

const isNight = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export function TurkeyTrotPlay() {
  const sim = useRef<TrotState>(newRun(newSeed()));
  const fx = useRef<Fx>(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const sounds = useRef<ReturnType<typeof trotSounds> | null>(null);
  const [night, setNight] = useState(isNight);
  const [, setTick] = useState(0);
  const [over, setOver] = useState<{ run: FinishedRun; newBest: boolean } | null>(null);
  const overRef = useRef(false);
  overRef.current = !!over;
  const [refresh, setRefresh] = useState(0);
  const [best, setBest] = useState(() => loadBest('turkeytrot'));
  const bestScore = useRef(best?.score ?? 0);
  bestScore.current = best?.score ?? 0;
  const [sound, setSound] = useState(loadSound);
  const soundOn = useRef(sound);
  soundOn.current = sound;
  const hidden = useRef(false);
  const overAt = useRef(0);
  const shownScore = useRef(0);
  const rerender = () => setTick((n) => n + 1);
  const s = sim.current;

  function play(kind: keyof ReturnType<typeof trotSounds>) {
    if (!soundOn.current) return;
    sounds.current ??= trotSounds();
    sounds.current[kind]();
  }

  /** What just happened: dust, feathers, sounds, buzzes. */
  function show(events: TrotEvent[]) {
    const f = fx.current;
    const cur = sim.current;
    let changed = false;
    for (const e of events) {
      changed = true;
      if (e.type === 'jump') {
        puff(f, 70, 246, 5, 50);
        play('jump');
      } else if (e.type === 'land') {
        f.squash = 1;
        puff(f, 74, 246, 6, 60);
        play('land');
      } else if (e.type === 'milestone') {
        f.labels = [{ text: `${e.metres} m`, life: 1 }];
        play('milestone');
        haptic('tick');
      } else if (e.type === 'hit') {
        f.shake = 1;
        puff(f, 84, 246 - 24 - cur.y, 18, 110, true);
        play('hit');
        haptic('buzz');
        overAt.current = performance.now();
      }
    }
    // The score bar above the field: once a metre is enough.
    if (changed || cur.score !== shownScore.current) {
      shownScore.current = cur.score;
      rerender();
    }
  }

  function act(fn: (s: TrotState) => void) {
    const cur = sim.current;
    if (cur.phase === 'over') return;
    cur.events.length = 0;
    // The first press starts the run, and the go.
    if (cur.phase === 'ready') trackPlay('turkeytrot');
    fn(cur);
    show([...cur.events]);
  }

  function again() {
    sim.current = newRun(newSeed());
    fx.current = freshFx();
    shownScore.current = 0;
    setOver(null);
  }

  const controls = useTrotControls({
    jump: (on) => (on ? act(press) : release(sim.current)),
    duck: (on) => {
      if (on && sim.current.phase === 'ready') return;
      setDown(sim.current, on);
      rerender();
    },
    // After a run: Space starts the next once the card has settled, Enter at once.
    over: () => overRef.current,
    again: (key) => {
      if (key === 'Enter' || performance.now() - overAt.current > 800) again();
    },
  });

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
        advanceFx(fx.current, ms / 1000, cur);
      }
      draw(canvas.current, cur, fx.current, night ? NIGHT : DAY, bestScore.current);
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

  // The run's over: show the card after a moment, once Fred has tumbled.
  useEffect(() => {
    if (s.phase !== 'over' || over) return;
    const id = window.setTimeout(() => {
      const run = { score: s.score, reached: s.cleared, seconds: s.t / 1000 };
      const newBest = finishRun('turkeytrot', run);
      setOver({ run, newBest });
      setBest(loadBest('turkeytrot'));
      setRefresh((n) => n + 1);
    }, 600);
    return () => window.clearTimeout(id);
  });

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
      game="turkeytrot"
      best={best}
      refresh={refresh}
      status={
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground text-sm">
            Distance <span className="text-foreground text-xl font-bold tabular-nums">{s.score} m</span>
          </span>
          <Button variant="ghost" size="icon" className="-my-2 ml-auto" aria-label={sound ? 'Turn sound off' : 'Turn sound on'} aria-pressed={sound} onClick={toggleSound}>
            {sound ? <Volume2 /> : <VolumeX />}
          </Button>
        </div>
      }
      stage={
        // Grows to fill full screen play, so the field gets the room above the Duck and Jump buttons.
        <div className="flex min-h-0 w-full flex-1 flex-col gap-3">
          <Fit ratio={WORLD_W / WORLD_H} reserve="17rem" minWidth="14rem">
            <canvas
              ref={canvas}
              className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
              {...controls.field}
              role="img"
              aria-label="Fred the turkey running across a farm. Tap, hold Jump or press Space to jump, hold for higher; swipe down, hold Duck or press the down arrow to duck."
            />
            {ready && <ReadyHint />}
            {over && <RunOver game="turkeytrot" run={over.run} newBest={over.newBest} onAgain={again} />}
          </Fit>
          <TrotButtons controls={controls} jumping={s.held} ducking={s.down} disabled={!!over} />
        </div>
      }
      howTo={
        <>
          <p>
            Fred waits at the start until you go. <b>Tap</b> the field or the <b>Jump</b> button, or press <kbd>Space</kbd> or <kbd>↑</kbd>, to set him running; after that he runs by himself, and the same tap jumps. <b>Hold</b> it for a higher jump.
          </p>
          <p>
            Jump the <b>hay bales</b>, <b>fences</b> and <b>pumpkins</b>, alone or in little rows. Let go early for a short hop. To <b>duck</b>, swipe down on the field and hold, hold <b>Duck</b>, or hold <kbd>↓</kbd>. In the air, down drops him fast.
          </p>
          <p>
            Hawks come in after a while, at three heights: <b>jump</b> the low ones, <b>duck</b> (or jump) the middle ones, and <b>run under</b> the high ones.
          </p>
          <p>He speeds up as he goes, and now and then day turns to night for a stretch. One bump and the run is over: your score is how far he got, in metres.</p>
        </>
      }
    />
  );
}
