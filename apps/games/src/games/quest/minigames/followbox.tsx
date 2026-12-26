/**
 * Follow the Box on the TV and the phones (shared/quest/minigames/followbox.ts), on the
 * watch kit (../kits/watch.tsx).
 *
 * - **TV:** the Boxes on a floor of colored, numbered spots. The marble drops under one,
 *   it comes down, and the Boxes swap places along arcs, one passing in front of the other.
 *   It's drawn from the show's start (`startAt`, on this page's clock), so a TV that joins
 *   late joins the shuffle where it is. At the reveal the Boxes lift, the marble glows
 *   under its Box, and everyone's face sits under the Box they picked.
 * - **Phone:** a big button for each spot, in its color and number (keys 1 to 4, or the
 *   arrows and Enter).
 *
 * The shuffle moves by setting styles each frame, not by React. People who reduce motion
 * still see the shuffle (it's the game), without the leaning, bouncing and squashing.
 */
import { Avatar, cn } from '@webecke/ui';
import { Check } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { FOLLOW_INTRO_MS, followShowMs, type FollowPlayerClue, type FollowQuestion, type FollowTruth } from '../../../../shared/quest/minigames/followbox';
import { BoxDefs, ClosedBody } from '../box';
import { Marble } from '../marbles';
import { watchScreens, type AnswerProps, type ShowProps } from '../kits/watch';
import { screenNow, screenTimeout } from '../../../party/clock';
import { nameOf, type MinigameProps } from './types';

/** Each spot's color (on the TV's floor and the phone's buttons), left to right. */
const SPOT_COLORS = ['#38bdf8', '#a78bfa', '#fb7185', '#34d399'];
const GOLD = '#fcd34d';

/** What each spot is called, by how many there are. */
function spotName(slot: number, boxes: number): string {
  if (boxes === 3) return ['Left', 'Middle', 'Right'][slot] ?? `Box ${slot + 1}`;
  return `Box ${slot + 1}`;
}

/** The round's line over the show, as the marble drops in. */
const ROUND_LINES = ['Watch the marble!', 'Faster!', 'Even faster!', 'Four Boxes!'];

// The stage, in its own units: scaled to fit the room the kit gives it.
const STAGE_W = 1460;
const STAGE_H = 780;
/** Taller at the reveal, for the faces under the spots. */
const STAGE_H_REVEAL = 1020;
const FLOOR = 600;
/** The Box picture's frame (box.tsx's), and where in it the Box stands and its middle. */
const BOX_VIEW = '-14 -10 228 196';
const BOX_ASPECT = 196 / 228;
const BOX_FOOT = 0.85;
const BOX_MID = 0.504;

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const easeIn = (x: number) => x * x;
/** Overshoots a little and settles. */
const easeBack = (x: number) => {
  const c = 1.6;
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
};

function reduceMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface Layout {
  n: number;
  /** The Box's width and height, how high it lifts, and the marble's size. */
  bw: number;
  bh: number;
  lift: number;
  marble: number;
  /** How far apart the places are during the show, and after it (closer, to make room beside it). */
  wide: number;
  close: number;
}

function layoutFor(n: number): Layout {
  const bw = n <= 3 ? 500 : 420;
  const bh = bw * BOX_ASPECT;
  return { n, bw, bh, lift: bh * 0.52, marble: bw * 0.28, wide: STAGE_W / n, close: n <= 3 ? 430 : 360 };
}

/** A place's distance from the middle of the stage. */
const offset = (L: Layout, slot: number, gap: number) => (slot - (L.n - 1) / 2) * gap;

/** One Box on screen, at a moment: where its foot is, how high it's lifted, and its lean. */
interface BoxPose {
  x: number;
  y: number;
  lift: number;
  scale: number;
  tilt: number;
  squash: number;
  z: number;
}

/**
 * Every Box's pose at `t` ms into the show, and at `r` ms into the reveal (null before it).
 * Box `b` starts on spot `b`.
 */
