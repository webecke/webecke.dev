/**
 * Orbit Artillery's board: the field of planets and moons, aiming, a dotted guide for the
 * start of your shot, the turn's shots flying and bursting, and each gunner's shields and
 * what happened each turn.
 *
 * Aiming: an arrow from your moon ends in a handle. The handle's direction is the angle and
 * its distance is the power. Drag anywhere on the field to move it: with a finger the
 * handle moves by as much as your finger does (so your finger never hides it); with a
 * mouse, clicking away from the handle puts it there. Under the field, buttons turn the
 * shot and change its power a little at a time (hold to repeat), and the arrow keys do the
 * same (Shift for bigger steps; Enter fires). Your last shot stays on the field, faint, to
 * adjust from.
 */
import { Button, cn } from '@webecke/ui';
import { Check, Crosshair, Hourglass, Minus, Plus, Rocket, RotateCcw, RotateCw, Shield, Skull, Timer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type Dispatch, type PointerEvent, type ReactNode, type RefObject, type SetStateAction } from 'react';
import { H, MAX_HP, MOON_R, W, fly, type Aim, type Options, type Shot, type TurnLog, type View } from '../../../shared/orbit';
import type { SeatView, TableView } from '../../../shared/table/online';
import type { BoardProps } from '../../table/pages';
import { SeatFace } from '../../table/parts';
import { GRAB_R, aimToward, handleAt, nudge } from './aiming';

