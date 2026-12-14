/**
 * Skyfleet's board: the sky map (fog where your fleet can't see, clouds, ships, the last
 * shots' smoke and splashes), giving a turn's orders (move a ship, then fire one), and
 * beside it both fleets and the battle log. Your own fleet is always drawn at the bottom.
 */
import { Button, cn } from '@webecke/ui';
import { Crosshair, Flame, Move, Timer, Undo2, Wind } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { COLS, KINDS, MAX_TURNS, ROWS, SHIPS, cellName, cellOf, colOf, dist, rowOf, type Kind, type Options, type Orders, type Ship, type TurnLog, type View } from '../../../shared/skyfleet';
import type { SeatView, TableView } from '../../../shared/table/online';
import type { BoardProps } from '../../table/pages';
import { SeatFace } from '../../table/parts';

const CELL = 48;
const PAD = 24;
const W = PAD + COLS * CELL + 6;
const H = PAD + ROWS * CELL + 6;

export const FLEETS = [
  { name: 'Amber', hull: '#f0a53a', dark: '#9a5a12', light: '#ffe0a3' },
  { name: 'Azure', hull: '#59b9d6', dark: '#1f5f78', light: '#cdeffa' },
];

type Step = 'move' | 'fire';

export function SkyMap({ t: table, onMove, stamp, fresh }: BoardProps<View, Options>) {
  const t = table as TableView<View>;
  const v = t.state!;
  const you = t.you;
  const flip = you === 1;
  const yourTurn = !!onMove && you !== null && v.turn === you && !v.places;
  const [step, setStep] = useState<Step>('move');
  const [move, setMove] = useState<Orders['move']>(null);
  const [fire, setFire] = useState<Orders['fire']>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [planFor, setPlanFor] = useState(v.log.length);
  if (planFor !== v.log.length) {
    // A new turn clears the orders (before drawing, so none point at a ship that's gone).
    setPlanFor(v.log.length);
    setStep('move');
    setMove(null);
    setFire(null);
    setPicked(null);
  }

  const sight = useMemo(() => new Set(v.sight), [v.sight]);
  const clouds = useMemo(() => new Set(v.clouds), [v.clouds]);
  // Ships where the orders so far put them.
  const ships = v.ships.map((s) => (move && s.id === move.ship ? { ...s, cell: move.to } : s));
  const mine = ships.filter((s) => s.seat === you);
  const pickedShip = picked !== null ? mine.find((s) => s.id === picked) : undefined;

  const reach = useMemo(() => {
    if (!yourTurn || !pickedShip) return new Set<number>();
    const r = step === 'move' ? SHIPS[pickedShip.kind].speed : SHIPS[pickedShip.kind].range;
    const out = new Set<number>();
    for (let c = 0; c < COLS * ROWS; c++) {
      if (c === pickedShip.cell || dist(c, pickedShip.cell) > r) continue;
      if (step === 'move' && mine.some((m) => m.cell === c)) continue;
      out.add(c);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yourTurn, pickedShip?.id, pickedShip?.cell, step, move]);

  const pos = (c: number) => {
    const col = flip ? COLS - 1 - colOf(c) : colOf(c);
    const row = flip ? ROWS - 1 - rowOf(c) : rowOf(c);
    return { x: PAD + col * CELL, y: PAD + row * CELL };
  };

  function tapCell(c: number) {
    if (!yourTurn) return;
    const own = mine.find((m) => m.cell === c);
    if (own && (step === 'fire' || !pickedShip || !reach.has(c))) {
      setPicked(own.id === picked ? null : own.id);
      if (step === 'fire') setFire(null);
      return;
    }
    if (pickedShip && reach.has(c)) {
      if (step === 'move') {
        setMove({ ship: pickedShip.id, to: c });
        setStep('fire');
        // The ship that moved is the likeliest to fire; another is a tap away.
        setPicked(pickedShip.id);
      } else setFire({ ship: pickedShip.id, at: c });
    }
  }

  const send = () => onMove?.({ move, fire } satisfies Orders);
  // The shots to show: the last turn of each side.
  const recent = v.log.slice(-2).filter((e) => e.at !== null);
  const newest = v.log[v.log.length - 1];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex flex-col gap-3">
        <div className="flex min-h-9 items-center justify-between gap-2">
          <Status t={t} />
          <TurnClock timeLeft={v.timeLeft} stamp={stamp} />
        </div>
        <div className="mx-auto w-full max-w-[min(100%,calc((100svh-12rem)*0.8))]">
          <svg viewBox={`0 0 ${W} ${H}`} className="block w-full select-none" role="group" aria-label="The sky">
            <defs>
              <linearGradient id="sky-bg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7fb6e8" />
                <stop offset="100%" stopColor="#f3c99a" />
              </linearGradient>
              <pattern id="sky-fog" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
                <rect width="12" height="12" fill="#2b3556" />
                <line x1="0" y1="0" x2="0" y2="12" stroke="#3a4670" strokeWidth="5" />
              </pattern>
            </defs>
            <rect x={PAD} y={PAD} width={COLS * CELL} height={ROWS * CELL} rx={10} fill="url(#sky-bg)" />
            {/* Column letters and row numbers, turned with the map. */}
            {Array.from({ length: COLS }, (_, col) => {
              const { x } = pos(cellOf(col, 0));
              return (
                <text key={`c${col}`} x={x + CELL / 2} y={PAD - 7} textAnchor="middle" className="fill-muted-foreground" fontSize={13} fontWeight={700}>
                  {String.fromCharCode(65 + col)}
                </text>
              );
            })}
            {Array.from({ length: ROWS }, (_, row) => {
              const { y } = pos(cellOf(0, row));
              return (
                <text key={`r${row}`} x={PAD - 6} y={y + CELL / 2 + 4} textAnchor="end" className="fill-muted-foreground" fontSize={12} fontWeight={700}>
                  {row + 1}
                </text>
              );
            })}
            {Array.from({ length: COLS * ROWS }, (_, c) => {
              const { x, y } = pos(c);
              const fogged = you !== null && !v.places && !sight.has(c);
              const target = reach.has(c);
              return (
                <g key={c}>
                  <rect x={x + 1} y={y + 1} width={CELL - 2} height={CELL - 2} rx={4} fill={fogged ? 'url(#sky-fog)' : 'transparent'} opacity={fogged ? 0.55 : 1} stroke="rgb(255 255 255 / 0.25)" />
                  {clouds.has(c) && <Cloud x={x} y={y} />}
                  {target && (
                    <rect
                      x={x + 3}
                      y={y + 3}
                      width={CELL - 6}
                      height={CELL - 6}
                      rx={6}
                      className="sky-target cursor-pointer"
                      fill={step === 'fire' ? 'rgb(255 90 60 / 0.28)' : 'rgb(255 246 168 / 0.45)'}
                      stroke={step === 'fire' ? '#ff5a3c' : '#fff6a8'}
                      strokeWidth={2.5}
                      role="button"
                      tabIndex={0}
                      aria-label={`${step === 'fire' ? 'Fire at' : 'Move to'} ${cellName(c)}`}
                      onClick={() => tapCell(c)}
                      onKeyDown={onEnter(() => tapCell(c))}
                    />
                  )}
                </g>
              );
            })}
            {recent.map((e, i) => (
              <ShotMarks key={v.log.length - recent.length + i} e={e} pos={pos} animate={!!fresh || e === newest} mine={e.seat === you} />
            ))}
            {move && planFor === v.log.length && (() => {
              const was = v.ships.find((s) => s.id === move.ship);
              if (!was) return null;
              const a = pos(was.cell);
              const b = pos(move.to);
              return (
                <g opacity={0.6} pointerEvents="none">
                  <Airship ship={was} x={a.x} y={a.y} ghost />
                  <line x1={a.x + CELL / 2} y1={a.y + CELL / 2} x2={b.x + CELL / 2} y2={b.y + CELL / 2} stroke="#fff6a8" strokeWidth={3} strokeDasharray="4 6" />
                </g>
              );
            })()}
            {ships.map((s) => {
              const { x, y } = pos(s.cell);
              const own = s.seat === you;
              const tappable = yourTurn && own;
              return (
                <g
                  key={s.id}
                  className={cn('sky-ship', tappable && 'cursor-pointer')}
                  pointerEvents={tappable ? undefined : 'none'}
                  onClick={tappable ? () => tapCell(s.cell) : undefined}
                  onKeyDown={tappable ? onEnter(() => tapCell(s.cell)) : undefined}
                  tabIndex={tappable ? 0 : undefined}
                  role={tappable ? 'button' : undefined}
                  aria-label={tappable ? `Your ${SHIPS[s.kind].name}, ${cellName(s.cell)}` : `${own ? 'Your' : 'Enemy'} ${SHIPS[s.kind].name}`}
                  aria-pressed={tappable ? picked === s.id : undefined}
                >
                  <Airship ship={s} x={x} y={y} picked={picked === s.id} />
                </g>
              );
            })}
          </svg>
        </div>
        {yourTurn && (
          <Orders
            step={step}
            move={move}
            fire={fire}
            picked={pickedShip?.kind ?? null}
            ships={v.ships}
            skipMove={() => (setStep('fire'), setPicked(null))}
            back={() => (setStep('move'), setMove(null), setFire(null), setPicked(null))}
            send={send}
          />
        )}
        {!yourTurn && !v.places && <p className="text-muted-foreground min-h-11 text-center text-sm">Fog hides what your ships can’t see. Every shot is heard, hit or miss.</p>}
      </div>
      <div className="flex flex-col gap-4">
        <Fleets t={t} />
        <Guide />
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

function Orders({ step, move, fire, picked, ships, skipMove, back, send }: { step: Step; move: Orders['move']; fire: Orders['fire']; picked: Kind | null; ships: Ship[]; skipMove: () => void; back: () => void; send: () => void }) {
  const name = (id: number) => {
    const s = ships.find((x) => x.id === id);
    return s ? SHIPS[s.kind].name : 'Ship';
  };
  if (step === 'move')
    return (
      <div className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-3 sm:flex-row sm:items-center">
        <p className="flex flex-1 items-center gap-2 text-sm">
          <Move className="text-primary size-4 shrink-0" />
          <span>
            <span className="font-semibold">1. Move.</span> {picked ? `Tap where the ${SHIPS[picked].name} goes (up to ${SHIPS[picked].speed}).` : 'Tap one of your ships, then where it goes.'}
          </span>
        </p>
        <Button variant="outline" onClick={skipMove}>
          Don’t move
        </Button>
      </div>
    );
  return (
    <div className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-3">
      <p className="flex items-center gap-2 text-sm">
        <Crosshair className="text-primary size-4 shrink-0" />
        <span>
          <span className="font-semibold">2. Fire.</span>{' '}
          {move ? `${name(move.ship)} to ${cellName(move.to)}. ` : 'Staying put. '}
          {fire ? `${name(fire.ship)} fires at ${cellName(fire.at)}.` : picked ? `Tap a red cell to aim the ${SHIPS[picked].name} (range ${SHIPS[picked].range}). Fog is fair game.` : 'Tap a ship to aim its guns.'}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" onClick={back}>
          <Undo2 /> Back
        </Button>
        <span className="flex-1" />
        {fire ? (
          <Button size="lg" onClick={send}>
            <Flame /> Fire!
          </Button>
        ) : (
          <Button variant="outline" onClick={send}>
            Hold fire, end turn
          </Button>
        )}
      </div>
    </div>
  );
}

function Airship({ ship, x, y, picked, ghost }: { ship: Ship; x: number; y: number; picked?: boolean; ghost?: boolean }) {
  const f = FLEETS[ship.seat]!;
  const size = ship.kind === 'flagship' ? 1.05 : ship.kind === 'frigate' ? 0.9 : 0.72;
  const cx = x + CELL / 2;
  const cy = y + CELL / 2 - 3;
  const rx = 20 * size;
  const ry = 11 * size;
  // Each fleet's ships point the same way, tails towards their own side of the map.
  const facing = ship.seat === 1 ? 1 : -1;
  return (
    <g className="sky-craft" style={{ transform: `translate(${cx}px, ${cy}px)` }}>
      {picked && <rect x={-CELL / 2 + 2} y={-CELL / 2 + 5} width={CELL - 4} height={CELL - 4} rx={8} fill="none" stroke="#fff6a8" strokeWidth={3} />}
      <g transform={`scale(${facing} 1)`}>
        <ellipse rx={rx} ry={ry} fill={ghost ? 'none' : f.hull} stroke={f.dark} strokeWidth={2} strokeDasharray={ghost ? '3 3' : undefined} />
        {!ghost && (
          <>
            <path d={`M${-rx * 0.6} ${-ry * 0.45}Q0 ${-ry * 1.05} ${rx * 0.6} ${-ry * 0.45}`} fill="none" stroke={f.light} strokeWidth={2} opacity={0.8} />
            <path d={`M${-rx} 0L${-rx - 6 * size} ${-6 * size}L${-rx - 6 * size} ${6 * size}Z`} fill={f.dark} />
            <rect x={-6 * size} y={ry - 1} width={12 * size} height={5 * size} rx={1.5} fill={f.dark} />
          </>
        )}
      </g>
      {!ghost && ship.kind === 'flagship' && <path d="M0 -14V-24L9 -21L0 -18" fill="#e8463a" stroke={f.dark} strokeWidth={1.5} />}
      {!ghost && (
        <g transform={`translate(${-((SHIPS[ship.kind].hp - 1) * 6) / 2} ${CELL / 2 - 5})`}>
          {Array.from({ length: SHIPS[ship.kind].hp }, (_, i) => (
            <circle key={i} cx={i * 6} cy={0} r={2.4} fill={i < ship.hp ? '#3ddc84' : '#5b1f1f'} stroke="#102a1a" strokeWidth={0.8} />
          ))}
        </g>
      )}
    </g>
  );
}

function Cloud({ x, y }: { x: number; y: number }) {
  return (
    <g opacity={0.92} pointerEvents="none">
      <circle cx={x + 15} cy={y + 28} r={11} fill="#fff" />
      <circle cx={x + 26} cy={y + 21} r={14} fill="#fff" />
      <circle cx={x + 36} cy={y + 29} r={10} fill="#fff" />
      <rect x={x + 10} y={y + 28} width={30} height={10} rx={5} fill="#fff" />
      <path d={`M${x + 8} ${y + 38}H${x + 42}`} stroke="#d8e4f0" strokeWidth={3} strokeLinecap="round" />
    </g>
  );
}

function ShotMarks({ e, pos, animate, mine }: { e: TurnLog; pos: (c: number) => { x: number; y: number }; animate: boolean; mine: boolean }) {
  const a = pos(e.from!);
  const b = pos(e.at!);
  const hit = e.hits.length > 0;
  const ax = a.x + CELL / 2;
  const ay = a.y + CELL / 2;
  const bx = b.x + CELL / 2;
  const by = b.y + CELL / 2;
  return (
    <g pointerEvents="none">
      <line x1={ax} y1={ay} x2={bx} y2={by} stroke={mine ? '#fff6a8' : '#ff9a7a'} strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" className={animate ? 'sky-trail' : undefined} opacity={0.85} />
      {/* Gun smoke where it was fired from. */}
      <g opacity={0.75}>
        <circle cx={ax - 8} cy={ay - 12} r={6} fill="#9aa3ad" />
        <circle cx={ax} cy={ay - 16} r={7} fill="#b8c0c8" />
        <circle cx={ax + 8} cy={ay - 12} r={5} fill="#9aa3ad" />
      </g>
      <g className={animate ? 'sky-boom' : undefined} style={{ transformOrigin: `${bx}px ${by}px` }}>
        {hit ? (
          <>
            <circle cx={bx} cy={by} r={18} fill="#ff7a2e" opacity={0.55} />
            <path d={`M${bx} ${by - 14}L${bx + 5} ${by - 4}L${bx + 14} ${by}L${bx + 5} ${by + 4}L${bx} ${by + 14}L${bx - 5} ${by + 4}L${bx - 14} ${by}L${bx - 5} ${by - 4}Z`} fill="#ffd166" stroke="#c2410c" strokeWidth={1.5} />
          </>
        ) : (
          <path d={`M${bx - 8} ${by - 8}L${bx + 8} ${by + 8}M${bx + 8} ${by - 8}L${bx - 8} ${by + 8}`} stroke="#fff" strokeWidth={4} strokeLinecap="round" opacity={0.9} />
        )}
      </g>
    </g>
  );
}

function Status({ t }: { t: TableView<View> }) {
  const v = t.state!;
  const s = t.seats[v.turn];
  const text = v.places ? 'The battle is over' : v.turn === t.you ? (s?.name && s.name !== 'You' ? `${s.name}, your turn` : 'Your turn') : s?.bot ? `${s.name} is plotting…` : `${s?.name ?? '?'}’s turn`;
  return (
    <span className="font-heading flex items-center gap-2 text-lg font-bold">
      {!v.places && <span className="size-3 rounded-full border" style={{ background: FLEETS[v.turn]!.hull }} aria-hidden />}
      {text}
    </span>
  );
}

function Fleets({ t }: { t: TableView<View> }) {
  const v = t.state!;
  return (
    <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="Fleets">
      {[0, 1].map((i) => {
        const s = t.seats[i]!;
        const afloat = v.afloat[i]!;
        return (
          <div key={i} className={cn('flex items-center gap-3 rounded-xl p-1', v.turn === i && !v.places && 'bg-highlight')}>
            <span className="relative">
              <SeatFace seat={s} className="size-10" />
              <span className="border-card absolute -right-0.5 -bottom-0.5 size-4 rounded-full border-2" style={{ background: FLEETS[i]!.hull }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {s.name}
                {t.you === i && s.name !== 'You' && <span className="text-muted-foreground text-xs font-normal"> (you)</span>}
              </span>
              <span className="text-muted-foreground text-sm">
                {FLEETS[i]!.name} fleet · {afloat.length ? KINDS.filter((k) => afloat.includes(k)).map((k) => SHIPS[k].name).join(', ') : 'all sunk'}
              </span>
            </span>
            <span className="font-bold tabular-nums" aria-label={`${v.health[i]} health left`}>
              {v.health[i]}
              <span className="text-muted-foreground text-xs font-normal"> hp</span>
            </span>
          </div>
        );
      })}
    </section>
  );
}

function Guide() {
  return (
    <section className="bg-card shadow-card rounded-2xl border p-4" aria-label="Your ships">
      <table className="w-full text-sm">
        <thead className="text-muted-foreground text-xs">
          <tr>
            <th className="text-left font-semibold">Ship</th>
            <th className="font-semibold">Health</th>
            <th className="font-semibold">Moves</th>
            <th className="font-semibold">Range</th>
            <th className="font-semibold">Sight</th>
          </tr>
        </thead>
        <tbody>
          {KINDS.map((k) => (
            <tr key={k} className="text-center tabular-nums">
              <td className="py-0.5 text-left font-semibold">{SHIPS[k].name}</td>
              <td>{SHIPS[k].hp}</td>
              <td>{SHIPS[k].speed}</td>
              <td>{SHIPS[k].range}</td>
              <td>{SHIPS[k].sight}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-muted-foreground mt-2 flex items-start gap-1.5 text-xs">
        <Wind className="mt-0.5 size-3.5 shrink-0" /> Ships in a cloud are hidden unless you’re right next to them.
      </p>
    </section>
  );
}

function History({ log, seats, you }: { log: TurnLog[]; seats: SeatView[]; you: number | null }) {
  const name = (i: number) => (i === you ? 'You' : (seats[i]?.name ?? '?'));
  const whose = (seat: number) => (seat === you ? 'your' : 'their');
  return (
    <section className="bg-card shadow-card flex max-h-72 flex-col gap-2 overflow-y-auto rounded-2xl border p-4" aria-label="Battle log">
      <h3 className="flex items-baseline justify-between text-lg font-bold">
        Battle log <span className="text-muted-foreground text-xs font-normal">turn {Math.min(Math.floor(log.length / 2) + 1, MAX_TURNS)} of {MAX_TURNS}</span>
      </h3>
      {log.length === 0 && <p className="text-muted-foreground text-sm">Nobody has fired yet. Send a Scout to look around.</p>}
      <ol className="text-muted-foreground flex flex-col gap-1 text-sm">
        {[...log.entries()].reverse().map(([i, e]) => (
          <li key={i}>
            <span className="text-foreground font-semibold">{name(e.seat)}</span>{' '}
            {e.skipped
              ? 'ran out of time.'
              : e.at === null
                ? 'held fire.'
                : `fired from ${cellName(e.from!)} at ${cellName(e.at)}: ${
                    e.hits.length ? e.hits.map((h) => `hit ${whose(1 - e.seat)} ${SHIPS[h.kind].name}${h.sunk ? ', sunk!' : ''}`).join('; ') : 'a miss'
                  }`}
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
  const label = secs >= 60 ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : `${secs}s`;
  return (
    <span className={cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 10 && 'text-destructive')} role="timer" aria-label={`${secs} seconds left`}>
      <Timer className="size-4" /> {label}
    </span>
  );
}
