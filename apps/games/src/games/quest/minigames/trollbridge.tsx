/**
 * Troll Bridge on the phones and the TV (shared/quest/minigames/trollbridge.ts).
 *
 * - **Phone:** this ridge's bridges as big numbered buttons (or the number keys), for the troll
 *   hiding and every goat still crossing. A pick shows only on its own phone and can change
 *   until time's up. Nobody's phone says how a ridge went until the TV has shown it.
 * - **TV:** the goats on a ledge, the bridges over the gorge, and who has picked. At the
 *   reveal the goats walk out (`revealAt` has when what happens), the troll bursts up
 *   and flings those on its bridge, and the rest walk on. Then everything moves on up
 *   the mountain: the ledge they reached is where the next ridge starts, with fewer bridges.
 *
 * The scene is worked out from how long the phase has been going on the screens' clock
 * (src/party/clock.ts), so it holds while the party's paused and a TV that opens late is
 * where the others are. People who reduce motion get each step without the moves between.
 */
import { Avatar, cn } from '@webecke/ui';
import { Check } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { TROLL_PICK_MS, TROLL_REVEAL_MS, type TrollView } from '../../../../shared/quest/minigames/trollbridge';
import { screenNow, useScreenNow } from '../../../party/clock';
import { inkOn } from '../props';
import { BridgeArt, SIGN_COLORS, TrollArt, bridgeKind } from './trollbridge-art';
import { nameOf, useClockBeeps, useSecondsLeft, type MinigameProps, type MinigameScreens } from './types';

/** When each part of the reveal happens, in ms from its start. */
export const revealAt = { walk: 0, there: 1_700, burst: 2_500, landed: 3_700, over: 4_600, told: 4_700 };
/** How long the climb to the next ridge takes, at the start of its pick. */
export const TRAVEL_MS = 2_000;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const listOf = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const goatCount = (n: number) => `${n} ${n === 1 ? 'goat' : 'goats'}`;

/** How long this phase has been going, kept from the first view of it so later ones don't nudge it. */
function useElapsed(v: TrollView, total: number, on: boolean): number {
  const key = `${v.phase}-${v.ridge}`;
  const start = useRef<{ key: string; at: number } | null>(null);
  const now = screenNow();
  if (start.current?.key !== key) start.current = { key, at: now - Math.max(0, total - v.endsIn) };
  const elapsed = now - start.current.at;
  // Every frame while something moves, then not at all.
  const moving = on && elapsed < total;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!moving) return;
    let raf = 0;
    const frame = () => {
      tick((n) => n + 1);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [moving, key]);
  return elapsed;
}

/** What the last reveal did: who was flung and who crossed. */
function outcome(v: TrollView) {
  const went = Object.keys(v.shown?.goats ?? {});
  const flung = went.filter((k) => v.shown!.goats[k] === v.shown!.troll);
  return { went, flung, crossed: went.filter((k) => !flung.includes(k)) };
}

// ---------- The TV's scene ----------

const W = 1600;
const H = 760;
/** The far ledge ends here, and the near one starts there: the gorge is between. */
const FAR = 130;
const NEAR = 440;
/** How far the climb moves the picture: the far ledge becomes the near one. */
const CLIMB = 540;

/** Each ridge's ledge and gorge: a meadow river, a pine canyon, red rock, then snow; and the top. */
const LANDS = [
  { ground: '#7fb95a', edge: '#4f8237', rock: '#80664a', deep: '#2f7fb0', foam: '#a7daf2' },
  { ground: '#4f8a5b', edge: '#2f5f3e', rock: '#5d6370', deep: '#1d3b52', foam: '#5d8fae' },
  { ground: '#d08a4e', edge: '#9c5a2b', rock: '#934a2c', deep: '#4a1f2b', foam: '#8d4a3d' },
  { ground: '#e8eff8', edge: '#a9bdd6', rock: '#6e7f9c', deep: '#20304f', foam: '#7ea3cf' },
  { ground: '#f5d77a', edge: '#c99a35', rock: '#8a6a35', deep: '#20304f', foam: '#7ea3cf' },
];