export const SEAT_COLORS = ['#ff6b6b', '#4dabf7', '#69db7c', '#ffd43b'];
const PLANET_LOOKS = [
  ['#ffb070', '#b4492b'],
  ['#8fd3ff', '#2b5d9c'],
  ['#c8a2ff', '#5b2fa0'],
  ['#9be7a0', '#2f7a4a'],
];
/** How long a turn's shots take to fly on the page. */
const FLIGHT_MS = 2400;
/** How much of your shot the guide shows, in the rules' steps (a shot flies up to 540). */
const GUIDE_STEPS = 75;
export function Field({ t: table, onMove, stamp, fresh }: BoardProps<View, Options>) {
  const t = table as TableView<View>;
  const v = t.state!;
  const you = t.you;
  const me = you !== null ? v.gunners[you] : null;
  const canAim = !!onMove && !!me && me.fell === null && !v.yourAim && !v.places;
  const [aim, setAim] = useState<Aim>(() => defaultAim(v, you));
  const svg = useRef<SVGSVGElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useNoScroll(box);
  const grab = useRef<{ id: number; start: { x: number; y: number }; handle: { x: number; y: number } } | null>(null);
  const flight = useFlight(v.log, !!fresh);
  const fire = () => onMove?.(aim);

  // A new turn: keep the last aim (gunners adjust from it), but point a new player at their foe.
  useEffect(() => {
    if (you !== null && v.turn === 1) setAim(defaultAim(v, you));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [you]);

  // Arrow keys turn the shot and change its power; Enter fires. Not while typing somewhere.
  const fireRef = useRef(fire);
  fireRef.current = fire;
  useEffect(() => {
    if (!canAim) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const big = e.shiftKey ? 5 : 1;
      const move: Record<string, [number, number]> = {
        ArrowLeft: [-big, 0],
        ArrowRight: [big, 0],
        ArrowUp: [0, big],
        ArrowDown: [0, -big],
      };
      if (move[e.key]) {
        e.preventDefault();
        const [d, p] = move[e.key]!;
        setAim((a) => nudge(a, d, p));
      } else if (e.key === 'Enter' && !(el && /^(BUTTON|A)$/.test(el.tagName))) {
        e.preventDefault();
        fireRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canAim]);

  const guide = useMemo(() => (canAim && you !== null ? fly(v, you, aim, GUIDE_STEPS) : null), [canAim, v, you, aim]);
  const lastShot = canAim && you !== null && !flight.log ? (v.log.at(-1)?.shots.find((s) => s.from === you) ?? null) : null;
  const handle = canAim && me ? handleAt(me, aim) : null;

  function toField(e: PointerEvent<SVGSVGElement>) {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  function onDown(e: PointerEvent<SVGSVGElement>) {
    if (!canAim || !me || !svg.current || grab.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toField(e);
    let h = handleAt(me, aim);
    // A mouse click away from the handle moves it there; a finger always drags it from where it is.
    if (e.pointerType === 'mouse' && Math.hypot(p.x - h.x, p.y - h.y) > GRAB_R) {
      h = p;
      setAim(aimToward(me, p.x, p.y));
    }
    grab.current = { id: e.pointerId, start: p, handle: h };
  }

  function onDrag(e: PointerEvent<SVGSVGElement>) {
    const g = grab.current;
    if (!g || g.id !== e.pointerId || !me) return;
    const p = toField(e);
    setAim(aimToward(me, g.handle.x + p.x - g.start.x, g.handle.y + p.y - g.start.y));
  }

  function onUp(e: PointerEvent<SVGSVGElement>) {
    if (grab.current?.id === e.pointerId) grab.current = null;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr]">
      <div className="flex flex-col gap-3 lg:row-span-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-heading text-lg font-bold">{v.places ? 'The battle is over' : `Turn ${v.turn}`}</span>
          <TurnClock timeLeft={v.timeLeft} stamp={stamp} />
        </div>
        {/* The field is locked in place: touching it never scrolls or zooms the page. Safari
            ignores touch-action on an <svg>, so it is set on this box instead, and the
            touchmove listener (useNoScroll) covers older phones. */}
        <div
          ref={box}
          className="relative mx-auto w-full max-w-[max(16rem,min(100%,calc((100svh-21rem)*0.75)))] touch-none overscroll-none select-none [-webkit-touch-callout:none] lg:max-w-[min(100%,calc((100svh-10rem)*0.75))]"
          onContextMenu={(e) => e.preventDefault()}
        >
          <svg
            ref={svg}
            viewBox={`0 0 ${W} ${H}`}
            className={cn('block w-full rounded-3xl border bg-[#05070f]', canAim && 'cursor-crosshair')}
            role="img"
            aria-label={canAim ? `The field. Aiming at ${aim.angle}°, ${Math.round(aim.power * 100)}% power. Drag to aim; arrow keys turn and change power; Enter fires.` : 'The field'}
            tabIndex={canAim ? 0 : undefined}
            onPointerDown={onDown}
            onPointerMove={onDrag}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <Stars />
            <defs>
              {PLANET_LOOKS.map(([a, b], i) => (
                <radialGradient key={i} id={`planet${i}`} cx="35%" cy="30%" r="75%">
                  <stop offset="0%" stopColor={a} />
                  <stop offset="100%" stopColor={b} />
                </radialGradient>
              ))}
              <radialGradient id="glow">
                <stop offset="0%" stopColor="#fff6c8" />
                <stop offset="40%" stopColor="#ffb347" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#ff5e3a" stopOpacity="0" />
              </radialGradient>
            </defs>
            {v.planets.map((p, i) => (
              <g key={i}>
                <circle cx={p.x} cy={p.y} r={p.r * 1.9} fill={PLANET_LOOKS[p.kind % 4]![0]} opacity={0.06} />
                <circle cx={p.x} cy={p.y} r={p.r} fill={`url(#planet${p.kind % 4})`} />
                {p.kind % 2 === 0 && <ellipse cx={p.x} cy={p.y} rx={p.r * 1.5} ry={p.r * 0.32} fill="none" stroke={PLANET_LOOKS[p.kind % 4]![0]} strokeOpacity={0.45} strokeWidth={3} transform={`rotate(-18 ${p.x} ${p.y})`} />}
              </g>
            ))}
            {lastShot && <path d={pathD(lastShot.path)} fill="none" stroke={SEAT_COLORS[you!]} strokeWidth={2} strokeDasharray="6 8" strokeLinecap="round" opacity={0.3} />}
            {guide && <Guide shot={guide} color={SEAT_COLORS[you!]!} />}
            {v.gunners.map((g, i) => (
              <Moon key={i} g={g} i={i} seat={t.seats[i]!} you={i === you} aim={i === you && canAim ? aim : (v.log.at(-1)?.aims[i] ?? null)} hit={flight.done ? (flight.log?.damage[i] ?? 0) : 0} />
            ))}
            {handle && me && <AimHandle from={me} at={handle} aim={aim} color={SEAT_COLORS[you!]!} />}
            {flight.log && <Shots log={flight.log} progress={flight.progress} />}
          </svg>
        </div>
      </div>

      {canAim && <AimBar aim={aim} setAim={setAim} onFire={fire} hasLast={!!lastShot} />}
      {!canAim && me && me.fell === null && v.yourAim && !v.places && (
        <section className="bg-card shadow-card flex items-center gap-3 rounded-2xl border p-4">
          <Crosshair className="text-primary size-8 shrink-0" />
          <div>
            <p className="font-bold">
              Loaded: {Math.round(v.yourAim.angle)}°, {Math.round(v.yourAim.power * 100)}% power.
            </p>
            <p className="text-muted-foreground flex items-center gap-1 text-sm">
              <Hourglass className="size-4" /> Waiting for {waitingFor(t)}…
            </p>
          </div>
        </section>
      )}
      <aside className="flex flex-col gap-4">
        <Gunners t={t} />
        <History log={v.log} seats={t.seats} />
      </aside>
    </div>
  );
}

/**
 * Keeps a finger on `box` from scrolling the page. React's touch listeners are passive, so
 * they can't stop a scroll; this one isn't.
 */
function useNoScroll(box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const stop = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    el.addEventListener('touchmove', stop, { passive: false });
    return () => el.removeEventListener('touchmove', stop);
  }, [box]);
}

/** The start of your shot, as dots that fade the further out they go. */
function Guide({ shot, color }: { shot: Shot; color: string }) {
  const n = shot.path.length / 2;
  const dots = [];
  for (let i = 1; i < n; i++) {
    const f = i / n;
    dots.push(<circle key={i} cx={shot.path[i * 2]} cy={shot.path[i * 2 + 1]} r={4.5 - f * 2} fill={color} opacity={1 - f * 0.75} />);
  }
  return <g>{dots}</g>;
}

/** The aim arrow from your moon, its handle, and the angle and power beside it. */
function AimHandle({ from, at, aim, color }: { from: { x: number; y: number }; at: { x: number; y: number }; aim: Aim; color: string }) {
  const a = (aim.angle * Math.PI) / 180;
  const sx = from.x + Math.cos(a) * (MOON_R + 14);
  const sy = from.y + Math.sin(a) * (MOON_R + 14);
  // The label sits beside the handle, on the side away from the moon, kept on the field.
  const lx = Math.min(W - 70, Math.max(70, at.x + Math.cos(a) * 46));
  const ly = Math.min(H - 16, Math.max(26, at.y + Math.sin(a) * 34 + 6));
  return (
    <g pointerEvents="none">
      <line x1={sx} y1={sy} x2={at.x} y2={at.y} stroke={color} strokeWidth={3} strokeOpacity={0.55} strokeLinecap="round" />
      <circle cx={at.x} cy={at.y} r={24} fill={color} opacity={0.18} />
      <circle cx={at.x} cy={at.y} r={15} fill={color} fillOpacity={0.45} stroke="#fff" strokeWidth={3} />
      <circle cx={at.x} cy={at.y} r={4} fill="#fff" />
      <g fontFamily="Inter, system-ui, sans-serif" fontWeight={700} textAnchor="middle">
        <rect x={lx - 60} y={ly - 19} width={120} height={26} rx={13} fill="#05070f" fillOpacity={0.75} />
        <text x={lx} y={ly} fill="#e8ecf5" fontSize={17}>
          {aim.angle}° · {Math.round(aim.power * 100)}%
        </text>
      </g>
    </g>
  );
}

/** Under the field: turn the shot, change its power, and fire. */
function AimBar({ aim, setAim, onFire, hasLast }: { aim: Aim; setAim: Dispatch<SetStateAction<Aim>>; onFire: () => void; hasLast: boolean }) {
  return (
    <section className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-3 select-none sm:p-4" aria-label="Aim">
      <div className="grid grid-cols-2 gap-2">
        <Stepper label="Angle" value={`${aim.angle}°`} less={{ label: 'Turn left', icon: <RotateCcw />, step: () => setAim((a) => nudge(a, -0.5, 0)) }} more={{ label: 'Turn right', icon: <RotateCw />, step: () => setAim((a) => nudge(a, 0.5, 0)) }} />
        <Stepper label="Power" value={`${Math.round(aim.power * 100)}%`} less={{ label: 'Less power', icon: <Minus />, step: () => setAim((a) => nudge(a, 0, -1)) }} more={{ label: 'More power', icon: <Plus />, step: () => setAim((a) => nudge(a, 0, 1)) }} />
      </div>
      <Button size="lg" className="touch-manipulation" onClick={onFire}>
        <Rocket /> Fire
      </Button>
      <p className="text-muted-foreground text-center text-xs">
        Drag anywhere on the field to aim. Hold a button to keep turning.{hasLast ? ' The faint line is your last shot.' : ''}
        <span className="hidden md:inline"> Arrow keys work too.</span>
      </p>
    </section>
  );
}

interface Step {
  label: string;
  icon: ReactNode;
  step: () => void;
}

function Stepper({ label, value, less, more }: { label: string; value: string; less: Step; more: Step }) {
  return (
    <div className="bg-muted/50 flex items-center justify-between gap-1 rounded-xl p-1">
      <HoldButton s={less} />
      <span className="flex min-w-0 flex-col items-center leading-tight">
        <span className="text-muted-foreground text-xs">{label}</span>
        <span className="font-bold tabular-nums">{value}</span>
      </span>
      <HoldButton s={more} />
    </div>
  );
}

/** A button that steps once on a press, then keeps stepping, faster and faster, while held. */
function HoldButton({ s }: { s: Step }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const step = useRef(s.step);
  step.current = s.step;
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  function start(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    stop();
    step.current();
    let n = 0;
    const again = () => {
      n++;
      const times = n > 40 ? 4 : n > 15 ? 2 : 1;
      for (let i = 0; i < times; i++) step.current();
      timer.current = setTimeout(again, 50);
    };
    timer.current = setTimeout(again, 350);
  }
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-11 shrink-0 touch-none"
      aria-label={s.label}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={(e) => e.preventDefault()}
      // A press with Enter or Space (no pointer) still steps once.
      onClick={(e) => e.detail === 0 && s.step()}
    >
      {s.icon}
    </Button>
  );
}
function defaultAim(v: View, you: number | null): Aim {
  if (you === null) return { angle: 270, power: 0.6 };
  const me = v.gunners[you]!;
  const foe = v.gunners.find((_, i) => i !== you)!;
  const angle = ((Math.atan2(foe.y - me.y, foe.x - me.x) * 180) / Math.PI + 360) % 360;
  return { angle: Math.round(angle), power: 0.6 };
}

