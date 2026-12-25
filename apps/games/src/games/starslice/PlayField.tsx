/**
 * Star Slice's night sky. The rules live in shared/starslice/game.ts; this runs their
 * clock, draws them on a canvas every frame, and turns a finger or a mouse into a slice.
 * touch-action is none on this canvas alone, and the bitmap follows devicePixelRatio so
 * the stars stay sharp. It fills its box (a `Fit` the shape of the field).
 */
import { useEffect, useRef } from 'react';
import {
  FIELD_H,
  FIELD_W,
  createGame,
  cut,
  setPaused,
  sliceHalf,
  step,
  type Body,
  type Game,
  type GameOptions,
  type Spark,
} from '../../../shared/starslice/game';

const STAR_COLORS = ['#ffe56a', '#9fd4ff', '#ffb4d8', '#fff4c8', '#d2c4ff'];

export function PlayField({
  level,
  seed,
  paused,
  onHud,
  onEnd,
  options,
}: {
  level: number;
  seed: number;
  paused: boolean;
  /** Another way to play the level (shared/starslice/game.ts), read when it starts. */
  options?: GameOptions;
  onHud: (hud: { hearts: number; sliced: number }) => void;
  onEnd: (outcome: 'won' | 'lost', sliced: number) => void;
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
    const game = createGame(level, seed, options);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const trail: { x: number; y: number; t: number }[] = [];
    let raf = 0;
    let last = performance.now();
    let endTimer = 0;
    let hudHearts = game.hearts;
    let hudSliced = game.sliced;
    const gesture = { id: -1, x: 0, y: 0, startX: 0, startY: 0, down: false };

    const toField = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const layout = fieldLayout(rect.width, rect.height);
      if (layout.scale <= 0) return null;
      return {
        x: (e.clientX - rect.left - layout.ox) / layout.scale,
        y: (e.clientY - rect.top - layout.oy) / layout.scale,
      };
    };

    const onDown = (e: PointerEvent) => {
      if (pausedRef.current || game.phase !== 'play' || gesture.down) return;
      canvas.setPointerCapture(e.pointerId);
      if (e.cancelable) e.preventDefault();
      const p = toField(e);
      if (!p) return;
      gesture.id = e.pointerId;
      gesture.x = p.x;
      gesture.y = p.y;
      gesture.startX = p.x;
      gesture.startY = p.y;
      gesture.down = true;
    };

    const onMove = (e: PointerEvent) => {
      if (!gesture.down || e.pointerId !== gesture.id || pausedRef.current || game.phase !== 'play') return;
      if (e.cancelable) e.preventDefault();
      const p = toField(e);
      if (!p) return;
      cut(game, { swipe: { x1: gesture.x, y1: gesture.y, x2: p.x, y2: p.y } });
      gesture.x = p.x;
      gesture.y = p.y;
      if (!reduce) trail.push({ x: p.x, y: p.y, t: performance.now() });
    };

    const onUp = (e: PointerEvent) => {
      if (!gesture.down || e.pointerId !== gesture.id) return;
      const p = toField(e);
      const dist = p ? Math.hypot(p.x - gesture.startX, p.y - gesture.startY) : Infinity;
      gesture.down = false;
      // A tap barely moves. A drag already sliced along the way.
      if (p && dist < 2.2 && !pausedRef.current && game.phase === 'play') cut(game, { tap: p });
    };

    const onCancel = (e: PointerEvent) => {
      if (e.pointerId === gesture.id) gesture.down = false;
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);

    const paint = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (pausedRef.current) {
        if (game.phase === 'play') setPaused(game, true);
      } else if (game.phase === 'paused') {
        setPaused(game, false);
      }
      step(game, dt);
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
        const cutoff = now - 180;
        while (trail.length && trail[0]!.t < cutoff) trail.shift();
        draw(ctx, game, rect.width, rect.height, dpr, reduce ? [] : trail, now, !reduce);
      }
      if (hudHearts !== game.hearts || hudSliced !== game.sliced) {
        hudHearts = game.hearts;
        hudSliced = game.sliced;
        onHudRef.current({ hearts: game.hearts, sliced: game.sliced });
      }
      if (!endTimer && (game.phase === 'won' || game.phase === 'lost')) {
        const outcome = game.phase;
        const sliced = game.sliced;
        endTimer = window.setTimeout(() => onEndRef.current(outcome, sliced), 650);
      }
      raf = requestAnimationFrame(paint);
    };
    raf = requestAnimationFrame(paint);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(endTimer);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
    };
    // The options are read once, when the level starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, seed]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full touch-none rounded-2xl select-none"
      aria-label="Play area. Tap a star to slice it, or drag across it. Avoid the rocks."
    />
  );
}

