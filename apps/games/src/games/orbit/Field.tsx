/**
 * Orbit Artillery's board: the field of planets and moons, aiming (drag on the field from
 * your moon, or the two sliders), a dotted guide for the start of your shot, the turn's
 * shots flying and bursting, and each gunner's shields and what happened each turn.
 */
import { Button, cn } from '@webecke/ui';
import { Check, Crosshair, Hourglass, Rocket, Shield, Skull, Timer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { H, MAX_HP, MOON_R, W, fly, type Aim, type Options, type Shot, type TurnLog, type View } from '../../../shared/orbit';
import type { SeatView, TableView } from '../../../shared/table/online';
import type { BoardProps } from '../../table/pages';
import { SeatFace } from '../../table/parts';

export const SEAT_COLORS = ['#ff6b6b', '#4dabf7', '#69db7c', '#ffd43b'];
const PLANET_LOOKS = [
  ['#ffb070', '#b4492b'],
  ['#8fd3ff', '#2b5d9c'],
  ['#c8a2ff', '#5b2fa0'],
  ['#9be7a0', '#2f7a4a'],
];
/** How long a turn's shots take to fly on the page. */
const FLIGHT_MS = 2400;
const GUIDE_STEPS = 50;

export function Field({ t: table, onMove, stamp, fresh }: BoardProps<View, Options>) {
  const t = table as TableView<View>;
  const v = t.state!;
  const you = t.you;
  const me = you !== null ? v.gunners[you] : null;
  const canAim = !!onMove && !!me && me.fell === null && !v.yourAim && !v.places;
  const [aim, setAim] = useState<Aim>(() => defaultAim(v, you));
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const flight = useFlight(v.log, !!fresh);

  // A new turn: keep the last aim (gunners adjust from it), but point a new player at their foe.
  useEffect(() => {
    if (you !== null && v.turn === 1) setAim(defaultAim(v, you));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [you]);

  const guide = useMemo(() => (canAim && you !== null ? fly(v, you, aim, GUIDE_STEPS) : null), [canAim, v, you, aim]);

  function pointAt(e: PointerEvent<SVGSVGElement>) {
    if (!canAim || you === null || !svg.current) return;
    const r = svg.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    const g = v.gunners[you]!;
    const angle = (((Math.atan2(y - g.y, x - g.x) * 180) / Math.PI + 360) % 360);
    const power = Math.min(1, Math.max(0.1, Math.hypot(x - g.x, y - g.y) / 320));
    setAim({ angle: Math.round(angle * 2) / 2, power: Math.round(power * 100) / 100 });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-heading text-lg font-bold">{v.places ? 'The battle is over' : `Turn ${v.turn}`}</span>
          <TurnClock timeLeft={v.timeLeft} stamp={stamp} />
        </div>
        <div className="relative mx-auto w-full max-w-[min(100%,calc((100svh-10rem)*0.75))]">
          <svg
            ref={svg}
            viewBox={`0 0 ${W} ${H}`}
            className={cn('block w-full rounded-3xl border bg-[#05070f]', canAim && 'cursor-crosshair touch-none')}
            role="img"
            aria-label="The field"
            onPointerDown={(e) => {
              if (!canAim) return;
              dragging.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              pointAt(e);
            }}
            onPointerMove={(e) => dragging.current && pointAt(e)}
            onPointerUp={() => (dragging.current = false)}
            onPointerCancel={() => (dragging.current = false)}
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
            {guide && <path d={pathD(guide.path)} fill="none" stroke={SEAT_COLORS[you!]} strokeWidth={3} strokeDasharray="2 9" strokeLinecap="round" opacity={0.9} />}
            {v.gunners.map((g, i) => (
              <Moon key={i} g={g} i={i} seat={t.seats[i]!} you={i === you} aim={i === you && canAim ? aim : (v.log.at(-1)?.aims[i] ?? null)} hit={flight.done ? (flight.log?.damage[i] ?? 0) : 0} />
            ))}
            {flight.log && <Shots log={flight.log} progress={flight.progress} />}
          </svg>
        </div>

        {canAim && (
          <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-3 sm:p-4" aria-label="Aim">
            <p className="text-muted-foreground text-sm">Drag on the field from your moon to aim: further out is more power. Or use the sliders.</p>
            <Slider label="Angle" value={aim.angle} min={0} max={359.5} step={0.5} unit="°" onChange={(angle) => setAim({ ...aim, angle })} />
            <Slider label="Power" value={Math.round(aim.power * 100)} min={10} max={100} step={1} unit="%" onChange={(p) => setAim({ ...aim, power: p / 100 })} />
            <Button size="lg" onClick={() => onMove!(aim)}>
              <Rocket /> Fire
            </Button>
          </section>
        )}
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
      </div>
      <aside className="flex flex-col gap-4">
        <Gunners t={t} />
        <History log={v.log} seats={t.seats} />
      </aside>
    </div>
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

function Slider({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-3">
      <span className="w-14 font-semibold">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="accent-primary h-11 min-w-0 flex-1" />
      <span className="w-14 text-right font-bold tabular-nums">
        {value}
        {unit}
      </span>
    </label>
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
