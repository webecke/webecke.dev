/**
 * A Sol & Nox level on screen: a canvas that fills its box, the keyboard, and the loop
 * that moves this page's characters at a fixed step (engine.ts) and draws everything
 * (draw.ts). The camera follows this page's characters; one keyboard zooms out to keep
 * both in view.
 */
import { useEffect, useRef } from 'react';
import { STEP } from '../../../shared/solnox/physics';
import { easeCamera, drawScene, frameCamera, type Camera } from './draw';
import { LocalSession, figureOf, leverNear, tick, type Session } from './engine';
import { gemsOf } from '../../../shared/solnox/world';

export interface Hud {
  /** Gems this page's team has. */
  gems: number;
  deaths: number;
  /** Seconds since the level started (when the team finished, once it has). */
  seconds: number;
  /** This page's team is through the doors. */
  done: boolean;
}

/** Keys the game uses that the page would otherwise scroll with. */
const PAGE_KEYS = new Set(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' ']);

export function Stage({ session, paused, onHud, label }: { session: Session; paused: boolean; onHud?: (h: Hud) => void; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ paused, onHud });
  live.current = { paused, onHud };

  useEffect(() => {
    const el = canvas.current!;
    const wrap = box.current!;
    const ctx = el.getContext('2d')!;
    let w = 0;
    let h = 0;
    const size = () => {
      const r = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = Math.max(1, r.width);
      h = Math.max(1, r.height);
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(wrap);

    const held = new Set<string>();
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      held.add(k);
      if (PAGE_KEYS.has(k)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => held.delete(e.key.toLowerCase());
    const blur = () => held.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);

    let cam: Camera | null = null;
    let last = performance.now();
    let acc = 0;
    let hudAt = 0;
    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (!live.current.paused) {
        acc += dt;
        while (acc >= STEP) {
          if (session instanceof LocalSession) session.advance();
          tick(session, held);
          acc -= STEP;
        }
      }
      const world = session.world();
      const t = session.now();
      const mine = session.players.filter((p) => world.done[p.team] === null);
      const others = session.others();
      const focus = (mine.length ? mine.map((p) => p.body) : others).map((b) => ({ x: b.x + 0.35, y: b.y + 0.65 }));
      if (!focus.length) focus.push({ x: session.level.doors[0].x, y: session.level.doors[0].y });
      const want = frameCamera(session.level, w, h, focus);
      cam = cam ? easeCamera(cam, want, Math.min(1, dt * 8)) : want;
      drawScene(ctx, w, h, cam, {
        level: session.level,
        world,
        t,
        figures: [...others, ...mine.map((p) => figureOf(p))],
        taking: session.taking,
        team: session.players[0]?.team ?? 0,
        near: { lever: leverNear(session) },
      });
      if (live.current.onHud && now - hudAt > 200) {
        hudAt = now;
        const team = session.players[0]?.team ?? 0;
        live.current.onHud({ gems: gemsOf(world, team), deaths: world.deaths[team] ?? 0, seconds: Math.max(0, Math.floor((world.done[team] ?? t) / 1000)), done: world.done[team] !== null });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [session]);

  return (
    <div ref={box} className="relative h-full w-full overflow-hidden rounded-2xl bg-[#141a46]">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" role="img" aria-label={label} />
    </div>
  );
}
