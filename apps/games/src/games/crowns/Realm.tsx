/**
 * Four Crowns' board: the realm (fields, lakes, towns, the castles in the corners and the
 * throne in the middle, tinted by who holds them), every army, last round's marches, and
 * giving this round's orders: tap an army, then a land next door. Beside it the kingdoms
 * and what happened each round. Your own castle is always drawn in the bottom-left corner.
 */
import { Button, cn } from '@webecke/ui';
import { Check, Crown, Hourglass, Send, Shield, Swords, Timer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CASTLES, HARVEST, LANDS, ROUNDS, SIZE, THRONE, colOf, crownsOf, rowOf, touches, type Army, type Options, type Order, type RoundLog, type View } from '../../../shared/crowns';
import type { SeatView, TableView } from '../../../shared/table/online';
import type { BoardProps } from '../../table/pages';
import { SeatFace } from '../../table/parts';

const CELL = 60;
const W = SIZE * CELL;

/** The four kingdoms, by seat. */
export const KINGDOMS = [
  { name: 'Ruby', color: '#e03131', dark: '#7d1212', light: '#ffc9c9' },
  { name: 'Sapphire', color: '#1c7ed6', dark: '#0b3a6b', light: '#a5d8ff' },
  { name: 'Emerald', color: '#2f9e44', dark: '#14532d', light: '#b2f2bb' },
  { name: 'Topaz', color: '#f59f00', dark: '#7a4a00', light: '#ffe8a3' },
];

const TOWN_NAMES = ['Ashford', 'Briarwood', 'Coldwater', 'Dunmore', 'Elmstead', 'Foxhollow', 'Greystone', 'Hartwell'];
const TOWN_CELLS = LANDS.flatMap((l, c) => (l === 'town' ? [c] : []));

/** A land's name, for the history and screen readers. */
export function landName(c: number): string {
  if (c === THRONE) return 'the Throne';
  const castle = CASTLES.indexOf(c);
  if (castle >= 0) return `${KINGDOMS[castle]!.name} Castle`;
  const town = TOWN_CELLS.indexOf(c);
  if (town >= 0) return TOWN_NAMES[town]!;
  return 'the fields';
}
const atLand = (c: number) => (crownsOf(c) ? `at ${landName(c)}` : 'in the fields');

/** Turns the realm so the seat's castle sits bottom left (the realm looks the same from every corner). */
function turner(seat: number | null) {
  return (c: number) => {
    const col = colOf(c);
    const row = rowOf(c);
    const [x, y] = seat === 1 ? [SIZE - 1 - col, SIZE - 1 - row] : seat === 2 ? [row, SIZE - 1 - col] : seat === 3 ? [SIZE - 1 - row, col] : [col, row];
    return { x: x * CELL, y: y * CELL };
  };
}

type Mode = 'move' | 'support';

