/**
 * Copycat on the TV and the phones (shared/quest/minigames/copycat.ts), on the watch kit.
 *
 * - **TV:** four big glass marbles that light up one at a time, each with its own note,
 *   played from the show's start on this page's clock, so a TV that joins late picks up
 *   in the right place. Dots under them count the lights. At the reveal it plays the
 *   pattern again, quicker, along a track: everyone's face rides along it and drops off at
 *   the light they missed; whoever got it all ends at the flag, with a bolt if they were
 *   quick too. A key by the headline says what each part is worth, and the points list
 *   beside it shows "All 6" (with the bolt) or "4 of 6".
 * - **Phone at the reveal:** where your points came from ("All 6 right: 6 + 2 for all of
 *   it + 1 for quick"), or what would have got more.
 * - **Phone:** the same four marbles, big, in a 2×2 grid (keys 1 to 4 on a laptop). Each
 *   tap lights its marble and fills a slot above; Undo takes the last back, and it sends
 *   itself once the pattern is tapped (or what's there when time's nearly up).
 *
 * The lights stay under 3 a second, and people who reduce motion get them without the
 * swelling.
 */
import { Avatar, Button, cn } from '@webecke/ui';
import { Check, Flag, Undo2, X, Zap } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import {
  COPYCAT_ALL_BONUS,
  COPYCAT_LEAD_MS,
  COPYCAT_LIGHT_MS,
  COPYCAT_QUICK_BONUS,
  COPYCAT_REPLAY_LEAD_MS,
  COPYCAT_REPLAY_LIGHT_MS,
  COPYCAT_REPLAY_STEP_MS,
  COPYCAT_STEP_MS,
  copycatQuickMs,
  copycatRevealMs,
  copycatRun,
  copycatSplit,
  type CopycatPlayerClue,
  type CopycatQuestion,
} from '../../../../shared/quest/minigames/copycat';
import { haptic } from '../../waddle/haptics';
import { useNow, watchScreens, type AnswerProps, type ShowProps } from '../kits/watch';
import { screenNow, screenTimeout } from '../../../party/clock';
import { playMiss, playNote } from '../sound';
import { PADS, PadMarble } from './copycat-art';
import { nameOf, type MinigameProps } from './types';

/** Where the show is: the light on now (an index into the order), and how many have shown. */
function showAt(order: number[], startAt: number, now: number) {
  const t = now - startAt - COPYCAT_LEAD_MS;
  if (t < 0) return { step: -1, lit: null as number | null, done: 0, into: 0 };
  const step = Math.floor(t / COPYCAT_STEP_MS);
  const into = t - step * COPYCAT_STEP_MS;
  if (step >= order.length) return { step: order.length, lit: null, done: order.length, into };
  return { step, lit: into < COPYCAT_LIGHT_MS ? order[step]! : null, done: step + 1, into };
}

/** Where the reveal's replay is: `cursor` 0 before the first light, 1 to n on each, n + 1 at the end. */
function replayAt(n: number, phaseEndAt: number, now: number) {
  const t = now - (phaseEndAt - copycatRevealMs(n)) - COPYCAT_REPLAY_LEAD_MS;
  if (t < 0) return { cursor: 0, lit: false, into: 0 };
  const i = Math.floor(t / COPYCAT_REPLAY_STEP_MS);
  const into = t - i * COPYCAT_REPLAY_STEP_MS;
  if (i >= n) return { cursor: n + 1, lit: false, into };
  return { cursor: i + 1, lit: into < COPYCAT_REPLAY_LIGHT_MS, into };
}

/** The four pads, lit or not. `dim` greys the unlit ones (the TV); a phone keeps them bright. */
function Pads({ lit, dim, className, glowScale = 1 }: { lit: number | null; dim?: boolean; className?: string; glowScale?: number }) {
  return (
    <div className={cn('isolate grid aspect-square grid-cols-2 grid-rows-2 gap-[5%]', className)}>
      {PADS.map((p, i) => (
        <Pad key={i} pad={i} on={lit === i} dim={dim} glowScale={glowScale} label={p.name} />
      ))}
    </div>
  );
}

