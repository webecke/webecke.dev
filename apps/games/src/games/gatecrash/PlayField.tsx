/**
 * Gatecrash's road, on a canvas. The rules (shared/gatecrash/game.ts) run on a fixed
 * clock here; draw.ts paints them each frame. Steering: drag anywhere left and right (a
 * finger or a mouse, the band follows how far you drag, not where you touch), or hold ←
 * → (A D). The first drag, tap or key starts the march. touch-action is none on the
 * canvas, so dragging never scrolls the page.
 */
import { useEffect, useRef } from 'react';
import { TICK, begin, createGame, steerTo, step, type Game } from '../../../shared/gatecrash/game';
import type { LevelPlan } from '../../../shared/gatecrash/game';
import { COLORS, POP_MS, drawGame, roadPixels, type Pop } from './draw';
import { trackPlay } from '../../plays';

export interface RunEnd {
  won: boolean;
  leftover: number;
  picked: number;
  peak: number;
}

export function PlayField({
  plan,
  band,
  power,
  paused,
  onHud,
  onEnd,
}: {
  plan: LevelPlan;
  band: number;
  power: number;
  paused: boolean;
  onHud: (hud: { band: number; coins: number; started: boolean }) => void;
  onEnd: (end: RunEnd) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  const onHudRef = useRef(onHud);
  const onEndRef = useRef(onEnd);
  pausedRef.current = paused;
  onHudRef.current = onHud;
  onEndRef.current = onEnd;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game: Game = createGame(plan, { band, power, seed: Math.floor(Math.random() * 1e9) + 1 });
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const buzz = (ms: number) => {
      if (window.matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(ms);
    };
    const pops: Pop[] = [];
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let endTimer = 0;
    let shakeUntil = 0;
    const hudSeen = { band: -1, coins: -1, started: false };
    const drag = { id: -1, startX: 0, startTarget: 0 };
    const keys = { left: false, right: false };

    const start = () => {
      if (pausedRef.current) return;
      // The first drag, tap or key starts the march, and the go.
      if (game.phase === 'ready') trackPlay('gatecrash');
      begin(game);
    };

    const onDown = (e: PointerEvent) => {
      if (pausedRef.current || game.phase === 'won' || game.phase === 'lost') return;
      if (drag.id !== -1) return;
      canvas.setPointerCapture(e.pointerId);
      if (e.cancelable) e.preventDefault();
      drag.id = e.pointerId;
      drag.startX = e.clientX;
      drag.startTarget = game.target;
      start();
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== drag.id || pausedRef.current) return;
      if (e.cancelable) e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      // Dragging across about 80% of the road's width on screen moves the band all the way across.
      const per = roadPixels(rect.width) * 0.8;
      const want = drag.startTarget + ((e.clientX - drag.startX) / per) * 6;
      steerTo(game, want);
      // Past the edge, count from there, so dragging back answers at once.
      if (game.target !== want) {
        drag.startX = e.clientX;
        drag.startTarget = game.target;
      }
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId === drag.id) drag.id = -1;
    };
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') keys.left = down;
      else if (k === 'arrowright' || k === 'd') keys.right = down;
      else if (down && (k === ' ' || k === 'enter') && game.phase === 'ready') {
        e.preventDefault();
        start();
        return;
      } else return;
      e.preventDefault();
      if (down) start();
    };
    const keyDown = onKey(true);
    const keyUp = onKey(false);
    const blur = () => {
      keys.left = keys.right = false;
      drag.id = -1;
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', blur);

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!pausedRef.current) {
        if (keys.left !== keys.right) steerTo(game, game.target + (keys.right ? 1 : -1) * 9 * dt);
        acc += dt;
        while (acc >= TICK) {
          step(game);
          acc -= TICK;
        }
      } else acc = 0;

      for (const ev of game.events) {
        if (ev.kind === 'gate') {
          const d = ev.after - ev.before;
          pops.push({ text: d >= 0 ? `+${d}` : `−${-d}`, color: d >= 0 ? '#7ee0ff' : '#ff8a8a', x: game.x, z: game.z + 1, at: now, big: true });
          if (d < 0) buzz(25);
        } else if (ev.kind === 'loss') {
          pops.push({ text: `−${ev.lost}`, color: '#ff8a8a', x: game.x, z: game.z + 1, at: now });
          buzz(30);
        } else if (ev.kind === 'crate') {
          const text = 'recruits' in ev.prize ? `+${ev.prize.recruits} archers` : `+${ev.prize.coins} coins`;
          pops.push({ text, color: 'recruits' in ev.prize ? '#7ee0ff' : COLORS.gold, x: ev.x, z: ev.z, at: now });
        } else if (ev.kind === 'bandits-down') {
          pops.push({ text: 'Cleared!', color: '#ffe680', x: ev.x, z: ev.z, at: now });
        } else if (ev.kind === 'fight') {
          if (!reduce) shakeUntil = now + 350;
          buzz(15);
        }
      }
      game.events.length = 0;
      while (pops.length && now - pops[0]!.at > POP_MS) pops.shift();

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const bw = Math.max(1, Math.round(rect.width * dpr));
      const bh = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      const ctx = canvas.getContext('2d');
      if (ctx && rect.width > 0 && rect.height > 0) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawGame(ctx, game, rect.width, rect.height, now, pops, now < shakeUntil ? 6 : 0);
        if (game.phase === 'ready') readyHint(ctx, rect.width, rect.height, now);
      }

      const started = game.phase !== 'ready';
      if (hudSeen.band !== game.band || hudSeen.coins !== game.coins || hudSeen.started !== started) {
        hudSeen.band = game.band;
        hudSeen.coins = game.coins;
        hudSeen.started = started;
        onHudRef.current({ band: game.band, coins: game.coins, started });
      }
      if (!endTimer && (game.phase === 'won' || game.phase === 'lost')) {
        const end: RunEnd = { won: game.phase === 'won', leftover: game.leftover, picked: game.coins, peak: game.peak };
        endTimer = window.setTimeout(() => onEndRef.current(end), 900);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(endTimer);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', blur);
    };
  }, [plan, band, power]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full cursor-grab touch-none rounded-2xl select-none active:cursor-grabbing"
      aria-label="The road. Drag left and right, or hold the arrow keys, to steer your band through the gates."
    />
  );
}

/** Before the first move: how to start. */
function readyHint(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
  const y = h * 0.42;
  const nudge = Math.sin(now / 260) * w * 0.08;
  ctx.fillStyle = 'rgba(20,24,40,0.55)';
  const bw = Math.min(w * 0.86, 300);
  ctx.beginPath();
  ctx.roundRect(w / 2 - bw / 2, y - 34, bw, 68, 16);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.min(24, w * 0.065)}px "Space Grotesk", system-ui, sans-serif`;
  ctx.fillText('Drag to march', w / 2, y - 10);
  ctx.font = `500 ${Math.min(14, w * 0.04)}px Inter, system-ui, sans-serif`;
  ctx.fillText('or press ← →', w / 2, y + 16);
  // A hand sliding side to side.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(w / 2 + nudge, y + 70, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w / 2 - w * 0.12, y + 70);
  ctx.lineTo(w / 2 + w * 0.12, y + 70);
  ctx.stroke();
}