export function Realm({ t: table, onMove, stamp }: BoardProps<View, Options>) {
  const t = table as TableView<View>;
  const v = t.state!;
  const you = t.you;
  const mine = useMemo(() => v.armies.filter((a) => a.seat === you), [v.armies, you]);
  const canPlan = !!onMove && you !== null && !v.yourOrders && !v.places && mine.length > 0;
  const [orders, setOrders] = useState<Record<number, Order>>({});
  const [picked, setPicked] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>('move');
  const [planFor, setPlanFor] = useState(v.round);
  if (planFor !== v.round) {
    // A new round clears the orders (before drawing, so none point at an army that's gone).
    setPlanFor(v.round);
    setOrders({});
    setPicked(null);
    setMode('move');
  }
  const pos = useMemo(() => turner(you), [you]);
  const at = useMemo(() => new Map(v.armies.map((a) => [a.cell, a])), [v.armies]);
  const pickedArmy = picked !== null ? mine.find((a) => a.id === picked) : undefined;
  const shown: Order[] = canPlan ? Object.values(orders) : (v.yourOrders ?? []);
  const last = v.log[v.log.length - 1];

  function tap(c: number) {
    if (!canPlan) return;
    const own = at.get(c);
    if (pickedArmy && c === pickedArmy.cell) {
      setPicked(null);
      return;
    }
    if (pickedArmy && touches(pickedArmy.cell, c)) {
      setOrders({ ...orders, [pickedArmy.id]: { army: pickedArmy.id, kind: mode, to: c } });
      setPicked(null);
      return;
    }
    if (own && own.seat === you) {
      setPicked(own.id);
      setMode('move');
    }
  }
  function hold() {
    if (!pickedArmy) return;
    const next = { ...orders };
    delete next[pickedArmy.id];
    setOrders(next);
    setPicked(null);
  }
  function send() {
    onMove?.(Object.values(orders));
    setPicked(null);
  }

  const tappable = (c: number) => canPlan && LANDS[c] !== 'lake' && ((at.get(c)?.seat === you) || (!!pickedArmy && touches(pickedArmy.cell, c)));
  const counts = { move: shown.filter((o) => o.kind === 'move').length, support: shown.filter((o) => o.kind === 'support').length };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex flex-col gap-3">
        <div className="flex min-h-9 items-center justify-between gap-2">
          <Status v={v} you={you} canPlan={canPlan} />
          <RoundClock timeLeft={v.timeLeft} stamp={stamp} />
        </div>
        <div className="mx-auto w-full max-w-[min(100%,calc(100svh-15rem))]">
          <svg viewBox={`-6 -6 ${W + 12} ${W + 12}`} className="block w-full select-none" role="group" aria-label="The realm">
            <defs>
              <pattern id="crowns-grass" width="20" height="20" patternUnits="userSpaceOnUse">
                <rect width="20" height="20" fill="#9cc27a" />
                <path d="M4 14l2 -5 2 5M13 7l2 -5 2 5" fill="none" stroke="#86ad63" strokeWidth="1.4" />
              </pattern>
              <pattern id="crowns-water" width="24" height="12" patternUnits="userSpaceOnUse">
                <rect width="24" height="12" fill="#4f8fc0" />
                <path d="M0 6q6 -4 12 0t12 0" fill="none" stroke="#7fb3dc" strokeWidth="1.5" />
              </pattern>
              <marker id="crowns-head" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
                <path d="M0 0L10 5L0 10z" fill="context-stroke" />
              </marker>
            </defs>
            <rect x={-6} y={-6} width={W + 12} height={W + 12} rx={14} fill="#5c4630" />
            {LANDS.map((land, c) => {
              const { x, y } = pos(c);
              const owner = v.owner[c];
              const k = owner !== null && owner !== undefined ? KINGDOMS[owner]! : null;
              return (
                <g key={c}>
                  <rect x={x + 1} y={y + 1} width={CELL - 2} height={CELL - 2} rx={4} fill={land === 'lake' ? 'url(#crowns-water)' : 'url(#crowns-grass)'} />
                  {k && <rect x={x + 1} y={y + 1} width={CELL - 2} height={CELL - 2} rx={4} fill={k.color} opacity={0.32} stroke={k.color} strokeWidth={3} />}
                  {land === 'town' && <Town x={x} y={y} />}
                  {land === 'castle' && <Castle x={x} y={y} flag={k?.color ?? '#adb5bd'} />}
                  {land === 'throne' && <Throne x={x} y={y} flag={k?.color ?? '#adb5bd'} />}
                </g>
              );
            })}
            {last && <LastRound log={last} pos={pos} />}
            {v.armies.map((a) => (
              <ArmyMark key={a.id} a={a} pos={pos} you={a.seat === you} picked={a.id === picked} ordered={canPlan && a.seat === you && !!orders[a.id]} />
            ))}
            {shown.map((o) => {
              const a = v.armies.find((x) => x.id === o.army);
              return a && o.kind !== 'hold' ? <OrderArrow key={o.army} from={a.cell} o={o} pos={pos} color={KINGDOMS[a.seat]!.color} /> : null;
            })}
            {LANDS.map((_, c) => {
              if (!tappable(c)) return null;
              const { x, y } = pos(c);
              const target = !!pickedArmy && touches(pickedArmy.cell, c);
              return (
                <rect
                  key={c}
                  x={x + 3}
                  y={y + 3}
                  width={CELL - 6}
                  height={CELL - 6}
                  rx={7}
                  className="crowns-cell cursor-pointer"
                  fill={target ? 'rgb(255 255 255 / 0.18)' : 'transparent'}
                  stroke={target ? '#fff' : 'transparent'}
                  strokeWidth={2.5}
                  strokeDasharray={target && mode === 'support' ? '6 4' : undefined}
                  role="button"
                  tabIndex={0}
                  aria-label={target ? `${mode === 'move' ? 'March' : 'Support'} ${direction(pos, pickedArmy!.cell, c)}: ${landName(c)}` : `Your army ${atLand(c)}`}
                  onClick={() => tap(c)}
                  onKeyDown={onEnter(() => tap(c))}
                />
              );
            })}
          </svg>
        </div>
        {canPlan ? (
          <div className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-3">
            {pickedArmy ? (
              <>
                <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label="This army's order">
                  <Button className="min-w-0 flex-1 px-2" variant={mode === 'move' ? 'default' : 'ghost'} aria-pressed={mode === 'move'} onClick={() => setMode('move')}>
                    <Swords /> Move
                  </Button>
                  <Button className="min-w-0 flex-1 px-2" variant={mode === 'support' ? 'default' : 'ghost'} aria-pressed={mode === 'support'} onClick={() => setMode('support')}>
                    <Shield /> Support
                  </Button>
                  <Button className="min-w-0 flex-1 px-2" variant="ghost" onClick={hold}>
                    Hold
                  </Button>
                </div>
                <p className="text-muted-foreground text-sm">
                  {mode === 'move' ? 'Tap a land next door to march there.' : 'Tap a land next door: your army moving in or holding there gets +1.'}
                </p>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">Tap one of your armies to give it an order. Armies without one hold.</p>
            )}
            <Button size="lg" onClick={send}>
              <Send /> Send orders
              <span className="font-normal opacity-80">
                {counts.move || counts.support ? ` (${[counts.move && `${counts.move} march${counts.move > 1 ? 'es' : ''}`, counts.support && `${counts.support} support${counts.support > 1 ? 's' : ''}`].filter(Boolean).join(', ')})` : ' (all hold)'}
              </span>
            </Button>
          </div>
        ) : (
          !v.places && (
            <p className="text-muted-foreground min-h-11 text-center text-sm">
              {you === null ? 'Every kingdom writes its orders in secret; they all happen at once.' : mine.length === 0 ? 'Your armies are gone. Watch the realm.' : 'Orders sent. Waiting for the other kingdoms…'}
            </p>
          )
        )}
      </div>
      <div className="flex flex-col gap-4">
        <Kingdoms t={t} />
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
/** Which way a land next door is, as the realm is drawn. */
function direction(pos: Pos, from: number, to: number) {
  const a = pos(from);
  const b = pos(to);
  return b.x > a.x ? 'right' : b.x < a.x ? 'left' : b.y < a.y ? 'up' : 'down';
}
const mid = (pos: Pos, c: number) => {
  const p = pos(c);
  return { x: p.x + CELL / 2, y: p.y + CELL / 2 };
};

function Town({ x, y }: { x: number; y: number }) {
  return (
    <g pointerEvents="none" transform={`translate(${x} ${y})`}>
      <path d="M12 44V30l9 -8 9 8v14z" fill="#f1e3c8" stroke="#5c4630" strokeWidth={2} strokeLinejoin="round" />
      <path d="M10 31l11 -10 11 10" fill="none" stroke="#a5482c" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M30 44V34l8 -7 8 7v10z" fill="#e9d5ad" stroke="#5c4630" strokeWidth={2} strokeLinejoin="round" />
      <path d="M28 35l10 -9 10 9" fill="none" stroke="#a5482c" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      <rect x={18} y={36} width={5} height={8} fill="#5c4630" />
    </g>
  );
}

function Castle({ x, y, flag }: { x: number; y: number; flag: string }) {
  return (
    <g pointerEvents="none" transform={`translate(${x} ${y})`}>
      <path d="M10 50V24h6v5h5v-5h6v5h6v-5h5v5h5v-5h6v26z" fill="#ced4da" stroke="#495057" strokeWidth={2} strokeLinejoin="round" />
      <path d="M25 50v-9a5 5 0 0 1 10 0v9z" fill="#495057" />
      <path d="M30 24V9" stroke="#495057" strokeWidth={2} />
      <path d="M30 9h13l-3 4 3 4h-13z" fill={flag} stroke="#343a40" strokeWidth={1} />
    </g>
  );
}

function Throne({ x, y, flag }: { x: number; y: number; flag: string }) {
  return (
    <g pointerEvents="none" transform={`translate(${x} ${y})`}>
      <path d="M18 52V20l4 -6 4 6 4 -8 4 8 4 -6 4 6v32z" fill="#f2c94c" stroke="#7a5b00" strokeWidth={2} strokeLinejoin="round" />
      <rect x={22} y={26} width={16} height={18} rx={2} fill={flag} stroke="#7a5b00" strokeWidth={1.5} />
      <path d="M14 52h32" stroke="#7a5b00" strokeWidth={3} strokeLinecap="round" />
    </g>
  );
}

function ArmyMark({ a, pos, you, picked, ordered }: { a: Army; pos: Pos; you: boolean; picked: boolean; ordered: boolean }) {
  const { x, y } = mid(pos, a.cell);
  const k = KINGDOMS[a.seat]!;
  return (
    <g className="crowns-token" pointerEvents="none" style={{ transform: `translate(${x + 8}px, ${y + 8}px)` }}>
      {picked && <circle r={19} fill="none" stroke="#fff" strokeWidth={3} className="crowns-pick" />}
      {you && !picked && <circle r={18} fill="none" stroke="#fff" strokeWidth={1.5} strokeDasharray="3 3" opacity={ordered ? 0.4 : 0.9} />}
      <path d="M-12 -13h24v10c0 9 -6 14 -12 17c-6 -3 -12 -8 -12 -17z" fill={k.color} stroke={k.dark} strokeWidth={2.5} strokeLinejoin="round" />
      <path d="M-6 -6l12 12M6 -6l-12 12" stroke={k.light} strokeWidth={2.5} strokeLinecap="round" />
    </g>
  );
}

function OrderArrow({ from, o, pos, color }: { from: number; o: Exclude<Order, { kind: 'hold' }>; pos: Pos; color: string }) {
  const a = mid(pos, from);
  const b = mid(pos, o.to);
  // Stop short of the middle, so the arrow doesn't hide the land's army.
  const ex = a.x + (b.x - a.x) * 0.72;
  const ey = a.y + (b.y - a.y) * 0.72;
  const support = o.kind === 'support';
  return (
    <g pointerEvents="none">
      <line x1={a.x} y1={a.y} x2={ex} y2={ey} stroke="#fff" strokeWidth={8} strokeLinecap="round" opacity={0.85} />
      <line x1={a.x} y1={a.y} x2={ex} y2={ey} stroke={color} strokeWidth={4.5} strokeLinecap="round" strokeDasharray={support ? '3 6' : undefined} markerEnd={support ? undefined : 'url(#crowns-head)'} />
      {support && (
        <g transform={`translate(${ex} ${ey})`}>
          <circle r={8} fill={color} stroke="#fff" strokeWidth={2} />
          <path d="M-4 0h8M0 -4v8" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" />
        </g>
      )}
    </g>
  );
}

/** Last round's marches (faint; a bounce stops halfway) and where armies fell. */
function LastRound({ log, pos }: { log: RoundLog; pos: Pos }) {
  return (
    <g pointerEvents="none" opacity={0.55}>
      {log.orders.map((o, i) => {
        if (o.kind !== 'move') return null;
        const a = mid(pos, o.from);
        const b = mid(pos, o.to);
        const f = o.ok ? 0.85 : 0.45;
        return <line key={i} x1={a.x - 6} y1={a.y - 6} x2={a.x - 6 + (b.x - a.x) * f} y2={a.y - 6 + (b.y - a.y) * f} stroke={KINGDOMS[o.seat]!.color} strokeWidth={3} strokeDasharray="1 5" strokeLinecap="round" />;
      })}
      {log.destroyed.map((d, i) => {
        const { x, y } = mid(pos, d.cell);
        return <path key={i} d={`M${x - 20} ${y - 20}l9 9M${x - 11} ${y - 20}l-9 9`} stroke={KINGDOMS[d.seat]!.dark} strokeWidth={3.5} strokeLinecap="round" />;
      })}
    </g>
  );
}

function Status({ v, you, canPlan }: { v: View; you: number | null; canPlan: boolean }) {
  const won = v.places && you !== null && v.places[you] === 1;
  const text = v.places ? (you === null ? 'The war is over' : won ? 'Long live the crown!' : 'The war is over') : canPlan ? 'Your orders' : `Round ${v.round}`;
  const harvest = !v.places && v.round % HARVEST === 0;
  return (
    <span className="font-heading flex flex-wrap items-center gap-x-2 text-lg font-bold">
      {text}
      {!v.places && (
        <span className="text-muted-foreground text-sm font-normal">
          round {v.round} of {ROUNDS}
          {harvest && ' · harvest after this one'}
        </span>
      )}
    </span>
  );
}

function Kingdoms({ t }: { t: TableView<View> }) {
  const v = t.state!;
  return (
    <section className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-4" aria-label="The kingdoms">
      {t.seats.map((s, i) => {
        const k = KINGDOMS[i]!;
        const armies = v.armies.filter((a) => a.seat === i).length;
        return (
          <div key={i} className={cn('flex items-center gap-3', v.out[i] && 'opacity-50')}>
            <span className="relative">
              <SeatFace seat={s} className="size-9" />
              <span className="border-card absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full border-2" style={{ background: k.color }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {s.name}
                {t.you === i && s.name !== 'You' && <span className="text-muted-foreground text-xs font-normal"> (you)</span>}
              </span>
              <span className="text-muted-foreground text-xs">
                {k.name} · {armies} {armies === 1 ? 'army' : 'armies'}
              </span>
            </span>
            <span className="flex items-center gap-1 font-semibold tabular-nums" aria-label={`${v.crowns[i]} crowns`}>
              <Crown className="text-primary size-4" aria-hidden /> {v.crowns[i]}
            </span>
            <span className="text-muted-foreground w-5 text-sm">
              {v.out[i] ? null : v.places ? (v.places[i] === 1 ? <Crown className="size-4 text-amber-500" aria-label="Won" /> : null) : v.ready[i] ? <Check className="text-primary size-4" aria-label="Orders in" /> : armies ? <Hourglass className="size-4" aria-label="Thinking" /> : null}
            </span>
          </div>
        );
      })}
    </section>
  );
}

function History({ log, seats, you }: { log: RoundLog[]; seats: SeatView[]; you: number | null }) {
  const name = (i: number) => (i === you ? 'You' : (seats[i]?.name ?? '?'));
  const lines = (e: RoundLog) => {
    const out: string[] = [];
    for (const x of e.took) out.push(`${name(x.seat)} took ${landName(x.cell)}${x.from === null ? '' : ` from ${x.from === you ? 'you' : name(x.from)}`}.`);
    const clashes = new Map<number, Set<number>>();
    for (const o of e.orders) if (o.kind === 'move' && !o.ok) clashes.set(o.to, (clashes.get(o.to) ?? new Set()).add(o.seat));
    for (const [land, who] of clashes) {
      const there = e.orders.find((o) => o.from === land);
      if (who.size > 1 || (there && !who.has(there.seat))) out.push(`A stand-off ${atLand(land)}.`);
    }
    for (const d of e.destroyed) out.push(`${name(d.seat)} lost an army ${atLand(d.cell)}.`);
    const raised = new Map<number, number>();
    for (const r of e.raised) raised.set(r.seat, (raised.get(r.seat) ?? 0) + 1);
    for (const [seat, n] of raised) out.push(`${name(seat)} raised ${n === 1 ? 'an army' : `${n} armies`}.`);
    return out;
  };
  const told = [...log].reverse().filter((e) => lines(e).length);
  return (
    <section className="bg-card shadow-card flex max-h-72 flex-col gap-2 overflow-y-auto rounded-2xl border p-4" aria-label="What happened">
      <h3 className="text-lg font-bold">The chronicle</h3>
      {told.length === 0 && <p className="text-muted-foreground text-sm">No battles yet. Towns are 1 crown, castles 1, the throne 2.</p>}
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
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [timeLeft, stamp]);
  if (timeLeft === null) return null;
  const secs = Math.max(0, Math.ceil((got.current.at + timeLeft - now) / 1000));
  const text = secs >= 3600 ? `${Math.floor(secs / 3600)}h ${Math.floor((secs % 3600) / 60)}m` : secs >= 60 ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : `${secs}s`;
  return (
    <span className={cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 10 && 'text-destructive')} role="timer" aria-label={`${text} left`}>
      <Timer className="size-4" /> {text}
    </span>
  );
}