function waitingFor(t: TableView<View>): string {
  const names = t.seats.filter((s, i) => i !== t.you && s.toAct).map((s) => s.name);
  return names.length ? names.join(', ') : 'the shots to fly';
}

const pathD = (p: number[], upTo = p.length) => {
  let d = '';
  for (let i = 0; i + 1 < upTo; i += 2) d += `${i ? 'L' : 'M'}${p[i]} ${p[i + 1]}`;
  return d;
};

/** The last turn's shots, flying: 0 to 1 while they're in the air, then done. */
function useFlight(log: TurnLog[], fresh: boolean): { log: TurnLog | null; progress: number; done: boolean } {
  const last = log.at(-1) ?? null;
  const seen = useRef(fresh ? log.length - 1 : log.length);
  const [state, setState] = useState<{ log: TurnLog | null; progress: number; done: boolean }>({ log: null, progress: 0, done: false });
  useEffect(() => {
    if (!(log.length > seen.current && last)) {
      seen.current = log.length;
      return;
    }
    seen.current = log.length;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let raf = 0;
    let hide: ReturnType<typeof setTimeout> | undefined;
    const tick = (now: number) => {
      const p = reduce ? 1 : Math.min(1, (now - start) / FLIGHT_MS);
      setState({ log: last, progress: p, done: p >= 1 });
      if (p < 1) raf = requestAnimationFrame(tick);
      else hide = setTimeout(() => setState({ log: null, progress: 0, done: false }), 1800);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(hide);
    };
  }, [log.length, last]);
  return state;
}

