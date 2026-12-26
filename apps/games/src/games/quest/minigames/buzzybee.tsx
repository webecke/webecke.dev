/**
 * Buzzy Bee Race on the phones (shared/quest/minigames/buzzybee.ts): Buzzy Bee's own rules
 * (shared/buzzybee.ts) and drawing (src/games/buzzybee/draw.ts), from the race's seed, so
 * everyone flies the same meadow. One life: a bump and you're out (the race kit drops you
 * down the TV's list, and the last bee flying wins). No sound.
 *
 * Every bee takes off at GO (the first flap is free), so they're all in one meadow at the
 * same moment, and each phone streams where its bee is (`BeeAt`). The TV (`Field`) draws
 * that meadow from the seed, at the time into the run the phones say (`paceOf`), with
 * everyone's bee on it, as wide as the stage allows, so the trunks they've passed stay in view
 * behind them. Each bee's name sits beside it; where bees bunch up the names move to the next
 * free place above or below, with a line to their bee, and never cover each other
 * (`placeTags`). The race's meadow ramps up from trunk 25 (`BUZZYBEE_OPTIONS`).
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { BEE_RY, BEE_X, GRAVITY, GROUND_Y, MAX_FALL, TRUNK_W, WORLD_H, WORLD_W, flap, glide, newRun, scrollSpeed, step, type BeeEvent, type BeeState, type Trunk } from '../../../../shared/buzzybee';
import { BUZZYBEE_OPTIONS } from '../../../../shared/quest/minigames/buzzybee';
import { useKeys } from '../../arcade/Arcade';
import { DAY, NIGHT, advanceFx, draw, drawBee, drawMeadow, freshFx, puff } from '../../buzzybee/draw';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, useBoxSize, type ScoreFieldProps, type ScoreRunProps } from '../kits/race';
import { inkOn } from '../props';
import { placeTags, type Tag } from './field-layout';
import { paceOf, timeOf } from './pace';
import { screenNow, screenPerf } from '../../../party/clock';

/** What a phone streams, about 12 times a second: its bee's height, tilt and time into the run, and 1 once it's bumped. */
type BeeAt = [y: number, angle: number, t: number, out?: 1];

const STREAM_MS = 80;
/** A phone this far past GO when its run starts joined late, and catches up. */
const LATE_MS = 1_000;

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** The TV's name tags, in the page's rem (which grows with the TV). */
const TAG_REM = 1.05;
const rem = () => (typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);

const isNight = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

