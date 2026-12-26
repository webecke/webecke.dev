/**
 * Buzzy Bee Race on the phones (shared/quest/minigames/buzzybee.ts): Buzzy Bee's own rules
 * (shared/buzzybee.ts) and drawing (src/games/buzzybee/draw.ts), from the race's seed, so
 * everyone flies the same meadow. One life: a bump and you're out (the race kit drops you
 * down the TV's list, and the last bee flying wins). No sound.
 *
 * Every bee takes off at GO (the first flap is free), so they're all in one meadow at the
 * same moment, and each phone streams where its bee is (`BeeAt`). The TV (`Field`) draws
 * that meadow from the seed, at the time into the run the phones say (`paceOf`), with
 * everyone's bee on it. The race's meadow ramps up from trunk 25 (`BUZZYBEE_OPTIONS`).
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { BEE_RY, BEE_X, GRAVITY, GROUND_Y, MAX_FALL, WORLD_H, WORLD_W, flap, glide, newRun, scrollSpeed, step, type BeeEvent, type BeeState } from '../../../../shared/buzzybee';
import { BUZZYBEE_OPTIONS } from '../../../../shared/quest/minigames/buzzybee';
import { useKeys } from '../../arcade/Arcade';
import { DAY, NIGHT, advanceFx, draw, drawBee, drawMeadow, freshFx, puff } from '../../buzzybee/draw';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, type ScoreFieldProps, type ScoreRunProps } from '../kits/race';
import { inkOn } from '../props';
import { paceOf, timeOf } from './pace';
import { screenNow, screenPerf } from '../../../party/clock';

/** What a phone streams, about 12 times a second: its bee's height, tilt and time into the run, and 1 once it's bumped. */
type BeeAt = [y: number, angle: number, t: number, out?: 1];

const STREAM_MS = 80;
/** A phone this far past GO when its run starts joined late, and catches up. */
const LATE_MS = 1_000;

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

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

/**
 * The race on the TV: the meadow the phones fly, from the seed, scrolled to the time since
 * GO, and everyone's bee in it, ringed and named in their team's color. A bee that bumps
 * tumbles to the grass and drifts away behind.
 */
function Field({ view, stream, players, colors, people }: ScoreFieldProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // GO on this page's clock: time's up is the run's length after it.
  const goAt = useMemo(() => screenNow() + view.endsIn - view.runMs, [view]);
  const live = useRef({ view, goAt, players, colors, people });
  live.current = { view, goAt, players, colors, people };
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
    let wing = 0;
    const frame = () => {
      // The screens' clock: the field holds while the party's host has the game paused.
      const now = screenPerf();
      const { view: v, goAt: go, players: who, colors: tint, people: names } = live.current;
      const dt = prev === null ? 0 : Math.min(0.05, (now - prev) / 1000);
      prev = now;
      wing += dt * 26;
      if (!meadow || meadowSeed !== v.seed) {
        meadowSeed = v.seed;
        meadow = newRun(v.seed, BUZZYBEE_OPTIONS);
        flap(meadow);
        fliers.current.clear();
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
      if (el && c) {
        const w = el.clientWidth;
        const h = el.clientHeight;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
          el.width = Math.round(w * dpr);
          el.height = Math.round(h * dpr);
        }
        const k = w / WORLD_W;
        c.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
        drawMeadow(c, m, DAY);
        const out = new Set(v.scores.filter((r) => r.finished !== null && r.finished < v.runMs).map((r) => r.seat));
        // Bumped bees first, so those still flying are on top.
        const order = [...who].sort((a, b) => Number(!out.has(a) && fliers.current.get(a)?.outAt == null) - Number(!out.has(b) && fliers.current.get(b)?.outAt == null));
        const shown: { x: number; y: number; name: string; color: string; gone: boolean }[] = [];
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
            if (x < -40) return;
          }
          const color = tint?.[k2] ?? '#64748b';
          const gone = f.outAt !== null;
          c.save();
          c.globalAlpha = gone ? 0.75 : 1;
          // A ring in the team's color.
          c.beginPath();
          c.arc(x, f.y, 25, 0, Math.PI * 2);
          c.fillStyle = `${color}55`;
          c.fill();
          c.lineWidth = 3;
          c.strokeStyle = color;
          c.stroke();
          drawBee(c, x, f.y, f.angle, gone ? 0 : wing + i, 0, gone);
          c.restore();
          shown.push({ x, y: f.y, name: firstName(names[k2]?.name ?? 'Someone'), color, gone });
        });
        // Names behind the bees, nudged apart so bees flying close still read, each tied
        // to its bee by a thin line when it had to move.
        c.font = 'bold 13px system-ui, sans-serif';
        c.textBaseline = 'middle';
        const tags = shown.map((b) => ({ ...b, w: c.measureText(b.name).width + 12, at: b.y })).sort((a, b) => a.y - b.y);
        const H = 20;
        const GAP = 3;
        for (let j = 1; j < tags.length; j++) tags[j]!.at = Math.max(tags[j]!.at, tags[j - 1]!.at + H + GAP);
        const over = tags.length ? tags[tags.length - 1]!.at + H / 2 - (GROUND_Y - 4) : 0;
        if (over > 0) for (const t of tags) t.at -= over;
        for (let j = tags.length - 2; j >= 0; j--) tags[j]!.at = Math.min(tags[j]!.at, tags[j + 1]!.at - H - GAP);
        for (const t of tags) {
          // Behind the bee, or in front of it when there's no room behind.
          const behind = t.x - 32 - t.w >= 4;
          const left = behind ? t.x - 32 - t.w : t.x + 32;
          const right = behind ? left + t.w : left;
          c.save();
          c.globalAlpha = t.gone ? 0.6 : 1;
          if (Math.abs(t.at - t.y) > 2) {
            c.strokeStyle = t.color;
            c.lineWidth = 2;
            c.beginPath();
            c.moveTo(right, t.at);
            c.lineTo(behind ? t.x - 24 : t.x + 24, t.y);
            c.stroke();
          }
          c.fillStyle = t.color;
          c.beginPath();
          c.roundRect(left, t.at - H / 2, t.w, H, H / 2);
          c.fill();
          c.fillStyle = inkOn(t.color);
          c.fillText(t.name, left + 6, t.at + 0.5);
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
      className="block h-full rounded-3xl shadow-[0_20px_60px_-20px_rgb(0_0_0/0.8)]"
      style={{ aspectRatio: `${WORLD_W} / ${WORLD_H}` }}
      role="img"
      aria-label="Everyone's bee flying through the same meadow"
    />
  );
}

export default scoreRaceScreens({ Run, Field, unit: 'trunks', clock: false, pack: true });