function Pad({ pad, on, dim, glowScale, label }: { pad: number; on: boolean; dim?: boolean; glowScale: number; label: string }) {
  const glow = PADS[pad]!.glow;
  return (
    <div
      className={cn(
        'relative flex items-center justify-center rounded-[22%] transition-[background-color,box-shadow] duration-200',
        on ? 'duration-75' : 'bg-white/[0.04] ring-1 ring-white/10',
      )}
      style={on ? { background: `color-mix(in srgb, ${glow} 26%, transparent)`, boxShadow: `0 0 0 ${0.35 * glowScale}rem ${glow}, 0 0 ${4 * glowScale}rem ${1.2 * glowScale}rem ${glow}` } : undefined}
      role="img"
      aria-label={on ? `${label}, lit` : label}
    >
      {/* The lit marble's color washes the room around it, so it reads from the sofa. */}
      {glowScale >= 1 && (
        <span
          className={cn('pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[300%] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity', on ? 'opacity-100 duration-75' : 'opacity-0 duration-300')}
          style={{ background: `radial-gradient(closest-side, color-mix(in srgb, ${glow} 34%, transparent), transparent)` }}
          aria-hidden
        />
      )}
      <PadMarble
        pad={pad}
        className={cn('size-[84%] transition-[filter,transform] duration-300 ease-out', on && 'duration-75 motion-safe:scale-[1.07]')}
        style={{ filter: on ? `brightness(1.3) saturate(1.25) drop-shadow(0 0 ${1.4 * glowScale}rem ${glow})` : dim ? 'brightness(0.42) saturate(0.55)' : undefined }}
      />
    </div>
  );
}

/** A face in its team's ring. */
function Face({ p, k, size, out, style, className }: { p: MinigameProps; k: string; size: string; out?: boolean; style?: CSSProperties; className?: string }) {
  return (
    <span className={cn('block rounded-full p-[0.18rem] shadow-lg', out && 'grayscale', className)} style={{ background: out ? '#52525b' : (p.colors?.[k] ?? '#64748b'), width: size, height: size, ...style }}>
      <Avatar name={nameOf(p, k)} src={p.people[k]?.picture ?? null} className="size-full" />
    </span>
  );
}

function Show({ clue, truth, answers, startAt, phaseEndAt, p }: ShowProps<CopycatQuestion, number[]>) {
  if (truth && answers) return <Replay order={truth} answers={answers} phaseEndAt={phaseEndAt} p={p} />;
  // Only a TV gets the order; anything else draws nothing.
  return Array.isArray(clue?.order) ? <Lights order={clue.order} startAt={startAt} /> : null;
}

/** The show: the lights, one at a time, from `startAt`. */
function Lights({ order, startAt }: { order: number[]; startAt: number }) {
  const now = useNow(true, 40);
  const at = showAt(order, startAt, now);
  // Each light's note, as it comes on (not one already halfway through, for a TV that just joined).
  // Set ahead, so it's heard with its light (src/party/ahead.ts).
  const pads = order.join();
  useEffect(() => {
    const t = screenNow() - startAt - COPYCAT_LEAD_MS;
    const notes = order.flatMap((pad, i) => (i * COPYCAT_STEP_MS > t ? [playNote(PADS[pad]!.note, 0.5, { inMs: i * COPYCAT_STEP_MS - t })] : []));
    return () => notes.forEach((cancel) => cancel());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pads, startAt]);
  const dot = order.length <= 6 ? 'size-7' : 'size-6';
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6">
      <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
        <Pads lit={at.lit} dim className="h-full max-h-full" glowScale={1.6} />
      </div>
      <ol className="flex shrink-0 items-center gap-3" aria-label={`${at.done} of ${order.length} lights`}>
        {order.map((_, i) => (
          <li
            key={i}
            className={cn(
              'rounded-full transition-[transform,box-shadow] duration-150',
              dot,
              i < at.done ? 'bg-white' : 'bg-white/15 ring-2 ring-white/25 ring-inset',
              i === at.step && at.lit !== null && 'motion-safe:scale-125 shadow-[0_0_1.2rem_0.2rem_rgb(255_255_255/0.7)]',
            )}
          />
        ))}
      </ol>
    </div>
  );
}

const tapsOf = (a: unknown) => (Array.isArray(a) ? (a as number[]) : []);
/** Seconds, as people say them: "4.5". */
const secs = (ms: number) => String(Math.round(ms / 100) / 10);

/** How the points work, under the reveal's headline: where everyone's came from. */
function ScoreKey({ n, small }: { n: number; small?: boolean }) {
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-5 gap-y-1 font-semibold opacity-85', small ? 'text-xl' : 'text-2xl')} aria-label="How the points work">
      <li>1 a light</li>
      <li>
        <span className="text-emerald-400">+{COPYCAT_ALL_BONUS}</span> for all {n}
      </li>
      <li className="flex items-center gap-1.5">
        <Zap className="size-[1.1em] rounded-full bg-amber-400 fill-current p-0.5 text-slate-900" aria-hidden />
        <span className="text-amber-300">+{COPYCAT_QUICK_BONUS}</span> for all {n} in {secs(copycatQuickMs(n))}s
      </li>
    </ul>
  );
}

