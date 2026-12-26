/**
 * The stage: the station on a canvas, scrolling with you. It moves you (the stick or the
 * keys), draws everyone the game says you can see (smoothed between its updates), the
 * helmets in your lamp's light and the dark around it (`light.ts`), and works out what's
 * in reach for the buttons. It runs every frame, outside React: what changes ten times a second lives
 * in refs.
 */
import { useEffect, useRef, type MutableRefObject } from 'react';
import { GHOST_SPEED, SPEED, type GameMap } from '../../../shared/undertow/map';
import { mapOf } from '../../../shared/undertow/maps';
import { FACING_LEFT, GHOST, WALKING, type ClientMessage, type GameView, type Pos } from '../../../shared/undertow/online';
import { BELL_RANGE, KILL_RANGE, PIPE_RANGE, REPORT_RANGE, USE_RANGE, VISION, fixNeeded } from '../../../shared/undertow/game';
import { drawDiver, drawGlow, drawHelmet, drawStation } from './art';
import { Lighting, Motes } from './light';
import { screensHeld } from '../../party/clock';

/** Where people are, as the game last said, and when that arrived. */
export interface Snap {
  at: number;
  p: Pos[];
}

/** You, as the page moves you. */
export interface Me {
  x: number;
  y: number;
  facing: number;
  step: number;
  walking: boolean;
}

/** What's in reach, for the buttons. */
export interface Near {
  use: { kind: 'spot'; id: string } | { kind: 'bell' } | null;
  report: string | null;
  kill: string | null;
  pipe: string | null;
  room: string | null;
}

export const NOBODY_NEAR: Near = { use: null, report: null, kill: null, pipe: null, room: null };
const sameNear = (a: Near, b: Near) =>
  a.report === b.report && a.kill === b.kill && a.pipe === b.pipe && a.room === b.room && JSON.stringify(a.use) === JSON.stringify(b.use);

/** How far your lamp reaches now. */
export function visionFor(game: GameView): number {
  const you = game.you;
  if (!you || !you.alive) return Infinity;
  if (you.role === 'mimic') return VISION.mimic;
  return game.sabotage?.kind === 'lights' ? VISION.dark : VISION.diver;
}

/** The last map drawn: drawing one takes a moment, and they're big, so only one is kept. */
let drawn: { id: string; station: HTMLCanvasElement; glow: HTMLCanvasElement } | null = null;
function drawnMap(map: GameMap) {
  if (drawn?.id !== map.id) drawn = { id: map.id, station: drawStation(map), glow: drawGlow(map) };
  return drawn;
}

