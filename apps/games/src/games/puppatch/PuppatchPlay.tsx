/**
 * Puppy Patch's page: the meadow on a canvas, drawn every frame. The rules are in
 * shared/puppatch.ts; this runs the clock, draws, and passes taps and drags in.
 *
 * A level fills the screen. Drag a puppy, or tap one then tap a spot, to move or
 * merge. Tap a locked basket to send nearby puppies after it. Call a Puppy spends
 * Treats. The clock stops while paused or while the page is hidden.
 */
import { Button, ButtonLink, Container } from '@webecke/ui';
import { ArrowLeft, Pause, Play, RotateCcw, Star, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { Link, navigate } from '../../router';
import { newSeed } from '../../../shared/arcade';
import {
  WORLD_H,
  WORLD_W,
  basketAt,
  callPuppy,
  createGame,
  focusBasket,
  gameSpots,
  isLevelNumber,
  levelInfo,
  movePuppy,
  puppyAt,
  spotNear,
  starsFor,
  startRun,
  step,
  summonCost,
  type Game,
  type PupEvent,
} from '../../../shared/puppatch';
import { trackPlay } from '../../plays';
import { Overlay, OverlayButton, finishRun, useKeys } from '../arcade/Arcade';
import { haptic } from '../waddle/haptics';
import { DAY, NIGHT, advanceFx, draw, freshFx, puff, type Fx } from './draw';
import { pupSounds } from './sound';
import { isOpen, loadProgress, loadSound, recordClear, saveSound } from './storage';

const isNight = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

function worldOf(canvas: HTMLCanvasElement, e: PointerEvent<HTMLCanvasElement>) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * WORLD_W, y: ((e.clientY - r.top) / r.height) * WORLD_H };
}

function StarRow({ stars }: { stars: number }) {
  return (
    <span className="flex gap-1" aria-label={`${stars} ${stars === 1 ? 'star' : 'stars'}`}>
      {[1, 2, 3].map((i) => (
        <Star key={i} className={i <= stars ? 'size-7 fill-[#f2c14e] text-[#b07800]' : 'size-7 text-white/35'} />
      ))}
    </span>
  );
}