function Run({ seed, playing, onScore, onOut, stream, sinceGo }: ScoreRunProps) {
  const sim = useRef<BeeState>(newRun(seed, BUZZYBEE_OPTIONS));
  const seeded = useRef(seed);
  const fx = useRef(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(playing);
  live.current = playing;
  const report = useRef({ onScore, onOut, stream, sinceGo });
  report.current = { onScore, onOut, stream, sinceGo };
  const sentAt = useRef(0);
  const [hint, setHint] = useState(false);
  const [night] = useState(isNight);
  const [, setTick] = useState(0);

  if (seeded.current !== seed) {
    seeded.current = seed;
    sim.current = newRun(seed, BUZZYBEE_OPTIONS);
    fx.current = freshFx();
  }

  /** What just happened: puffs, petals, buzzes, and the score so far. */
  function show(events: BeeEvent[]) {
    if (!events.length) return;
    const f = fx.current;
    const cur = sim.current;
    for (const e of events) {
      if (e.type === 'flap') {
        f.flapPulse = 1;
        puff(f, 92, cur.y + 12, 4, 50);
      } else if (e.type === 'score') {
        puff(f, e.x + 4, cur.y, 16, 120, true);
        f.labels.push({ x: e.x + 10, y: cur.y - 26, life: 1 });
        haptic('tick');
        report.current.onScore(cur.score);
      } else if (e.type === 'bonk') {
        f.shake = 1;
        puff(f, 104, cur.y, 10, 90, true);
        haptic('buzz');
        // One life: the score so far is the last word, then you're out.
        report.current.onScore(cur.score);
        report.current.onOut();
        report.current.stream?.send([Math.round(cur.y), Math.round(cur.angle * 100) / 100, Math.round(cur.t), 1] satisfies BeeAt);
      }
    }
    setTick((n) => n + 1);
  }

  function tap() {
    const cur = sim.current;
    if (!live.current || cur.phase === 'over') return;
    cur.events.length = 0;
    flap(cur);
    show([...cur.events]);
  }

  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    const frame = (now: number) => {
      const cur = sim.current;
      const ms = prev === null ? 0 : Math.min(50, now - prev);
      prev = now;
      // GO: everyone takes off together, so every bee is in the same meadow at once.
      if (live.current && cur.phase === 'ready') {
        cur.events.length = 0;
        flap(cur);
        show([...cur.events]);
        // Joining late (reloaded, back from sleep): into the meadow where everyone else is.
        const late = report.current.sinceGo?.() ?? 0;
        if (late > LATE_MS) glide(cur, late);
        setHint(true);
        setTimeout(() => setHint(false), 1_800);
      }
      // Before GO she bobs in place; once time's up she stops where she is. Bumped, she
      // tumbles down to the grass.
      if (live.current || cur.phase === 'ready' || cur.phase === 'over') {
        cur.events.length = 0;
        step(cur, ms);
        show([...cur.events]);
        advanceFx(fx.current, ms / 1000, cur.phase !== 'over');
      }
      if (live.current && cur.phase === 'play' && now - sentAt.current >= STREAM_MS) {
        sentAt.current = now;
        report.current.stream?.send([Math.round(cur.y), Math.round(cur.angle * 100) / 100, Math.round(cur.t)] satisfies BeeAt);
      }
      draw(canvas.current, cur, fx.current, night ? NIGHT : DAY);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [night]);

  useKeys((e) => {
    if (e.key !== ' ' && e.key !== 'ArrowUp' && e.key !== 'Spacebar') return;
    e.preventDefault();
    if (!e.repeat) tap();
  });

  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    tap();
  }

  return (
    <div className="relative mx-auto" style={{ width: `min(100%, calc((100svh - 19rem) * ${WORLD_W} / ${WORLD_H}))`, aspectRatio: `${WORLD_W} / ${WORLD_H}` }}>
      <canvas
        ref={canvas}
        className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
        onPointerDown={down}
        role="img"
        aria-label="Buzzy Bee flying through a meadow. Tap to flap, or press Space or the up arrow."
      />
      {hint && (
        <div className="pointer-events-none absolute inset-x-0 top-[58%] flex flex-col items-center gap-1 text-center" aria-hidden>
          <p className="rounded-full bg-white/85 px-4 py-1.5 text-lg font-bold text-[#7a4a12] shadow-md">Tap to flap!</p>
        </div>
      )}
    </div>
  );
}

/** A bee on the TV, from its phone's stream. */
interface Flier {
  /** Drawn, easing toward what the phone last said. */
  y: number;
  angle: number;
  to: number;
  toAngle: number;
  /** Its time into the run, and when this page heard it. */
  t: number;
  heard: number;
  /** Bumped: its time then, how far the meadow had scrolled, and its fall. */
  outAt: number | null;
  outScrolled: number | null;
  vy: number;
  /** Never heard from: bobbing at the start, not counted in the meadow's pace. */
  quiet?: boolean;
}

/** The TV's meadow ends here, just before where the run deals its next trunk (`WORLD_W + 60`), so none pops in. */
const VIEW_RIGHT = WORLD_W + 56;
/** It's as wide as the stage allows, between a phone's meadow and this. */
const VIEW_MOST = 800;

/**
 * The race on the TV: the meadow the phones fly, from the seed, scrolled to the time since
 * GO, and everyone's bee in it, ringed and named in their team's color. It fills the
 * stage: the meadow's full height, and as wide as there's room for, the trunks the bees
 * have flown past staying in view behind them. A bee that bumps tumbles to the grass and
 * drifts away behind.
 */
