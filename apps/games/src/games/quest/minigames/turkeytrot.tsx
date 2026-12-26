/**
 * Turkey Trot Race on the phones (shared/quest/minigames/turkeytrot.ts): Turkey Trot's own
 * rules (shared/turkeytrot.ts), drawing and controls (src/games/turkeytrot/), from the
 * race's seed, so everyone runs the same farm. Fred sets off by himself at GO. One hit and
 * he's out: no second try. No sound.
 *
 * Each phone streams where its Fred is (`TrotAt`). The TV (`Field`) draws the farm from the
 * seed (`glide`) at the time into the run the phones say (`paceOf`): a lane each, stacked (in two
 * or three columns when that makes them bigger), each with its turkey and its name, so every
 * jump and fall shows. A turkey that's hit stays down in its lane, the farm stopped where it fell.
 */
import { Avatar, cn } from '@webecke/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FRED_X, GROUND_Y, WORLD_H, WORLD_W, ducking, glide, newRun, press, release, setDown, start, step, type TrotEvent, type TrotState } from '../../../../shared/turkeytrot';
import { useTrotControls } from '../../turkeytrot/controls';
import { DAY, NIGHT, advanceFx, draw, drawFarm, drawFred, freshFx, puff, shadow } from '../../turkeytrot/draw';
import { TrotButtons } from '../../turkeytrot/parts';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, useBoxSize, type ScoreFieldProps, type ScoreRunProps } from '../kits/race';
import { inkOn } from '../props';
import { gridFit } from './field-layout';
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
  /** Hit: its time into the run then, and the farm as it was then (its lane stops there). */
  outAt: number | null;
  farm: TrotState | null;
}

/** The farm `ms` into the run: where a turkey that was hit then went down. */
function farmAt(seed: number, ms: number): TrotState {
  const s = newRun(seed);
  glide(s, ms);
  return s;
}

/**
 * What a lane shows of the farm: all of it across, and from just over the top of the
 * highest jump down into the track (the sky above it is empty).
 */
const LANE_TOP = 96;
const LANE_BOTTOM = 286;
const LANE_ASPECT = WORLD_W / (LANE_BOTTOM - LANE_TOP);

const rem = () => (typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);

/**
 * The race on the TV: everyone runs the same farm at the same speed, so each turkey has a
 * lane of its own, one strip each, labelled with its player's face and name in their
 * team's color: every jump and every fall is plain to see. The farm comes from the seed,
 * scrolled to the time into the run the phones say (`paceOf`), each turkey a little ahead
 * or behind by how far its own run is from that. A turkey that's hit stays down in its
 * lane, which stops where it fell.
 */