export interface Spot {
  x: number;
  y: number;
}

/** Spots for `n` faces in a box, in centered rows, and the biggest radius (up to `most`) that fits them. */
export function pack(n: number, box: { x: number; y: number; w: number; h: number }, most: number, label = 0): { r: number; at: Spot[] } {
  if (!n) return { r: most, at: [] };
  let best = { r: 0, cols: 1 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const r = Math.min(most, box.w / cols / 2.25, box.h / rows / (2.25 + label));
    if (r > best.r + 0.01) best = { r, cols };
  }
  const { r, cols } = best;
  const rows = Math.ceil(n / cols);
  // A crowd spread along the ledge, not huddled in its middle.
  const dx = Math.min(box.w / cols, r * 3.4);
  const dy = r * (2.25 + label);
  const at = Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = row === rows - 1 ? n - row * cols : cols;
    return { x: box.x + box.w / 2 + ((i % cols) - (inRow - 1) / 2) * dx, y: box.y + box.h / 2 + (row - (rows - 1) / 2) * dy - (label * r) / 2 };
  });
  return { r, at };
}

const slotX = (n: number, i: number) => (W / n) * (i + 0.5);
const bridgeW = (n: number) => (n >= 5 ? 200 : 230);
const mix = (a: Spot, b: Spot, x: number): Spot => ({ x: a.x + (b.x - a.x) * x, y: a.y + (b.y - a.y) * x });

/** Where goats wait on the near ledge, stand halfway over their bridge, and stop on the far ledge. */
export function places(n: number, waiting: string[], picks: Record<string, number>) {
  const ledge = pack(waiting.length, { x: 60, y: NEAR + 62, w: W - 120, h: H - NEAR - 66 }, 54, 0.62);
  const mid: Record<string, Spot> = {};
  const far: Record<string, Spot> = {};
  let rMid = 46;
  let rFar = 46;
  for (let i = 0; i < n; i++) {
    const on = waiting.filter((k) => picks[k] === i);
    const m = pack(on.length, { x: slotX(n, i) - bridgeW(n) / 2 + 14, y: FAR + 20, w: bridgeW(n) - 28, h: NEAR - FAR - 40 }, 46);
    const f = pack(on.length, { x: slotX(n, i) - W / n / 2 + 12, y: 8, w: W / n - 24, h: FAR - 24 }, 46);
    if (on.length) (rMid = Math.min(rMid, m.r)), (rFar = Math.min(rFar, f.r));
    on.forEach((k, j) => ((mid[k] = m.at[j]!), (far[k] = f.at[j]!)));
  }
  return { ledge: Object.fromEntries(waiting.map((k, i) => [k, ledge.at[i]!])) as Record<string, Spot>, rLedge: ledge.r, mid, rMid, far, rFar };
}

/** A jagged ledge's edge, a little different for each ridge. */
function rim(y: number, seed: number, amp = 12) {
  let d = '';
  for (let i = -8; i <= 40; i++) d += `L${i * 50} ${y + Math.sin(i * 2.3 + seed * 1.7) * amp} `;
  return d;
}

