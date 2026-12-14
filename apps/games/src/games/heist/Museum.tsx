/**
 * Heist Night's board: the museum at night as your roles see it (guards and their torches,
 * cameras, pressure plates, the vault), the crew and their pings, picking your step and a
 * ping, and beside it your roles, the alarm, the crew and what happened each round.
 */
import { Button, cn } from '@webecke/ui';
import { Check, Footprints, Hourglass, Siren, Timer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { COLS, CRACK, MAX_ROUNDS, ROLE_INFO, ROWS, colOf, doors, rowOf, type Options, type Ping, type PingKind, type Plan, type Role, type RoundLog, type View } from '../../../shared/heist';
import type { SeatView, TableView } from '../../../shared/table/online';
import type { BoardProps } from '../../table/pages';
import { SeatFace } from '../../table/parts';
import { RoleIcon } from './art';

const CELL = 52;
const W = COLS * CELL;
const H = ROWS * CELL;
export const CREW_COLORS = ['#f06595', '#4dabf7', '#69db7c', '#ffd43b'];

type Mode = 'step' | PingKind;

export function Museum({ t: table, onMove, stamp }: BoardProps<View, Options>) {
  const t = table as TableView<View>;
  const v = t.state!;
  const you = t.you;
  const me = you !== null ? v.crew[you] : null;
  const canPlan = !!onMove && !!me && !me.out && !v.yourPlan && !v.places;
  const [to, setTo] = useState<number | null>(null);
  const [ping, setPing] = useState<Plan['ping']>(null);
  const [mode, setMode] = useState<Mode>('step');
  const [planFor, setPlanFor] = useState(v.round);
  if (planFor !== v.round) {
    setPlanFor(v.round);
    setTo(null);
    setPing(null);
    setMode('step');
  }
  const walls = useMemo(() => new Set(v.walls), [v.walls]);
  const steps = useMemo(() => (canPlan && me ? new Set([me.cell, ...doors(walls, me.cell)]) : new Set<number>()), [canPlan, me, walls]);
  const target = to ?? me?.cell ?? null;

  function tap(c: number) {
    if (!canPlan) return;
    if (mode === 'step') {
      if (steps.has(c)) setTo(c);
      return;
    }
    setPing(ping && ping.cell === c && ping.kind === mode ? null : { cell: c, kind: mode });
  }

  const pos = (c: number) => ({ x: colOf(c) * CELL, y: rowOf(c) * CELL });
  const torch = new Set(v.guards.flatMap((g) => g.sight));
  const watch = new Set(v.guards.flatMap((g) => g.watch));
  const camSeen = new Set(v.cameras.filter((c) => !c.looped).flatMap((c) => c.sight));
  // Your own unsent ping shows as if it were placed.
  const pings: Ping[] = [...v.pings.filter((p) => !(ping && p.seat === you)), ...(ping && you !== null ? [{ seat: you, ...ping }] : [])];
  const last = v.log[v.log.length - 1];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex flex-col gap-3">
        <div className="flex min-h-9 items-center justify-between gap-2">
          <Status v={v} you={you} canPlan={canPlan} />
          <RoundClock timeLeft={v.timeLeft} stamp={stamp} />
        </div>
        <Alarm v={v} last={last} />
        <div className="mx-auto w-full max-w-[min(100%,calc((100svh-14rem)*0.78))]">
          <svg viewBox={`-4 -4 ${W + 8} ${H + 8}`} className="block w-full select-none" role="group" aria-label="The museum">
            <defs>
              <pattern id="heist-floor" width="26" height="26" patternUnits="userSpaceOnUse">
                <rect width="26" height="26" fill="#3a2f2a" />
                <rect width="13" height="26" fill="#433630" />
                <path d="M0 0H26M0 13H13M13 26H26" stroke="#2a221e" strokeWidth="1" />
              </pattern>
              <radialGradient id="heist-torch">
                <stop offset="0%" stopColor="#ffe066" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#ffe066" stopOpacity="0.2" />
              </radialGradient>
            </defs>
            <rect x={-4} y={-4} width={W + 8} height={H + 8} rx={12} fill="#14110f" />
            {Array.from({ length: COLS * ROWS }, (_, c) => {
              const { x, y } = pos(c);
              if (walls.has(c))
                return (
                  <g key={c}>
                    <rect x={x + 1} y={y + 1} width={CELL - 2} height={CELL - 2} rx={3} fill="#5b5f66" />
                    <path d={`M${x + 1} ${y + CELL / 2}H${x + CELL - 1}M${x + CELL / 2} ${y + 1}V${y + CELL / 2}M${x + CELL / 4} ${y + CELL / 2}V${y + CELL - 1}`} stroke="#43464c" strokeWidth={2} />
                  </g>
                );
              const reachable = steps.has(c) && mode === 'step';
              return (
                <g key={c}>
                  <rect x={x + 1} y={y + 1} width={CELL - 2} height={CELL - 2} rx={3} fill="url(#heist-floor)" />
                  {camSeen.has(c) && <rect x={x + 1} y={y + 1} width={CELL - 2} height={CELL - 2} rx={3} fill="#ff3b3b" opacity={0.22} />}
                  {torch.has(c) && <rect x={x + 1} y={y + 1} width={CELL - 2} height={CELL - 2} rx={3} fill="url(#heist-torch)" />}
                  {watch.has(c) && <rect x={x + 4} y={y + 4} width={CELL - 8} height={CELL - 8} rx={4} fill="none" stroke="#ff8a3d" strokeWidth={2.5} strokeDasharray="5 4" />}
                  {(reachable || (canPlan && mode !== 'step')) && (
                    <rect
                      x={x + 3}
                      y={y + 3}
                      width={CELL - 6}
                      height={CELL - 6}
                      rx={6}
                      className="heist-cell cursor-pointer"
                      fill={reachable ? 'rgb(255 255 255 / 0.12)' : 'transparent'}
                      stroke={reachable ? (target === c ? '#fff' : 'rgb(255 255 255 / 0.55)') : 'transparent'}
                      strokeWidth={target === c && reachable ? 3.5 : 2}
                      role="button"
                      tabIndex={reachable || mode !== 'step' ? 0 : undefined}
                      aria-label={mode === 'step' ? (c === me?.cell ? 'Stay here' : `Step to row ${rowOf(c) + 1}, column ${colOf(c) + 1}`) : `Ping ${mode} at row ${rowOf(c) + 1}, column ${colOf(c) + 1}`}
                      onClick={() => tap(c)}
                      onKeyDown={onEnter(() => tap(c))}
                    />
                  )}
                </g>
              );
            })}
            <Door cell={v.exit} pos={pos} />
            {v.vault !== null && <Vault cell={v.vault} pos={pos} crack={v.crack} />}
            {v.plates.map((p) => (
              <Plate key={p} cell={p} pos={pos} />
            ))}
            {v.cameras.map((c) => (
              <CameraMark key={c.cell} cell={c.cell} pos={pos} looped={c.looped} />
            ))}
            {v.guards.map((g, i) => (
              <GuardMark key={i} cell={g.cell} next={g.next} pos={pos} />
            ))}
            {pings.map((p) => (
              <PingMark key={`${p.seat}`} p={p} pos={pos} />
            ))}
            {(() => {
              const shown = v.crew.map((th, i) => (th.out ? null : i === you && canPlan && to !== null ? to : th.cell));
              return v.crew.map((th, i) => {
                const cell = shown[i];
                if (th.out || cell === null || cell === undefined) return null;
                const here = shown.flatMap((c, k) => (c === cell ? [k] : []));
                return <Thief key={i} seat={i} cell={cell} pos={pos} you={i === you} carrier={v.carrier === i} name={t.seats[i]?.name ?? '?'} slot={here.indexOf(i)} crowd={here.length} />;
              });
            })()}
          </svg>
        </div>
        {canPlan ? (
          <div className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-3">
            <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label="What a tap does">
              {(
                [
                  ['step', 'Step'],
                  ['danger', 'Ping danger'],
                  ['go', 'Ping go here'],
                ] as const
              ).map(([m, label]) => (
                <Button key={m} className="min-w-0 flex-1 px-2" variant={mode === m ? 'default' : 'ghost'} aria-pressed={mode === m} onClick={() => setMode(m)}>
                  {label}
                </Button>
              ))}
            </div>
            <p className="text-muted-foreground text-sm">
              {mode === 'step' ? 'Tap a room next door to step there, or your own to stay.' : 'Tap any room to drop your ping there for the crew; tap it again to take it back.'}
            </p>
            <Button size="lg" onClick={() => target !== null && onMove?.({ to: target, ping } satisfies Plan)}>
              <Footprints /> {target === me?.cell ? 'Stay put' : 'Make my move'}
              {ping ? ' and ping' : ''}
            </Button>
          </div>
        ) : (
          !v.places && (
            <p className="text-muted-foreground min-h-11 text-center text-sm">
              {me?.out ? 'You’re out with the van. Root for the crew.' : v.yourPlan ? 'Waiting for the rest of the crew…' : 'Everyone moves at once, then the guards take a step.'}
            </p>
          )
        )}
      </div>
      <div className="flex flex-col gap-4">
        {v.yourRoles.length > 0 && <YourRoles roles={v.yourRoles} />}
        <Crew t={t} />
        <History log={v.log} seats={t.seats} you={you} />
      </div>
    </div>
  );
}