function posesAt(q: FollowQuestion, L: Layout, gap: number, t: number, r: number | null, truth: number | null, still: boolean): { boxes: BoxPose[]; marble: { x: number; y: number; on: boolean; glow: number } } {
  const n = q.boxes;
  const x = (s: number) => offset(L, s, gap);
  const boxAt = Array.from({ length: n }, (_, i) => i);
  const step = q.stepMs;
  const into = t - FOLLOW_INTRO_MS;
  const done = into <= 0 ? 0 : Math.min(q.swaps.length, Math.floor(into / step));
  for (let i = 0; i < done; i++) {
    const [a, b] = q.swaps[i]!;
    [boxAt[a], boxAt[b]] = [boxAt[b]!, boxAt[a]!];
  }
  const poses: BoxPose[] = [];
  for (let s = 0; s < n; s++) poses[boxAt[s]!] = { x: x(s), y: FLOOR, lift: 0, scale: 1, tilt: 0, squash: 0, z: 20 };

  // The swap under way: one Box arcs in front, the other behind.
  if (into > 0 && done < q.swaps.length) {
    const [a, b] = q.swaps[done]!;
    const e = easeInOut(clamp01((into - done * step) / step));
    const arc = Math.sin(Math.PI * e);
    const dist = b - a;
    const depth = L.bh * (0.17 + 0.11 * Math.min(2, dist - 1));
    const frontFromA = done % 2 === 0;
    for (const [from, to, front] of [
      [a, b, frontFromA],
      [b, a, !frontFromA],
    ] as const) {
      const p = poses[boxAt[from]!]!;
      p.x = x(from) + (x(to) - x(from)) * e;
      p.y = FLOOR + (front ? depth * 0.7 : -depth * 1.2) * arc;
      p.scale = 1 + (front ? 0.08 : -0.1) * arc;
      p.z = front ? 30 : 10;
      if (!still) p.tilt = Math.sign(to - from) * 5 * arc;
    }
  }

  // The marble drops in under the first Box, which comes down over it.
  const start = poses[q.start]!;
  let marbleY = FLOOR;
  let marbleOn = false;
  if (t < FOLLOW_INTRO_MS) {
    const up = t < 1100 ? easeOut(clamp01(t / 380)) : 1 - easeIn(clamp01((t - 1100) / 360));
    start.lift = L.lift * up;
    if (!still && t >= 1460 && t < 1640) start.squash = Math.sin((Math.PI * (t - 1460)) / 180) * 0.05;
    const fall = clamp01((t - 300) / 460);
    if (t < 300) marbleY = -L.marble * 2;
    else if (fall < 1) marbleY = -L.marble * 2 + (FLOOR + L.marble * 2) * easeIn(fall);
    else if (!still && t < 1000) marbleY = FLOOR - Math.sin((Math.PI * (t - 760)) / 240) * L.marble * 0.45;
    marbleOn = t >= 300 && t < 1500;
  }

  // The reveal: the others lift first, then the one with the marble.
  let glow = 0;
  if (r !== null && truth !== null) {
    for (let s = 0; s < n; s++) {
      const p = poses[boxAt[s]!]!;
      const right = s === truth;
      const k = clamp01((r - (right ? 650 : 0)) / 520);
      p.lift = L.lift * (still ? easeOut(k) : easeBack(k)) * (right ? 1.15 : 0.85);
    }
    marbleOn = true;
    marbleY = FLOOR;
    glow = clamp01((r - 750) / 400);
    return { boxes: poses, marble: { x: x(truth), y: marbleY, on: marbleOn, glow } };
  }
  return { boxes: poses, marble: { x: start.x, y: marbleY, on: marbleOn, glow } };
}

/** A Box with no shadow of its own (its shadow stays on the floor). */
function BoxArt() {
  const id = useId();
  return (
    <svg viewBox={BOX_VIEW} className="block size-full" aria-hidden>
      <BoxDefs id={id} />
      <ClosedBody id={id} />
    </svg>
  );
}

/** How long the places take to close up after the show, and the stage to resize. */
const SETTLE_MS = 600;
const SETTLE = 'cubic-bezier(0.65, 0, 0.35, 1)';
/** Under the names, at the reveal: room for the faces. */
const FACES_TOP = FLOOR + 185;

