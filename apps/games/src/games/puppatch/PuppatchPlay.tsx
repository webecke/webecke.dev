/**
 * Puppy Patch's page: the meadow on a canvas, drawn every frame. The rules are in
 * shared/puppatch.ts; this runs the clock, draws, and passes taps and drags in.
 *
 * Drag a puppy, or tap one then tap a spot, to move or merge. Tap a locked basket
 * to send nearby puppies after it. Call a Puppy spends Treats. The clock stops
 * while paused or while the page is hidden.
 */
import { Button, Container } from '@webecke/ui';
import { ArrowLeft, Pause, Play, Trophy, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Link } from '../../router';
import { Fit, FullScreenButton, PlayFrame, useFullScreenPlay } from '../../components/PlayFrame';
import { AllTimeLeaderboard } from '../arcade/Leaderboard';
import { newSeed } from '../../../shared/arcade';
import {
  SPOTS,
  WORLD_H,
  WORLD_W,
  basketAt,
  callPuppy,
  createGame,
  focusBasket,
  movePuppy,
  puppyAt,
  spotNear,
  startRun,
  step,
  summonCost,
  type Game,
  type PupEvent,
} from '../../../shared/puppatch';
import { trackPlay } from '../../plays';
import { Overlay, OverlayButton, RunOver, finishRun, useKeys, type FinishedRun } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { DAY, NIGHT, advanceFx, draw, freshFx, puff, type Fx } from './draw';
import { pupSounds } from './sound';

const SOUND_KEY = 'games:puppatch:v1:sound';
function loadSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

const isNight = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

function worldOf(canvas: HTMLCanvasElement, e: PointerEvent<HTMLCanvasElement>) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * WORLD_W, y: ((e.clientY - r.top) / r.height) * WORLD_H };
}