export function PuppatchPlay({ level }: { level: number }) {
  const info = isLevelNumber(level) ? levelInfo(level) : undefined;
  const open = info ? isOpen(loadProgress(), level) : false;
  const sim = useRef<Game>(createGame(newSeed(), info?.level ?? 1));
  const fx = useRef<Fx>(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const sounds = useRef<ReturnType<typeof pupSounds> | null>(null);
  const [night, setNight] = useState(isNight);
  const [, setTick] = useState(0);
  const [ended, setEnded] = useState<'won' | 'over' | null>(null);
  const [stars, setStars] = useState<1 | 2 | 3>(1);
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
  const recorded = useRef(false);
  const rerender = () => setTick((n) => n + 1);
  const g = sim.current;

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.add('play-full');
    return () => root.classList.remove('play-full');
  }, []);

  function play(kind: 'bark' | 'merge' | 'rescue' | 'leak' | 'summon') {
    if (!soundOn.current) return;
    sounds.current ??= pupSounds();
    sounds.current[kind]();
  }

  function show(events: PupEvent[]) {
    if (!events.length) return;
    const f = fx.current;
    const spots = gameSpots(sim.current);
    for (const e of events) {
      if (e.type === 'shot') {
        f.shots.push({ x: e.x, y: e.y, tx: e.tx, ty: e.ty, life: 1, breed: e.breed });
        play('bark');
      } else if (e.type === 'hit') {
        puff(f, e.x, e.y, e.splash ? '#ffb15a' : '#fff4c8', e.splash ? 8 : 4);
      } else if (e.type === 'kill') {
        puff(f, e.x, e.y, '#ffe27a', 12);
      } else if (e.type === 'merge') {
        const s = spots[e.spot];
        if (s) {
          f.labels.push({ x: s.x, y: s.y - 18, text: `+Lv ${e.level}`, life: 1 });
          puff(f, s.x, s.y, '#ffe27a', 14);
        }
        play('merge');
        haptic('tick');
      } else if (e.type === 'rescue') {
        const s = spots[e.spot];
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
      if (document.hidden) setPaused(true);
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', vis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [night]);

  useEffect(() => {
    if ((g.phase !== 'over' && g.phase !== 'won') || ended || recorded.current) return;
    recorded.current = true;
    const id = window.setTimeout(() => {
      const run = { score: g.score, reached: Math.max(1, g.wave), seconds: Math.max(1, g.t) };
      finishRun('puppatch', run);
      if (g.phase === 'won') {
        const got = starsFor(g.baseHp);
        setStars(got);
        recordClear(g.level, g.baseHp, g.score);
        setEnded('won');
      } else {
        setEnded('over');
      }
    }, 500);
    return () => window.clearTimeout(id);
  });

  function again() {
    sim.current = createGame(newSeed(), level);
    fx.current = freshFx();
    recorded.current = false;
    setEnded(null);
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
    if (cur.phase === 'over' || cur.phase === 'won') return;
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
    if (!c || ended) return;
    if (sim.current.phase === 'ready') begin();
    const p = worldOf(c, e);
    const spot = spotNear(sim.current, p.x, p.y);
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
    hover.current = spotNear(sim.current, p.x, p.y)?.id ?? null;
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
    const spot = spotNear(sim.current, p.x, p.y);
    if (d.moved && spot) applyDrop(d.spot, spot.id);
    else tapSpot(d.spot);
  }

  function toggleSound() {
    const on = !sound;
    setSound(on);
    saveSound(on);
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
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && sim.current.phase === 'play') setPaused((v) => !v);
    if (e.key === ' ' && g.phase === 'ready') {
      e.preventDefault();
      begin();
    }
  });

  if (!info) {
    return (
      <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
        <p className="text-lg">There’s no level {level}.</p>
        <Link href="/puppatch" className="text-muted-foreground text-sm underline">
          All levels
        </Link>
      </Container>
    );
  }
  if (!open) {
    const next = loadProgress().unlocked;
    return (
      <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
        <p className="text-lg">Level {level} opens once you clear level {level - 1}.</p>
        <ButtonLink href={`/puppatch/${next}`}>Play Level {next}</ButtonLink>
        <Link href="/puppatch" className="text-muted-foreground text-sm underline">
          All levels
        </Link>
      </Container>
    );
  }

  const cost = summonCost(g.summons);
  const ready = g.phase === 'ready';
  const waveNow = Math.max(1, g.wave);
  const hint = ready
    ? 'Tap the meadow to start. Merge matching pups and guard the doghouse.'
    : selected != null
      ? 'Tap a spot to move, or a matching pup to merge.'
      : g.baskets.length
        ? 'Tap a basket to send nearby pups after it.'
        : 'Call a Puppy, or drag pups to better spots.';

  return (
    <div className="bg-background fixed inset-0 z-40 flex h-dvh flex-col overflow-hidden overscroll-none touch-none select-none [-webkit-touch-callout:none]">
      <div className="flex shrink-0 items-center gap-0.5 px-[max(0.25rem,env(safe-area-inset-left))] pt-[max(0.35rem,env(safe-area-inset-top))] pr-[max(0.25rem,env(safe-area-inset-right))]">
        <Link
          href="/puppatch"
          aria-label="Back to Levels"
          className="hover:bg-muted focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-x-1.5 overflow-hidden text-[11px] leading-none whitespace-nowrap sm:gap-x-2 sm:text-sm">
          <span className="font-bold tabular-nums">Lv {level}</span>
          <span className="text-muted-foreground tabular-nums">
            Wave <span className="text-foreground font-bold">{waveNow}/{g.waves}</span>
          </span>
          <span className="text-muted-foreground tabular-nums">
            Treats <span className="text-foreground font-bold">{g.treats}</span>
          </span>
          <span className="text-muted-foreground tabular-nums">
            HP <span className="text-foreground font-bold">{g.baseHp}</span>
          </span>
        </div>
        <Button variant="ghost" size="icon" aria-label={paused ? 'Resume' : 'Pause'} disabled={g.phase !== 'play'} onClick={() => setPaused((v) => !v)}>
          {paused ? <Play /> : <Pause />}
        </Button>
        <Button variant="ghost" size="sm" className="min-h-11 px-2" aria-label={speed === 1 ? 'Play at 2× speed' : 'Play at 1× speed'} onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}>
          {speed}×
        </Button>
        <Button variant="ghost" size="icon" aria-label={sound ? 'Turn sound off' : 'Turn sound on'} aria-pressed={sound} onClick={toggleSound}>
          {sound ? <Volume2 /> : <VolumeX />}
        </Button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center bg-[#8ed06a] px-1 dark:bg-[#2d4a38]" style={{ containerType: 'size' }}>
        <div
          className="relative"
          style={{
            width: `min(100cqw, ${(100 * (WORLD_W / WORLD_H)).toFixed(3)}cqh)`,
            aspectRatio: `${WORLD_W} / ${WORLD_H}`,
          }}
        >
          <canvas
            ref={canvas}
            className="block size-full touch-none rounded-xl select-none"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => {
              drag.current = null;
            }}
            role="img"
            aria-label={`${info.name} meadow. Drag or tap puppies to move and merge them. Tap a basket to focus fire.`}
          />
          {ready && (
            <Overlay>
              <p className="text-center text-lg font-bold text-white">{info.name}</p>
              <p className="text-center text-sm text-white/80">
                Level {level} · {g.waves} waves. Merge pups, rescue friends, guard the doghouse.
              </p>
              <OverlayButton onClick={begin}>Start</OverlayButton>
            </Overlay>
          )}
          {paused && g.phase === 'play' && (
            <Overlay>
              <p className="text-lg font-bold text-white">Paused</p>
              <OverlayButton onClick={() => setPaused(false)}>Carry on</OverlayButton>
              <ButtonLink href="/puppatch" variant="outline">
                Levels
              </ButtonLink>
            </Overlay>
          )}
          {toast && (
            <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
              <p className="rounded-full bg-white/90 px-3 py-1 text-sm font-bold text-[#7a4a12] shadow">{toast}</p>
            </div>
          )}
          {ended === 'won' && (
            <Overlay>
              <p className="text-center text-lg font-bold text-white">Level Complete</p>
              <StarRow stars={stars} />
              <p className="text-3xl font-bold text-white tabular-nums">{g.score.toLocaleString()}</p>
              <p className="text-sm text-white/80">
                {info.name} · doghouse {g.baseHp} HP
              </p>
              <div className="flex w-full max-w-xs flex-col gap-2">
                <Button className="w-full" onClick={() => navigate(`/puppatch/${level + 1}`)}>
                  Next level
                </Button>
                <Button variant="outline" className="w-full" onClick={again}>
                  <RotateCcw /> Replay
                </Button>
                <ButtonLink href="/puppatch" variant="outline" className="w-full">
                  Levels
                </ButtonLink>
              </div>
            </Overlay>
          )}
          {ended === 'over' && (
            <Overlay>
              <p className="text-sm font-semibold tracking-widest text-white/70 uppercase">Run Over</p>
              <p className="text-center text-lg font-bold text-white">The doghouse needs a rest</p>
              <p className="text-3xl font-bold text-white tabular-nums">{g.score.toLocaleString()}</p>
              <div className="flex w-full max-w-xs flex-col gap-2">
                <Button className="w-full" onClick={again}>
                  <RotateCcw /> Try again
                </Button>
                <ButtonLink href="/puppatch" variant="outline" className="w-full">
                  Levels
                </ButtonLink>
              </div>
            </Overlay>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-center gap-1 px-3 pt-1 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
        <Button className="min-h-11 w-full max-w-sm" onClick={summon} disabled={g.treats < cost || g.phase === 'over' || g.phase === 'won'}>
          Call a Puppy · {cost}
        </Button>
        <p className="text-muted-foreground max-w-sm text-center text-xs leading-snug">{hint}</p>
      </div>
    </div>
  );
}
