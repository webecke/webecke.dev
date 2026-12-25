/**
 * Spell Slinger's page: the field on a canvas, drawn every frame, and the rune buttons.
 * The rules, and reading a drawn rune, are in shared/slinger.ts; this runs the clock,
 * draws, and passes your spells in.
 *
 * Cast only by drawing a rune on the field: there are no buttons or keys for runes, so
 * everyone on the leaderboards played the same way. A nova (a boon) has a button and Space. The clock stops while the page is hidden, while you pick a boon, and on Pause
 * (Escape or P).
 */
import { Button, cn } from '@webecke/ui';
import { Pause, Play, Shield, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { newSeed } from '../../../shared/arcade';
import {
  BOONS,
  FIELD_H,
  FIELD_W,
  MAGE,
  RUNES,
  RUNE_NAMES,
  canCast,
  cast,
  choose,
  newRun,
  nova,
  readRune,
  step,
  type BoonId,
  type Point,
  type Rune,
  type SlingerEvent,
  type SlingerState,
} from '../../../shared/slinger';
import { Fit } from '../../components/PlayFrame';
import { ArcadePage, BoonPick, Overlay, OverlayButton, RunOver, RunStatus, finishRun, useKeys, type FinishedRun } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { draw, effects, freshFx, type Fx } from './draw';
import { RuneGlyph } from './RuneGlyph';
import { trackPlay } from '../../plays';

export function SlingerPlay() {
  const sim = useRef<SlingerState>(newRun(newSeed()));
  const fx = useRef<Fx>(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<number | null>(null);
  const drawing = useRef<number | null>(null);
  const [mode, setMode] = useState<'ready' | 'play' | 'paused'>('ready');
  // A run starts when the page leaves 'ready' (Start, tap, Enter), and with each Play
  // again; carrying on after a pause isn't a new one.
  const wasMode = useRef(mode);
  useEffect(() => {
    if (mode === 'play' && wasMode.current === 'ready') trackPlay('slinger');
    wasMode.current = mode;
  }, [mode]);
  const [, setTick] = useState(0);
  const [over, setOver] = useState<{ run: FinishedRun; newBest: boolean } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [best, setBest] = useState(() => loadBest('slinger'));
  const rerender = () => setTick((n) => n + 1);
  const s = sim.current;
  const running = mode === 'play' && s.phase === 'play';

  function show(events: SlingerEvent[]) {
    if (!events.length) return;
    effects(fx.current, events);
    for (const e of events) if (e.type === 'hurt') haptic(sim.current.phase === 'dead' ? 'buzz' : 'tick');
    rerender();
  }

  /** A spell: catch the clock up to now first. */
  function spell(rune: Rune | 'nova') {
    if (!running) return;
    const now = performance.now();
    if (last.current !== null) step(s, Math.min(50, now - last.current));
    last.current = now;
    const before = s.events;
    if (rune === 'nova') nova(s);
    else cast(s, rune);
    show([...before, ...s.events]);
  }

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

  useEffect(() => {
    const hide = () => {
      if (document.hidden && mode === 'play' && sim.current.phase === 'play') setMode('paused');
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [mode]);

  useEffect(() => {
    if (s.phase !== 'dead' || over) return;
    const run = { score: s.score, reached: s.wave, seconds: s.t / 1000 };
    const newBest = finishRun('slinger', run);
    setOver({ run, newBest });
    setBest(loadBest('slinger'));
    setRefresh((n) => n + 1);
  });

  function again() {
    sim.current = newRun(newSeed());
    fx.current = freshFx();
    setOver(null);
    setMode('play');
    trackPlay('slinger');
  }

  useKeys((e) => {
    if (over || s.phase === 'boon') return;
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
    if (e.repeat) return;
    if (e.key === ' ') {
      e.preventDefault();
      spell('nova');
    }
  });

  /** Where a pointer is, in field units. */
  function at(e: PointerEvent<HTMLCanvasElement>): Point {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * FIELD_W, y: ((e.clientY - box.top) / box.height) * FIELD_H };
  }

  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    if (mode === 'ready') return setMode('play');
    if (!running || drawing.current !== null) return;
    drawing.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    fx.current.trail = [at(e)];
  }

  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (drawing.current !== e.pointerId) return;
    for (const ev of e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]) {
      const box = e.currentTarget.getBoundingClientRect();
      fx.current.trail.push({ x: ((ev.clientX - box.left) / box.width) * FIELD_W, y: ((ev.clientY - box.top) / box.height) * FIELD_H });
    }
  }

  function up(e: PointerEvent<HTMLCanvasElement>) {
    if (drawing.current !== e.pointerId) return;
    drawing.current = null;
    const trail = fx.current.trail;
    fx.current.trail = [];
    if (e.type === 'pointercancel') return;
    const rune = readRune(trail, 45);
    if (rune) spell(rune);
    else if (trail.length > 3) fx.current.labels.push({ text: 'Didn’t catch that', x: MAGE.x, y: MAGE.y - 110, life: 1, color: '#94a3b8', size: 24 });
  }

  const ready = canCast(s) && running;
  return (
    <ArcadePage
      game="slinger"
      best={best}
      refresh={refresh}
      status={
        <RunStatus
          hearts={s.hearts}
          maxHearts={s.maxHearts}
          score={s.score}
          detail={`Wave ${s.wave}`}
          extra={
            <>
              {s.ward > 0 && (
                <span className="flex items-center gap-0.5 text-sm font-semibold text-[#0ea5e9]" aria-label={`${s.ward} ward`}>
                  <Shield className="size-4 fill-current" aria-hidden />
                  {s.ward > 1 && s.ward}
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
        <>
          <Fit ratio={2 / 3} reserve="17rem" minWidth="15rem">
            <canvas
              ref={canvas}
              className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              role="img"
              aria-label="The field. Draw a rune on it: a line, a circle or a V."
            />
            {mode === 'ready' && !over && (
              <Overlay>
                <p className="text-lg font-bold text-white">Ready?</p>
                <p className="max-w-64 text-center text-sm text-white/80">Draw a rune anywhere on the field to strip it off every creature showing it.</p>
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
                title={`Wave ${s.wave} cleared! Pick one:`}
                boons={s.offer.map((id) => ({ id, ...BOONS[id] }))}
                onPick={(id) => {
                  choose(s, id as BoonId);
                  last.current = null;
                  rerender();
                }}
              />
            )}
            {over && <RunOver game="slinger" run={over.run} newBest={over.newBest} onAgain={again} />}
          </Fit>
          <div className="mx-auto flex w-full max-w-sm items-center gap-2">
            <ul className={cn('flex flex-1 items-center justify-around gap-2 rounded-xl border px-2 py-2 transition-opacity', !ready && running && 'opacity-50')} aria-label="Runes to draw">
              {RUNES.map((rune) => (
                <li key={rune} className="flex items-center gap-1.5 text-sm font-semibold">
                  <RuneGlyph rune={rune} className="size-6" />
                  {RUNE_NAMES[rune]}
                </li>
              ))}
            </ul>
            {s.novas > 0 && (
              <button
                type="button"
                disabled={!running}
                onClick={() => spell('nova')}
                aria-label={`Nova, ${s.novas} left (Space)`}
                className="focus-visible:ring-ring flex h-12 w-16 shrink-0 touch-none items-center justify-center gap-1 rounded-xl bg-[#a21caf] font-semibold text-white shadow-card active:brightness-90 disabled:opacity-50 focus-visible:ring-2 focus-visible:outline-none"
              >
                <Sparkles className="size-5" /> {s.novas}
              </button>
            )}
          </div>
        </>
      }
      howTo={
        <>
          <p>
            Creatures march at you, each carrying a stack of runes. <b>Cast</b> a rune and every creature with it at the front loses it. Strip all of a creature’s runes to beat it.
          </p>
          <p>
            Draw on the field: a <b className="!text-[#e8602c] dark:!text-[#ff7a45]">line</b> for Fire, a <b className="!text-[#0b8fbf] dark:!text-[#4cc9f0]">circle</b> for Frost, a <b className="!text-[#b7791f] dark:!text-[#ffd166]">V</b> for Storm. Drawing is the only way to cast, so make it quick.
          </p>
          <p>
            One spell that hits several at once scores more. A spell that hits nothing leaves you <b>dazed</b> for a moment. Clear a wave to pick a boon. <kbd>Esc</kbd> pauses.
          </p>
        </>
      }
    />
  );
}