/** One ridge: the gorge, both ledges, and its bridges. Its far ledge reaches up to `top`. */
function Ridge({ ridge, n, last, top = -400 }: { ridge: number; n: number; last: boolean; top?: number }) {
  const land = LANDS[ridge % LANDS.length]!;
  const next = LANDS[last ? 4 : (ridge + 1) % LANDS.length]!;
  const id = useId();
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={next.rock} />
          <stop offset="0.45" stopColor={land.deep} />
          <stop offset="1" stopColor={land.deep} />
        </linearGradient>
      </defs>
      <rect x={-400} y={FAR - 30} width={W + 800} height={NEAR - FAR + 60} fill={`url(#${id})`} />
      {/* The far cliff's face, and the water a long way down. */}
      {Array.from({ length: 24 }, (_, i) => (
        <path key={i} d={`M${-360 + i * 100} ${FAR} l${(i % 3) * 8 - 8} ${58 + ((i * 37) % 44)}`} stroke="rgb(0 0 0 / 0.22)" strokeWidth={8} strokeLinecap="round" />
      ))}
      <g fill="none" stroke={land.foam} strokeWidth={7} strokeLinecap="round" opacity={0.6}>
        {[380, 425, 470].map((y, i) => (
          <path key={y} d={Array.from({ length: 12 }, (_, j) => `M${-380 + j * 200 + i * 70} ${y}q25 -14 50 0t50 0`).join('')} />
        ))}
      </g>
      <path d={`M-400 ${top}V${FAR} ${rim(FAR + 16, ridge)}V${top}Z`} fill={next.edge} />
      <path d={`M-400 ${top}V${FAR} ${rim(FAR, ridge)}V${top}Z`} fill={next.ground} />
      <Growth ridge={last ? 4 : ridge + 1} y={0} />
      {last && (
        <g stroke="#1f2430" strokeWidth={5} strokeLinejoin="round">
          <path d="M800 100V-6" strokeLinecap="round" />
          <path d="M802 -4L870 16L802 38Z" fill="#e63946" />
        </g>
      )}
      <path d={`M-400 1300V${NEAR} ${rim(NEAR + 4, ridge + 5)}V1300Z`} fill={land.ground} />
      <path d={`M-400 ${NEAR} ${rim(NEAR + 4, ridge + 5)}`} fill="none" stroke={land.edge} strokeWidth={16} strokeLinejoin="round" />
      <Growth ridge={ridge} y={NEAR + 40} />
      {Array.from({ length: n }, (_, i) => (
        <g key={i} transform={`translate(${slotX(n, i)} 0)`}>
          <rect x={-bridgeW(n) / 2 + 14} y={FAR + 4} width={bridgeW(n)} height={NEAR - FAR} fill="rgb(0 0 0 / 0.3)" />
          <g transform={`translate(0 ${FAR - 14})`}>
            <BridgeArt kind={bridgeKind(ridge, i)} w={bridgeW(n)} h={NEAR - FAR + 34} />
          </g>
        </g>
      ))}
    </g>
  );
}

/** What grows on a ledge, off to the sides: flowers, pines, cactus, snowy firs. */
function Growth({ ridge, y }: { ridge: number; y: number }) {
  const kind = ridge % LANDS.length;
  return (
    <g>
      {[-330, -190, -70, 1670, 1800, 1930].map((x, i) => (
        <g key={x} transform={`translate(${x} ${y + 60 + (i % 3) * 26})`} stroke="#1f2430" strokeWidth={4} strokeLinejoin="round">
          {kind === 0 || kind === 4 ? (
            <circle r={22} fill={kind ? '#fff3c4' : '#5d9c40'} />
          ) : kind === 2 ? (
            <path d="M-9 40V-34a9 9 0 0 1 18 0V40ZM9 10h16v-20" fill="#4c8a52" />
          ) : (
            <path d="M0 -60L34 0H12L40 40H-40L-12 0H-34Z" fill={kind === 1 ? '#2f6b45' : '#cfe0f3'} />
          )}
        </g>
      ))}
    </g>
  );
}

/** A bridge's number, on a sign at its foot. */
function Sign({ n, i, lit }: { n: number; i: number; lit?: boolean }) {
  return (
    <g transform={`translate(${slotX(n, i)} ${NEAR + 18})`}>
      <rect x={-36} y={-36} width={72} height={66} rx={16} fill={SIGN_COLORS[i]} stroke={lit ? '#ffd36a' : '#fff'} strokeWidth={lit ? 10 : 6} />
      <text y={17} textAnchor="middle" fill="#fff" fontSize={52} fontWeight={800} className="font-heading">
        {i + 1}
      </text>
    </g>
  );
}

