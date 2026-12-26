/**
 * Count the Flock on the TV and the phones (shared/quest/minigames/flock.ts), on the
 * watch kit's screens (`../kits/watch.tsx`).
 *
 * - **TV, the show:** a meadow at golden hour, and the round's flock bounding across it,
 *   each runner where `runnerAt` puts it at this moment of the show, so a TV that joins
 *   late joins in the right place. One frame loop moves them all with transforms (each
 *   runner its own layer), and swings their legs. People who reduce motion see them glide.
 * - **TV, after it:** the empty meadow and "How many goats?".
 * - **TV, the reveal:** the goats counted off one by one in the order they ran, the decoys
 *   set aside, then everyone's guesses on a number line with the right answer.
 * - **Phone:** a number field (the number keypad) with big − and + and Lock in. It gets
 *   only which kinds ran, never the runners, so it can't count them for you.
 */
import { Avatar, Button, cn } from '@webecke/ui';
import { Minus, Plus } from 'lucide-react';
import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { FLOCK_MAX, RUNNER_H, RUNNER_W, STAGE_H, STAGE_W, hopAt, runnerAt, type FlockClue, type FlockPlayerClue, type Runner, type RunnerKind } from '../../../../shared/quest/minigames/flock';
import { watchScreens, type AnswerProps, type ShowProps } from '../kits/watch';
import { screenNow, screenTimeout } from '../../../party/clock';
import { Critter } from './flock-art';
import { nameOf, type MinigameProps } from './types';

const CSS = `
.flk-cloud{animation:flk-drift 40s ease-in-out infinite alternate}
.flk-cloud.flk-b{animation-duration:55s;animation-delay:-20s}
@keyframes flk-drift{from{transform:translateX(-50px)}to{transform:translateX(60px)}}
.flk-pop{animation:flk-pop .38s cubic-bezier(.2,.9,.3,1.5) both;animation-delay:var(--d,0ms)}
@keyframes flk-pop{from{transform:scale(.3);opacity:0}}
.flk-in{animation:flk-in .5s cubic-bezier(.2,.8,.2,1) both;animation-delay:var(--d,0ms)}
@keyframes flk-in{from{transform:translateY(1.2rem);opacity:0}}
.flk-drop{animation:flk-drop .45s cubic-bezier(.3,1.4,.5,1) both;animation-delay:var(--d,0ms)}
@keyframes flk-drop{from{transform:translateY(-2.5rem);opacity:0}}
@media (prefers-reduced-motion:reduce){.flk-cloud,.flk-pop,.flk-in,.flk-drop{animation:none}}
`;

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** An element's size, kept up to date. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Which decoys ran this round, for the line under "Count the goats!". */
function decoyLine(kinds: Set<RunnerKind>) {
  const sheep = kinds.has('sheep');
  const dog = kinds.has('dog');
  return sheep && dog ? 'Not the sheep or the dog!' : sheep ? 'Not the sheep!' : dog ? 'Not the dog!' : null;
}

// ── The show ────────────────────────────────────────────────────────────────────────────

function Show({ clue, truth, answers, startAt, endAt, p }: ShowProps<FlockClue, number>) {
  if (truth !== null) return <Reveal clue={clue} truth={truth} answers={answers ?? []} p={p} />;
  return <Meadow clue={clue} startAt={startAt} endAt={endAt} />;
}