function Shots({ log, progress }: { log: TurnLog; progress: number }) {
  return (
    <g>
      {log.shots.map((s, k) => (
        <ShotLine key={k} shot={s} progress={progress} />
      ))}
    </g>
  );
}

function ShotLine({ shot, progress }: { shot: Shot; progress: number }) {
  const points = shot.path.length / 2;
  const shown = Math.max(1, Math.floor(points * progress));
  const hx = shot.path[(shown - 1) * 2]!;
  const hy = shot.path[(shown - 1) * 2 + 1]!;
  const color = SEAT_COLORS[shot.from]!;
  const landed = progress >= 1 && shot.end.k !== 'lost';
  return (
    <g>
      <path d={pathD(shot.path, shown * 2)} fill="none" stroke={color} strokeWidth={2.5} strokeOpacity={0.7} strokeLinecap="round" />
      {progress < 1 && (
        <>
          <circle cx={hx} cy={hy} r={9} fill={color} opacity={0.25} />
          <circle cx={hx} cy={hy} r={4} fill="#fff" />
        </>
      )}
      {landed && shot.end.k !== 'lost' && (
        <g className="burst" style={{ transformOrigin: `${shot.end.x}px ${shot.end.y}px` }}>
          <circle cx={shot.end.x} cy={shot.end.y} r={shot.end.k === 'moon' ? 42 : 30} fill="url(#glow)" />
        </g>
      )}
    </g>
  );
}

