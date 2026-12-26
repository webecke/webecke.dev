/**
 * Turkey Trot Race on the phones (shared/quest/minigames/turkeytrot.ts): Turkey Trot's own
 * rules (shared/turkeytrot.ts), drawing and controls (src/games/turkeytrot/), from the
 * race's seed, so everyone runs the same farm. Fred sets off by himself at GO. One hit and
 * he's out: no second try. No sound.
 *
 * Each phone streams where its Fred is (`TrotAt`). The TV (`Field`) draws the farm from the
 * seed (`glide`) at the time into the run the phones say (`paceOf`), with everyone's turkey on it. A turkey that's hit
 * stays where it fell, and the farm carries it away behind.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FRED_X, GROUND_Y, WORLD_H, WORLD_W, ducking, glide, newRun, press, release, setDown, start, step, type TrotEvent, type TrotState } from '../../../../shared/turkeytrot';
import { useTrotControls } from '../../turkeytrot/controls';
import { DAY, NIGHT, advanceFx, draw, drawFarm, drawFred, freshFx, puff, shadow } from '../../turkeytrot/draw';
import { TrotButtons } from '../../turkeytrot/parts';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, type ScoreFieldProps, type ScoreRunProps } from '../kits/race';
import { inkOn } from '../props';
import { paceOf, timeOf } from './pace';
import { screenNow, screenPerf } from '../../../party/clock';

/** What a phone streams, about 12 times a second: Fred's height, how he's going (`DUCK`, `AIR`, `OUT`) and his time into the run. */
type TrotAt = [y: number, how: number, t: number];
const DUCK = 1;
const AIR = 2;
const OUT = 4;

const STREAM_MS = 80;
/** A phone this far past GO when its run starts joined late, and catches up. */
const LATE_MS = 1_000;

const at = (s: TrotState): TrotAt => [Math.round(s.y), (ducking(s) ? DUCK : 0) | (s.ground ? 0 : AIR) | (s.phase === 'over' ? OUT : 0), Math.round(s.t)];

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

const isNight = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