/** A goat's face in its team's color, with its name and a check once it's picked. */
function Goat({ p, k, at, r, label, picked, turn = 0, size = 1, fade = 1 }: { p: MinigameProps; k: string; at: Spot; r: number; label?: boolean; picked?: boolean; turn?: number; size?: number; fade?: number }) {
  const id = useId();
  const person = p.people[k];
  const color = p.colors?.[k] ?? '#94a3b8';
  const name = nameOf(p, k);
  return (
    <g transform={`translate(${at.x} ${at.y})`} opacity={fade}>
      <g transform={`rotate(${turn}) scale(${size})`}>
        <circle r={r} fill={color} stroke="#1f2430" strokeWidth={3} />
        <clipPath id={id}>
          <circle r={r * 0.86} />
        </clipPath>
        {person?.picture ? (
          <image href={person.picture} x={-r * 0.86} y={-r * 0.86} width={r * 1.72} height={r * 1.72} clipPath={`url(#${id})`} preserveAspectRatio="xMidYMid slice" />
        ) : (
          <text y={r * 0.36} textAnchor="middle" fill={inkOn(color)} fontSize={r} fontWeight={800}>
            {name.charAt(0).toUpperCase()}
          </text>
        )}
      </g>
      {picked && (
        <g transform={`translate(${r * 0.75} ${-r * 0.7})`}>
          <circle r={r * 0.38} fill="#16a34a" stroke="#fff" strokeWidth={4} />
          <path d={`M${-r * 0.17} 0l${r * 0.12} ${r * 0.13}l${r * 0.22} ${-r * 0.25}`} fill="none" stroke="#fff" strokeWidth={r * 0.1} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {label && (
        <text y={r * 1.6} textAnchor="middle" fontSize={r * 0.5} fontWeight={700} fill="#fff" stroke="#1f2430" strokeWidth={r * 0.13} strokeLinejoin="round" paintOrder="stroke">
          {name.length > 10 ? `${name.slice(0, 9)}…` : name}
        </text>
      )}
    </g>
  );
}

function Scene({ p, v }: { p: MinigameProps; v: TrollView }) {
  const [still] = useState(reduceMotion);
  const picking = v.phase === 'pick';
  const total = picking ? TROLL_PICK_MS : TROLL_REVEAL_MS;
  const climbing = picking && v.ridge > 0;
  const raw = useElapsed(v, total, !still && (v.phase === 'reveal' || climbing));
  // Reduced motion: the same steps, looked at a few times a second, without the moves between.
  useScreenNow(still && v.phase === 'reveal', 200);
  const t = v.phase === 'reveal' ? raw : Infinity;
  const n = v.bridges[v.ridge]!;

  // Where each goat stood at the end of the last reveal, to climb from.
  const from = useRef<Record<string, Spot>>({});
  const { flung, went } = outcome(v);
  const waiting = v.shown ? v.goats.filter((k) => went.includes(k)) : v.up;
  const spots = useMemo(() => places(n, waiting, v.shown?.goats ?? {}), [n, waiting.join(), JSON.stringify(v.shown?.goats)]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (v.shown) from.current = spots.far;
  }, [spots, v.shown]);

  const climb = climbing && !still ? ease(clamp(raw / TRAVEL_MS)) : 1;
  const part = (a: number, b: number) => (still ? (t >= b ? 1 : 0) : clamp((t - a) / (b - a)));
  const walk = ease(part(revealAt.walk, revealAt.there));
  const on = ease(part(revealAt.landed - 500, revealAt.over));
  const burst = part(revealAt.burst, revealAt.burst + 260);
  const fly = part(revealAt.burst + 120, revealAt.landed);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="size-full overflow-visible" aria-hidden>
      <g transform={`translate(0 ${(climb - 1) * CLIMB})`}>
        <Ridge ridge={v.ridge} n={n} last={v.ridge === v.bridges.length - 1} />
      </g>
      {/* The one just crossed, on top: its far ledge runs on into this one's near ledge. */}
      {climb < 1 && (
        <g transform={`translate(0 ${climb * CLIMB})`}>
          <Ridge ridge={v.ridge - 1} n={v.bridges[v.ridge - 1]!} last={false} top={NEAR - CLIMB + 70} />
        </g>
      )}
      {v.shown && burst > 0 && (
        <g transform={`translate(${slotX(n, v.shown.troll)} ${(FAR + NEAR) / 2 + 20})`}>
          <ellipse rx={bridgeW(n) * 0.56 * burst} ry={70 * burst} cy={52} fill="#10131c" />
          <g transform={`translate(0 ${(1 - burst) * 90}) scale(${(still ? 1 : 0.3 + 0.7 * burst + Math.sin(clamp((t - revealAt.burst) / 500) * Math.PI) * 0.18) * 1.12})`}>
            <TrollArt />
          </g>
          <Goat p={p} k={v.troll} at={{ x: 0, y: 84 }} r={34} />
        </g>
      )}
      <g transform={`translate(0 ${(climb - 1) * CLIMB})`}>
        {Array.from({ length: n }, (_, i) => (
          <Sign key={i} n={n} i={i} lit={t >= revealAt.burst && v.shown?.troll === i} />
        ))}
      </g>
      {waiting.map((k) => {
        const home = spots.ledge[k]!;
        if (!v.shown) {
          const start = from.current[k];
          // The far ledge they reached slides down to be this ridge's near one, and they spread out along it.
          const at = climb < 1 && start ? mix({ x: start.x, y: start.y }, home, climb) : home;
          const r = climb < 1 && start ? 40 + (spots.rLedge - 40) * climb : spots.rLedge;
          return <Goat key={k} p={p} k={k} at={at} r={r} label={climb === 1} picked={v.picked.includes(k)} />;
        }
        const mid = spots.mid[k]!;
        const caught = flung.includes(k);
        if (caught && fly > 0) {
          const i = flung.indexOf(k);
          const away = (i % 2 ? 1 : -1) * (180 + ((i * 97) % 320));
          return <Goat key={k} p={p} k={k} at={{ x: mid.x + away * fly, y: mid.y - 560 * fly + 260 * fly * fly }} r={spots.rMid} turn={(i % 2 ? 1 : -1) * 900 * fly} size={1 + fly * 0.5} fade={still ? 0 : 1 - clamp((fly - 0.7) / 0.3)} />;
        }
        const at = walk < 1 ? mix(home, mid, walk) : caught ? mid : mix(mid, spots.far[k]!, on);
        const r = walk < 1 ? spots.rLedge + (spots.rMid - spots.rLedge) * walk : spots.rMid + (caught ? 0 : (spots.rFar - spots.rMid) * on);
        // A trot, while it's walking.
        const hop = !still && ((walk > 0 && walk < 1) || (on > 0 && on < 1)) ? Math.abs(Math.sin(t / 90 + at.x)) * 10 : 0;
        return <Goat key={k} p={p} k={k} at={{ x: at.x, y: at.y - hop }} r={r} label={walk === 0} />;
      })}
    </svg>
  );
}

