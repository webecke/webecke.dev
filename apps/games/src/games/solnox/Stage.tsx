/**
 * A Sol & Nox level on screen: a canvas that fills its box, the keyboard, a phone's stick
 * and buttons over it (touch.tsx, when `touch`), and the loop
 * that moves this page's characters at a fixed step (engine.ts) and draws everything
 * (draw.ts). The camera follows this page's characters; one keyboard zooms out to keep
 * both in view, and a phone follows the one the stick moves.
 */
import { useEffect, useRef, useState } from 'react';
import { STEP } from '../../../shared/solnox/physics';
import { easeCamera, frameCamera, framePhone, type Camera } from './camera';
import { drawScene } from './draw';
import { LocalSession, figureOf, leverNear, newTouch, switchTouch, tick, touched, type Session } from './engine';
import { TouchControls, type Pad } from './touch';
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

const samePad = (a: Pad | null, b: Pad | null) => a === b || (!!a && !!b && a.team === b.team && a.role === b.role && a.both === b.both && a.lever === b.lever);

export function Stage({ session, paused, onHud, label, touch = false }: { session: Session; paused: boolean; onHud?: (h: Hud) => void; label: string; touch?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ paused, onHud });
  live.current = { paused, onHud };
  const pad = useRef(newTouch());
  /** Keys were used last, not the stick: keep everyone here in view. */
  const keyed = useRef(false);
  const [shown, setShown] = useState<Pad | null>(null);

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
      if (session.players.some((p) => Object.values(p.keys).some((keys: string[]) => keys.includes(k)))) keyed.current = true;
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
          tick(session, held, touch ? pad.current : null);
          acc -= STEP;
        }
      }
      const world = session.world();
      const t = session.now();
      const mine = session.players.filter((p) => world.done[p.team] === null);
      const others = session.others();
      const led = touch ? touched(session, pad.current) : undefined;
      const lead = led && mine.includes(led) ? led : undefined;
      const lever = leverNear(session, lead && !keyed.current ? [lead] : undefined);
      if (touch) {
        const next: Pad | null = lead ? { team: lead.team, role: lead.role, both: mine.length > 1, lever: leverNear(session, [lead]) !== null } : null;
        setShown((was) => (samePad(was, next) ? was : next));
      }
      const focus = (mine.length ? mine.map((p) => p.body) : others).map((b) => ({ x: b.x + 0.35, y: b.y + 0.65 }));
      if (!focus.length) focus.push({ x: session.level.doors[0].x, y: session.level.doors[0].y });
      const want =
        lead && !keyed.current ? framePhone(session.level, w, h, { x: lead.body.x + 0.35, y: lead.body.y + 0.65 }) : frameCamera(session.level, w, h, focus);
      cam = cam ? easeCamera(cam, want, Math.min(1, dt * 8)) : want;
      drawScene(ctx, w, h, cam, {
        level: session.level,
        world,
        t,
        figures: [...others, ...mine.map((p) => figureOf(p))],
        taking: session.taking,
        team: session.players[0]?.team ?? 0,
        near: { lever },
        ground: touch,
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
  }, [session, touch]);

  return (
    <div ref={box} className="relative h-full w-full overflow-hidden rounded-2xl bg-[#141a46]">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" role="img" aria-label={label} />
      {touch && !paused && shown && (
        <div onPointerDownCapture={() => (keyed.current = false)}>
          <TouchControls touch={pad} pad={shown} onSwitch={() => switchTouch(session, pad.current)} />
        </div>
      )}
    </div>
  );
}
