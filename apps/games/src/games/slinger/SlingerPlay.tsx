/**
 * Spell Slinger's page: the field on a canvas, drawn every frame, and the rune buttons.
 * The rules, and reading a drawn rune, are in shared/slinger.ts; this runs the clock,
 * draws, and passes your spells in.
 *
 * Cast by drawing a rune on the field, with the buttons, or with 1, 2 and 3 (Space for a
 * nova). The clock stops while the page is hidden, while you pick a boon, and on Pause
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
  REACH,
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
import { ArcadePage, BoonPick, Overlay, RunOver, RunStatus, finishRun, useKeys, type FinishedRun } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';

export const RUNE_COLORS: Record<Rune, string> = { line: '#ff7a45', circle: '#4cc9f0', vee: '#ffd166' };

interface Bolt {
  x: number;
  y: number;
  color: string;
  life: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}
interface Label {
  text: string;
  x: number;
  y: number;
  life: number;
  color: string;
  size: number;
}
interface Fx {
  bolts: Bolt[];
  sparks: Spark[];
  labels: Label[];
  flash: { color: string; life: number } | null;
  /** The color of the staff's orb: the last rune cast. */
  orb: string;
  /** The stroke being drawn, in field units. */
  trail: Point[];
  stars: { x: number; y: number; r: number }[];
}

const freshFx = (): Fx => ({
  bolts: [],
  sparks: [],
  labels: [],
  flash: null,
  orb: '#c4b5fd',
  trail: [],
  stars: Array.from({ length: 50 }, () => ({ x: Math.random() * FIELD_W, y: Math.random() * FIELD_H * 0.8, r: Math.random() * 1.6 + 0.4 })),
});