function FollowShow({ clue: q, truth, round, answers, startAt, p }: ShowProps<FollowQuestion, FollowTruth>) {
  const L = useMemo(() => layoutFor(q.boxes), [q.boxes]);
  const outer = useRef<HTMLDivElement>(null);
  const boxEls = useRef<(HTMLDivElement | null)[]>([]);
  const shadowEls = useRef<(HTMLDivElement | null)[]>([]);
  const marbleEl = useRef<HTMLDivElement>(null);
  const glowEl = useRef<HTMLDivElement>(null);
  const lineEl = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  // No easing into the first size: only into later ones.
  const [sized, setSized] = useState(false);
  useEffect(() => {
    if (room.w === 0 || sized) return;
    const id = requestAnimationFrame(() => setSized(true));
    return () => cancelAnimationFrame(id);
  }, [room.w, sized]);
  const [still] = useState(reduceMotion);
  const showMs = followShowMs(q);
  // After the show the places close up, to make room for what the kit shows beside it.
  const doneAt = startAt + showMs;
  const [after, setAfter] = useState(() => screenNow() >= doneAt);
  useEffect(() => {
    const wait = doneAt - screenNow();
    if (wait <= 0) return setAfter(true);
    setAfter(false);
    return screenTimeout(() => setAfter(true), wait);
  }, [doneAt]);
  // When the reveal reached this page.
  const revealAt = useRef<number | null>(null);
  if (truth !== null && revealAt.current === null) revealAt.current = screenNow();
  if (truth === null) revealAt.current = null;

  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const measure = () => setRoom({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    let raf = 0;
    const draw = () => {
      const now = screenNow();
      const t = Math.max(0, now - startAt);
      const r = revealAt.current === null ? null : now - revealAt.current;
      const settle = easeInOut(clamp01((now - doneAt) / SETTLE_MS));
      const gap = L.wide + (L.close - L.wide) * settle;
      const { boxes, marble } = posesAt(q, L, gap, Math.min(t, showMs), r, truth?.slot ?? null, still);
      boxes.forEach((b, i) => {
        const el = boxEls.current[i];
        if (el) {
          const sx = b.scale * (1 + b.squash);
          const sy = b.scale * (1 - b.squash);
          el.style.transform = `translate(${b.x - L.bw * BOX_MID}px, ${b.y - L.bh * BOX_FOOT - b.lift}px) rotate(${b.tilt}deg) scale(${sx}, ${sy})`;
          el.style.zIndex = String(b.z);
        }
        const sh = shadowEls.current[i];
        if (sh) {
          const k = 1 - Math.min(1, b.lift / L.lift) * 0.45;
          sh.style.transform = `translate(${b.x - L.bw * 0.48}px, ${b.y - L.bw * 0.13}px) scale(${k * b.scale})`;
          sh.style.opacity = String(0.35 + 0.65 * k);
        }
      });
      const m = marbleEl.current;
      if (m) {
        m.style.transform = `translate(${marble.x - L.marble / 2}px, ${marble.y - L.marble}px)`;
        m.style.opacity = marble.on ? '1' : '0';
      }
      if (glowEl.current) {
        glowEl.current.style.transform = `translate(${marble.x - L.bw * 0.45}px, ${marble.y - L.marble / 2 - L.bw * 0.45}px) scale(${0.6 + 0.4 * marble.glow})`;
        glowEl.current.style.opacity = String(marble.glow);
      }
      if (lineEl.current) lineEl.current.style.opacity = String(truth !== null ? 0 : 1 - clamp01((t - FOLLOW_INTRO_MS) / 300));
      if (now < doneAt + SETTLE_MS || (r !== null && r < 2_000)) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [q, L, startAt, doneAt, showMs, truth, still]);

  const revealed = truth !== null;
  const gap = after ? L.close : L.wide;
  const stageW = after ? L.close * L.n + 80 : STAGE_W;
  // At the reveal, any room to spare below goes to the faces.
  const stageH = revealed ? Math.min(1600, Math.max(STAGE_H_REVEAL, room.w > 0 ? (stageW * room.h) / room.w : 0)) : STAGE_H;
  const scale = room.w > 0 ? Math.min(room.w / stageW, room.h / stageH) : 0;
  const move = still ? undefined : `left ${SETTLE_MS}ms ${SETTLE}`;
  const picks = useMemo(() => {
    const by: string[][] = Array.from({ length: q.boxes }, () => []);
    for (const a of answers ?? []) if (typeof a.answer === 'number' && by[a.answer]) by[a.answer].push(a.seat);
    return by;
  }, [answers, q.boxes]);
  const most = Math.max(1, ...picks.map((x) => x.length));

  return (
    <div ref={outer} className="relative size-full overflow-hidden" role="img" aria-label={revealed ? `The marble was under the ${spotName(truth.slot, truth.boxes)} Box` : 'The Boxes shuffle'}>
      <div
        className="absolute top-1/2 left-1/2"
        style={{
          width: stageW,
          height: stageH,
          transform: `translate(-50%, -50%) scale(${scale})`,
          transition: sized && !still ? `transform ${SETTLE_MS}ms ${SETTLE}, width ${SETTLE_MS}ms ${SETTLE}, height ${SETTLE_MS}ms ${SETTLE}` : undefined,
        }}
      >
        {/* A spotlight on the table. */}
        <div
          className="pointer-events-none absolute inset-x-0"
          style={{ top: FLOOR - 480, height: 800, background: 'radial-gradient(ellipse 48% 40% at 50% 60%, rgba(186, 214, 255, 0.13), rgba(186, 214, 255, 0.04) 55%, transparent 75%)' }}
        />
        {/* The round's line, as the marble drops in. */}
        <div ref={lineEl} className="font-heading absolute inset-x-0 top-0 text-center text-[64px] font-bold whitespace-nowrap text-white drop-shadow-lg">
          {ROUND_LINES[round] ?? 'Follow the Box!'}
        </div>
        {/* Everything is placed from the middle of the stage. */}
        <div className="absolute top-0 left-1/2 h-full w-0">
          {/* The floor: a soft spot for each place, in its color. */}
          {Array.from({ length: q.boxes }, (_, s) => {
            const c = revealed && truth.slot === s ? GOLD : SPOT_COLORS[s]!;
            return (
              <div
                key={s}
                className="absolute rounded-[50%]"
                style={{
                  left: offset(L, s, gap) - Math.min(L.bw * 0.5, gap / 2 - 12),
                  top: FLOOR - L.bw * 0.19,
                  width: Math.min(L.bw, gap - 24),
                  height: L.bw * 0.32,
                  background: `radial-gradient(closest-side, ${c}66, ${c}22 70%, transparent)`,
                  boxShadow: `inset 0 0 0 5px ${c}77`,
                  transition: still ? undefined : `left ${SETTLE_MS}ms ${SETTLE}, width ${SETTLE_MS}ms ${SETTLE}`,
                }}
              />
            );
          })}
          {Array.from({ length: q.boxes }, (_, i) => (
            <div
              key={i}
              ref={(el) => void (shadowEls.current[i] = el)}
              className="absolute top-0 left-0 rounded-[50%]"
              style={{ width: L.bw * 0.96, height: L.bw * 0.26, background: 'radial-gradient(closest-side, rgba(0,0,0,0.6), rgba(0,0,0,0.25) 60%, transparent)', zIndex: 1 }}
            />
          ))}
          <div ref={glowEl} className="pointer-events-none absolute top-0 left-0 rounded-full opacity-0" style={{ width: L.bw * 0.9, height: L.bw * 0.9, background: `radial-gradient(closest-side, #fff8d6, ${GOLD}99 35%, transparent)`, zIndex: 4 }} />
          <div ref={marbleEl} className="absolute top-0 left-0 opacity-0" style={{ width: L.marble, height: L.marble, zIndex: 5 }}>
            <Marble className="size-full drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)]" />
          </div>
          {Array.from({ length: q.boxes }, (_, i) => (
            <div key={i} ref={(el) => void (boxEls.current[i] = el)} className="absolute top-0 left-0 will-change-transform" style={{ width: L.bw, height: L.bh, transformOrigin: '50% 85%' }}>
              <BoxArt />
            </div>
          ))}
          {/* Each place's number and name, under the floor. */}
          {Array.from({ length: q.boxes }, (_, s) => {
            const right = revealed && truth.slot === s;
            return (
              <div
                key={s}
                className={cn('absolute flex items-center justify-center gap-4', revealed && !right && 'opacity-50')}
                style={{ left: offset(L, s, gap) - gap / 2, width: gap, top: FLOOR + 62, transition: move ? `${move}, opacity 500ms` : 'opacity 500ms' }}
              >
                <Spot slot={s} size={92} ring={right ? GOLD : undefined} />
                <span className={cn('font-heading text-[54px] font-bold whitespace-nowrap', right ? 'text-amber-200' : 'text-white')}>{spotName(s, q.boxes)}</span>
              </div>
            );
          })}
          {/* At the reveal: who picked which. */}
          {revealed &&
            picks.map((seats, s) => (
              <Faces key={s} p={p} seats={seats} right={s === truth.slot} most={most} width={gap - 24} height={stageH - FACES_TOP - 10} style={{ left: offset(L, s, gap) - (gap - 24) / 2, top: FACES_TOP }} />
            ))}
        </div>
      </div>
    </div>
  );
}

/** A place's colored disc with its number. */
function Spot({ slot, size, ring }: { slot: number; size: number; ring?: string }) {
  return (
    <span
      className="font-heading flex shrink-0 items-center justify-center rounded-full font-bold text-slate-950"
      style={{ width: size, height: size, fontSize: size * 0.58, background: SPOT_COLORS[slot], boxShadow: ring ? `0 0 0 ${size * 0.08}px ${ring}, 0 0 ${size * 0.5}px ${ring}` : undefined }}
    >
      {slot + 1}
    </span>
  );
}

/** Everyone who picked a place, under it: the right ones with a check. */
function Faces({ p, seats, right, most, width, height, style }: { p: MinigameProps; seats: string[]; right: boolean; most: number; width: number; height: number; style: CSSProperties }) {
  // One size for every place (the biggest the busiest one fits), so a crowd under one Box doesn't shrink the rest.
  const GAP = 10;
  const size = [104, 88, 74, 62, 52, 44, 38].find((s) => Math.ceil(most / Math.max(1, Math.floor((width + GAP) / (s + GAP)))) * (s + GAP) <= height) ?? 34;
  return (
    <ul className="absolute flex flex-wrap content-start justify-center" style={{ ...style, width, gap: GAP }} aria-label={right ? 'Picked the right Box' : 'Picked this Box'}>
      {seats.map((k, i) => (
        <li key={k} className="quest-rise relative" style={{ animationDelay: `${900 + i * 60}ms` }} title={nameOf(p, k)}>
          <span className={cn('block rounded-full p-1', !right && 'opacity-45 grayscale-[0.4]')} style={{ width: size, height: size, background: p.colors?.[k] ?? '#64748b' }}>
            <Avatar name={nameOf(p, k)} src={p.people[k]?.picture ?? null} className="size-full" />
          </span>
          {right && (
            <Check className="absolute -right-1 -bottom-1 rounded-full bg-emerald-500 p-1 text-white" style={{ width: size * 0.38, height: size * 0.38 }} strokeWidth={3} aria-hidden />
          )}
        </li>
      ))}
    </ul>
  );
}

function FollowAnswer({ clue: q, open, answer }: AnswerProps<FollowPlayerClue>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const choose = (s: number) => {
    if (!open || picked !== null) return;
    setPicked(s);
    answer(s);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const d = Number(e.key);
      if (Number.isInteger(d) && d >= 1 && d <= q.boxes) {
        e.preventDefault();
        choose(d - 1);
        return;
      }
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const at = buttons.current.findIndex((b) => b === document.activeElement);
      const next = at < 0 ? (e.key === 'ArrowLeft' ? q.boxes - 1 : 0) : Math.max(0, Math.min(q.boxes - 1, at + (e.key === 'ArrowLeft' ? -1 : 1)));
      buttons.current[next]?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="flex flex-col gap-3">
      <p className="font-heading text-center text-2xl font-bold">Where’s the marble?</p>
      <div className={cn('grid gap-2 sm:gap-3', q.boxes === 3 ? 'grid-cols-3' : 'grid-cols-4')} role="group" aria-label="The Boxes, left to right">
        {Array.from({ length: q.boxes }, (_, s) => (
          <button
            key={s}
            ref={(el) => void (buttons.current[s] = el)}
            type="button"
            disabled={!open || picked !== null}
            onClick={() => choose(s)}
            aria-label={`${spotName(s, q.boxes)} Box (${s + 1})`}
            className={cn(
              'flex min-h-48 touch-manipulation flex-col items-center justify-center gap-2 rounded-2xl border-4 px-1 py-3 transition-transform select-none active:scale-95 focus-visible:ring-4 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60',
              picked === s && 'scale-95',
            )}
            style={{ borderColor: SPOT_COLORS[s], background: `${SPOT_COLORS[s]}22`, '--tw-ring-color': SPOT_COLORS[s] } as CSSProperties}
          >
            <span className={cn('block', q.boxes === 3 ? 'w-20' : 'w-16')}>
              <BoxArt />
            </span>
            <Spot slot={s} size={q.boxes === 3 ? 44 : 38} />
            <span className={cn('font-semibold', q.boxes === 3 ? 'text-lg' : 'text-base')}>{spotName(s, q.boxes)}</span>
          </button>
        ))}
      </div>
      <p className="text-muted-foreground hidden text-center text-sm sm:block">Keys {Array.from({ length: q.boxes }, (_, s) => s + 1).join(' ')}, or ← → and Enter</p>
    </div>
  );
}

export default watchScreens<FollowQuestion, FollowTruth, FollowPlayerClue>({
  Show: FollowShow,
  Answer: FollowAnswer,
  label: (a, truth) => (typeof a === 'number' ? spotName(a, truth.boxes) : '—'),
  truthLabel: (truth) => (truth.boxes === 3 ? `Under the ${spotName(truth.slot, 3)} Box!` : `Under ${spotName(truth.slot, truth.boxes)}!`),
});