function fieldLayout(cssW: number, cssH: number) {
  const scale = cssW > 0 && cssH > 0 ? Math.min(cssW / FIELD_W, cssH / FIELD_H) : 0;
  const fieldW = FIELD_W * scale;
  const fieldH = FIELD_H * scale;
  // Extra room sits above the field, so stars still rise from the bottom of the screen.
  return { scale, ox: (cssW - fieldW) / 2, oy: Math.max(0, cssH - fieldH) };
}

function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  cssW: number,
  cssH: number,
  dpr: number,
  trail: { x: number; y: number; t: number }[],
  now: number,
  sparks: boolean,
) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(cssH, 1));
  sky.addColorStop(0, '#07091f');
  sky.addColorStop(0.62, '#141338');
  sky.addColorStop(1, '#2a2156');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, cssW, cssH);
  const { scale, ox, oy } = fieldLayout(cssW, cssH);
  if (scale <= 0) return;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#fff6d4';
  for (const speck of game.specks) {
    ctx.globalAlpha = 0.25 + speck.s * 0.55;
    ctx.beginPath();
    ctx.arc(speck.x, speck.y, 0.25 + speck.s * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const glow = ctx.createLinearGradient(0, FIELD_H - 22, 0, FIELD_H);
  glow.addColorStop(0, 'rgba(245, 197, 24, 0)');
  glow.addColorStop(1, 'rgba(245, 197, 24, 0.16)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, FIELD_H - 22, FIELD_W, 22);

  for (const body of game.bodies) drawBody(ctx, body, game.time);
  if (sparks) for (const spark of game.sparks) drawSpark(ctx, spark);
  drawTrail(ctx, trail, now);
  ctx.restore();
}

function drawBody(ctx: CanvasRenderingContext2D, body: Body, time: number) {
  if (body.slicedAt === null) {
    ctx.save();
    ctx.translate(body.x, body.y);
    drawShape(ctx, body, true);
    ctx.restore();
    return;
  }
  const age = Math.max(0, time - body.slicedAt);
  for (const side of [-1, 1] as const) {
    const half = sliceHalf(age, body.r, side);
    ctx.save();
    ctx.globalAlpha = half.alpha;
    ctx.translate(body.x, body.y);
    ctx.rotate(body.cut);
    ctx.translate(half.offsetX, half.offsetY);
    ctx.rotate(half.tilt);
    ctx.beginPath();
    ctx.rect(half.clipRect.x, half.clipRect.y, half.clipRect.w, half.clipRect.h);
    ctx.clip();
    ctx.rotate(-body.cut);
    drawShape(ctx, body, false);
    ctx.restore();
  }
}

function drawShape(ctx: CanvasRenderingContext2D, body: Body, glow: boolean) {
  if (body.kind === 'rock') {
    drawRock(ctx, body);
    return;
  }
  if (body.kind === 'comet') drawTail(ctx, body);
  const color = body.kind === 'moon' ? '#fff3c4' : STAR_COLORS[body.color] ?? STAR_COLORS[0]!;
  if (glow) softGlow(ctx, color, body.r);
  if (body.kind === 'moon') drawMoon(ctx, body.r);
  else drawStar(ctx, body.r, color);
}

function softGlow(ctx: CanvasRenderingContext2D, color: string, r: number) {
  const g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.1);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawStar(ctx: CanvasRenderingContext2D, r: number, color: string) {
  starPath(ctx, r);
  ctx.fillStyle = color;
  ctx.fill();
  starPath(ctx, r * 0.38);
  ctx.fillStyle = '#fffef8';
  ctx.fill();
}

function starPath(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawTail(ctx: CanvasRenderingContext2D, body: Body) {
  const ang = Math.atan2(body.vy, body.vx);
  ctx.save();
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(body.r * 0.2, 0);
  ctx.lineTo(-body.r * 3.1, body.r * 0.55);
  ctx.lineTo(-body.r * 3.1, -body.r * 0.55);
  ctx.closePath();
  ctx.fillStyle = '#b9f3ff';
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * 0.85;
  ctx.fill();
  ctx.globalAlpha = prevAlpha;
  ctx.restore();
}

function drawMoon(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3c4';
  ctx.fill();
  ctx.fillStyle = '#f0d78a';
  ctx.beginPath();
  ctx.arc(-r * 0.35, -r * 0.15, r * 0.22, 0, Math.PI * 2);
  ctx.arc(r * 0.4, r * 0.25, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a3218';
  ctx.beginPath();
  ctx.arc(-r * 0.28, -r * 0.08, r * 0.08, 0, Math.PI * 2);
  ctx.arc(r * 0.28, -r * 0.08, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a3218';
  ctx.lineWidth = r * 0.08;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, r * 0.05, r * 0.32, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
}

function drawRock(ctx: CanvasRenderingContext2D, body: Body) {
  const r = body.r;
  ctx.beginPath();
  const n = 8;
  for (let i = 0; i < n; i++) {
    const wobble = 0.84 + ((body.id * (i + 3)) % 5) * 0.035;
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    const x = Math.cos(a) * r * wobble;
    const y = Math.sin(a) * r * wobble;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#8b909c';
  ctx.fill();
  ctx.strokeStyle = '#5c616c';
  ctx.lineWidth = 0.4;
  ctx.stroke();
  ctx.fillStyle = '#f4f1ea';
  ctx.beginPath();
  ctx.arc(-r * 0.28, -r * 0.08, r * 0.16, 0, Math.PI * 2);
  ctx.arc(r * 0.28, -r * 0.08, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a1208';
  ctx.beginPath();
  ctx.arc(-r * 0.26, -r * 0.04, r * 0.08, 0, Math.PI * 2);
  ctx.arc(r * 0.3, -r * 0.04, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a1208';
  ctx.lineWidth = Math.max(0.35, r * 0.1);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.48, -r * 0.42);
  ctx.lineTo(-r * 0.1, -r * 0.26);
  ctx.moveTo(r * 0.48, -r * 0.42);
  ctx.lineTo(r * 0.1, -r * 0.26);
  ctx.moveTo(-r * 0.22, r * 0.42);
  ctx.quadraticCurveTo(0, r * 0.18, r * 0.22, r * 0.42);
  ctx.stroke();
}

function drawSpark(ctx: CanvasRenderingContext2D, spark: Spark) {
  ctx.globalAlpha = Math.max(0, spark.life);
  ctx.fillStyle = spark.color < 0 ? '#d5d8e2' : (STAR_COLORS[spark.color] ?? '#fff6d0');
  ctx.beginPath();
  ctx.arc(spark.x, spark.y, 0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawTrail(ctx: CanvasRenderingContext2D, trail: { x: number; y: number; t: number }[], now: number) {
  if (trail.length < 2) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fff6d0';
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1]!;
    const b = trail[i]!;
    ctx.globalAlpha = Math.max(0, 1 - (now - b.t) / 180);
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