export function SlingerPlay() {
  const sim = useRef<SlingerState>(newRun(newSeed()));
  const fx = useRef<Fx>(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<number | null>(null);
  const drawing = useRef<number | null>(null);
  const [mode, setMode] = useState<'ready' | 'play' | 'paused'>('ready');
  const [, setTick] = useState(0);
  const [over, setOver] = useState<{ run: FinishedRun; newBest: boolean } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [best, setBest] = useState(() => loadBest('slinger'));
  const rerender = () => setTick((n) => n + 1);
  const s = sim.current;
  const running = mode === 'play' && s.phase === 'play';

  function show(events: SlingerEvent[]) {
    if (!events.length) return;
    const f = fx.current;
    for (const e of events) {
      if (e.type === 'cast') f.orb = e.rune === 'nova' ? '#f0abfc' : RUNE_COLORS[e.rune];
      if (e.type === 'cast' && e.hits > 1) f.labels.push({ text: `×${e.hits}`, x: MAGE.x, y: MAGE.y - 120, life: 1, color: '#ffffff', size: 34 });
      if (e.type === 'strip') {
        const color = RUNE_COLORS[e.rune];
        f.bolts.push({ x: e.x, y: e.y, color, life: 1 });
        for (let i = 0; i < (e.killed ? 22 : 8); i++) {
          const a = Math.random() * Math.PI * 2;
          const v = 60 + Math.random() * (e.killed ? 260 : 140);
          f.sparks.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color: e.killed && i % 2 ? '#ffffff' : color });
        }
        f.labels.push({ text: `+${e.points}`, x: e.x, y: e.y - 40, life: 1, color: '#ffffff', size: e.killed ? 26 : 20 });
      }
      if (e.type === 'misfire') f.labels.push({ text: `${RUNE_NAMES[e.rune]} missed!`, x: MAGE.x, y: MAGE.y - 110, life: 1.2, color: '#94a3b8', size: 26 });
      if (e.type === 'hurt') {
        f.flash = { color: '229 72 77', life: 1 };
        haptic(sim.current.phase === 'dead' ? 'buzz' : 'tick');
      }
      if (e.type === 'blocked') {
        f.flash = { color: '76 201 240', life: 0.8 };
        f.labels.push({ text: 'Warded', x: MAGE.x, y: MAGE.y - 110, life: 1, color: '#7dd3fc', size: 26 });
      }
      if (e.type === 'cleared') f.labels.push({ text: `Wave ${e.wave} cleared!`, x: FIELD_W / 2, y: FIELD_H * 0.4, life: 1.5, color: '#ffd166', size: 40 });
    }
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
    const rune = ({ '1': 'line', j: 'line', '2': 'circle', k: 'circle', '3': 'vee', l: 'vee' } as Record<string, Rune>)[e.key];
    if (rune) {
      e.preventDefault();
      spell(rune);
    } else if (e.key === ' ') {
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
          <div className="relative mx-auto aspect-[2/3] w-full max-w-[calc((100svh-17rem)*2/3)] min-w-60">
            <canvas
              ref={canvas}
              className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              role="img"
              aria-label="The field. Draw a rune on it, or use the rune buttons below."
            />
            {mode === 'ready' && !over && (
              <Overlay>
                <p className="text-lg font-bold text-white">Ready?</p>
                <p className="max-w-64 text-center text-sm text-white/80">Draw a rune anywhere on the field (or use the buttons) to strip it off every creature showing it.</p>
                <Button size="lg" autoFocus onClick={() => setMode('play')}>
                  <Play /> Start
                </Button>
              </Overlay>
            )}
            {mode === 'paused' && s.phase === 'play' && (
              <Overlay>
                <p className="text-lg font-bold text-white">Paused</p>
                <Button size="lg" autoFocus onClick={() => setMode('play')}>
                  <Play /> Carry on
                </Button>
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
          </div>
          <div className={cn('mx-auto grid w-full max-w-sm gap-2', s.novas > 0 ? 'grid-cols-4' : 'grid-cols-3')} role="group" aria-label="Cast">
            {RUNES.map((rune, i) => (
              <button
                key={rune}
                type="button"
                disabled={!ready}
                onClick={() => spell(rune)}
                aria-label={`Cast ${RUNE_NAMES[rune]} (${i + 1})`}
                className="bg-card shadow-card focus-visible:ring-ring active:bg-muted hover:bg-muted flex h-14 touch-manipulation items-center justify-center gap-1.5 rounded-xl border font-semibold disabled:opacity-50 focus-visible:ring-2 focus-visible:outline-none"
              >
                <RuneGlyph rune={rune} className="size-6" />
                <span className="text-sm">{RUNE_NAMES[rune]}</span>
              </button>
            ))}
            {s.novas > 0 && (
              <button
                type="button"
                disabled={!running}
                onClick={() => spell('nova')}
                aria-label={`Nova, ${s.novas} left (Space)`}
                className="focus-visible:ring-ring flex h-14 touch-manipulation items-center justify-center gap-1 rounded-xl bg-[#a21caf] font-semibold text-white shadow-card active:brightness-90 disabled:opacity-50 focus-visible:ring-2 focus-visible:outline-none"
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
            Draw on the field: a <b className="!text-[#e8602c] dark:!text-[#ff7a45]">line</b> for Fire, a <b className="!text-[#0b8fbf] dark:!text-[#4cc9f0]">circle</b> for Frost, a <b className="!text-[#b7791f] dark:!text-[#ffd166]">V</b> for Storm. Or use the buttons, or <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>.
          </p>
          <p>
            One spell that hits several at once scores more. A spell that hits nothing leaves you <b>dazed</b> for a moment. Clear a wave to pick a boon. <kbd>Esc</kbd> pauses.
          </p>
        </>
      }
    />
  );
}

/** A rune's shape, for the buttons. */
export function RuneGlyph({ rune, className }: { rune: Rune; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke={RUNE_COLORS[rune]} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      {rune === 'line' && <path d="M4 12h16" />}
      {rune === 'circle' && <circle cx="12" cy="12" r="7.5" />}
      {rune === 'vee' && <path d="M5 6l7 12 7-12" />}
    </svg>
  );
}

/** A rune's shape on the canvas, centered on (x, y), `r` from middle to edge. */
function runePath(c: CanvasRenderingContext2D, rune: Rune, x: number, y: number, r: number) {
  c.beginPath();
  if (rune === 'line') {
    c.moveTo(x - r, y);
    c.lineTo(x + r, y);
  } else if (rune === 'circle') c.arc(x, y, r * 0.8, 0, Math.PI * 2);
  else {
    c.moveTo(x - r * 0.8, y - r * 0.7);
    c.lineTo(x, y + r * 0.7);
    c.lineTo(x + r * 0.8, y - r * 0.7);
  }
}

function draw(el: HTMLCanvasElement | null, s: SlingerState, fx: Fx, ms: number) {
  if (!el) return;
  const cssW = el.clientWidth;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (el.width !== Math.round(cssW * dpr)) {
    el.width = Math.round(cssW * dpr);
    el.height = Math.round(el.clientHeight * dpr);
  }
  const c = el.getContext('2d');
  if (!c) return;
  const k = el.width / FIELD_W;
  c.setTransform(k, 0, 0, k, 0, 0);
  const dt = ms / 1000;
  const t = performance.now() / 1000;

  // Night sky over a dark field.
  const sky = c.createLinearGradient(0, 0, 0, FIELD_H);
  sky.addColorStop(0, '#120b2e');
  sky.addColorStop(0.65, '#1a1240');
  sky.addColorStop(1, '#0b1a2b');
  c.fillStyle = sky;
  c.fillRect(0, 0, FIELD_W, FIELD_H);
  for (const st of fx.stars) {
    c.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.5 + st.x);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(st.x, st.y, st.r, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;

  // The circle of warding around you: cross it and they hit you.
  c.strokeStyle = 'rgb(196 181 253 / 0.25)';
  c.setLineDash([10, 12]);
  c.lineWidth = 3;
  c.beginPath();
  c.arc(MAGE.x, MAGE.y, REACH + 20, Math.PI, Math.PI * 2);
  c.stroke();
  c.setLineDash([]);
  const glow = c.createRadialGradient(MAGE.x, MAGE.y, 0, MAGE.x, MAGE.y, 180);
  glow.addColorStop(0, 'rgb(167 139 250 / 0.25)');
  glow.addColorStop(1, 'rgb(167 139 250 / 0)');
  c.fillStyle = glow;
  c.fillRect(MAGE.x - 180, MAGE.y - 180, 360, 360);

  // Creatures, furthest first.
  for (const cr of [...s.creatures].sort((a, b) => a.y - b.y)) {
    const bob = Math.sin(t * 6 + cr.id) * 3;
    c.fillStyle = 'rgb(0 0 0 / 0.35)';
    c.beginPath();
    c.ellipse(cr.x, cr.y + 26, 22, 6, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#3b2a5c';
    c.beginPath();
    c.arc(cr.x, cr.y + bob, 24, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#4c3a75';
    c.beginPath();
    c.moveTo(cr.x - 20, cr.y - 12 + bob);
    c.lineTo(cr.x - 14, cr.y - 34 + bob);
    c.lineTo(cr.x - 6, cr.y - 18 + bob);
    c.moveTo(cr.x + 20, cr.y - 12 + bob);
    c.lineTo(cr.x + 14, cr.y - 34 + bob);
    c.lineTo(cr.x + 6, cr.y - 18 + bob);
    c.fill();
    c.fillStyle = '#fde047';
    c.beginPath();
    c.arc(cr.x - 8, cr.y + 2 + bob, 4.5, 0, Math.PI * 2);
    c.arc(cr.x + 8, cr.y + 2 + bob, 4.5, 0, Math.PI * 2);
    c.fill();
    // Its runes: the front one big, the rest in a row behind it.
    cr.runes.forEach((rune, i) => {
      const front = i === 0;
      const size = front ? 22 : 13;
      const x = front ? cr.x : cr.x + 30 + (i - 1) * 24;
      const y = front ? cr.y - 50 + bob : cr.y - 44 + bob;
      c.fillStyle = front ? 'rgb(10 6 24 / 0.85)' : 'rgb(10 6 24 / 0.6)';
      c.beginPath();
      c.arc(x, y, size + 6, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = RUNE_COLORS[rune];
      c.lineWidth = front ? 5 : 3.5;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      if (front) {
        c.shadowColor = RUNE_COLORS[rune];
        c.shadowBlur = 12;
      }
      runePath(c, rune, x, y, size * 0.75);
      c.stroke();
      c.shadowBlur = 0;
    });
  }

  // You: robe, hat, and a staff whose orb glows with your last spell.
  const dazed = s.phase === 'play' && !canCast(s);
  const { x: mx, y: my } = MAGE;
  c.fillStyle = 'rgb(0 0 0 / 0.4)';
  c.beginPath();
  c.ellipse(mx, my + 50, 40, 10, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = dazed ? '#64748b' : '#6d28d9';
  c.beginPath();
  c.moveTo(mx - 36, my + 50);
  c.lineTo(mx, my - 20);
  c.lineTo(mx + 36, my + 50);
  c.closePath();
  c.fill();
  c.fillStyle = '#f2d1b3';
  c.beginPath();
  c.arc(mx, my - 22, 15, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = dazed ? '#475569' : '#4c1d95';
  c.beginPath();
  c.moveTo(mx - 26, my - 28);
  c.lineTo(mx + 6, my - 82);
  c.lineTo(mx + 26, my - 28);
  c.closePath();
  c.fill();
  c.strokeStyle = '#8b5a2b';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(mx + 42, my + 48);
  c.lineTo(mx + 42, my - 50);
  c.stroke();
  c.shadowColor = fx.orb;
  c.shadowBlur = 24;
  c.fillStyle = fx.orb;
  c.beginPath();
  c.arc(mx + 42, my - 58, 11, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;
  if (dazed) {
    c.fillStyle = '#fde68a';
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + (i * Math.PI * 2) / 3;
      c.beginPath();
      c.arc(mx + Math.cos(a) * 26, my - 92 + Math.sin(a) * 6, 4, 0, Math.PI * 2);
      c.fill();
    }
  }

  // Bolts from the orb to whatever they hit.
  for (const b of fx.bolts) {
    c.globalAlpha = Math.max(0, b.life);
    c.strokeStyle = b.color;
    c.shadowColor = b.color;
    c.shadowBlur = 16;
    c.lineWidth = 5 * b.life + 1;
    c.beginPath();
    c.moveTo(mx + 42, my - 58);
    const mxp = (mx + 42 + b.x) / 2 + Math.sin(b.life * 20) * 18;
    c.quadraticCurveTo(mxp, (my - 58 + b.y) / 2, b.x, b.y);
    c.stroke();
    b.life -= dt * 4;
  }
  c.shadowBlur = 0;
  fx.bolts = fx.bolts.filter((b) => b.life > 0);

  for (const p of fx.sparks) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - dt * 2.5;
    p.vy *= 1 - dt * 2.5;
    p.life -= dt * 1.8;
    c.globalAlpha = Math.max(0, p.life);
    c.fillStyle = p.color;
    c.fillRect(p.x - 3, p.y - 3, 6, 6);
  }
  fx.sparks = fx.sparks.filter((p) => p.life > 0);

  // The rune being drawn.
  if (fx.trail.length > 1) {
    c.globalAlpha = 1;
    c.strokeStyle = '#f5f3ff';
    c.shadowColor = '#c4b5fd';
    c.shadowBlur = 18;
    c.lineWidth = 8;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(fx.trail[0]!.x, fx.trail[0]!.y);
    for (const p of fx.trail) c.lineTo(p.x, p.y);
    c.stroke();
    c.shadowBlur = 0;
  }

  c.textAlign = 'center';
  for (const l of fx.labels) {
    l.y -= 50 * dt;
    l.life -= dt * 1.2;
    c.globalAlpha = Math.max(0, Math.min(1, l.life * 2));
    c.font = `800 ${l.size}px Inter, sans-serif`;
    c.lineWidth = 6;
    c.strokeStyle = 'rgb(10 6 24 / 0.85)';
    c.strokeText(l.text, l.x, l.y);
    c.fillStyle = l.color;
    c.fillText(l.text, l.x, l.y);
  }
  fx.labels = fx.labels.filter((l) => l.life > 0);
  c.globalAlpha = 1;

  if (fx.flash) {
    const g = c.createRadialGradient(FIELD_W / 2, FIELD_H / 2, FIELD_W * 0.3, FIELD_W / 2, FIELD_H / 2, FIELD_H * 0.65);
    g.addColorStop(0, `rgb(${fx.flash.color} / 0)`);
    g.addColorStop(1, `rgb(${fx.flash.color} / ${0.55 * fx.flash.life})`);
    c.fillStyle = g;
    c.fillRect(0, 0, FIELD_W, FIELD_H);
    fx.flash.life -= dt * 2.5;
    if (fx.flash.life <= 0) fx.flash = null;
  }
}