function Field({ view, stream, players, colors, people }: ScoreFieldProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [box, size] = useBoxSize<HTMLDivElement>();
  // The meadow's full height, as wide as the box allows.
  const k = size.h > 0 ? Math.min(size.h / WORLD_H, size.w / WORLD_W) : 0;
  const span = k > 0 ? Math.min(VIEW_MOST, Math.max(WORLD_W, size.w / k)) : WORLD_W;
  // GO on this page's clock: time's up is the run's length after it.
  const goAt = useMemo(() => screenNow() + view.endsIn - view.runMs, [view]);
  // Names the same size on screen whatever the meadow's scale: a little over the page's rem.
  const tagPx = useMemo(() => rem() * TAG_REM, [size]);
  const live = useRef({ view, goAt, players, colors, people, tagPx });
  live.current = { view, goAt, players, colors, people, tagPx };
  const fliers = useRef(new Map<string, Flier>());

  useEffect(() => {
    if (!stream) return;
    return stream.listen((from, raw) => {
      if (!from || !Array.isArray(raw)) return;
      const [y, angle, t, out] = raw as BeeAt;
      if (typeof y !== 'number' || typeof angle !== 'number' || typeof t !== 'number') return;
      const f = fliers.current.get(from);
      const heard = screenPerf();
      if (!f) fliers.current.set(from, { y, angle, to: y, toAngle: angle, t, heard, outAt: null, outScrolled: null, vy: 0 });
      else if (f.outAt === null) Object.assign(f, { to: y, toAngle: angle, t, heard, quiet: false });
      if (out === 1) {
        const g = fliers.current.get(from)!;
        if (g.outAt === null) Object.assign(g, { outAt: t, y, vy: -160 });
      }
    });
  }, [stream]);

  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    let meadow: BeeState | null = null;
    // The seed the meadow was dealt from: the run's own `seed` is its dice, and moves on as trunks are dealt.
    let meadowSeed: number | null = null;
    // Every trunk the meadow has dealt, where it stands along the meadow: the run lets go
    // of those it's past, and the TV shows them behind the bees.
    const dealt = new Map<number, Trunk & { along: number }>();
    let wing = 0;
    const frame = () => {
      // The screens' clock: the field holds while the party's host has the game paused.
      const now = screenPerf();
      const { view: v, goAt: go, players: who, colors: tint, people: names, tagPx } = live.current;
      const dt = prev === null ? 0 : Math.min(0.05, (now - prev) / 1000);
      prev = now;
      wing += dt * 26;
      if (!meadow || meadowSeed !== v.seed) {
        meadowSeed = v.seed;
        meadow = newRun(v.seed, BUZZYBEE_OPTIONS);
        flap(meadow);
        fliers.current.clear();
        dealt.clear();
      }
      const m = meadow;
      // The meadow moves while anyone's flying, and stops when the race does. It keeps pace
      // with the phones (`paceOf`), the TV's own clock only until they're heard.
      const sinceGo = screenNow() - go;
      const heard = [...fliers.current.values()].filter((f) => !f.quiet).map((f) => ({ t: f.t, heard: f.heard, out: f.outAt !== null }));
      const pace = paceOf(heard, now, sinceGo);
      if (v.phase === 'play' && sinceGo > 0 && pace !== null) glide(m, Math.min(pace, v.runMs));
      const speed = scrollSpeed(m) / 1000;
      const el = canvas.current;
      const c = el?.getContext('2d');
      if (el && c && el.clientHeight > 0) {
        const w = el.clientWidth;
        const h = el.clientHeight;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
          el.width = Math.round(w * dpr);
          el.height = Math.round(h * dpr);
        }
        const scale = h / WORLD_H;
        const x0 = VIEW_RIGHT - w / scale;
        c.setTransform(dpr * scale, 0, 0, dpr * scale, -x0 * scale * dpr, 0);
        for (const t of m.trunks) if (!dealt.has(t.id)) dealt.set(t.id, { ...t, along: t.x + m.scrolled });
        const trunks: Trunk[] = [];
        for (const [id, t] of dealt) {
          const x = t.along - m.scrolled;
          if (x + TRUNK_W < x0 - 60) dealt.delete(id);
          else trunks.push({ ...t, x });
        }
        drawMeadow(c, m, DAY, x0, VIEW_RIGHT, trunks);
        const out = new Set(v.scores.filter((r) => r.finished !== null && r.finished < v.runMs).map((r) => r.seat));
        // Bumped bees first, so those still flying are on top.
        const order = [...who].sort((a, b) => Number(!out.has(a) && fliers.current.get(a)?.outAt == null) - Number(!out.has(b) && fliers.current.get(b)?.outAt == null));
        const bees: { x: number; y: number; angle: number; i: number; color: string; gone: boolean }[] = [];
        const tags: (Tag & { name: string; color: string })[] = [];
        const font = tagPx / scale;
        c.font = `bold ${font}px system-ui, sans-serif`;
        order.forEach((k2) => {
          const i = who.indexOf(k2);
          let f = fliers.current.get(k2);
          // Not heard from yet: bobbing where the race starts, a little apart.
          if (!f) {
            const y = WORLD_H * 0.44 + Math.sin(now / 260 + i) * 9 + (i - (who.length - 1) / 2) * 6;
            f = { y, angle: 0, to: y, toAngle: 0, t: 0, heard: now, outAt: null, outScrolled: null, vy: 0, quiet: true };
            if (v.phase === 'play' && sinceGo > 400) fliers.current.set(k2, f);
          }
          // The view says they're out before the stream did: out where it last saw them.
          if (out.has(k2) && f.outAt === null) Object.assign(f, { outAt: f.t, vy: -160 });
          // Where its run is against the meadow's: a phone a little behind flies a little
          // further back, so it's where it really is among the trunks.
          let x = BEE_X + (f.quiet ? 0 : Math.max(-70, Math.min(70, (timeOf({ t: f.t, heard: f.heard, out: f.outAt !== null }, now) - m.t) * speed)));
          if (f.outAt === null) {
            f.y += (f.to - f.y) * Math.min(1, dt * 14);
            f.angle += (f.toAngle - f.angle) * Math.min(1, dt * 14);
          } else {
            // Tumbles down, and the meadow carries it away behind.
            if (f.y + BEE_RY < GROUND_Y) {
              f.vy = Math.min(MAX_FALL, f.vy + GRAVITY * dt);
              f.y = Math.min(GROUND_Y - BEE_RY, f.y + f.vy * dt);
              f.angle = Math.min(Math.PI / 2, f.angle + dt * 5);
            }
            f.outScrolled ??= m.scrolled - (m.t - f.outAt) * speed;
            x = BEE_X - Math.max(0, m.scrolled - f.outScrolled);
            if (x < x0 - 40) return;
          }
          const color = tint?.[k2] ?? '#64748b';
          const gone = f.outAt !== null;
          const name = firstName(names[k2]?.name ?? 'Someone');
          bees.push({ x, y: f.y, angle: f.angle, i, color, gone });
          tags.push({ x, y: f.y, name, color, gone, w: c.measureText(name).width + font, left: 0, at: 0 });
        });
        // The names first, beside their bees and never over one another, each tied to its
        // bee by a line when it had to move; then the bees on top.
        const H = font * 1.55;
        placeTags(tags, H, { x0, reach: 30, top: 4, bottom: WORLD_H - 4 });
        c.textBaseline = 'middle';
        for (const t of tags) {
          c.save();
          c.globalAlpha = t.gone ? 0.6 : 1;
          const behind = t.left < t.x;
          const edge = behind ? t.left + t.w : t.left;
          if (Math.abs(t.at - t.y) > 2) {
            c.strokeStyle = t.color;
            c.lineWidth = 2.5;
            c.beginPath();
            c.moveTo(edge, t.at);
            c.lineTo(behind ? t.x - 24 : t.x + 24, t.y);
            c.stroke();
          }
          c.fillStyle = t.color;
          c.strokeStyle = 'rgb(0 0 0 / 0.25)';
          c.lineWidth = 1.5;
          c.beginPath();
          c.roundRect(t.left, t.at - H / 2, t.w, H, H / 2);
          c.fill();
          c.stroke();
          c.fillStyle = inkOn(t.color);
          c.fillText(t.name, t.left + font / 2, t.at + font * 0.04);
          c.restore();
        }
        for (const b of bees) {
          c.save();
          c.globalAlpha = b.gone ? 0.75 : 1;
          // A ring in the team's color.
          c.beginPath();
          c.arc(b.x, b.y, 25, 0, Math.PI * 2);
          c.fillStyle = `${b.color}55`;
          c.fill();
          c.lineWidth = 3;
          c.strokeStyle = b.color;
          c.stroke();
          drawBee(c, b.x, b.y, b.angle, b.gone ? 0 : wing + b.i, 0, b.gone);
          c.restore();
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={box} className="flex size-full items-center justify-center">
      {k > 0 && (
        <canvas
          ref={canvas}
          className="block rounded-3xl shadow-[0_20px_60px_-20px_rgb(0_0_0/0.8)]"
          style={{ width: `${Math.floor(span * k)}px`, height: `${Math.floor(WORLD_H * k)}px` }}
          role="img"
          aria-label="Everyone's bee flying through the same meadow"
        />
      )}
    </div>
  );
}

export default scoreRaceScreens({ Run, Field, unit: 'trunks', clock: false, pack: true });