function Moon({ g, i, seat, you, aim, hit }: { g: View['gunners'][number]; i: number; seat: SeatView; you: boolean; aim: Aim | null; hit: number }) {
  const color = SEAT_COLORS[i]!;
  const a = aim ? (aim.angle * Math.PI) / 180 : -Math.PI / 2;
  const out = g.fell !== null;
  const labelBelow = g.y < H / 2;
  return (
    <g opacity={out ? 0.35 : 1}>
      <circle cx={g.x} cy={g.y} r={MOON_R + 10} fill={color} opacity={you ? 0.18 : 0.08} />
      <line x1={g.x} y1={g.y} x2={g.x + Math.cos(a) * (MOON_R + 12)} y2={g.y + Math.sin(a) * (MOON_R + 12)} stroke="#dfe6f3" strokeWidth={6} strokeLinecap="round" />
      <circle cx={g.x} cy={g.y} r={MOON_R} fill="#c9d1de" stroke={color} strokeWidth={4} />
      <circle cx={g.x - 6} cy={g.y - 4} r={4} fill="#aab4c4" />
      <circle cx={g.x + 5} cy={g.y + 6} r={3} fill="#aab4c4" />
      {/* Shields. */}
      <rect x={g.x - 28} y={g.y + (labelBelow ? MOON_R + 10 : -MOON_R - 16)} width={56} height={6} rx={3} fill="#1f2638" />
      <rect x={g.x - 28} y={g.y + (labelBelow ? MOON_R + 10 : -MOON_R - 16)} width={(56 * g.hp) / MAX_HP} height={6} rx={3} fill={color} />
      <text x={g.x} y={g.y + (labelBelow ? MOON_R + 32 : -MOON_R - 24)} textAnchor="middle" fill="#e8ecf5" fontSize={17} fontWeight={700} fontFamily="Inter, system-ui, sans-serif">
        {seat.name}
        {you && seat.name !== 'You' ? ' (you)' : ''}
      </text>
      {hit > 0 && (
        <text x={g.x + MOON_R + 8} y={g.y - MOON_R} fill="#ff8787" fontSize={26} fontWeight={900} fontFamily="Inter, system-ui, sans-serif" className="float-up">
          −{hit}
        </text>
      )}
    </g>
  );
}