function Face({ p, k, className, dim }: { p: MinigameProps; k: string; className?: string; dim?: boolean }) {
  return (
    <span className={cn('inline-block shrink-0 rounded-full p-[0.2rem]', className, dim && 'opacity-70 grayscale')} style={{ background: p.colors?.[k] ?? '#94a3b8' }}>
      <Avatar name={nameOf(p, k)} src={p.people[k]?.picture ?? null} className="size-full" />
    </span>
  );
}

/** What just happened on a ridge, in a line. */
function revealLine(p: MinigameProps, v: TrollView): string {
  const { flung } = outcome(v);
  const bridge = `Bridge ${v.shown!.troll + 1}!`;
  if (!flung.length) return `${bridge} Nobody was on it!`;
  return flung.length <= 3 ? `${bridge} ${listOf(flung.map((k) => nameOf(p, k)))} went flying!` : `${bridge} ${goatCount(flung.length)} went flying!`;
}

const winLine = (v: TrollView) => (v.winner === 'b' ? 'The goats made it!' : v.trolls.length > 1 ? 'The trolls win!' : 'The troll wins!');

function Seconds({ v, className }: { v: TrollView; className?: string }) {
  const left = useSecondsLeft(v.phase === 'pick' ? v.endsIn : null);
  if (left === null) return null;
  return (
    <span className={cn('font-heading font-bold tabular-nums', left <= 5 && 'motion-safe:animate-pulse', className)} role="timer" aria-label={`${left} seconds to pick`}>
      {left}
    </span>
  );
}