export function Stage({
  map,
  game,
  snaps,
  me,
  input,
  frozen,
  send,
  onNear,
}: {
  map: GameMap;
  game: MutableRefObject<GameView>;
  snaps: MutableRefObject<Snap[]>;
  me: MutableRefObject<Me>;
  /** Where the stick or keys point: x and y from -1 to 1. */
  input: MutableRefObject<{ x: number; y: number }>;
  /** A job or the map is open: you stand still. */
  frozen: MutableRefObject<boolean>;
  send: (m: ClientMessage) => void;
  onNear: (near: Near) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sendRef = useRef(send);
  sendRef.current = send;
  const nearRef = useRef(onNear);
  nearRef.current = onNear;

  useEffect(() => {
    const c = canvas.current!;
    const g = c.getContext('2d')!;
    const { station, glow } = drawnMap(map);
    const { w: W, h: H } = map;
    const lighting = new Lighting();
    const motes = new Motes();
    let raf = 0;
    let last = performance.now();
    let sentAt = 0;
    let sent = { x: me.current.x, y: me.current.y };
    let nearAt = 0;
    let lastNear = NOBODY_NEAR;
    let radius = visionFor(game.current);
    let lit: { x: number; y: number; r: number; poly: number[] } | null = null;

    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const gm = game.current;
      const you = gm.you;
      const m = me.current;
      const ghost = !!you && !you.alive;

      // Walk.
      // Not while a party's host has the game paused: you stand where you are under the cover.
      const canWalk = gm.phase === 'play' && you && !you.pipe && !frozen.current && !screensHeld();
      const ix = canWalk ? input.current.x : 0;
      const iy = canWalk ? input.current.y : 0;
      const mag = Math.hypot(ix, iy);
      m.walking = mag > 0.1;
      if (m.walking) {
        const k = Math.min(1, mag) / mag;
        const speed = ghost ? GHOST_SPEED : SPEED;
        const next = map.slide(m.x, m.y, ix * k * speed * dt, iy * k * speed * dt, ghost);
        if (Math.abs(ix) > 0.15) m.facing = ix < 0 ? -1 : 1;
        m.step = (m.step + dt * 2.6) % 1;
        m.x = next.x;
        m.y = next.y;
      }
      if (canWalk && t - sentAt > 80 && Math.hypot(m.x - sent.x, m.y - sent.y) > 0.01) {
        sentAt = t;
        sent = { x: m.x, y: m.y };
        sendRef.current({ t: 'm', x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100 });
      }

      // Size.
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = c.clientWidth;
      const ch = c.clientHeight;
      if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) {
        c.width = Math.round(cw * dpr);
        c.height = Math.round(ch * dpr);
        lighting.resize(c.width, c.height);
      }
      if (!c.width || !c.height) return;
      const s = Math.max(30, Math.min(60, Math.min(cw, ch) / 11));
      const ox = cw / 2 - m.x * s;
      const oy = ch / 2 - m.y * s;
      const toScreen = (x: number, y: number) => [x * s + ox, y * s + oy] as const;

      // The world.
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#020a14';
      g.fillRect(0, 0, c.width, c.height);
      g.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      {
        // Only the part of the station on the screen.
        const px = station.width / W;
        const x0 = Math.max(0, Math.floor(-ox / s));
        const y0 = Math.max(0, Math.floor(-oy / s));
        const x1 = Math.min(W, Math.ceil((cw - ox) / s));
        const y1 = Math.min(H, Math.ceil((ch - oy) / s));
        if (x1 > x0 && y1 > y0) g.drawImage(station, x0 * px, y0 * px, (x1 - x0) * px, (y1 - y0) * px, x0, y0, x1 - x0, y1 - y0);
      }

      const target = visionFor(gm);
      radius = radius === Infinity || target === Infinity ? target : radius + (target - radius) * Math.min(1, dt * 3);
      const pulse = 0.5 + Math.sin(t / 250) * 0.5;

      // Your jobs glow; what needs fixing flashes red.
      if (gm.phase === 'play' && you) {
        const canDo = you.alive || you.role === 'diver';
        if (canDo)
          for (const task of you.tasks) {
            if (task.done) continue;
            const spot = map.spot(task.id);
            if (spot) ring(g, spot.x, spot.y, 0.55 + pulse * 0.12, '255, 224, 102');
          }
        if (gm.sabotage && you.alive)
          for (const f of map.fixes) if (fixNeeded(gm, f.id)) ring(g, f.x, f.y, 0.6 + pulse * 0.2, '255, 80, 80');
      }

      // Specks in the water.
      if (radius !== Infinity) motes.draw(g, m.x, m.y, cw / s, ch / s, t);

      // Everyone's lit by your lamp: shadows fall away from it.
      const lamp = radius === Infinity ? undefined : { x: m.x, y: m.y };

      // Helmets in the light.
      for (const b of gm.phase === 'play' ? gm.bodies : []) {
        if (radius === Infinity || map.reaches(m, b, radius)) drawHelmet(g, b.x, b.y, 1, b.suit, lamp);
      }

      // Everyone you can see, smoothed: drawn as they were 100ms ago.
      const others = interpolate(snaps.current, performance.now() - 100);
      const people: { key: string; x: number; y: number; flags: number; me?: boolean }[] = [];
      for (const [key, x, y, flags] of others) if (key !== you?.key) people.push({ key, x, y, flags });
      // A Mimic sees who they can ambush: a pink ring at the diver's feet.
      const prey = lastNear.kill && you?.alive && gm.phase === 'play' ? people.find((p) => p.key === lastNear.kill) : undefined;
      if (prey) ring(g, prey.x, prey.y + 0.25, 0.5 + pulse * 0.08, '255, 107, 143');
      const hidden = !!you?.pipe;
      if (you && !hidden && (gm.phase === 'play' || gm.phase === 'reveal'))
        people.push({ key: you.key, x: m.x, y: m.y, flags: (ghost ? GHOST : 0) | (m.facing < 0 ? FACING_LEFT : 0) | (m.walking ? WALKING : 0), me: true });
      people.sort((a, b) => a.y - b.y);
      const suitOf = new Map(gm.players.map((p) => [p.key, p.suit]));
      for (const p of people) {
        const walking = p.flags & WALKING;
        drawDiver(g, p.x, p.y, 1, suitOf.get(p.key) ?? 0, {
          facing: p.flags & FACING_LEFT ? -1 : 1,
          step: p.me ? m.step : walking ? (t / 380) % 1 : 0,
          ghost: !!(p.flags & GHOST),
          t,
          light: lamp,
        });
      }

      // The dark, and the glow of the station's own lights through it.
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (radius !== Infinity) {
        if (!lit || Math.abs(lit.x - m.x) > 0.01 || Math.abs(lit.y - m.y) > 0.01 || Math.abs(lit.r - radius) > 0.01) {
          lit = { x: m.x, y: m.y, r: radius, poly: map.lightPolygon(m.x, m.y, radius) };
        }
        const cut = gm.sabotage?.kind === 'lights';
        lighting.draw(g, { poly: lit.poly, x: m.x, y: m.y, radius, scale: s * dpr, ox: ox * dpr, oy: oy * dpr }, cut ? 0.975 : 0.955);
        g.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
        g.globalCompositeOperation = 'screen';
        g.globalAlpha = cut ? 0.22 : 0.5;
        g.drawImage(glow, 0, 0, W, H);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
        g.setTransform(1, 0, 0, 1, 0, 0);
      } else if (ghost) {
        g.fillStyle = 'rgba(40, 90, 140, 0.18)';
        g.fillRect(0, 0, c.width, c.height);
      }
      if (gm.sabotage?.kind === 'breach' && gm.phase === 'play') {
        g.fillStyle = `rgba(255, 40, 60, ${0.08 + pulse * 0.12})`;
        g.fillRect(0, 0, c.width, c.height);
      }

      // Names, on top of the dark so they read.
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.textAlign = 'center';
      g.font = `600 ${Math.round(s * 0.34)}px Inter, system-ui, sans-serif`;
      const mates = new Set(you?.mates ?? []);
      const names = new Map(gm.players.map((p) => [p.key, p.name]));
      for (const p of people) {
        const [px, py] = toScreen(p.x, p.y - 0.72);
        g.fillStyle = 'rgba(0,0,0,0.55)';
        g.fillText(names.get(p.key) ?? '', px + 1, py + 1);
        g.fillStyle = mates.has(p.key) || (p.me && you?.role === 'mimic') ? '#ff6b8f' : p.flags & GHOST ? 'rgba(220,235,255,0.75)' : '#ffffff';
        g.fillText(names.get(p.key) ?? '', px, py);
      }

      // What's in reach, a few times a second.
      if (t - nearAt > 100) {
        nearAt = t;
        const n = findNear(gm, m, others, lastNear.kill);
        if (!sameNear(n, lastNear)) {
          lastNear = n;
          nearRef.current(n);
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [map, game, snaps, me, input, frozen]);

  return <canvas ref={canvas} className="absolute inset-0 size-full touch-none select-none" aria-label={map.name} />;
}

/** A glowing ring on the floor; `rgb` is "r, g, b". */
function ring(g: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.strokeStyle = `rgba(${rgb}, 0.18)`;
  g.lineWidth = 0.26;
  g.stroke();
  g.strokeStyle = `rgba(${rgb}, 0.95)`;
  g.lineWidth = 0.08;
  g.stroke();
}

/** Everyone's place at time `t`, between the two updates either side of it. */
function interpolate(snaps: Snap[], t: number): Pos[] {
  if (!snaps.length) return [];
  let i = snaps.length - 1;
  while (i > 0 && snaps[i - 1]!.at > t) i--;
  const b = snaps[i]!;
  const a = i > 0 ? snaps[i - 1]! : null;
  if (!a || t >= b.at) return b.p;
  const k = Math.max(0, Math.min(1, (t - a.at) / Math.max(1, b.at - a.at)));
  const before = new Map(a.p.map((p) => [p[0], p]));
  return b.p.map((p) => {
    const q = before.get(p[0]);
    if (!q || Math.hypot(q[1] - p[1], q[2] - p[2]) > 2) return p;
    return [p[0], q[1] + (p[1] - q[1]) * k, q[2] + (p[2] - q[2]) * k, p[3]];
  });
}

/** Once a diver is in reach, they stay picked a little further out, so the button doesn't flicker. */
const KILL_HOLD = 0.35;

function findNear(gm: GameView, m: Me, others: Pos[], picked: string | null): Near {
  const you = gm.you;
  const map = mapOf(gm.map);
  const room = map.roomAt(m.x, m.y)?.name ?? null;
  if (!you || gm.phase !== 'play' || you.pipe) return { ...NOBODY_NEAR, room, pipe: you?.pipe ?? null };
  const near: Near = { ...NOBODY_NEAR, room };
  const d = (p: { x: number; y: number }) => Math.hypot(p.x - m.x, p.y - m.y);
  if (you.alive) {
    near.report = gm.bodies.find((b) => map.reaches(m, b, REPORT_RANGE))?.key ?? null;
    if (gm.sabotage) {
      const fix = map.fixes.find((f) => d(f) <= USE_RANGE && fixNeeded(gm, f.id));
      if (fix) near.use = { kind: 'spot', id: fix.id };
    }
  }
  if (!near.use && (you.alive || you.role === 'diver')) {
    const task = you.tasks.find((t) => !t.done && d(map.spot(t.id)!) <= USE_RANGE);
    if (task) near.use = { kind: 'spot', id: task.id };
  }
  if (!near.use && you.alive && you.bells > 0 && d(map.bell) <= BELL_RANGE) near.use = { kind: 'bell' };
  if (you.role === 'mimic' && you.alive) {
    near.pipe = map.pipes.find((p) => d(p) <= PIPE_RANGE)?.id ?? null;
    const mates = new Set(you.mates);
    let best: string | null = null;
    let bestD = Infinity;
    for (const [key, x, y, flags] of others) {
      if (key === you.key || mates.has(key) || flags & GHOST) continue;
      const range = KILL_RANGE + (key === picked ? KILL_HOLD : 0);
      // The one already picked wins ties, so the target doesn't hop between two divers.
      const dd = Math.hypot(x - m.x, y - m.y) - (key === picked ? KILL_HOLD : 0);
      if (dd < bestD && map.reaches(m, { x, y }, range)) [best, bestD] = [key, dd];
    }
    near.kill = best;
  }
  return near;
}