const onEnter = (f: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    f();
  }
};

type Pos = (c: number) => { x: number; y: number };

function Door({ cell, pos }: { cell: number; pos: Pos }) {
  const { x, y } = pos(cell);
  return (
    <g pointerEvents="none">
      <rect x={x + 12} y={y + CELL - 10} width={CELL - 24} height={8} rx={2} fill="#51cf66" />
      <path d={`M${x + 16} ${y + CELL - 12}V${y + 14}H${x + CELL - 16}V${y + CELL - 12}`} fill="none" stroke="#51cf66" strokeWidth={3} />
    </g>
  );
}

function Vault({ cell, pos, crack }: { cell: number; pos: Pos; crack: number }) {
  const { x, y } = pos(cell);
  const cx = x + CELL / 2;
  const cy = y + CELL / 2;
  return (
    <g pointerEvents="none">
      <rect x={x + 7} y={y + 7} width={CELL - 14} height={CELL - 14} rx={5} fill="#868e96" stroke="#ced4da" strokeWidth={2.5} />
      <circle cx={cx} cy={cy} r={10} fill="none" stroke="#343a40" strokeWidth={3} />
      <path d={`M${cx} ${cy - 10}V${cy + 10}M${cx - 10} ${cy}H${cx + 10}`} stroke="#343a40" strokeWidth={2} />
      {crack >= CRACK ? (
        <path d={`M${cx - 6} ${cy - 16}l6 -6 6 6-6 6z`} fill="#63e6be" stroke="#087f5b" strokeWidth={1.5} />
      ) : (
        Array.from({ length: CRACK }, (_, i) => <circle key={i} cx={x + 12 + i * 8} cy={y + CELL - 12} r={3} fill={i < crack ? '#63e6be' : '#495057'} />)
      )}
    </g>
  );
}