function Run({ seed, playing, onScore, onOut, stream, sinceGo }: ScoreRunProps) {
  const sim = useRef<TrotState>(newRun(seed));
  const seeded = useRef(seed);
  const fx = useRef(freshFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(playing);
  live.current = playing;
  const report = useRef({ onScore, onOut, stream });
  report.current = { onScore, onOut, stream };
  const sentAt = useRef(0);
  const [night] = useState(isNight);
  const [, setTick] = useState(0);

  if (seeded.current !== seed) {
    seeded.current = seed;
    sim.current = newRun(seed);
    fx.current = freshFx();
  }

  // GO: Fred sets off by himself, so everyone is on the same course at the same moment. A
  // phone that joins late (reloaded, back from sleep) starts where everyone else is.
  const late = useRef(sinceGo);
  late.current = sinceGo;
  useEffect(() => {
    if (!playing || sim.current.phase !== 'ready') return;
    const ms = late.current?.() ?? 0;
    if (ms > LATE_MS) glide(sim.current, ms);
    else start(sim.current);
  }, [playing]);

  /** What just happened: dust, feathers, buzzes, and the score so far. */
  function show(events: TrotEvent[]) {
    const f = fx.current;
    const cur = sim.current;
    for (const e of events) {
      if (e.type === 'jump') puff(f, 70, 246, 5, 50);
      else if (e.type === 'land') {
        f.squash = 1;
        puff(f, 74, 246, 6, 60);
      } else if (e.type === 'milestone') {
        f.labels = [{ text: `${e.metres} m`, life: 1 }];
        haptic('tick');
      } else if (e.type === 'hit') {
        f.shake = 1;
        puff(f, 84, 246 - 24 - cur.y, 18, 110, true);
        haptic('buzz');
        report.current.onScore(cur.score);
        report.current.onOut();
        report.current.stream?.send(at(cur));
      }
    }
    if (events.length) setTick((n) => n + 1);
  }

  const controls = useTrotControls({
    jump: (on) => {
      const cur = sim.current;
      if (!on) return release(cur);
      if (!live.current || cur.phase !== 'play') return;
      cur.events.length = 0;
      press(cur);
      show([...cur.events]);
    },
    duck: (on) => {
      if (on && (!live.current || sim.current.phase !== 'play')) return;
      setDown(sim.current, on);
      setTick((n) => n + 1);
    },
  });

  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    let reported = -1;
    const frame = (now: number) => {
      const cur = sim.current;
      const ms = prev === null ? 0 : Math.min(50, now - prev);
      prev = now;
      // Before GO he waits at the start; once time's up he stops where he is.
      if (live.current || cur.phase !== 'play') {
        cur.events.length = 0;
        step(cur, ms);
        show([...cur.events]);
        advanceFx(fx.current, ms / 1000, cur);
      }
      if (live.current && cur.phase === 'play' && now - sentAt.current >= STREAM_MS) {
        sentAt.current = now;
        report.current.stream?.send(at(cur));
      }
      if (cur.phase === 'play' && cur.score !== reported) {
        reported = cur.score;
        report.current.onScore(cur.score);
      }
      draw(canvas.current, cur, fx.current, night ? NIGHT : DAY);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [night]);

  const s = sim.current;
  return (
    <div className="flex flex-col gap-3">
      <div className="relative mx-auto w-full" style={{ maxWidth: `calc((100svh - 21rem) * ${WORLD_W} / ${WORLD_H})`, aspectRatio: `${WORLD_W} / ${WORLD_H}` }}>
        <canvas
          ref={canvas}
          className="block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none"
          {...controls.field}
          role="img"
          aria-label="Fred the turkey running across a farm. Tap, hold Jump or press Space to jump, hold for higher; swipe down, hold Duck or press the down arrow to duck."
        />
      </div>
      <TrotButtons controls={controls} jumping={s.held} ducking={s.down} disabled={s.phase === 'over'} />
    </div>
  );
}

/** A turkey on the TV, from its phone's stream. */
interface Runner {
  /** Drawn, easing toward what the phone last said. */
  y: number;
  to: number;
  how: number;
  /** Its time into the run, and when this page heard it. */
  t: number;
  heard: number;
  /** Never heard from: waiting at the start, not counted in the farm's pace. */
  quiet?: boolean;
  /** Hit: its time into the run then, and how far the farm had gone. */
  outAt: number | null;
  outDist: number | null;
}

/** How far the farm had gone `ms` into the run. */
function distAt(seed: number, ms: number): number {
  const s = newRun(seed);
  glide(s, ms);
  return s.dist;
}

/**
 * The race on the TV: the farm the phones run, from the seed, scrolled to the time since
 * GO, and everyone's turkey on it, a little apart, with their name in their team's color.
 * A turkey that's hit stays down where it fell, and the farm carries it away behind.
 */
function Field({ view, stream, players, colors, people }: ScoreFieldProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // GO on this page's clock: time's up is the run's length after it.
  const goAt = useMemo(() => screenNow() + view.endsIn - view.runMs, [view]);
  const live = useRef({ view, goAt, players, colors, people });
  live.current = { view, goAt, players, colors, people };
  const runners = useRef(new Map<string, Runner>());

  useEffect(() => {
    if (!stream) return;
    return stream.listen((from, raw) => {
      if (!from || !Array.isArray(raw)) return;
      const [y, how, t] = raw as TrotAt;
      if (typeof y !== 'number' || typeof how !== 'number' || typeof t !== 'number') return;
      const r = runners.current.get(from);
      const heard = screenPerf();
      if (!r) runners.current.set(from, { y, to: y, how, t, heard, outAt: null, outDist: null });
      else if (r.outAt === null) Object.assign(r, { to: y, how, t, heard, quiet: false });
      const g = runners.current.get(from)!;
      if (how & OUT && g.outAt === null) g.outAt = t;
    });
  }, [stream]);

  useEffect(() => {
    let raf = 0;
    let prev: number | null = null;
    let farm: TrotState | null = null;
    // The seed the farm was dealt from: the run's own `seed` is its dice, and moves on as the course is dealt.
    let farmSeed: number | null = null;
    let stride = 0;
    const frame = () => {
      // The screens' clock: the field holds while the party's host has the game paused.
      const now = screenPerf();
      const { view: v, goAt: go, players: who, colors: tint, people: names } = live.current;
      const dt = prev === null ? 0 : Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!farm || farmSeed !== v.seed) {
        farmSeed = v.seed;
        farm = newRun(v.seed);
        start(farm);
        runners.current.clear();
      }
      const f = farm;
      // The farm moves while anyone's running, and stops when the race does. It keeps pace
      // with the phones (`paceOf`), the TV's own clock only until they're heard.
      const sinceGo = screenNow() - go;
      const heard = [...runners.current.values()].filter((r) => !r.quiet).map((r) => ({ t: r.t, heard: r.heard, out: r.outAt !== null }));
      const pace = paceOf(heard, now, sinceGo);
      if (v.phase === 'play' && sinceGo > 0 && pace !== null) glide(f, Math.min(pace, v.runMs));
      stride += dt * (8 + f.speed / 30);
      const el = canvas.current;
      const c = el?.getContext('2d');
      if (el && c) {
        const w = el.clientWidth;
        const h = el.clientHeight;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
          el.width = Math.round(w * dpr);
          el.height = Math.round(h * dpr);
        }
        c.setTransform((dpr * w) / WORLD_W, 0, 0, (dpr * w) / WORLD_W, 0, 0);
        drawFarm(c, f, DAY);
        const out = new Set(v.scores.filter((r) => r.finished !== null && r.finished < v.runMs).map((r) => r.seat));
        const running = who.filter((k) => !out.has(k) && runners.current.get(k)?.outAt == null);
        const shown: { x: number; head: number; name: string; color: string; gone: boolean }[] = [];
        // The pack spread out in two rows, the back row a little smaller and higher: the fallen
        // first, then the back row, then the front, so those still running are on top.
        const back = (k: string) => running.indexOf(k) % 2 === 1;
        const order = [...who.filter((k) => !running.includes(k)), ...running.filter(back), ...running.filter((k) => !back(k))];
        for (const k of order) {
          const i = who.indexOf(k);
          let r = runners.current.get(k);
          if (!r) {
            r = { y: 0, to: 0, how: 0, t: 0, heard: now, quiet: true, outAt: null, outDist: null };
            if (v.phase === 'play' && sinceGo > 400) runners.current.set(k, r);
          }
          // The view says they're out before the stream did: down where the farm is now.
          if (out.has(k) && r.outAt === null) r.outAt = Math.max(0, Math.min(f.t, r.t || f.t));
          const gone = r.outAt !== null;
          let x: number;
          let ground = GROUND_Y + 1;
          let scale = 1;
          if (gone) {
            r.outDist ??= distAt(v.seed, r.outAt!);
            x = FRED_X - (f.dist - r.outDist);
            r.y = Math.max(0, r.y - dt * 220);
            if (x < -40) continue;
          } else {
            const j = running.indexOf(k);
            // Where its run is against the farm's: a phone a little behind runs a little
            // further back, so it's where it really is among the bales.
            const behind = r.quiet ? 0 : Math.max(-40, Math.min(40, ((timeOf({ t: r.t, heard: r.heard, out: false }, now) - f.t) * f.speed) / 1000));
            // Spread only a little (40 units at most, so nobody's cut off at the left edge), so
            // each still jumps where the bales are.
            const apart = running.length > 1 ? Math.min(10, 40 / (running.length - 1)) : 0;
            x = FRED_X + (j - (running.length - 1) / 2) * apart + behind;
            if (back(k)) [ground, scale] = [GROUND_Y - 9, 0.82];
            r.y += (r.to - r.y) * Math.min(1, dt * 16);
          }
          const color = tint?.[k] ?? '#64748b';
          c.save();
          c.globalAlpha = gone ? 0.7 : 1;
          if (scale === 1) shadow(c, x, 30, r.y);
          // A ring of the team's color on the ground under him.
          c.beginPath();
          c.ellipse(x, ground + 2, 17 * scale, 5 * scale, 0, 0, Math.PI * 2);
          c.lineWidth = 3;
          c.strokeStyle = color;
          c.stroke();
          const low = !gone && (r.how & DUCK) !== 0;
          drawFred(c, x, ground, { y: r.y * scale, ducking: low, airborne: !gone && (r.how & AIR) !== 0, hurt: gone, stride: stride + i * 0.7, squash: 0, idle: v.phase === 'play' ? 0 : now, blink: false }, scale);
          c.restore();
          shown.push({ x, head: ground - (r.y + (low ? 28 : 44)) * scale, name: firstName(names[k]?.name ?? 'Someone'), color, gone });
        }
        // Names in the sky above the pack, in rows, each tied to its turkey by a thin line.
        c.font = 'bold 13px system-ui, sans-serif';
        c.textBaseline = 'middle';
        const H = 20;
        const GAP = 5;
        let tx = 10;
        let ty = 70;
        const tags = shown.sort((a, b) => a.x - b.x).map((t) => {
          const tw = c.measureText(t.name).width + 12;
          if (tx + tw > WORLD_W * 0.62 && tx > 10) {
            tx = 10;
            ty -= H + GAP;
          }
          const tag = { ...t, w: tw, left: tx, at: ty };
          tx += tw + GAP;
          return tag;
        });
        for (const t of tags) {
          c.save();
          c.globalAlpha = t.gone ? 0.55 : 1;
          c.strokeStyle = t.color;
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(t.left + t.w / 2, t.at + H / 2);
          c.lineTo(t.x, t.head);
          c.stroke();
          c.fillStyle = t.color;
          c.beginPath();
          c.roundRect(t.left, t.at - H / 2, t.w, H, H / 2);
          c.fill();
          c.fillStyle = inkOn(t.color);
          c.fillText(t.name, t.left + 6, t.at + 0.5);
          c.restore();
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <canvas
      ref={canvas}
      className="block rounded-3xl shadow-[0_20px_60px_-20px_rgb(0_0_0/0.8)]"
      // The farm is wide: well under half the TV, so the places beside it have room, bars and all, at the end.
      style={{ aspectRatio: `${WORLD_W} / ${WORLD_H}`, width: `min(42vw, calc((100svh - 9rem) * ${WORLD_W} / ${WORLD_H}))` }}
      role="img"
      aria-label="Everyone's turkey running across the same farm"
    />
  );
}

export default scoreRaceScreens({ Run, Field, unit: 'metres', clock: false, pack: true });