function Meadow({ clue, startAt, endAt }: { clue: FlockClue; startAt: number; endAt: number }) {
  const [box, size] = useSize<HTMLDivElement>();
  const w = Math.floor(Math.min(size.w, size.h * (STAGE_W / STAGE_H)));
  const h = Math.floor((w * STAGE_H) / STAGE_W);
  const [over, setOver] = useState(() => screenNow() >= endAt);
  useEffect(() => {
    const left = endAt - screenNow();
    if (left <= 0) return setOver(true);
    setOver(false);
    return screenTimeout(() => setOver(true), left);
  }, [endAt]);
  const line = decoyLine(new Set(clue.runners.map((r) => r.kind)));
  return (
    <div ref={box} className="absolute inset-0 flex items-center justify-center">
      <style>{CSS}</style>
      {w > 0 && (
        <div className="relative overflow-hidden rounded-[2rem] shadow-2xl ring-4 ring-white/10" style={{ width: w, height: h }}>
          <Scenery />
          {!over && <Flock runners={clue.runners} startAt={startAt} k={w / STAGE_W} />}
          {/* Sized to the meadow, so it fits beside the answers too. */}
          <div className="pointer-events-none absolute inset-x-0 top-[5%] flex flex-col items-center text-center leading-tight whitespace-nowrap text-white [text-shadow:0_4px_18px_rgb(30_20_60/0.55)]">
            <p key={over ? 'ask' : 'count'} className="flk-pop font-heading font-bold" style={{ fontSize: w * (over ? 0.07 : 0.06) }}>
              {over ? 'How many goats?' : 'Count the goats!'}
            </p>
            {line && (
              <p key={over ? 'ask-line' : 'line'} className="flk-in font-semibold" style={{ fontSize: w * 0.03, '--d': '150ms' } as CSSProperties}>
                {line}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** The flock on the move: each runner placed from the show's clock, every frame. */
const Flock = memo(function Flock({ runners, startAt, k }: { runners: Runner[]; startAt: number; k: number }) {
  const outer = useRef<(HTMLDivElement | null)[]>([]);
  const body = useRef<(HTMLDivElement | null)[]>([]);
  const shadow = useRef<(HTMLDivElement | null)[]>([]);
  const legs = useRef<(SVGGElement | null)[][]>([]);
  const start = useRef(startAt);
  start.current = startAt;

  useEffect(() => {
    const still = reduceMotion();
    let raf = 0;
    const last = Math.max(...runners.map((r) => r.start + r.dur));
    const frame = () => {
      const t = screenNow() - start.current;
      for (let i = 0; i < runners.length; i++) {
        const r = runners[i]!;
        const o = outer.current[i];
        if (!o) continue;
        const at = runnerAt(r, t);
        if (!at.on) {
          o.style.visibility = 'hidden';
          continue;
        }
        o.style.visibility = 'visible';
        o.style.transform = `translate3d(${((at.x - at.w / 2) * k).toFixed(1)}px,${((r.y - at.h) * k).toFixed(1)}px,0)`;
        if (still) continue;
        const { f, lift } = hopAt(r, t);
        const air = r.gait === 'bound' ? 0.72 : 0.6;
        const up = f < air;
        const a = f / air;
        // Nose up on the way up, down on the way down; a little squash on landing.
        const tilt = r.gait === 'bound' && up ? r.dir * (a - 0.5) * 22 : 0;
        const squash = up ? '' : ` scale(1.06,0.93)`;
        body.current[i]!.style.transform = `translate3d(0,${(-lift * k).toFixed(1)}px,0) rotate(${tilt.toFixed(1)}deg)${squash}`;
        const s = 1 - Math.min(0.55, lift / Math.max(1, 90 * r.z));
        shadow.current[i]!.style.transform = `scale(${s.toFixed(2)})`;
        // Legs: a bound reaches out in the air and gathers on the ground; a trot swings.
        let front: number, back: number, frontFar: number, backFar: number;
        if (r.gait === 'bound') {
          const reach = up ? Math.sin(Math.PI * a) : -0.35 * Math.sin((Math.PI * (f - air)) / (1 - air));
          front = -38 * reach;
          back = 38 * reach;
          frontFar = front * 0.8 - 6;
          backFar = back * 0.8 + 6;
        } else {
          const sw = Math.sin(2 * Math.PI * f);
          front = -26 * sw;
          back = 26 * sw;
          frontFar = -front;
          backFar = -back;
        }
        const g = legs.current[i]!;
        g[0]?.setAttribute('transform', `rotate(${backFar.toFixed(1)})`);
        g[1]?.setAttribute('transform', `rotate(${frontFar.toFixed(1)})`);
        g[2]?.setAttribute('transform', `rotate(${back.toFixed(1)})`);
        g[3]?.setAttribute('transform', `rotate(${front.toFixed(1)})`);
      }
      if (t < last + 200) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [runners, k]);

  return (
    <div className="absolute inset-0" aria-hidden>
      {runners.map((r, i) => {
        const w = RUNNER_W * r.z * k;
        const h = RUNNER_H * r.z * k;
        legs.current[i] ??= [];
        return (
          <div
            key={i}
            ref={(el) => void (outer.current[i] = el)}
            className="absolute top-0 left-0 will-change-transform"
            style={{ width: w, height: h, visibility: 'hidden', transform: 'translate3d(-9999px,0,0)' }}
          >
            <div ref={(el) => void (shadow.current[i] = el)} className="absolute left-[12%] h-[12%] w-[76%] rounded-[50%] bg-[#1f3a2a]/30" style={{ bottom: '-5%' }} />
            <div ref={(el) => void (body.current[i] = el)} className="absolute inset-0 origin-bottom will-change-transform">
              <Critter kind={r.kind} coat={r.coat} dir={r.dir} w={w} legs={[0, 1, 2, 3].map((j) => (el: SVGGElement | null) => void (legs.current[i]![j] = el))} />
            </div>
          </div>
        );
      })}
    </div>
  );
});

/** Clouds over far ridges, a fence, and the meadow: the same on every TV. */
const Scenery = memo(function Scenery() {
  const id = useId().replace(/:/g, '');
  const tufts = useMemo(() => {
    // A fixed scatter of grass tufts and flowers, low and quiet, so goats stand out.
    let a = 7;
    const rnd = () => ((a = (a * 16807) % 2147483647) - 1) / 2147483646;
    return Array.from({ length: 46 }, () => ({ x: Math.round(rnd() * STAGE_W), y: Math.round(360 + rnd() * 430), flower: rnd() < 0.4, hue: rnd() < 0.5 }));
  }, []);
  return (
    <svg viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} className="absolute inset-0 size-full" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5d5fa6" />
          <stop offset="0.45" stopColor="#c48dad" />
          <stop offset="0.8" stopColor="#f6ae7e" />
          <stop offset="1" stopColor="#ffd29a" />
        </linearGradient>
        <linearGradient id={`${id}grass`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b7c25c" />
          <stop offset="0.25" stopColor="#93bb50" />
          <stop offset="0.7" stopColor="#6aa947" />
          <stop offset="1" stopColor="#4e913e" />
        </linearGradient>
        <radialGradient id={`${id}sun`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fffbe0" />
          <stop offset="0.18" stopColor="#fff1b0" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#ffd27a" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffd27a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={STAGE_W} height="360" fill={`url(#${id}sky)`} />
      <circle cx="1270" cy="250" r="170" fill={`url(#${id}sun)`} />
      <g fill="#fff4e6" opacity="0.85">
        <g className="flk-cloud">
          <ellipse cx="300" cy="120" rx="110" ry="26" />
          <ellipse cx="350" cy="100" rx="60" ry="30" />
        </g>
        <g className="flk-cloud flk-b">
          <ellipse cx="1000" cy="80" rx="130" ry="24" />
          <ellipse cx="950" cy="64" rx="56" ry="26" />
        </g>
      </g>
      <path d="M0 260L130 190L250 240L380 160L520 235L660 180L800 245L930 170L1080 235L1220 185L1360 240L1480 190L1600 230V360H0z" fill="#b48cb4" />
      <path d="M380 160L345 179L372 182L398 172z M930 170L895 189L925 191L950 180z" fill="#fbeff0" />
      <path d="M0 290Q200 245 420 282T860 276T1280 272T1600 280V360H0z" fill="#8aa95a" />
      <rect y="310" width={STAGE_W} height={STAGE_H - 310} fill={`url(#${id}grass)`} />
      <path d="M0 318Q400 296 800 316T1600 312V340H0z" fill="#a9c25a" opacity="0.6" />
      {/* the fence along the back of the meadow */}
      <g fill="#8a5a3b" stroke="#5b3a28" strokeWidth="3">
        <rect x="-10" y="294" width="1620" height="8" rx="4" />
        <rect x="-10" y="313" width="1620" height="8" rx="4" />
        {Array.from({ length: 21 }, (_, i) => (
          <rect key={i} x={i * 80 - 5} y="282" width="11" height="48" rx="3" />
        ))}
      </g>
      <g>
        {tufts.map((t, i) =>
          t.flower ? (
            <g key={i}>
              <circle cx={t.x} cy={t.y} r="5" fill={t.hue ? '#fff6d8' : '#ffd166'} opacity="0.85" />
              <circle cx={t.x} cy={t.y} r="2" fill="#e09f3e" />
            </g>
          ) : (
            <path key={i} d={`M${t.x - 10} ${t.y}q4 -16 6 -2q4 -18 6 0q4 -14 8 2z`} fill="#4f8f3a" opacity="0.55" />
          ),
        )}
      </g>
    </svg>
  );
});

// ── The reveal ──────────────────────────────────────────────────────────────────────────

/** The root font size: the TV grows it with the screen (`data-tv`). */
const remPx = () => (typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);

function Reveal({ clue, truth, answers, p }: { clue: FlockClue; truth: number; answers: { seat: string; answer: unknown; points: number }[]; p: MinigameProps }) {
  // In the order they ran: the count goes the way people counted.
  const ran = useMemo(() => [...clue.runners].sort((a, b) => a.start - b.start), [clue]);
  const goats = ran.filter((r) => r.kind === 'goat');
  const decoys = ran.filter((r) => r.kind !== 'goat');
  const step = Math.min(130, Math.round(2_200 / Math.max(1, goats.length)));
  const counted = goats.length * step + 250;
  const rem = remPx();
  const cell = (goats.length <= 10 ? 5 : goats.length <= 18 ? 4.4 : 4) * rem;
  return (
    <div className="absolute inset-0 flex flex-col gap-4">
      <style>{CSS}</style>
      <div className="flex shrink-0 flex-col items-center gap-2 rounded-[2rem] bg-linear-to-b from-[#9cc155] to-[#4e913e] px-4 pt-3 pb-4 ring-4 ring-white/10">
        <ol className="flex flex-wrap justify-center gap-y-1" aria-label={`${truth} goats`}>
          {goats.map((r, i) => {
            const d = { '--d': `${i * step}ms` } as CSSProperties;
            return (
              <li key={i} className="flex flex-col items-center" style={{ width: cell }}>
                <span className="flk-pop font-heading relative z-10 flex size-10 items-center justify-center rounded-full bg-(--brand-accent) text-xl font-bold text-slate-950 tabular-nums shadow-md ring-2 ring-white/80" style={d}>
                  {i + 1}
                </span>
                <span className="flk-pop -mt-2" style={d}>
                  <Critter kind="goat" coat={r.coat} dir={1} w={cell * 0.86} />
                </span>
              </li>
            );
          })}
        </ol>
        {decoys.length > 0 && (
          <div className="flk-in flex items-center gap-2 rounded-full bg-slate-950/40 py-1 pr-3 pl-5 text-xl font-semibold text-white" style={{ '--d': `${counted}ms` } as CSSProperties}>
            <span className="mr-1">Not goats:</span>
            {decoys.map((r, i) => (
              <Critter key={i} kind={r.kind} dir={1} w={2.6 * rem} />
            ))}
          </div>
        )}
      </div>
      <NumberLine truth={truth} answers={answers} p={p} delay={counted + 150} />
    </div>
  );
}

/** A tick every 1, 2, 5, 10… so there are no more than about 12. */
function tickStep(span: number) {
  for (const s of [1, 2, 5, 10, 20, 25, 50, 100]) if (span / s <= 12) return s;
  return 200;
}

/** Everyone's guess on a line, faces stacked where they're close, and the right answer in gold. */
function NumberLine({ truth, answers, p, delay }: { truth: number; answers: { seat: string; answer: unknown; points: number }[]; p: MinigameProps; delay: number }) {
  const [box, size] = useSize<HTMLDivElement>();
  const guesses = answers.filter((a): a is { seat: string; answer: number; points: number } => typeof a.answer === 'number');
  const values = [truth, ...guesses.map((g) => g.answer)];
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < 10) {
    lo = Math.max(0, Math.round((lo + hi) / 2) - 5);
    hi = lo + 10;
  }
  const pad = (hi - lo) * 0.04;
  const x = (v: number) => ((v - lo + pad) / (hi - lo + 2 * pad)) * size.w;
  const tick = tickStep(hi - lo);
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / tick) * tick; v <= hi; v += tick) ticks.push(v);

  const rem = remPx();
  const n = guesses.length;
  const face = (n <= 8 ? 3.5 : n <= 14 ? 2.9 : 2.4) * rem;
  const placed: { g: (typeof guesses)[number]; row: number; px: number }[] = [];
  for (const g of [...guesses].sort((a, b) => a.answer - b.answer || b.points - a.points)) {
    const px = x(g.answer);
    let row = 0;
    while (placed.some((q) => q.row === row && Math.abs(q.px - px) < face * 0.95)) row++;
    placed.push({ g, row, px });
  }
  const rows = Math.max(1, ...placed.map((q) => q.row + 1));
  const axis = 3.4 * rem;
  const base = axis + 0.5 * rem;
  const rise = Math.max(face * 0.35, Math.min(face * 1.04, (size.h - base - face) / Math.max(1, rows - 1)));
  const gold = { left: x(truth) };

  return (
    <div className="flk-in relative min-h-0 flex-1 rounded-[2rem] bg-slate-900/85 ring-4 ring-white/10" style={{ '--d': `${delay}ms` } as CSSProperties}>
      <div ref={box} className="absolute inset-x-10 top-4 bottom-1">
        {size.w > 0 && (
          <>
            {/* The right answer: a gold post the whole way up, behind the faces. */}
            <span className="absolute top-0 w-2 -translate-x-1/2 rounded-t-full bg-(--brand-accent) opacity-90 shadow-[0_0_22px_var(--brand-accent)]" style={{ ...gold, bottom: axis }} />
            <div className="absolute inset-x-0 h-1.5 -translate-y-1/2 rounded-full bg-white/60" style={{ bottom: axis }} />
            {ticks.map((v) => (
              <div key={v}>
                <span className="absolute h-4 w-1 -translate-x-1/2 translate-y-1/2 rounded bg-white/60" style={{ left: x(v), bottom: axis }} />
                {Math.abs(x(v) - x(truth)) > 3.6 * rem && (
                  <span className="absolute -translate-x-1/2 text-2xl font-semibold text-white/75 tabular-nums" style={{ left: x(v), bottom: 0.3 * rem }}>
                    {v}
                  </span>
                )}
              </div>
            ))}
            <span className="flk-pop font-heading absolute -translate-x-1/2 rounded-xl bg-(--brand-accent) px-3 text-3xl leading-snug font-bold text-slate-950 tabular-nums shadow-lg" style={{ ...gold, bottom: 0.15 * rem, '--d': `${delay + 200}ms` } as CSSProperties}>
              {truth}
            </span>
            {placed.map(({ g, row, px }, i) => (
              <div
                key={g.seat}
                className="flk-drop absolute -translate-x-1/2"
                style={{ left: px, bottom: base + row * rise, zIndex: 10 + row, '--d': `${delay + 350 + i * 50}ms` } as CSSProperties}
                title={`${nameOf(p, g.seat)}: ${g.answer}`}
              >
                <span
                  className={cn('block rounded-full p-[0.2rem] shadow-lg', g.answer === truth && 'ring-4 ring-(--brand-accent)')}
                  style={{ background: p.colors?.[g.seat] ?? '#64748b', width: face, height: face }}
                >
                  <Avatar name={nameOf(p, g.seat)} src={p.people[g.seat]?.picture ?? null} className="size-full" />
                </span>
              </div>
            ))}
            {n === 0 && <p className="absolute inset-x-0 top-1/4 text-center text-3xl font-semibold text-white/70">No guesses this round</p>}
          </>
        )}
      </div>
    </div>
  );
}

// ── The phone ───────────────────────────────────────────────────────────────────────────

function Answer({ clue, open, answer }: AnswerProps<FlockPlayerClue>) {
  const [text, setText] = useState('');
  const n = text === '' ? null : Math.min(FLOCK_MAX, Number(text));
  const line = decoyLine(new Set(clue.kinds));
  const id = useId();
  const nudge = (by: number) => setText(String(Math.max(0, Math.min(FLOCK_MAX, (n ?? (by > 0 ? 0 : 1)) + by))));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (n !== null && open) answer(n);
  };
  const big = 'size-20 shrink-0 rounded-2xl text-foreground [&_svg]:size-9';
  return (
    <form onSubmit={submit} className="flex flex-col items-center gap-5">
      <label htmlFor={id} className="text-center">
        <span className="font-heading block text-3xl font-bold">How many goats?</span>
        {line && <span className="text-muted-foreground block text-lg">{line}</span>}
      </label>
      <div className="flex items-center gap-3">
        <Button type="button" variant="outline" className={big} aria-label="One fewer" disabled={!open || n === 0} onClick={() => nudge(-1)}>
          <Minus strokeWidth={3} aria-hidden />
        </Button>
        <input
          id={id}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={3}
          placeholder="?"
          value={text}
          disabled={!open}
          onChange={(e) => setText(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 3))}
          className="font-heading border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-20 w-32 rounded-2xl border-2 text-center text-5xl font-bold tabular-nums outline-none placeholder:opacity-40 focus-visible:ring-4"
        />
        <Button type="button" variant="outline" className={big} aria-label="One more" disabled={!open || n === FLOCK_MAX} onClick={() => nudge(1)}>
          <Plus strokeWidth={3} aria-hidden />
        </Button>
      </div>
      <Button type="submit" size="lg" disabled={!open || n === null} className="h-16 w-full max-w-xs rounded-2xl text-2xl font-bold">
        Lock in
      </Button>
    </form>
  );
}

export default watchScreens<FlockClue, number, FlockPlayerClue>({
  Show,
  Answer,
  label: (a) => (typeof a === 'number' ? String(a) : '—'),
  truthLabel: (t) => `${t} goat${t === 1 ? '' : 's'}`,
  mine: (a) => `You said ${typeof a === 'number' ? a : '—'}`,
});
