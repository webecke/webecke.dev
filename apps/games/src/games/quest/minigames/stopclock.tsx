/**
 * Stop the Clock on the TV and the phones (shared/quest/minigames/stopclock.ts), on the
 * watch kit's screens (`../kits/watch.tsx`).
 *
 * - **TV:** each show opens with "Hold your button!", then Ready, Set, Go (a tick on each,
 *   higher on Go), beside the stopwatch at 0.00, and everyone's face lit as their phone's
 *   button goes down (phones stream it: `{ r: round, h: 1 }`, again every second, so a TV
 *   that joins late catches up). On Go the stopwatch counts up beside the target. After 3
 *   seconds its digits and hand fade away and a "?" takes their place; faces get a check as
 *   they let go. At the reveal the stopwatch runs up to the target, and a timeline around
 *   it shows where everyone let go: a needle sweeps across, dropping each face where they
 *   let go, and the closest gets a crown.
 * - **Phone:** one big button. "Hold the button now!" until it's held, Ready, Set and Go in
 *   step with the TV, then let go on the target (Space or Enter on a keyboard). The phone
 *   times it on its own clock from Go. Letting go before Go, or while the digits show, asks
 *   you to hold again; pressing after Go is fine, and still counts from Go.
 */
import { Avatar, cn } from '@webecke/ui';
import { Check, Crown, Hand } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { WatchView } from '../../../../shared/quest/kits/watch';
import { CLOCK_BEAT_MS, CLOCK_GO_MS, CLOCK_POINTS, clockGap, clockLetGo, clockStage, type ClockQuestion, type ClockStage } from '../../../../shared/quest/minigames/stopclock';
import { useInPractice } from '../kits/practice';
import { watchScreens, type AnswerProps, type ShowProps } from '../kits/watch';
import { screenNow, useScreenNow } from '../../../party/clock';
import type { StreamPort } from '../../../party/stream';
import { playNote } from '../sound';
import { nameOf, type MinigameProps } from './types';

/** How long the digits take to fade out once they start. */
const FADE_MS = 700;
/** The reveal: the stopwatch runs up to the target, and the needle sweeps the timeline. */
const RUN_UP_MS = 900;
const SWEEP_START_S = 0.5;
const SWEEP_S = 1.8;

/** "9.87": seconds, two places, never rounded up past what the clock has reached. */
const clockText = (ms: number) => (Math.floor(Math.max(0, ms) / 10) / 100).toFixed(2);
/** A gap from `clockGap` (whole hundredths): "+0.12", "−0.30" or "0.00". */
function gapText(ms: number): string {
  const s = Math.round(ms / 10) / 100;
  return s === 0 ? '0.00' : `${s > 0 ? '+' : '−'}${Math.abs(s).toFixed(2)}`;
}

/** The earliest start this page has seen this round: the view that came quickest. */
function useSteadyStart(startAt: number, round: number) {
  const r = useRef({ round, at: startAt });
  if (r.current.round !== round) r.current = { round, at: startAt };
  else if (startAt < r.current.at) r.current.at = startAt;
  return r.current.at;
}