export function PuppatchPlay() {
  const sim = useRef<Game>(createGame(newSeed()));
  const fx = useRef<Fx>(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const sounds = useRef<ReturnType<typeof pupSounds> | null>(null);
  const [night, setNight] = useState(isNight);
  const [, setTick] = useState(0);
  const [over, setOver] = useState<{ run: FinishedRun; newBest: boolean } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [best, setBest] = useState(() => loadBest('puppatch'));
  const [sound, setSound] = useState(loadSound);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const soundOn = useRef(sound);
  soundOn.current = sound;
  const hidden = useRef(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const drag = useRef<{ spot: number; x: number; y: number; moved: boolean } | null>(null);
  const hover = useRef<number | null>(null);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const rerender = () => setTick((n) => n + 1);
  const g = sim.current;
  const full = useFullScreenPlay();

  function play(kind: 'bark' | 'merge' | 'rescue' | 'leak' | 'summon') {
    if (!soundOn.current) return;
    sounds.current ??= pupSounds();
    sounds.current[kind]();
  }

  function show(events: PupEvent[]) {
    if (!events.length) return;
    const f = fx.current;
    for (const e of events) {
      if (e.type === 'shot') {
        f.shots.push({ x: e.x, y: e.y, tx: e.tx, ty: e.ty, life: 1, breed: e.breed });
        play('bark');
      } else if (e.type === 'hit') {
        puff(f, e.x, e.y, e.splash ? '#ffb15a' : '#fff4c8', e.splash ? 8 : 4);
      } else if (e.type === 'kill') {
        puff(f, e.x, e.y, '#ffe27a', 12);
      } else if (e.type === 'merge') {
        const s = SPOTS[e.spot];
        if (s) {
          f.labels.push({ x: s.x, y: s.y - 18, text: `+Lv ${e.level}`, life: 1 });
          puff(f, s.x, s.y, '#ffe27a', 14);
        }
        play('merge');
        haptic('tick');
      } else if (e.type === 'rescue') {
        const s = SPOTS[e.spot];
        if (s) puff(f, s.x, s.y, '#ffd24a', 16);
        play('rescue');
        haptic('tick');
      } else if (e.type === 'leak') {
        play('leak');
        haptic('buzz');
      } else if (e.type === 'summon') {
        play('summon');
      } else if (e.type === 'toast') {
        setToast(e.text);
        window.setTimeout(() => setToast((t) => (t === e.text ? null : t)), 1600);
      }
    }
    rerender();
  }

  function begin() {
    const cur = sim.current;
    if (cur.phase !== 'ready') return;
    startRun(cur);
    trackPlay('puppatch');
    show([...cur.events]);
    cur.events.length = 0;
  }

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const on = () => setNight(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    const frame = (now: number) => {
      const cur = sim.current;
      const ms = prev === null ? 0 : Math.min(50, now - prev);
      prev = now;
      if (!hidden.current && !pausedRef.current && cur.phase === 'play') {
        cur.events.length = 0;
        step(cur, (ms / 1000) * speedRef.current);
        show([...cur.events]);
      }
      advanceFx(fx.current, ms / 1000);
      draw(canvas.current, cur, fx.current, night ? NIGHT : DAY, {
        selected: selectedRef.current,
        dragging: drag.current,
        hover: hover.current,
      });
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

  useEffect(() => {
    if (g.phase !== 'over' || over) return;
    const id = window.setTimeout(() => {
      const run = { score: g.score, reached: Math.max(1, g.wave), seconds: Math.max(1, g.t) };
      const newBest = finishRun('puppatch', run);
      setOver({ run, newBest });
      setBest(loadBest('puppatch'));
      setRefresh((n) => n + 1);
    }, 700);
    return () => window.clearTimeout(id);
  });

  function again() {
    sim.current = createGame(newSeed());
    fx.current = freshFx();
    setOver(null);
    setPaused(false);
    setSelected(null);
    drag.current = null;
  }

  function applyDrop(from: number, to: number) {
    const cur = sim.current;
    cur.events.length = 0;
    if (movePuppy(cur, from, to)) {
      show([...cur.events]);
      cur.events.length = 0;
      setSelected(null);
    } else {
      setSelected(from);
    }
    rerender();
  }

  function tapSpot(id: number) {
    const cur = sim.current;
    if (cur.phase === 'over') return;
    if (cur.phase === 'ready') begin();
    if (basketAt(cur, id)) {
      focusBasket(cur, id);
      setSelected(null);
      rerender();
      return;
    }
    const pup = puppyAt(cur, id);
    const sel = selectedRef.current;
    if (sel != null && sel !== id) {
      applyDrop(sel, id);
      return;
    }
    setSelected(pup ? id : null);
    rerender();
  }

  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    const c = canvas.current;
    if (!c || over) return;
    if (sim.current.phase === 'ready') begin();
    const p = worldOf(c, e);
    const spot = spotNear(p.x, p.y);
    if (!spot) {
      setSelected(null);
      return;
    }
    if (puppyAt(sim.current, spot.id)) {
      drag.current = { spot: spot.id, x: p.x, y: p.y, moved: false };
      c.setPointerCapture(e.pointerId);
    } else {
      tapSpot(spot.id);
    }
  }

  function move(e: PointerEvent<HTMLCanvasElement>) {
    const c = canvas.current;
    if (!c) return;
    const p = worldOf(c, e);
    hover.current = spotNear(p.x, p.y)?.id ?? null;
    if (!drag.current) return;
    if (Math.hypot(p.x - drag.current.x, p.y - drag.current.y) > 6) drag.current.moved = true;
    drag.current.x = p.x;
    drag.current.y = p.y;
  }

  function up(e: PointerEvent<HTMLCanvasElement>) {
    const c = canvas.current;
    const d = drag.current;
    drag.current = null;
    if (!c || !d) return;
    const p = worldOf(c, e);
    const spot = spotNear(p.x, p.y);
    if (d.moved && spot) applyDrop(d.spot, spot.id);
    else tapSpot(d.spot);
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

  function summon() {
    const cur = sim.current;
    if (cur.phase === 'ready') begin();
    cur.events.length = 0;
    if (callPuppy(cur)) {
      show([...cur.events]);
      cur.events.length = 0;
    }
    rerender();
  }

  useKeys((e) => {
    if ((e.key === 'p' || e.key === 'P') && sim.current.phase === 'play') setPaused((v) => !v);
    if (e.key === ' ' && g.phase === 'ready') {
      e.preventDefault();
      begin();
    }
  });

  const cost = summonCost(g.summons);
  const ready = g.phase === 'ready';

  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href="/" aria-label="All games" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">Puppy Patch</h2>
        {best && (
          <span className="text-muted-foreground shrink-0 text-sm">
            Best <span className="text-foreground font-semibold tabular-nums">{best.score.toLocaleString()}</span>
          </span>
        )}
        <FullScreenButton play={full} className="shrink-0" />
        <Link href="/puppatch/leaderboard" aria-label="Leaderboards" className="hover:bg-muted focus-visible:ring-ring -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <Trophy className="size-5 text-[#f59e0b]" />
        </Link>
      </div>
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start">
        <PlayFrame
          play={full}
          bar={
            <>
              <FullScreenButton play={full} className="-ml-2 shrink-0" />
              <span className="min-w-0 flex-1 truncate font-bold">Puppy Patch</span>
            </>
          }
          className={full.on ? '[&>*]:mx-auto [&>*]:w-full [&>*]:max-w-xl' : undefined}
        >
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-sm">
              Wave <span className="text-foreground font-bold tabular-nums">{Math.max(1, g.wave)}</span>
            </span>
            <span className="text-muted-foreground text-sm">
              Score <span className="text-foreground text-lg font-bold tabular-nums">{g.score}</span>
            </span>
            <span className="text-muted-foreground text-sm">
              Treats <span className="text-foreground font-bold tabular-nums">{g.treats}</span>
            </span>
            <span className="text-muted-foreground text-sm">
              HP <span className="text-foreground font-bold tabular-nums">{g.baseHp}</span>
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label={paused ? 'Resume' : 'Pause'} disabled={g.phase !== 'play'} onClick={() => setPaused((v) => !v)}>
              {paused ? <Play /> : <Pause />}
            </Button>
            <Button variant="ghost" size="sm" className="min-h-11" aria-label={speed === 1 ? 'Play at 2× speed' : 'Play at 1× speed'} onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}>
              {speed}×
            </Button>
            <Button variant="ghost" size="icon" aria-label={sound ? 'Turn sound off' : 'Turn sound on'} aria-pressed={sound} onClick={toggleSound}>
              {sound ? <Volume2 /> : <VolumeX />}
            </Button>
            <Button className="ml-auto min-h-11" onClick={summon} disabled={g.treats < cost || g.phase === 'over'}>
              Call a Puppy · {cost}
            </Button>
          </div>
          <Fit ratio={WORLD_W / WORLD_H} reserve="18rem" minWidth="14rem">
            <canvas
              ref={canvas}
              className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => {
                drag.current = null;
              }}
              role="img"
              aria-label="Puppy Patch meadow. Drag or tap puppies to move and merge them. Tap a basket to focus fire."
            />
            {ready && (
              <Overlay>
                <p className="text-center text-lg font-bold text-white">Puppy Patch</p>
                <p className="text-center text-sm text-white/80">Merge pups, rescue friends, guard the doghouse.</p>
                <OverlayButton onClick={begin}>Start</OverlayButton>
              </Overlay>
            )}
            {paused && g.phase === 'play' && (
              <Overlay>
                <p className="text-lg font-bold text-white">Paused</p>
                <OverlayButton onClick={() => setPaused(false)}>Carry on</OverlayButton>
              </Overlay>
            )}
            {toast && (
              <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
                <p className="rounded-full bg-white/90 px-3 py-1 text-sm font-bold text-[#7a4a12] shadow">{toast}</p>
              </div>
            )}
            {over && (
              <>
                <RunOver game="puppatch" run={over.run} newBest={over.newBest} onAgain={again} />
                <p className="sr-only">
                  Highest puppy level {g.highestLevel}. Puppies rescued {g.rescued}. Wave {g.wave}.
                </p>
              </>
            )}
          </Fit>
          <p className="text-muted-foreground text-center text-xs">
            Highest level {g.highestLevel} · rescued {g.rescued}
          </p>
        </div>
        </PlayFrame>
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-2" aria-label="How to play">
            <h3 className="text-lg font-bold">How to play</h3>
            <div className="text-muted-foreground flex flex-col gap-2 text-sm [&_b]:text-foreground">
              <p>
                Baby puppies sit on garden spots and bark at pests on the dirt path. Drag a puppy, or <b>tap</b> one then tap a spot, to move it. Two of the same breed and level <b>merge</b> into the next level.
              </p>
              <p>
                Locked baskets hold new friends. Puppies chip a basket when no pest is in range, or when you <b>tap the basket</b>. Open it to rescue that puppy and unlock the breed.
              </p>
              <p>
                Spend Treats to <b>Call a Puppy</b>. Keep the Cozy Doghouse above 0 HP. Waves never stop: beat your best!
              </p>
            </div>
          </section>
          <AllTimeLeaderboard game="puppatch" refresh={refresh} />
        </div>
      </div>
    </Container>
  );
}