function Plate({ cell, pos }: { cell: number; pos: Pos }) {
  const { x, y } = pos(cell);
  return (
    <g pointerEvents="none">
      <rect x={x + 13} y={y + 13} width={CELL - 26} height={CELL - 26} rx={3} fill="#c92a2a" opacity={0.85} stroke="#ffa8a8" strokeWidth={2} />
      <path d={`M${x + 18} ${y + 18}L${x + CELL - 18} ${y + CELL - 18}M${x + CELL - 18} ${y + 18}L${x + 18} ${y + CELL - 18}`} stroke="#ffe3e3" strokeWidth={2} />
    </g>
  );
}

function CameraMark({ cell, pos, looped }: { cell: number; pos: Pos; looped: boolean }) {
  const { x, y } = pos(cell);
  return (
    <g pointerEvents="none" opacity={looped ? 0.5 : 1}>
      <rect x={x + 12} y={y + 16} width={22} height={16} rx={3} fill={looped ? '#868e96' : '#e03131'} stroke="#fff" strokeWidth={1.5} />
      <path d={`M${x + 34} ${y + 20}l8 -4v16l-8 -4z`} fill={looped ? '#868e96' : '#e03131'} stroke="#fff" strokeWidth={1.5} />
      {!looped && <circle cx={x + 18} cy={y + 21} r={2.5} fill="#ffe066" />}
      {looped && <path d={`M${x + 17} ${y + 24}a5 5 0 1 0 5 -5`} fill="none" stroke="#fff" strokeWidth={2} />}
    </g>
  );
}