function TrollTv(p: MinigameProps) {
  const v = p.view as TrollView;
  const endAt = useMemo(() => (v.phase === 'pick' ? screenNow() + v.endsIn : null), [v]);
  useClockBeeps(endAt, `troll-${v.ridge}`);
  const told = useTold(v);
  const land = LANDS[v.ridge % LANDS.length]!;
  const troll = nameOf(p, v.troll);
  // Until the TV has shown the ridge, the counts are as they were before it.
  const fresh = v.phase === 'reveal' && !told ? outcome(v).flung : [];
  const up = v.up.length + fresh.length;
  const out = v.goats.filter((k) => v.out[k] !== undefined && !fresh.includes(k));
  const ended = v.phase === 'end' || v.phase === 'done';
  const line = v.phase === 'pick' ? `${troll} is hiding. Goats, pick a bridge!` : !v.shown ? '' : told ? revealLine(p, v) : 'Here they go…';
  return (
    <div className="relative flex h-full flex-col overflow-hidden text-white" style={{ background: land.ground }}>
      <header className="relative z-10 bg-[#1b1530] px-[1.6rem] pt-[1rem] pb-[0.8rem] shadow-xl">
        <div className="flex items-center gap-[1.4rem]">
          <Face p={p} k={v.troll} className="size-[5rem]" />
          <div className="min-w-0 flex-1">
            <p className="font-heading truncate text-[2.6rem] leading-tight font-bold" role="status">
              {ended ? winLine(v) : line}
            </p>
            <p className="flex items-center gap-[1rem] text-[1.6rem] leading-snug text-white/85">
              <span className="font-semibold whitespace-nowrap text-[#ffd36a]">
                Ridge {v.ridge + 1} of {v.bridges.length}
              </span>
              <span className="truncate">
                {goatCount(up)} left · {v.need === 1 ? '1 must make it' : `${v.need} must make it`}
              </span>
            </p>
          </div>
          {v.phase === 'pick' && (
            <span className="flex shrink-0 flex-col items-center text-[1.3rem] leading-tight">
              <span className={cn('flex size-[3.2rem] items-center justify-center rounded-full', v.picked.includes(v.troll) ? 'bg-[#16a34a]' : 'bg-white/15')}>{v.picked.includes(v.troll) ? <Check className="size-[2rem]" strokeWidth={3.5} aria-hidden /> : '…'}</span>
              {v.picked.includes(v.troll) ? 'Hidden' : 'Hiding'}
            </span>
          )}
          <Seconds v={v} className="w-[5rem] shrink-0 text-right text-[4.4rem] leading-none" />
        </div>
        {(v.trolls.length > 1 || out.length > 0) && (
          <div className="mt-[0.5rem] flex items-center gap-[2rem] text-[1.3rem] text-white/80">
            {v.trolls.length > 1 && (
              <span className="flex shrink-0 items-center gap-[0.4rem]">
                Trolls, taking turns:
                {v.trolls.map((k) => (
                  <Face key={k} p={p} k={k} className={cn('size-[2.2rem]', k === v.troll && 'outline-[0.2rem] outline-offset-1 outline-[#ffd36a]')} />
                ))}
              </span>
            )}
            {out.length > 0 && (
              <span className="flex min-w-0 items-center gap-[0.3rem]">
                <span className="mr-[0.2rem] shrink-0">Out:</span>
                {out.map((k) => (
                  <Face key={k} p={p} k={k} dim className={out.length > 12 ? 'size-[1.7rem] p-[0.12rem]' : 'size-[2.2rem]'} />
                ))}
              </span>
            )}
          </div>
        )}
      </header>
      <div className="min-h-0 flex-1">
        <Scene p={p} v={v} />
      </div>
      {ended && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-[1.6rem] bg-black/55 px-[3rem] text-center">
          <p className="quest-title-in font-heading text-[6.5rem] leading-none font-bold [text-shadow:0_0.3rem_0_rgb(0_0_0/0.5)]">{winLine(v)}</p>
          <div className="flex max-w-[60rem] flex-wrap justify-center gap-[0.8rem]">
            {(v.winner === 'b' ? v.up : v.trolls).map((k) => (
              <Face key={k} p={p} k={k} className="quest-rise size-[6rem]" />
            ))}
          </div>
          <p className="text-[2.2rem]">{v.winner === 'b' ? `${goatCount(v.up.length)} crossed every ridge.` : v.up.length ? `Only ${goatCount(v.up.length)} left, and ${v.need} had to make it.` : 'No goats left.'}</p>
        </div>
      )}
    </div>
  );
}