/** A few hundred stars, the same every time. */
function Stars() {
  const stars = useMemo(() => {
    let s = 42;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    return Array.from({ length: 140 }, () => ({ x: r() * W, y: r() * H, r: r() * 1.4 + 0.3, o: r() * 0.6 + 0.2 }));
  }, []);
  return (
    <g>
      {stars.map((st, i) => (
        <circle key={i} cx={st.x} cy={st.y} r={st.r} fill="#fff" opacity={st.o} />
      ))}
    </g>
  );
}

function Gunners({ t }: { t: TableView<View> }) {
  const v = t.state!;
  return (
    <section className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-4" aria-label="Gunners">
      {v.gunners.map((g, i) => {
        const s = t.seats[i]!;
        return (
          <div key={i} className={cn('flex items-center gap-3', g.fell !== null && 'opacity-50')}>
            <span className="relative">
              <SeatFace seat={s} className="size-9" />
              <span className="border-card absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2" style={{ background: SEAT_COLORS[i] }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {s.name}
                {t.you === i && <span className="text-muted-foreground text-xs font-normal"> (you)</span>}
              </span>
              <span className="text-muted-foreground flex items-center gap-1 text-sm">
                {g.fell !== null ? (
                  <>
                    <Skull className="size-3.5" /> Out on turn {g.fell}
                  </>
                ) : v.places ? null : g.aimed ? (
                  <span className="text-primary flex items-center gap-1 font-semibold">
                    <Check className="size-3.5" /> Loaded
                  </span>
                ) : (
                  <>
                    <Hourglass className="size-3.5" /> Aiming…
                  </>
                )}
              </span>
            </span>
            <span className="flex items-center gap-1 font-bold tabular-nums">
              <Shield className="size-4" style={{ color: SEAT_COLORS[i] }} /> {g.hp}
            </span>
          </div>
        );
      })}
    </section>
  );
}

function History({ log, seats }: { log: TurnLog[]; seats: SeatView[] }) {
  const name = (i: number) => seats[i]?.name ?? '?';
  return (
    <section className="bg-card shadow-card flex max-h-80 flex-col gap-2 overflow-y-auto rounded-2xl border p-4" aria-label="What happened">
      <h3 className="text-lg font-bold">Battle log</h3>
      {log.length === 0 && <p className="text-muted-foreground text-sm">Everyone aims in secret; then every shot flies at once. Planets bend them.</p>}
      <ol className="flex flex-col gap-2 text-sm">
        {[...log].reverse().map((l) => (
          <li key={l.turn}>
            <span className="text-muted-foreground font-semibold">Turn {l.turn}</span>
            <ul className="text-muted-foreground">
              {l.shots.map((s, k) => (
                <li key={k}>
                  {name(s.from)}:{' '}
                  {s.end.k === 'moon' ? (s.end.who === s.from ? 'hit their own moon!' : `direct hit on ${name(s.end.who)}`) : s.end.k === 'planet' ? 'hit a planet' : 'lost in space'}
                </li>
              ))}
              {l.fell.map((i) => (
                <li key={`f${i}`} className="text-foreground font-semibold">
                  {name(i)} is out.
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}

function TurnClock({ timeLeft, stamp }: { timeLeft: number | null; stamp: number }) {
  const [now, setNow] = useState(() => Date.now());
  const got = useRef({ stamp, at: Date.now() });
  if (got.current.stamp !== stamp) got.current = { stamp, at: Date.now() };
  useEffect(() => {
    if (timeLeft === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [timeLeft, stamp]);
  if (timeLeft === null) return null;
  const secs = Math.max(0, Math.ceil((got.current.at + timeLeft - now) / 1000));
  return (
    <span className={cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 5 && 'text-destructive')} role="timer" aria-label={`${secs} seconds left`}>
      <Timer className="size-4" /> {secs}s
    </span>
  );
}