function Field({ view, stream, players, colors, people }: ScoreFieldProps) {
  const [box, size] = useBoxSize<HTMLDivElement>();
  const lanes = useRef(new Map<string, HTMLCanvasElement>());
  // GO on this page's clock: time's up is the run's length after it.
  const goAt = useMemo(() => screenNow() + view.endsIn - view.runMs, [view]);
  const live = useRef({ view, goAt, players, colors });
  live.current = { view, goAt, players, colors };
  const runners = useRef(new Map<string, Runner>());
  const px = useMemo(() => rem(), [size]);
  const gap = Math.round(px * 0.6);
  // In one column, or two or three side by side when that makes each lane bigger.
  const { cols, width: laneW } = gridFit(players.length, size.w, size.h, { aspect: LANE_ASPECT, gap, most: 3 });
  const laneH = Math.floor(laneW / LANE_ASPECT);
  const out = new Set(view.scores.filter((r) => r.finished !== null && r.finished < view.runMs).map((r) => r.seat));

  useEffect(() => {
    if (!stream) return;
    return stream.listen((from, raw) => {
      if (!from || !Array.isArray(raw)) return;
      const [y, how, t] = raw as TrotAt;
      if (typeof y !== 'number' || typeof how !== 'number' || typeof t !== 'number') return;
      const r = runners.current.get(from);
      const heard = screenPerf();
      if (!r) runners.current.set(from, { y, to: y, how, t, heard, outAt: null, farm: null });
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
    const bg = document.createElement('canvas');
    // Lanes of turkeys that are down, drawn at the size they are: nothing changes there.
    const still = new WeakMap<HTMLCanvasElement, string>();
    const frame = () => {
      // The screens' clock: the field holds while the party's host has the game paused.
      const now = screenPerf();
      const { view: v, goAt: go, players: who, colors: tint } = live.current;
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
      const out = new Set(v.scores.filter((r) => r.finished !== null && r.finished < v.runMs).map((r) => r.seat));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      // Everyone still running is on the same farm at the same moment: it's drawn once a
      // frame, and each of their lanes copies it and adds its turkey.
      let shared: string | null = null;
      who.forEach((k, i) => {
        const el = lanes.current.get(k);
        const c = el?.getContext('2d');
        if (!el || !c || !el.clientWidth) return;
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
          el.width = Math.round(w * dpr);
          el.height = Math.round(h * dpr);
        }
        const size = `${el.width}x${el.height}`;
        const scale = (dpr * w) / WORLD_W;
        let r = runners.current.get(k);
        if (!r) {
          r = { y: 0, to: 0, how: 0, t: 0, heard: now, quiet: true, outAt: null, farm: null };
          if (v.phase === 'play' && sinceGo > 400) runners.current.set(k, r);
        }
        // The view says they're out before the stream did: down where the farm is now.
        if (out.has(k) && r.outAt === null) r.outAt = Math.max(0, Math.min(f.t, r.t || f.t));
        const gone = r.outAt !== null;
        let x = FRED_X;
        if (gone) {
          // Down where he fell: his lane's farm stops there, and once he's down it stays as it is.
          if (r.y === 0 && still.get(el) === size) return;
          r.farm ??= farmAt(v.seed, r.outAt!);
          r.y = Math.max(0, r.y - dt * 220);
          if (r.y === 0) still.set(el, size);
          c.setTransform(scale, 0, 0, scale, 0, -LANE_TOP * scale);
          drawFarm(c, r.farm, DAY);
        } else {
          // Where its run is against the farm's: a phone a little behind runs a little
          // further back, so it's where it really is among the bales.
          x += r.quiet ? 0 : Math.max(-40, Math.min(40, ((timeOf({ t: r.t, heard: r.heard, out: false }, now) - f.t) * f.speed) / 1000));
          r.y += (r.to - r.y) * Math.min(1, dt * 16);
          if (shared !== size) {
            if (bg.width !== el.width || bg.height !== el.height) [bg.width, bg.height] = [el.width, el.height];
            const b = bg.getContext('2d')!;
            b.setTransform(scale, 0, 0, scale, 0, -LANE_TOP * scale);
            drawFarm(b, f, DAY);
            shared = size;
          }
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.drawImage(bg, 0, 0);
          c.setTransform(scale, 0, 0, scale, 0, -LANE_TOP * scale);
        }
        const color = tint?.[k] ?? '#64748b';
        shadow(c, x, 30, r.y);
        // A ring of the team's color on the ground under him.
        c.beginPath();
        c.ellipse(x, GROUND_Y + 3, 17, 5, 0, 0, Math.PI * 2);
        c.lineWidth = 3;
        c.strokeStyle = color;
        c.stroke();
        const low = !gone && (r.how & DUCK) !== 0;
        drawFred(c, x, GROUND_Y + 1, { y: r.y, ducking: low, airborne: !gone && (r.how & AIR) !== 0, hurt: gone, stride: stride + i * 0.7, squash: 0, idle: v.phase === 'play' ? 0 : now, blink: false });
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={box} className="flex size-full items-center justify-center" role="img" aria-label="Everyone's turkey running the same farm, each in a lane of their own">
      {laneH > 0 && (
        <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, ${laneW}px)`, gap: `${gap}px` }}>
          {players.map((k) => {
            const color = colors?.[k] ?? '#64748b';
            const gone = out.has(k) || runners.current.get(k)?.outAt != null;
            const name = firstName(people[k]?.name ?? 'Someone');
            // The label sits in the lane's sky, top right, where nothing on the course reaches.
            const tag = Math.max(px * 1.6, Math.min(laneH * 0.24, px * 2.6));
            return (
              <div key={k} className={cn('relative transition-opacity duration-500', gone && 'opacity-60')} style={{ width: `${laneW}px`, height: `${laneH}px` }}>
                <canvas
                  ref={(el) => {
                    if (el) lanes.current.set(k, el);
                    else lanes.current.delete(k);
                  }}
                  className="block size-full rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.8)]"
                />
                <div className="pointer-events-none absolute inset-0 rounded-2xl border-4" style={{ borderColor: color }} />
                <div
                  className="absolute top-2 right-2 flex max-w-[70%] items-center gap-2 rounded-full py-0.5 pr-3 pl-0.5 shadow-md"
                  style={{ background: color, color: inkOn(color), height: `${tag}px` }}
                >
                  <span className="block shrink-0 rounded-full ring-2 ring-white/70" style={{ width: `${tag - 4}px`, height: `${tag - 4}px` }}>
                    <Avatar name={name} src={people[k]?.picture ?? null} className="size-full" />
                  </span>
                  <span className="font-heading truncate font-bold" style={{ fontSize: `${tag * 0.55}px` }}>{name}</span>
                  {gone && <span className="shrink-0 rounded-full bg-black/35 px-2 font-bold tracking-wide text-white uppercase" style={{ fontSize: `${tag * 0.38}px` }}>Out</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default scoreRaceScreens({ Run, Field, unit: 'metres', clock: false, pack: true });