/** Whether the TV has shown how this ridge went, so words (and phones) don't run ahead of it. */
function useTold(v: TrollView): boolean {
  const start = useRef<{ ridge: number; at: number } | null>(null);
  const on = v.phase === 'reveal';
  const now = useScreenNow(on, 150);
  if (!on) return v.phase !== 'pick';
  if (start.current?.ridge !== v.ridge) start.current = { ridge: v.ridge, at: screenNow() - Math.max(0, TROLL_REVEAL_MS - v.endsIn) };
  return Math.max(now, screenNow()) - start.current.at >= revealAt.told;
}

// ---------- A phone ----------

function Big({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="bg-muted flex min-h-56 flex-col items-center justify-center gap-2 rounded-3xl px-4 py-8 text-center">
      <p className="font-heading text-3xl leading-tight font-bold" role="status">
        {title}
      </p>
      {children && <p className="text-muted-foreground">{children}</p>}
    </div>
  );
}

function TrollPhone(p: MinigameProps) {
  const v = p.view as TrollView;
  const told = useTold(v);
  const me = p.you;
  const hiding = me === v.troll;
  const troll = me !== null && v.trolls.includes(me);
  const goat = me !== null && v.goats.includes(me);
  const troller = nameOf(p, v.troll);
  const pickable = v.phase === 'pick' && !p.disabled && (hiding || (me !== null && v.up.includes(me)));
  const n = v.bridges[v.ridge]!;
  const live = useRef({ n, send: p.send });
  live.current = { n, send: p.send };

  useEffect(() => {
    if (!pickable) return;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof Element && e.target.closest('input, textarea, [role="dialog"]'))) return;
      const i = Number(e.key) - 1;
      if (Number.isInteger(i) && i >= 0 && i < live.current.n) live.current.send({ t: 'pick', bridge: i });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [pickable]);

  if (v.phase === 'end' || v.phase === 'done') {
    const won = v.winner === 'a' ? troll : goat;
    return <Big title={winLine(v)}>{troll || goat ? (won ? 'You won!' : 'Better luck next time.') : null}</Big>;
  }

  const { flung } = outcome(v);
  if (v.phase === 'reveal') {
    if (!told) return <Big title="Look at the TV!">{v.mine !== null && (hiding || (me !== null && me in (v.shown?.goats ?? {}))) ? `You’re ${hiding ? 'under' : 'on'} bridge ${v.mine + 1}.` : null}</Big>;
    if (hiding) return <Big title={flung.length ? `You flung ${goatCount(flung.length)}!` : 'You got nobody!'}>{flung.length ? listOf(flung.map((k) => nameOf(p, k))) : 'They all picked another bridge.'}</Big>;
    if (me !== null && flung.includes(me)) return <Big title="Flung!">{troller} was under your bridge.</Big>;
    if (me !== null && v.up.includes(me)) return <Big title="You made it!">{v.ridge + 1 < v.bridges.length ? 'On to the next ridge.' : 'That was the last ridge.'}</Big>;
    return <Big title={flung.length ? `${goatCount(flung.length)} flung!` : 'Everyone made it!'} />;
  }

  const head = (
    <p className="text-muted-foreground flex items-center justify-between gap-3">
      <span>
        Ridge {v.ridge + 1} of {v.bridges.length} · {goatCount(v.up.length)} left, {v.need} must make it
      </span>
      <Seconds v={v} className="text-foreground text-2xl" />
    </p>
  );
  if (!pickable) {
    const next = troll ? v.trolls[(v.trolls.indexOf(v.troll) + 1) % v.trolls.length] === me : false;
    return (
      <div className="flex flex-col gap-3">
        {head}
        {troll && !hiding ? (
          <Big title={`${troller}’s turn to hide`}>{next ? 'You hide on the next ridge. ' : ''}Help throw the goats off.</Big>
        ) : goat && me !== null && v.out[me] !== undefined ? (
          <Big title="You’re out">You were flung at ridge {v.out[me]! + 1}. Help the others guess!</Big>
        ) : (
          <Big title="They’re picking">Watch the TV.</Big>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {head}
      <p className="font-heading text-2xl leading-tight font-bold">{hiding ? 'Hide under a bridge' : `Pick a bridge. ${troller} is under one.`}</p>
      <div className={cn('grid gap-3', n === 4 || n === 2 ? 'grid-cols-2' : 'grid-cols-6')} role="group" aria-label={hiding ? 'Hide under' : 'Cross by'}>
        {Array.from({ length: n }, (_, i) => {
          const mine = v.mine === i;
          return (
            <button
              key={i}
              type="button"
              aria-pressed={mine}
              aria-label={`Bridge ${i + 1}`}
              onClick={() => p.send({ t: 'pick', bridge: i })}
              className={cn(
                'focus-visible:ring-foreground relative flex h-36 touch-manipulation items-center justify-center overflow-hidden rounded-2xl border-4 bg-[#2f5f7d] focus-visible:ring-4 focus-visible:outline-none',
                n === 5 ? (i < 3 ? 'col-span-2' : 'col-span-3') : n === 3 && 'col-span-2',
                mine ? 'border-[#ffd36a] shadow-lg' : v.mine === null ? 'border-transparent' : 'border-transparent opacity-65',
              )}
            >
              <svg viewBox="-60 0 120 150" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
                <g transform="scale(0.5)">
                  <BridgeArt kind={bridgeKind(v.ridge, i)} w={160} h={300} />
                </g>
              </svg>
              <span className="font-heading relative flex size-14 items-center justify-center rounded-2xl border-4 border-white text-3xl font-bold text-white" style={{ background: SIGN_COLORS[i] }}>
                {i + 1}
              </span>
              {mine && (
                <span className="absolute top-1.5 right-1.5 flex size-8 items-center justify-center rounded-full bg-[#16a34a] text-white ring-2 ring-white">
                  <Check className="size-5" strokeWidth={3.5} aria-hidden />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-muted-foreground text-center" aria-live="polite">
        {v.mine === null ? 'Keep your phone to yourself.' : `Bridge ${v.mine + 1}. You can change it until time’s up.`}
      </p>
    </div>
  );
}

const screens: MinigameScreens = { Phone: TrollPhone, Tv: TrollTv };
export default screens;