function GuardMark({ cell, next, pos }: { cell: number; next: number[]; pos: Pos }) {
  const { x, y } = pos(cell);
  const pts = [cell, ...next].map((c) => pos(c)).map((p) => `${p.x + CELL / 2},${p.y + CELL / 2}`);
  return (
    <g pointerEvents="none">
      {next.length > 0 && <polyline points={pts.join(' ')} fill="none" stroke="#ffd43b" strokeWidth={2.5} strokeDasharray="2 6" strokeLinecap="round" opacity={0.85} />}
      <g className="heist-token" style={{ transform: `translate(${x + CELL / 2}px, ${y + CELL / 2}px)` }}>
        <circle r={15} fill="#1c3f94" stroke="#ffd43b" strokeWidth={2.5} />
        <path d="M-9 -4h18l-3 -7h-12z" fill="#0b1f4d" />
        <circle cy={3} r={6} fill="#f1c9a5" />
        <circle cx={-2.5} cy={2} r={1.2} fill="#222" />
        <circle cx={2.5} cy={2} r={1.2} fill="#222" />
      </g>
    </g>
  );
}

function PingMark({ p, pos }: { p: Ping; pos: Pos }) {
  const { x, y } = pos(p.cell);
  const color = CREW_COLORS[p.seat]!;
  const cx = x + CELL - 12;
  const cy = y + 12;
  return (
    <g pointerEvents="none" className="heist-ping">
      <circle cx={cx} cy={cy} r={10} fill={p.kind === 'danger' ? '#e03131' : '#2f9e44'} stroke={color} strokeWidth={3} />
      {p.kind === 'danger' ? (
        <path d={`M${cx} ${cy - 5}V${cy + 1}M${cx} ${cy + 4}v0.5`} stroke="#fff" strokeWidth={2.5} strokeLinecap="round" />
      ) : (
        <path d={`M${cx - 4} ${cy}l3 3 5 -6`} fill="none" stroke="#fff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </g>
  );
}

function Thief({ seat, cell, pos, you, carrier, name, slot, crowd }: { seat: number; cell: number; pos: Pos; you: boolean; carrier: boolean; name: string; slot: number; crowd: number }) {
  const { x, y } = pos(cell);
  const color = CREW_COLORS[seat]!;
  // Thieves sharing a room stand in its corners, a little smaller.
  const spots = [
    [-11, -11],
    [11, 11],
    [11, -11],
    [-11, 11],
  ];
  const [dx, dy] = crowd > 1 ? spots[slot]! : [0, 0];
  const scale = crowd > 1 ? 0.72 : 1;
  return (
    <g className="heist-token" pointerEvents="none" style={{ transform: `translate(${x + CELL / 2 + dx!}px, ${y + CELL / 2 + dy!}px) scale(${scale})` }}>
      {you && <circle r={17} fill="none" stroke="#fff" strokeWidth={2} strokeDasharray="3 3" />}
      <circle r={13} fill="#212529" stroke={color} strokeWidth={3} />
      <path d="M-11 -2h22v-4h-22z" fill={color} />
      <circle cx={-4} cy={-4} r={2} fill="#fff" />
      <circle cx={4} cy={-4} r={2} fill="#fff" />
      <text y={9} textAnchor="middle" fontSize={9} fontWeight={800} fill="#fff" fontFamily="Inter, system-ui, sans-serif">
        {name.slice(0, 2)}
      </text>
      {carrier && <path d="M10 -16l5 -5 5 5-5 5z" fill="#63e6be" stroke="#087f5b" strokeWidth={1.5} />}
    </g>
  );
}

function Status({ v, you, canPlan }: { v: View; you: number | null; canPlan: boolean }) {
  const text = v.places ? (v.won ? 'Clean getaway!' : 'Busted') : canPlan ? 'Your move' : you !== null && v.yourPlan ? 'Move made' : `Round ${v.round}`;
  return (
    <span className="font-heading flex items-center gap-2 text-lg font-bold">
      {text}
      {!v.places && <span className="text-muted-foreground text-sm font-normal">round {v.round} of {MAX_ROUNDS}</span>}
    </span>
  );
}

function Alarm({ v, last }: { v: View; last: RoundLog | undefined }) {
  const rose = last && last.spotted.length > 0;
  return (
    <div className={cn('flex items-center gap-3 rounded-xl border px-3 py-2', v.alarm >= v.maxAlarm - 1 ? 'border-destructive bg-destructive/10' : 'bg-card')} role="meter" aria-label="Alarm" aria-valuenow={v.alarm} aria-valuemin={0} aria-valuemax={v.maxAlarm}>
      <Siren className={cn('size-5 shrink-0', v.alarm ? 'text-destructive' : 'text-muted-foreground', rose && 'heist-siren')} />
      <span className="flex flex-1 gap-1">
        {Array.from({ length: v.maxAlarm }, (_, i) => (
          <span key={i} className={cn('h-3 flex-1 rounded-full border', i < v.alarm ? 'bg-destructive border-destructive' : 'bg-muted border-muted-foreground/30')} />
        ))}
      </span>
      <span className="text-sm font-semibold tabular-nums">
        {v.alarm}/{v.maxAlarm}
      </span>
    </div>
  );
}

function YourRoles({ roles }: { roles: Role[] }) {
  return (
    <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="Your roles">
      <h3 className="text-lg font-bold">You’re the {roles.map((r) => ROLE_INFO[r].name).join(' and ')}</h3>
      {roles.map((r) => (
        <div key={r} className="flex gap-3">
          <RoleIcon role={r} className="text-primary size-6 shrink-0" />
          <p className="text-sm">
            <span className="font-semibold">You see {ROLE_INFO[r].sees}.</span> <span className="text-muted-foreground">{ROLE_INFO[r].does}</span>
          </p>
        </div>
      ))}
    </section>
  );
}

function Crew({ t }: { t: TableView<View> }) {
  const v = t.state!;
  return (
    <section className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-4" aria-label="The crew">
      {v.crew.map((th, i) => {
        const s = t.seats[i]!;
        return (
          <div key={i} className="flex items-center gap-3">
            <span className="relative">
              <SeatFace seat={s} className="size-9" />
              <span className="border-card absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2" style={{ background: CREW_COLORS[i] }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {s.name}
                {t.you === i && s.name !== 'You' && <span className="text-muted-foreground text-xs font-normal"> (you)</span>}
              </span>
              <span className="text-muted-foreground flex items-center gap-1 text-xs">
                {v.roles[i]!.map((r) => (
                  <RoleIcon key={r} role={r} className="size-3.5" />
                ))}
                {v.roles[i]!.map((r) => ROLE_INFO[r].name).join(', ')}
              </span>
            </span>
            <span className="text-muted-foreground text-sm">
              {th.out ? 'Out' : v.places ? null : th.ready ? <Check className="text-primary size-4" aria-label="Moved" /> : <Hourglass className="size-4" aria-label="Thinking" />}
            </span>
          </div>
        );
      })}
    </section>
  );
}

function History({ log, seats, you }: { log: RoundLog[]; seats: SeatView[]; you: number | null }) {
  const name = (i: number) => (i === you ? 'You' : (seats[i]?.name ?? '?'));
  const by = { guard: 'a guard', camera: 'a camera', plate: 'a pressure plate' };
  const crackBefore = (e: RoundLog) => log[e.round - 2]?.crack ?? 0;
  const lines = (e: RoundLog) => [
    ...e.spotted.map((x) => `${name(x.seat)} set off ${by[x.by]}.`),
    ...(e.crack > crackBefore(e) ? [e.crack >= CRACK ? 'The vault is open: the gem is out!' : 'The vault is giving way…'] : []),
    ...(e.looped ? [`A camera was looped.`] : []),
    ...(e.disarmed ? [`${e.disarmed === 1 ? 'A plate was' : `${e.disarmed} plates were`} disarmed.`] : []),
    ...e.out.map((i) => `${name(i)} slipped out.`),
  ];
  const told = [...log].reverse().filter((e) => lines(e).length);
  return (
    <section className="bg-card shadow-card flex max-h-72 flex-col gap-2 overflow-y-auto rounded-2xl border p-4" aria-label="What happened">
      <h3 className="text-lg font-bold">The night so far</h3>
      {told.length === 0 && <p className="text-muted-foreground text-sm">Quiet so far. Find the vault: the Safecracker knows where it is.</p>}
      <ol className="text-muted-foreground flex flex-col gap-1.5 text-sm">
        {told.map((e) => (
          <li key={e.round}>
            <span className="text-foreground font-semibold">Round {e.round}:</span> {lines(e).join(' ')}
          </li>
        ))}
      </ol>
    </section>
  );
}

function RoundClock({ timeLeft, stamp }: { timeLeft: number | null; stamp: number }) {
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