/** This page's clock (the screens', which holds while the game is paused), every frame while `on`. */
function useFrameNow(on: boolean) {
  const [now, setNow] = useState(screenNow);
  useEffect(() => {
    if (!on) return;
    let id = requestAnimationFrame(function tick() {
      setNow(screenNow());
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [on]);
  return now;
}

/** A phone's button, up or down, as it streams it to the TVs. */
interface HoldNote {
  r: number;
  h: 0 | 1;
}
/** A phone says it again this often while it's in the show, so a TV that joins late knows. */
const HOLD_EVERY_MS = 1_000;
/** A TV that hears nothing from a phone for this long counts it as not holding. */
const HOLD_STALE_MS = 2_500;

/** Who's holding their button this round, as their phones stream it, for the TV. */
function useHolding(stream: StreamPort | undefined, round: number) {
  const [heard, setHeard] = useState<{ round: number; seats: Map<string, { h: boolean; at: number }> }>(() => ({ round, seats: new Map() }));
  useEffect(() => {
    if (!stream) return;
    return stream.listen((from, m) => {
      const o = m as Partial<HoldNote> | null;
      if (from === null || o?.r !== round || (o.h !== 0 && o.h !== 1)) return;
      setHeard((x) => {
        const seats = new Map(x.round === round ? x.seats : []);
        seats.set(from, { h: o.h === 1, at: performance.now() });
        return { round, seats };
      });
    });
  }, [stream, round]);
  return (seat: string) => {
    const s = heard.round === round ? heard.seats.get(seat) : undefined;
    return !!s && s.h && performance.now() - s.at < HOLD_STALE_MS;
  };
}

/** The TV's tick on Ready and Set, and a higher note on Go, as each comes (not one a TV joins halfway through). */
function useCountInSound(stage: ClockStage, into: number, goAt: number, round: number) {
  const practice = useInPractice();
  const played = useRef<string | null>(null);
  useEffect(() => {
    if (practice || stage === 'hold' || stage === 'run') return;
    const key = `${round}:${stage}`;
    if (played.current === key) return;
    played.current = key;
    const since = into - (goAt - (stage === 'ready' ? 2 : stage === 'set' ? 1 : 0) * CLOCK_BEAT_MS);
    if (since > 250) return;
    if (stage === 'go') playNote(1318.5, 0.4, { gain: 0.2 });
    else playNote(659.3, 0.14);
    // Only a new stage plays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, round]);
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------------------------------------------------------------- the stopwatch */

interface WatchFace {
  /** How far round to the target, 0 to 1. */
  frac: number;
  /** Whole seconds in the target, for the ticks. */
  seconds: number;
  digits: string;
  /** The digits and hand: 1 shown, 0 gone. */
  seen: number;
  /** At the reveal: lit gold. */
  done?: boolean;
  className?: string;
}

/** A stopwatch drawn in code: the crown, a steel case, a face with a tick a second, the arc to the target, the hand, the digits. */
function Stopwatch({ frac, seconds, digits, seen, done, className }: WatchFace) {
  const cx = 100;
  const cy = 132;
  const ticks = [];
  const n = seconds * 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const major = i % 4 === 0;
    const r1 = 79;
    const r2 = major ? 69 : 74;
    ticks.push(
      <line
        key={i}
        x1={cx + Math.sin(a) * r1}
        y1={cy - Math.cos(a) * r1}
        x2={cx + Math.sin(a) * r2}
        y2={cy - Math.cos(a) * r2}
        stroke="#fff"
        strokeOpacity={major ? 0.6 : 0.25}
        strokeWidth={major ? 2.4 : 1.2}
        strokeLinecap="round"
      />,
    );
  }
  const hand = Math.min(1, frac) * 360;
  const gold = 'var(--brand-accent, #f5c451)';
  return (
    <svg viewBox="0 0 200 240" className={className} role="img" aria-label={seen > 0.5 ? `Stopwatch at ${digits} seconds` : 'Stopwatch, its time hidden'}>
      <defs>
        <linearGradient id="sc-case" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f1f5f9" />
          <stop offset="0.45" stopColor="#94a3b8" />
          <stop offset="1" stopColor="#334155" />
        </linearGradient>
        <radialGradient id="sc-face" cx="0.5" cy="0.4" r="0.65">
          <stop offset="0" stopColor="#24324d" />
          <stop offset="1" stopColor="#070c18" />
        </radialGradient>
        <filter id="sc-blur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id="sc-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <clipPath id="sc-clip">
          <circle cx={cx} cy={cy} r="80" />
        </clipPath>
      </defs>
      {/* The crown and the two side buttons. */}
      <rect x="88" y="20" width="24" height="22" rx="3" fill="url(#sc-case)" />
      <rect x="76" y="6" width="48" height="18" rx="8" fill="url(#sc-case)" stroke="#1e293b" strokeWidth="1.5" />
      <g transform={`rotate(-42 ${cx} ${cy})`}>
        <rect x="92" y="28" width="16" height="16" rx="3" fill="url(#sc-case)" />
      </g>
      <g transform={`rotate(42 ${cx} ${cy})`}>
        <rect x="92" y="28" width="16" height="16" rx="3" fill="url(#sc-case)" />
      </g>
      {/* The case and the face. */}
      <circle cx={cx} cy={cy} r="96" fill="url(#sc-case)" stroke="#0f172a" strokeWidth="2" />
      <circle cx={cx} cy={cy} r="86" fill="#0f172a" />
      <circle cx={cx} cy={cy} r="82" fill="url(#sc-face)" />
      {done && <circle cx={cx} cy={cy} r="91" fill="none" stroke={gold} strokeWidth="4" filter="url(#sc-glow)" />}
      {/* Mist that drifts in once the time is hidden: too slow to count by. */}
      <g clipPath="url(#sc-clip)" opacity={(1 - seen) * 0.9}>
        <g className="quest-sc-fog">
          <circle cx="70" cy="110" r="34" fill="#7c8cff" opacity="0.35" filter="url(#sc-blur)" />
          <circle cx="135" cy="150" r="40" fill="#c084fc" opacity="0.3" filter="url(#sc-blur)" />
          <circle cx="110" cy="95" r="26" fill="#38bdf8" opacity="0.25" filter="url(#sc-blur)" />
        </g>
      </g>
      {ticks}
      {/* The target, at the top. */}
      <path d={`M ${cx - 6} ${cy - 92} L ${cx + 6} ${cy - 92} L ${cx} ${cy - 82} Z`} fill={gold} />
      {/* The arc round to the target, and the hand. */}
      <g opacity={done ? 1 : seen}>
        <circle
          cx={cx}
          cy={cy}
          r="84"
          fill="none"
          stroke={gold}
          strokeWidth="4.5"
          pathLength={1}
          strokeDasharray={`${Math.min(1, frac)} 1`}
          strokeLinecap="round"
          transform={`rotate(-90 ${cx} ${cy})`}
        />
        <g transform={`rotate(${hand} ${cx} ${cy})`}>
          <line x1={cx} y1={cy + 14} x2={cx} y2={cy - 74} stroke={done ? gold : '#fb7185'} strokeWidth="3" strokeLinecap="round" />
          <circle cx={cx} cy={cy - 74} r="3.2" fill={done ? gold : '#fb7185'} />
        </g>
      </g>
      <circle cx={cx} cy={cy} r="5.5" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.5" />
      {/* The digits, under the hand's cap. */}
      <text
        x={cx}
        y={cy + 44}
        textAnchor="middle"
        className="font-heading"
        fontSize="40"
        fontWeight="700"
        fill={done ? gold : '#fff'}
        style={{
          fontVariantNumeric: 'tabular-nums',
          opacity: seen,
          filter: seen < 1 ? `blur(${(1 - seen) * 6}px)` : undefined,
        }}
      >
        {digits}
      </text>
      {seen < 1 && (
        <text x={cx} y={cy + 52} textAnchor="middle" className="font-heading" fontSize="62" fontWeight="700" fill={gold} style={{ opacity: 1 - seen }}>
          ?
        </text>
      )}
    </svg>
  );
}

/* ---------------------------------------------------------------- the TV */

function ClockShow({ clue, truth, answers, startAt, endAt, round, stream, p }: ShowProps<ClockQuestion, number>) {
  const start = useSteadyStart(startAt, round);
  if (truth !== null) return <ClockReveal clue={clue} truth={truth} answers={answers ?? []} p={p} />;
  return <ClockLive clue={clue} start={start} endAt={endAt} round={round} stream={stream} p={p} />;
}

const LEAD_WORD: Record<'ready' | 'set', string> = { ready: 'Ready…', set: 'Set…' };

/**
 * The show: "Hold your button!", Ready, Set, Go beside the stopwatch at 0.00; then the
 * stopwatch counting up from Go beside the target, then the time hidden. Everyone's face
 * beside it, lit while they hold and checked once they've let go.
 */
function ClockLive({ clue, start, endAt, round, stream, p }: { clue: ClockQuestion; start: number; endAt: number; round: number; stream?: StreamPort; p: MinigameProps }) {
  const now = useFrameNow(true);
  const into = now - start;
  const stage = clockStage(clue, into);
  const lead = stage === 'hold' || stage === 'ready' || stage === 'set';
  const ms = Math.max(0, into - clue.goAt);
  const seen = ms < clue.fadeAt ? 1 : Math.max(0, 1 - (ms - clue.fadeAt) / FADE_MS);
  const over = now >= endAt;
  const target = clockText(clue.target);
  const holding = useHolding(stream, round);
  useCountInSound(stage, into, clue.goAt, round);
  const targetLine = (
    <p className="text-3xl font-semibold opacity-80">
      Let go at <span className="font-heading quest-gold-text text-5xl font-bold tabular-nums">{target}</span> seconds
    </p>
  );
  return (
    <div className="absolute inset-0 flex items-center gap-8">
      <div className="flex h-full min-w-0 flex-1 items-center justify-center gap-[4%]">
        <Stopwatch frac={ms / clue.target} seconds={clue.target / 1000} digits={clockText(ms)} seen={seen} className="h-full max-h-[30rem] min-h-0 shrink drop-shadow-2xl" />
        <div className="flex w-[27rem] shrink-0 flex-col items-center gap-2 text-center" role="status">
          {stage === 'hold' ? (
            <>
              <p key="hold" className="quest-qd-pop font-heading text-7xl leading-none font-bold text-balance">
                Hold your button!
              </p>
              <p className="mt-4 text-3xl font-semibold opacity-80">Then Ready, Set, Go…</p>
              {targetLine}
            </>
          ) : stage === 'ready' || stage === 'set' ? (
            <>
              <p key={stage} className="quest-qd-pop font-heading text-[7rem] leading-none font-bold">
                {LEAD_WORD[stage]}
              </p>
              <p className="mt-4 text-3xl font-semibold opacity-80">Keep holding!</p>
              {targetLine}
            </>
          ) : stage === 'go' ? (
            <>
              <p key="go" className="quest-qd-pop font-heading text-[9rem] leading-none font-bold text-emerald-400">
                Go!
              </p>
              {targetLine}
            </>
          ) : (
            <>
              <p className="text-4xl font-semibold opacity-80">Let go at</p>
              <p className="font-heading quest-gold-text text-[9rem] leading-none font-bold tabular-nums">{target}</p>
              <p className="text-3xl font-semibold opacity-80">seconds</p>
              <p
                key={over ? 'over' : seen > 0 ? 'watch' : 'feel'}
                className={cn('quest-qd-pop mt-8 rounded-full px-7 py-3 text-3xl font-bold', over ? 'bg-rose-500 text-white' : seen > 0 ? 'bg-white/10' : 'bg-(--brand-accent) text-slate-950')}
              >
                {over ? 'Time!' : seen > 0 ? 'Watch it count…' : 'Now feel it…'}
              </p>
            </>
          )}
        </div>
      </div>
      <Holders p={p} holding={holding} lead={lead} />
    </div>
  );
}

/** Everyone's face beside the show: lit while their button's down, a check once they've let go. */
function Holders({ p, holding, lead }: { p: MinigameProps; holding: (seat: string) => boolean; lead: boolean }) {
  const v = p.view as WatchView;
  const seats = v.totals.map((t) => t.seat);
  const done = new Set(v.answered);
  const size = seats.length <= 6 ? '4.5rem' : seats.length <= 12 ? '3.5rem' : '2.75rem';
  const held = seats.filter((k) => !done.has(k) && holding(k)).length;
  return (
    <div className="flex w-64 shrink-0 flex-col items-center gap-4">
      <p className="text-2xl font-semibold tabular-nums opacity-80">{lead ? `${held} of ${seats.length} holding` : `${done.size} of ${seats.length} let go`}</p>
      <ul className="flex flex-wrap content-center justify-center gap-3" aria-label="Who's holding and who's let go">
        {seats.map((k) => {
          const isDone = done.has(k);
          const isHeld = !isDone && holding(k);
          return (
            <li key={k} className="relative" title={`${nameOf(p, k)}${isDone ? ', let go' : isHeld ? ', holding' : ''}`}>
              <span
                className={cn('block shrink-0 rounded-full p-1 transition-[opacity,box-shadow]', !isDone && !isHeld && 'opacity-35')}
                style={{
                  background: p.colors?.[k] ?? '#64748b',
                  width: size,
                  height: size,
                  boxShadow: isHeld ? '0 0 0 0.2rem #34d399, 0 0 1.2rem 0.3rem rgb(52 211 153 / 0.55)' : undefined,
                }}
              >
                <Avatar name={nameOf(p, k)} src={p.people[k]?.picture ?? null} className="size-full" />
              </span>
              {isDone ? (
                <Check className="absolute -right-1 -bottom-1 size-7 rounded-full bg-emerald-500 p-1 text-white" aria-hidden />
              ) : isHeld ? (
                <Hand className="absolute -right-1 -bottom-1 size-7 rounded-full bg-emerald-500 p-1 text-white" aria-hidden />
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The width and height of an element, as it changes. */
function useSize<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** How far either side of the target the timeline reaches, in seconds. */
function spanFor(gaps: number[]): number {
  const far = Math.max(0, ...gaps.map((g) => Math.abs(g) / 1000));
  return [0.5, 0.75, 1, 1.5, 2, 3].find((s) => far * 1.08 <= s) ?? 3;
}

/** The reveal: the stopwatch runs up to the target, and the timeline shows where everyone let go. */
function ClockReveal({ clue, truth, answers, p }: { clue: ClockQuestion; truth: number; answers: { seat: string; answer: unknown }[]; p: MinigameProps }) {
  const [shownAt] = useState(screenNow);
  const [still] = useState(reducedMotion);
  const now = useFrameNow(!still && screenNow() - shownAt < RUN_UP_MS + 100);
  const t = still ? 1 : Math.min(1, (now - shownAt) / RUN_UP_MS);
  const eased = 1 - (1 - t) ** 3;
  const ms = clue.fadeAt + (truth - clue.fadeAt) * eased;
  const marks = answers.map((a) => ({
    seat: a.seat,
    gap: clockGap(truth, a.answer as number),
  }));
  const best = marks.length ? Math.min(...marks.map((m) => Math.abs(m.gap))) : null;
  const closest = marks.filter((m) => best !== null && Math.abs(m.gap) === best);
  return (
    <div className="absolute inset-0 flex flex-col gap-6">
      <div className={cn('flex min-h-0 items-center justify-center gap-10', marks.length > 8 ? 'h-[32%]' : 'h-[38%]')}>
        <Stopwatch frac={ms / truth} seconds={truth / 1000} digits={clockText(t < 1 ? ms : truth)} seen={1} done={t >= 1} className="h-full min-h-0 shrink-0 drop-shadow-2xl" />
        <div className="flex min-w-0 flex-col gap-1">
          {closest.length === 0 ? (
            <p className="font-heading text-5xl font-bold">Nobody let go!</p>
          ) : (
            <>
              <p className="text-3xl font-semibold opacity-80">{closest.length === 1 ? 'Closest' : 'Closest, tied'}</p>
              <p className="font-heading truncate text-6xl font-bold">{closest.map((m) => nameOf(p, m.seat)).join(' & ')}</p>
              <p className="font-heading quest-gold-text text-7xl leading-tight font-bold tabular-nums">{gapText(closest[0]!.gap)}</p>
            </>
          )}
        </div>
      </div>
      <Timeline marks={marks} closest={new Set(closest.map((m) => m.seat))} truth={truth} p={p} still={still} />
    </div>
  );
}

/**
 * Where everyone let go, on a line around the target: the bands that score, a needle that
 * sweeps from early to late, and each face dropping in as it passes, stacked where they'd
 * cover each other. The closest are nearest the line, crowned.
 */
function Timeline({ marks, closest, truth, p, still }: { marks: { seat: string; gap: number }[]; closest: Set<string>; truth: number; p: MinigameProps; still: boolean }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const span = spanFor(marks.map((m) => m.gap));
  const xOf = (gapMs: number) => Math.min(1, Math.max(0, (gapMs / 1000 + span) / (2 * span)));
  const rem = typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const n = marks.length;
  const axisY = h - 3.2 * rem; // the line, from the top
  // One crown, with the time over it; anyone tied with it gets the gold ring (the headline names them all).
  const crowned = [...marks].sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap)).find((m) => closest.has(m.seat))?.seat ?? null;

  /**
   * Closest first, each in the lowest lane where it covers nobody (or where it covers
   * fewest). A crowned face keeps the lanes over it clear for its crown and its time.
   */
  const layout = (sizeRem: number) => {
    const size = sizeRem * rem;
    const laneH = size + 0.35 * rem;
    const maxLanes = Math.max(1, Math.floor((axisY - 2.6 * rem) / laneH));
    const used: { lane: number; px: number; half: number }[] = [];
    const crownLanes = Math.ceil((4.8 * rem) / laneH);
    const clash = (lane: number, px: number, half: number) => used.filter((u) => u.lane === lane && Math.abs(u.px - px) < (u.half + half) * 1.04).length;
    let clashes = 0;
    const placed = [...marks]
      .sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap))
      .map((m) => {
        const x = xOf(m.gap);
        const px = x * w;
        const won = m.seat === crowned;
        const half = size / 2;
        const crownHalf = Math.max(half, 2.9 * rem);
        const crownTop = won ? crownLanes : 0;
        const cost = (l: number) => clash(l, px, half) + Array.from({ length: crownTop }, (_, c) => clash(l + c + 1, px, crownHalf)).reduce((a, b) => a + b, 0) + (l + crownTop >= maxLanes ? 1 : 0);
        let lane = 0;
        let best = Infinity;
        for (let l = 0; l < maxLanes; l++) {
          const c = cost(l);
          if (c < best) [lane, best] = [l, c];
          if (c === 0) break;
        }
        clashes += best;
        used.push({ lane, px, half });
        for (let c = 1; c <= crownTop; c++) used.push({ lane: lane + c, px, half: crownHalf });
        return { ...m, x, lane };
      });
    return { size, laneH, placed, clashes };
  };
  // As big as the stack fits, down to a size still readable across a room.
  const start = n <= 2 ? 5 : n <= 6 ? 4 : n <= 12 ? 3.4 : 2.8;
  let fit = layout(start);
  for (let r = start - 0.3; fit.clashes > 0 && r >= 1.9; r -= 0.3) {
    const next = layout(r);
    if (next.clashes < fit.clashes) fit = next;
  }
  const { size, laneH, placed } = fit;

  const step = span <= 0.5 ? 0.1 : span <= 1 ? 0.25 : span <= 2 ? 0.5 : 1;
  const ticks: number[] = [];
  for (let s = -span; s <= span + 1e-9; s += step) ticks.push(Math.round(s * 1000));
  const bands = [...CLOCK_POINTS].reverse();
  const delay = (x: number) => `${SWEEP_START_S + x * SWEEP_S}s`;
  const sweepEnd = SWEEP_START_S + SWEEP_S;

  return (
    <div ref={ref} className="relative min-h-0 flex-1" aria-label="Where everyone let go">
      {w > 0 && (
        <>
          {/* The bands that score, brighter nearer the target. */}
          {bands.map(([within], i) => {
            const a = xOf(-within);
            const b = xOf(within);
            return (
              <div
                key={within}
                className="absolute top-0 rounded-xl"
                style={{
                  left: `${a * 100}%`,
                  width: `${(b - a) * 100}%`,
                  height: axisY,
                  background: `color-mix(in oklab, var(--brand-accent, #f5c451) ${8 + i * 7}%, transparent)`,
                }}
              />
            );
          })}
          {/* Each band's points, in the middle of its late side (the best band on the target). */}
          {CLOCK_POINTS.map(([within, pts], i) => {
            const inner = i === 0 ? -within : CLOCK_POINTS[i - 1]![0];
            const x = (xOf(inner) + xOf(within)) / 2;
            const room = (xOf(within) - xOf(inner)) * w;
            return room > 2.2 * rem && x < 0.97 ? (
              <span key={within} className="absolute top-2 -translate-x-1/2 text-xl font-bold opacity-75" style={{ left: `${x * 100}%` }}>
                +{pts}
              </span>
            ) : null;
          })}
          {/* The line, its ticks and the target. */}
          <div className="absolute inset-x-0 h-1 rounded-full bg-white/70" style={{ top: axisY }} />
          {ticks.map((g) => (
            <div
              key={g}
              className="absolute flex -translate-x-1/2 flex-col items-center"
              style={{
                left: `${xOf(g) * 100}%`,
                top: axisY - (g === 0 ? 0.9 * rem : 0.4 * rem),
              }}
            >
              <span className={cn('w-1 rounded-full', g === 0 ? 'bg-(--brand-accent) h-[2.2rem]' : 'h-[1.2rem] bg-white/70')} />
              <span className={cn('tabular-nums', g === 0 ? 'text-(--brand-accent) font-heading text-2xl font-bold' : 'text-lg opacity-70')}>{clockText(truth + g)}</span>
            </div>
          ))}
          <span className="absolute left-0 text-xl font-semibold italic opacity-60" style={{ top: axisY + 2.2 * rem }}>
            ← Too soon
          </span>
          <span className="absolute right-0 text-xl font-semibold italic opacity-60" style={{ top: axisY + 2.2 * rem }}>
            Too late →
          </span>
          {/* The needle sweeping from early to late. */}
          {!still && marks.length > 0 && (
            <div
              className="quest-sc-sweep absolute w-1.5 rounded-full bg-white shadow-[0_0_1.2rem_0.3rem_rgb(255_255_255/0.7)]"
              style={
                {
                  top: 0,
                  height: axisY + 0.3 * rem,
                  '--sweep-start': `${SWEEP_START_S}s`,
                  '--sweep': `${SWEEP_S}s`,
                } as CSSProperties
              }
            />
          )}
          {/* Everyone's face where they let go. */}
          {placed.map((m) => {
            const won = closest.has(m.seat);
            const color = p.colors?.[m.seat] ?? '#64748b';
            const bottom = h - axisY + 0.9 * rem + m.lane * laneH;
            return (
              <div
                key={m.seat}
                className="absolute -translate-x-1/2"
                style={{
                  left: `${m.x * 100}%`,
                  bottom,
                  zIndex: won ? 20 : 10 - m.lane,
                }}
              >
                <div className="quest-sc-drop relative flex flex-col items-center" style={{ animationDelay: delay(m.x) }}>
                  {m.seat === crowned && (
                    <span className="quest-sc-crown absolute bottom-full mb-1 flex flex-col items-center" style={{ animationDelay: `${sweepEnd + 0.15}s` }}>
                      <span className="font-heading rounded-full bg-(--brand-accent) px-3 py-0.5 text-2xl font-bold whitespace-nowrap text-slate-950 tabular-nums shadow-lg">{gapText(m.gap)}</span>
                      <Crown className="text-(--brand-accent) size-10 drop-shadow-lg" aria-hidden />
                    </span>
                  )}
                  <span
                    className={cn('block rounded-full p-[0.2rem] shadow-xl', won && 'quest-sc-won')}
                    style={{
                      width: size,
                      height: size,
                      background: color,
                      boxShadow: won ? `0 0 0 0.25rem #fff, 0 0 2rem 0.6rem var(--brand-accent, #f5c451)` : undefined,
                    }}
                    title={`${nameOf(p, m.seat)} ${gapText(m.gap)}`}
                  >
                    <Avatar name={nameOf(p, m.seat)} src={p.people[m.seat]?.picture ?? null} className="size-full" />
                  </span>
                </div>
              </div>
            );
          })}
          {/* Stems from each face down to the line. */}
          {placed.map((m) => (
            <div
              key={`stem-${m.seat}`}
              className="quest-sc-stem absolute w-0.5 -translate-x-1/2 bg-white/50"
              style={{
                left: `${m.x * 100}%`,
                top: axisY - 0.9 * rem - m.lane * laneH,
                height: 0.9 * rem + m.lane * laneH,
                animationDelay: delay(m.x),
              }}
            />
          ))}
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- the phone */

/** One big button: hold it from before Go, let go on the target. */
function ClockAnswer({ clue, open, answer, startAt, endAt, round, stream }: AnswerProps<ClockQuestion>) {
  const start = useSteadyStart(startAt, round);
  const [held, setHeld] = useState(false);
  const [note, setNote] = useState<'wait' | 'soon' | null>(null);
  const heldRef = useRef(false);
  const done = useRef(false);
  const target = clockText(clue.target);
  const send = useRef(answer);
  send.current = answer;
  const go = start + clue.goAt;
  const live = useRef({ go, endAt, open, clue });
  live.current = { go, endAt, open, clue };
  // Up or down, to the TVs (who's holding): now, and again every second while in the show.
  const tell = useRef(() => {});
  tell.current = () => {
    if (!done.current) stream?.send({ r: round, h: heldRef.current ? 1 : 0 } satisfies HoldNote);
  };
  useEffect(() => {
    tell.current();
    const id = setInterval(() => tell.current(), HOLD_EVERY_MS);
    return () => clearInterval(id);
  }, [stream, round]);
  // Ready, Set, Go in step with the TV: ticks until just after Go, then still.
  const ticked = useScreenNow(screenNow() < go + CLOCK_GO_MS + 100, 50);
  const stage = clockStage(clue, Math.max(ticked, screenNow()) - start);
  const lead = stage === 'hold' || stage === 'ready' || stage === 'set';

  const press = () => {
    if (done.current || !live.current.open || heldRef.current) return;
    heldRef.current = true;
    setHeld(true);
    setNote(null);
    navigator.vibrate?.(12);
    tell.current();
  };
  const release = () => {
    if (!heldRef.current || done.current) return;
    heldRef.current = false;
    setHeld(false);
    tell.current();
    // From Go. Before it, or while the digits still show, nobody means it: hold again.
    const r = clockLetGo(live.current.clue, screenNow() - live.current.go);
    if (typeof r !== 'number') return setNote(r);
    done.current = true;
    navigator.vibrate?.(30);
    send.current(r);
  };

  // Space or Enter on a keyboard, held the same way.
  useEffect(() => {
    const isKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
    const down = (e: KeyboardEvent) => {
      if (!isKey(e)) return;
      e.preventDefault();
      if (!e.repeat) press();
    };
    const up = (e: KeyboardEvent) => {
      if (!isKey(e)) return;
      e.preventDefault();
      release();
    };
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    return () => {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
    };
    // press and release read everything through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const letGoAt = (
    <>
      Let go at <b className="tabular-nums">{target}</b> seconds
    </>
  );
  const big = stage === 'hold' ? (held ? 'Keep holding…' : 'Hold the button now!') : stage === 'ready' ? 'Ready…' : stage === 'set' ? 'Set…' : stage === 'go' ? 'Go!' : null;
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex min-h-[8rem] flex-col items-center justify-center gap-1 text-center text-lg text-balance" role="status">
        {big && (
          <p key={big} className={cn('quest-qd-pop font-heading font-bold', stage === 'hold' ? 'text-4xl' : 'text-5xl', stage === 'go' && 'text-emerald-500', stage === 'hold' && !held && 'text-rose-500')}>
            {big}
          </p>
        )}
        <p>
          {lead ? (
            held ? (
              <>{letGoAt} after Go</>
            ) : note === 'wait' ? (
              <span className="font-semibold text-rose-500">Not yet! Hold it until Go.</span>
            ) : stage === 'hold' ? (
              <>Then let go at <b className="tabular-nums">{target}</b> seconds after Go</>
            ) : (
              <span className="font-semibold text-rose-500">Hold the button now!</span>
            )
          ) : note === 'soon' ? (
            <span className="font-semibold text-rose-500">Too soon! Hold it again.</span>
          ) : held ? (
            letGoAt
          ) : (
            <>Hold the button, then let go at <b className="tabular-nums">{target}</b> seconds.</>
          )}
        </p>
      </div>
      <button
        type="button"
        disabled={!open}
        aria-pressed={held}
        aria-label={held ? `Holding. Let go at ${target} seconds after Go` : `Hold, then let go at ${target} seconds after Go`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId);
          press();
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && e.preventDefault()}
        className={cn(
          'relative flex aspect-square w-[min(78vw,20rem)] touch-none flex-col items-center justify-center gap-2 rounded-full text-white shadow-2xl transition-[transform,background-color,box-shadow] duration-150 select-none [-webkit-touch-callout:none] [-webkit-user-select:none] focus-visible:ring-4 focus-visible:ring-offset-4 focus-visible:outline-none disabled:opacity-50',
          held ? 'scale-95 bg-emerald-500 shadow-emerald-500/50 ring-8 ring-emerald-300/60' : 'bg-rose-600 hover:bg-rose-500',
          !held && lead && 'ring-8 ring-rose-400/60',
        )}
      >
        <Hand className={cn('size-16 transition-transform', held && 'scale-90')} aria-hidden />
        <span className="font-heading text-5xl font-bold">{held ? 'Holding…' : 'HOLD'}</span>
        <span className="text-lg opacity-90">{held ? (lead ? 'Wait for Go' : 'Let go on time') : 'Press and hold'}</span>
      </button>
      <p className="text-muted-foreground text-center text-sm">Watch the TV. The clock starts on Go and vanishes 3 seconds later.</p>
    </div>
  );
}

export default watchScreens<ClockQuestion, number>({
  // The show's own Ready, Set, Go follows "Round 2 of 3", and says who's holding.
  readyCount: false,
  ownAnswered: true,
  Show: ClockShow,
  Answer: ClockAnswer,
  label: (a, truth) => gapText(clockGap(truth, a as number)),
  truthLabel: (truth) => `The target: ${clockText(truth)} seconds`,
  mine: (a, truth) => `You let go at ${clockText(a as number)} (${gapText(clockGap(truth, a as number))})`,
});