/**
 * The reveal: the pattern again along a track. Everyone rides above it to the light they
 * missed and drops below it there; whoever got it all ends past the flag.
 */
function Replay({ order, answers, phaseEndAt, p }: { order: number[]; answers: { seat: string; answer: unknown; points: number }[]; phaseEndAt: number; p: MinigameProps }) {
  const n = order.length;
  const now = useNow(true, 40);
  const { cursor, lit, into } = replayAt(n, phaseEndAt, now);
  // The track's size in rem, to fit its lights across and the fallen under it.
  const box = useRef<HTMLDivElement>(null);
  const [{ wRem, hRem }, setSize] = useState({ wRem: 40, hRem: 22 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      setSize({ wRem: el.clientWidth / rem, hRem: el.clientHeight / rem });
    };
    look();
    const ro = new ResizeObserver(look);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const got = new Map(answers.map((a) => [a.seat, copycatRun(order, tapsOf(a.answer))]));
  // Only those who answered ride the track (the list beside it shows the rest).
  const players = p.players.filter((k) => got.has(k));
  const runOf = (k: string) => got.get(k) ?? 0;
  const all = players.filter((k) => runOf(k) === n);
  // Who got all of it quickly enough for the extra point, from their points.
  const quick = new Set(answers.filter((a) => copycatSplit(order, tapsOf(a.answer), a.points).quick > 0).map((a) => a.seat));

  // A note for each light, a thud when someone drops off, a chime at the flag.
  const heard = useRef(-1);
  useEffect(() => {
    if (heard.current === cursor) return;
    heard.current = cursor;
    if (into > 200) return;
    if (cursor >= 1 && cursor <= n) {
      playNote(PADS[order[cursor - 1]!]!.note, 0.28, { gain: 0.12 });
      if (players.some((k) => runOf(k) === cursor - 1)) setTimeout(playMiss, 120);
    } else if (cursor === n + 1 && all.length > 0) playNote(1046.5, 0.6, { gain: 0.12 });
    // Only a new light matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor]);

  // The track: a column per light, then the flag, at 40% of the room's height.
  const cols = n + 1;
  const x = (c: number) => ((c + 0.5) / cols) * 100;
  const count = players.length;
  const size = count <= 6 ? 3.4 : count <= 12 ? 2.8 : 2.2;
  const gap = 0.3;
  const step = Math.min(3.2, (wRem / cols) * 0.86);
  // Who's where now.
  const riding = players.filter((k) => runOf(k) >= Math.max(1, cursor) && cursor <= n);
  const atFlag = cursor > n ? all : [];
  const fallen = (c: number) => (cursor > c ? players.filter((k) => runOf(k) === c) : []);
  const ride = cursor === 0 ? players : riding;
  const rideCol = Math.max(0, Math.min(n - 1, cursor - 1));
  const perRow = cursor === 0 ? 8 : 6;

  const place = new Map<string, { left: string; top: string; out: boolean; flag: boolean }>();
  const cluster = (who: string[], col: number, most: number, flag: boolean) => {
    // Even rows: 7 is 4 and 3, not 6 and 1.
    const per = Math.max(1, Math.ceil(who.length / Math.ceil(who.length / most)));
    const hw = (Math.min(who.length, per) * (size + gap)) / 2;
    who.forEach((k, i) => {
      const r = Math.floor(i / per);
      const c = i % per;
      const inRow = Math.min(per, who.length - r * per);
      const dx = (c - (inRow - 1) / 2) * (size + gap);
      place.set(k, {
        left: `calc(clamp(${hw}rem, ${x(col)}%, calc(100% - ${hw}rem)) + ${dx}rem - ${size / 2}rem)`,
        top: `calc(40% - ${step / 2 + 0.6 + (r + 1) * (size + gap)}rem)`,
        out: false,
        flag,
      });
    });
  };
  if (atFlag.length) cluster(atFlag, n, perRow, true);
  else cluster(ride, rideCol, perRow, false);
  for (let c = 0; c < n; c++) {
    const down = fallen(c);
    const room = hRem * 0.6 - step / 2 - 1; // below the track, for the fallen
    const dy = down.length > 1 ? Math.max(0.3, Math.min(size * 0.92, (room - size) / (down.length - 1))) : 0;
    down.forEach((k, i) =>
      place.set(k, { left: `calc(${x(c)}% - ${size / 2}rem)`, top: `calc(40% + ${step / 2 + 0.8 + i * dy}rem)`, out: true, flag: false }),
    );
  }

  const shownLight = cursor >= 1 && cursor <= n && lit ? order[cursor - 1]! : null;
  const line =
    cursor === 0
      ? 'Here it comes again…'
      : cursor <= n
        ? `Light ${cursor} of ${n}`
        : all.length === 0
          ? 'Nobody got all of it!'
          : all.length === count
            ? 'Everyone got all of it!'
            : all.length === 1
              ? `${nameOf(p, all[0]!)} got all ${n}!`
              : `${all.length} got all ${n}!`;

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex h-[38%] shrink-0 items-center gap-8">
        <Pads lit={shownLight} dim className="h-full" glowScale={0.8} />
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <p className={cn('font-heading leading-tight font-bold text-balance', wRem < 34 ? 'text-4xl' : 'text-5xl')} role="status">
            {line}
          </p>
          <ScoreKey n={n} small={wRem < 34} />
        </div>
      </div>
      <div ref={box} className="relative min-h-0 flex-1">
        {/* The track and its lights. */}
        <div className="absolute inset-x-0 h-1.5 -translate-y-1/2 rounded-full bg-white/15" style={{ top: '40%' }} aria-hidden />
        {order.map((pad, i) => {
          const passed = cursor > i;
          const now = cursor === i + 1;
          return (
            <span key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x(i)}%`, top: '40%', width: `${step}rem`, height: `${step}rem` }}>
              <PadMarble
                pad={pad}
                className={cn('size-full transition-[filter,transform] duration-200', now && lit && 'motion-safe:scale-125')}
                style={{ filter: now && lit ? `brightness(1.3) drop-shadow(0 0 0.8rem ${PADS[pad]!.glow})` : passed ? undefined : 'brightness(0.35) saturate(0.4)' }}
              />
            </span>
          );
        })}
        <span className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center" style={{ left: `${x(n)}%`, top: '40%', width: `${step}rem`, height: `${step}rem` }} aria-hidden>
          <Flag className={cn('size-full', cursor > n && all.length > 0 ? 'text-(--brand-accent)' : 'text-white/40')} />
        </span>
        {/* Everyone's face. */}
        <ul aria-label="How far everyone got">
          {players.map((k) => {
            const at = place.get(k);
            if (!at) return null;
            return (
              <li
                key={k}
                className="absolute transition-[left,top] duration-200 ease-out motion-reduce:transition-none"
                style={{ left: at.left, top: at.top, width: `${size}rem`, height: `${size}rem`, zIndex: at.out ? 1 : 2 }}
                title={nameOf(p, k)}
              >
                <Face p={p} k={k} size={`${size}rem`} out={at.out} className={cn(at.flag && 'ring-4 ring-(--brand-accent) shadow-[0_0_1.6rem_0.3rem_rgb(255_200_80/0.55)]')} />
                {at.out && <X className="absolute -right-1 -bottom-1 size-[45%] rounded-full bg-rose-600 p-0.5 text-white" aria-hidden />}
                {at.flag && <Check className="absolute -right-1 -bottom-1 size-[45%] rounded-full bg-emerald-500 p-0.5 text-white" aria-hidden />}
                {at.flag && quick.has(k) && <Zap className="quest-qd-pop absolute -top-1 -right-1 size-[45%] rounded-full bg-amber-400 fill-current p-0.5 text-slate-900" aria-hidden />}
                <span className="sr-only">
                  {nameOf(p, k)}: {runOf(k) === n ? `all ${n}${quick.has(k) ? ', quick' : ''}` : `${runOf(k)} of ${n}`}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Tap it back: four big marbles, the slots filling above, Undo and Done. */
function Answer({ clue, open, answer, answerEndAt }: AnswerProps<CopycatPlayerClue>) {
  const n = clue.length;
  const [taps, setTaps] = useState<number[]>([]);
  const [flash, setFlash] = useState<{ pad: number; at: number } | null>(null);
  const [sending, setSending] = useState(false);
  const tapsRef = useRef(taps);
  tapsRef.current = taps;

  const send = useCallback(
    (t: number[]) => {
      if (sending) return;
      setSending(true);
      answer(t);
    },
    [answer, sending],
  );

  const tap = useCallback(
    (pad: number) => {
      if (!open || sending || tapsRef.current.length >= n) return;
      haptic('tick');
      const next = [...tapsRef.current, pad];
      tapsRef.current = next;
      setTaps(next);
      setFlash({ pad, at: Date.now() });
      // Let the last light show a moment before it's sent.
      if (next.length === n) {
        setSending(true);
        setTimeout(() => answer(next), 320);
      }
    },
    [open, sending, n, answer],
  );
  const undo = useCallback(() => {
    if (sending) return;
    const next = tapsRef.current.slice(0, -1);
    tapsRef.current = next;
    setTaps(next);
  }, [sending]);

  // The light goes off a moment after the tap.
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), 260);
    return () => clearTimeout(id);
  }, [flash]);

  // Time nearly up: send what's there (on the screens' clock, like `answerEndAt`).
  useEffect(
    () => screenTimeout(() => tapsRef.current.length > 0 && send(tapsRef.current), Math.max(0, answerEndAt - screenNow() - 700)),
    [answerEndAt, send],
  );

  // Keys 1 to 4, Backspace to undo, Enter to send what's there.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const i = ['1', '2', '3', '4'].indexOf(e.key);
      if (i >= 0) {
        e.preventDefault();
        tap(i);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tap, undo]);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <ol className="flex flex-wrap justify-center gap-1.5" aria-label={`${taps.length} of ${n} tapped`}>
        {Array.from({ length: n }, (_, i) => (
          <li key={i} className={cn('size-7 rounded-full', taps[i] === undefined && 'bg-muted ring-border ring-2 ring-inset')}>
            {taps[i] !== undefined && <PadMarble pad={taps[i]!} className="quest-qd-pop size-full" />}
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-2 gap-3">
        {PADS.map((pd, i) => {
          const on = flash?.pad === i;
          return (
            <button
              key={i}
              type="button"
              disabled={!open || sending}
              aria-label={`${pd.name} (${i + 1})`}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                tap(i);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  tap(i);
                }
              }}
              className={cn(
                'relative flex aspect-square touch-manipulation items-center justify-center rounded-[22%] bg-slate-900 transition-[box-shadow,background-color] duration-200 select-none disabled:opacity-60 focus-visible:ring-4 focus-visible:ring-(--brand-accent) focus-visible:outline-none dark:bg-white/[0.06]',
                on && 'duration-75',
              )}
              style={on ? { background: `color-mix(in srgb, ${pd.glow} 30%, #0f172a)`, boxShadow: `0 0 0 0.25rem ${pd.glow}, 0 0 2rem 0.4rem ${pd.glow}` } : undefined}
            >
              <PadMarble
                pad={i}
                className={cn('pointer-events-none size-[82%] transition-[filter,transform] duration-200', on && 'duration-75 motion-safe:scale-105')}
                style={on ? { filter: `brightness(1.3) saturate(1.2) drop-shadow(0 0 0.8rem ${pd.glow})` } : undefined}
              />
              <span className="absolute top-2 left-3 hidden text-sm font-semibold text-white/60 pointer-fine:block" aria-hidden>
                {i + 1}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex justify-center gap-3">
        <Button type="button" variant="outline" size="lg" onClick={undo} disabled={!open || sending || taps.length === 0}>
          <Undo2 /> Undo
        </Button>
        <Button type="button" size="lg" onClick={() => send(taps)} disabled={!open || sending || taps.length === 0}>
          <Check /> Done
        </Button>
      </div>
    </div>
  );
}

export default watchScreens<CopycatQuestion, number[], CopycatPlayerClue>({
  Show,
  Answer,
  // "All 6" with a bolt for a quick one (the key under the replay says what each is worth), or "4 of 6".
  label: (a, truth, points) => {
    const b = copycatSplit(truth, tapsOf(a), points);
    if (b.run < truth.length) return `${b.run} of ${truth.length}`;
    return (
      <span className="inline-flex items-center gap-1.5">
        All {b.run}
        {b.quick > 0 ? <Zap className="size-[1.05em] rounded-full bg-amber-400 fill-current p-0.5 text-slate-900" aria-label="quick" /> : <span className="inline-block size-[1.05em]" aria-hidden />}
      </span>
    );
  },
  truthLabel: (truth) => `The pattern: ${truth.length} lights`,
  // Where your points came from, and what would have got more.
  mine: (a, truth, points) => {
    const taps = tapsOf(a);
    const b = copycatSplit(truth, taps, points);
    const n = truth.length;
    if (b.run === n)
      return b.quick > 0
        ? `All ${n} right: ${n} + ${b.all} for all of it + ${b.quick} for quick`
        : `All ${n} right: ${n} + ${b.all} for all of it. Tap it all in ${secs(copycatQuickMs(n))}s for ${COPYCAT_QUICK_BONUS} more`;
    if (taps.length > b.run) return b.run === 0 ? 'A slip on the first light' : `${b.run} right before a slip`;
    return `${b.run} of ${n} tapped: all ${n} gets ${COPYCAT_ALL_BONUS} more`;
  },
});
