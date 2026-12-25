/**
 * Connect 4's board: discs falling behind a chunky blue plate and showing through its
 * holes, the next disc hovering over the column you point at, each drop playing out one
 * after another, the winning lines lit up, and beside it the players and the drops so far.
 * A tap picks a column and Send, at the top right, drops the disc; with Auto-send on, the
 * tap does both.
 */
import { Button, cn } from '@webecke/ui';
import { Send, Timer, Zap } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { CELLS, COLS, ROWS, cellAt, colOf, landing, rowOf, type LogEntry, type Options, type View } from '../../../shared/connect4';
import type { TableView } from '../../../shared/table/online';
import type { BoardProps } from '../../table/pages';
import { SeatFace } from '../../table/parts';
import { Chip, Disc, SIDES } from './Disc';
import { useAutoSend } from './autoSend';

/** The drawing: a cell is 100 wide, with room on top for the hovering disc and a foot below. */
const CELL = 100;
const SIDE = 12;
const TOP = 112;
const FOOT = 56;
const W = COLS * CELL + SIDE * 2;
const PLATE_H = ROWS * CELL + SIDE * 2;
const H = TOP + PLATE_H + FOOT;
const HOLE = 40;
const colX = (col: number) => SIDE + CELL * (col + 0.5);
const rowY = (row: number) => TOP + SIDE + CELL * (ROWS - row - 0.5);
const HOVER_Y = 54;

/** The plate: a rounded slab with 42 holes cut out of it. */
const PLATE = [
  `M26 ${TOP}H${W - 26}a26 26 0 0 1 26 26V${TOP + PLATE_H}H0V${TOP + 26}a26 26 0 0 1 26 -26Z`,
  ...Array.from({ length: CELLS }, (_, c) => `M${colX(colOf(c)) - HOLE} ${rowY(rowOf(c))}a${HOLE} ${HOLE} 0 1 0 ${HOLE * 2} 0a${HOLE} ${HOLE} 0 1 0 ${-HOLE * 2} 0Z`),
].join('');

/** How long a drop to this row takes, bounce and all: longer the further it falls. */
const dropMs = (row: number) => 340 + 45 * (ROWS - row);
/** How long the other player's disc hovers over its column before it drops. */
const HOVER_MS = 480;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Board({ t: table, onMove, stamp, fresh }: BoardProps<View, Options>) {
  const t = table as TableView<View>;
  const v = t.state!;
  const over = t.phase === 'over' || !!v.places;
  /** The drop just asked for: which one it will be, and its column. */
  const [sent, setSent] = useState<{ n: number; col: number } | null>(null);
  const { shown, landed, from } = useReplay(v.log, !!fresh, sent?.n ?? -1);
  const settled = landed === v.log.length;
  const waiting = sent?.n === v.log.length;
  const yourMove = !!onMove && t.you !== null && v.turn === t.you && !over && settled && !waiting;
  const [aim, setAim] = useState<number | null>(null);
  const [auto, setAuto] = useAutoSend();
  /** The column picked but not sent yet. */
  const [pick, setPick] = useState<number | null>(null);
  const picked = yourMove && !auto ? pick : null;

  // A pick is for one move: it goes once any disc drops or a new game starts.
  useEffect(() => setPick(null), [v.log.length, t.round]);

  // If a move never comes back (lost on the way, or refused), let them try again.
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => setSent(null), 2500);
    return () => clearTimeout(id);
  }, [waiting]);

  // The result card lands on top of the board and pushes it down: keep the winning line in sight.
  const box = useRef<HTMLDivElement>(null);
  const wasOver = useRef(over && !fresh);
  useLayoutEffect(() => {
    if (over && !wasOver.current) box.current?.scrollIntoView({ block: 'nearest' });
    wasOver.current = over;
  }, [over]);

  const cells = useMemo(() => {
    const out = Array<number>(CELLS).fill(-1);
    for (const e of v.log.slice(0, shown)) out[cellAt(e.col, e.row)] = e.seat;
    return out;
  }, [v.log, shown]);
  const won = useMemo(() => new Set(settled ? v.lines.flat() : []), [settled, v.lines]);
  const last = landed > 0 ? v.log[landed - 1]! : null;

  function drop(col: number) {
    if (!yourMove || landing(cells, col) < 0) return;
    setSent({ n: v.log.length, col });
    setPick(null);
    onMove!({ col });
  }

  function choose(col: number) {
    if (!yourMove || landing(cells, col) < 0) return;
    if (auto) drop(col);
    else setPick(col);
  }

  // The disc waiting above the board: over the column it's about to fall in, or the one pointed at.
  const coming = v.log[shown];
  const pointed = picked ?? (aim !== null && landing(cells, aim) >= 0 ? aim : null);
  const hover = shown > landed
    ? null
    : coming
      ? { seat: coming.seat, col: coming.col }
      : over
        ? null
        : { seat: v.turn, col: waiting ? sent!.col : yourMove && pointed !== null ? pointed : 3 };
  const target = yourMove && pointed !== null ? cellAt(pointed, landing(cells, pointed)) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex flex-col gap-2">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4">
            <Status t={t} over={over} coming={coming} settled={settled} />
            <TurnClock timeLeft={settled && !over ? v.timeLeft : null} stamp={stamp} />
          </div>
          {t.you !== null && !over && (
            <div className="flex shrink-0 items-center gap-2 sm:gap-4">
              <AutoSend on={auto} onChange={(on) => (setPick(null), setAuto(on))} />
              {!auto && (
                <Button className="min-w-24 sm:min-w-32" disabled={picked === null} aria-label={picked === null ? 'Send: pick a column first' : `Send: drop in column ${picked + 1}`} onClick={() => picked !== null && drop(picked)}>
                  <Send /> Send
                </Button>
              )}
            </div>
          )}
        </div>
        <div ref={box} className="relative mx-auto w-full scroll-my-4 max-w-[calc((100svh-18rem)*0.92)] min-w-0">
          <svg viewBox={`0 0 ${W} ${H}`} className="block w-full select-none" aria-hidden>
            <defs>
              <linearGradient id="c4-plate" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3f6df2" />
                <stop offset="45%" stopColor="#2450d3" />
                <stop offset="100%" stopColor="#1c3fb0" />
              </linearGradient>
            </defs>
            {/* Seen through the holes. */}
            <rect x={SIDE} y={TOP + SIDE} width={COLS * CELL} height={ROWS * CELL} className="c4-back" />
            {target !== null && (
              <g transform={`translate(${colX(colOf(target))} ${rowY(rowOf(target))})`} opacity={picked !== null ? 0.65 : 0.35}>
                <Disc seat={v.turn} />
              </g>
            )}
            {hover && (
              <g key={`${shown}`} className="c4-hover" style={{ transform: `translate(${colX(hover.col)}px, ${HOVER_Y}px)` }}>
                <g className={cn(yourMove && pointed === null && 'c4-bob')} opacity={coming || yourMove || waiting ? 1 : 0.45}>
                  <Disc seat={hover.seat} />
                </g>
              </g>
            )}
            {v.log.slice(0, shown).map((e, i) => (
              <g key={i} transform={`translate(${colX(e.col)} ${rowY(e.row)})`}>
                <g
                  className={i >= from ? 'c4-drop' : undefined}
                  style={i >= from ? ({ '--c4-fall': `${HOVER_Y - rowY(e.row)}px`, animationDuration: `${dropMs(e.row)}ms` } as CSSProperties) : undefined}
                >
                  <Disc seat={e.seat} />
                </g>
              </g>
            ))}
            {/* The foot it stands on, then the plate. */}
            <path d={`M10 ${H}L30 ${TOP + PLATE_H - 4}H${W - 30}L${W - 10} ${H}H${W - 130}L${W - 146} ${TOP + PLATE_H + 34}H146L130 ${H}Z`} fill="#16308a" stroke="#16308a" strokeWidth={8} strokeLinejoin="round" />
            <path d={PLATE} fillRule="evenodd" fill="url(#c4-plate)" />
            <path d={`M4 ${TOP + 30}a24 24 0 0 1 24 -25H${W - 28}a24 24 0 0 1 24 25`} fill="none" stroke="#8eabff" strokeWidth={5} strokeLinecap="round" />
            <rect y={TOP + PLATE_H - 9} width={W} height={9} fill="#16308a" />
            {Array.from({ length: CELLS }, (_, c) => (
              <g key={c} transform={`translate(${colX(colOf(c))} ${rowY(rowOf(c))})`} fill="none">
                <circle r={HOLE + 2} stroke="#16308a" strokeWidth={5} />
                <path d={`M${-(HOLE + 4) * 0.7} ${(HOLE + 4) * 0.7}A${HOLE + 4} ${HOLE + 4} 0 0 0 ${(HOLE + 4) * 0.7} ${(HOLE + 4) * 0.7}`} stroke="#7d9dff" strokeWidth={3} strokeLinecap="round" />
                {won.size > 0 && !won.has(c) && cells[c]! >= 0 && <circle r={HOLE} fill="#0b1a4d" opacity={0.45} />}
              </g>
            ))}
            {yourMove && (picked ?? aim) !== null && <rect x={colX((picked ?? aim)!) - CELL / 2} y={TOP + 4} width={CELL} height={PLATE_H - 13} rx={18} fill="#ffffff" opacity={0.12} />}
            {last && !won.size && <circle cx={colX(last.col)} cy={rowY(last.row)} r={HOLE + 1} fill="none" stroke="#ffffff" strokeWidth={6} />}
            {[...won].map((c) => (
              <circle key={c} className="c4-won" cx={colX(colOf(c))} cy={rowY(rowOf(c))} r={HOLE + 2} fill="none" stroke="#ffffff" strokeWidth={9} />
            ))}
            {settled &&
              v.lines.map((line) => {
                const a = line[0]!;
                const z = line[line.length - 1]!;
                return <line key={a} className="c4-line" pathLength={1} x1={colX(colOf(a))} y1={rowY(rowOf(a))} x2={colX(colOf(z))} y2={rowY(rowOf(z))} stroke="#ffffff" strokeWidth={12} strokeLinecap="round" />;
              })}
          </svg>
          <Columns cells={cells} play={t.you !== null} ready={yourMove} picked={picked} onAim={setAim} onChoose={choose} />
        </div>
        <p className="text-muted-foreground min-h-5 text-center text-sm">{hint(v, over, yourMove, auto, picked)}</p>
        <p className="sr-only" aria-live="polite">
          {picked !== null ? `Column ${picked + 1} picked. Press Send to drop your disc.` : settled ? announce(t, last, over) : ''}
        </p>
      </div>
      <div className="flex flex-col gap-4">
        <Players t={t} log={v.log} landed={landed} turn={over ? null : settled ? v.turn : (coming?.seat ?? 1 - v.turn)} />
        <Drops log={v.log.slice(0, landed)} />
      </div>
    </div>
  );
}

/**
 * Plays the drops that arrived since the last look, one at a time: `shown` discs have been
 * let go, `landed` have come to rest, and those from number `from` on fall (the rest were
 * here when the board opened). `fresh`: the board opened on a drop nobody has seen fall.
 * `mine` is the drop they just tapped for, which falls with no wait.
 */
function useReplay(log: LogEntry[], fresh: boolean, mine: number) {
  const [at, setAt] = useState(() => {
    const seen = fresh && log.length ? log.length - 1 : log.length;
    return { shown: seen, landed: seen, from: seen };
  });
  const first = useRef(at.from);
  // The log only gets shorter when a new game starts.
  const now = at.shown > log.length ? { shown: 0, landed: 0, from: 0 } : at;
  const { shown, landed, from } = now;
  const falling = shown > landed ? log[shown - 1] : undefined;
  const more = shown < log.length;
  useEffect(() => {
    if (falling) {
      const id = setTimeout(() => setAt({ shown, landed: shown, from }), reduced() ? 150 : dropMs(falling.row));
      return () => clearTimeout(id);
    }
    if (!more) {
      if (shown !== at.shown) setAt({ shown, landed, from });
      return;
    }
    const wait = shown === mine || (fresh && shown === first.current) ? 0 : HOVER_MS;
    const id = setTimeout(() => setAt({ shown: shown + 1, landed, from }), wait);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, landed, from, more]);
  return now;
}

/** The columns, top to bottom, as buttons: arrows move between them, Enter or a tap chooses one. */
function Columns({ cells, play, ready, picked, onAim, onChoose }: { cells: number[]; play: boolean; ready: boolean; picked: number | null; onAim: (col: number | null) => void; onChoose: (col: number) => void }) {
  const [at, setAt] = useState(3);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent) => {
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: COLS - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    refs.current[Math.min(COLS - 1, Math.max(0, to))]?.focus();
  };
  return (
    <div className="absolute inset-0 flex" style={{ padding: `0 ${(SIDE / W) * 100}%` }} role="group" aria-label={play ? 'Columns. Arrow keys move between them.' : 'The board'} onKeyDown={play ? onKey : undefined}>
      {Array.from({ length: COLS }, (_, col) => {
        const discs = Array.from({ length: ROWS }, (_, r) => cells[cellAt(col, r)]!).filter((s) => s >= 0);
        const full = discs.length === ROWS;
        const label = `Column ${col + 1}, ${discs.length ? `from the bottom: ${discs.map((s) => SIDES[s]!.name.toLowerCase()).join(', ')}` : 'empty'}${full ? '. Full' : ''}`;
        if (!play) return <div key={col} role="img" aria-label={label} className="flex-1" />;
        const can = ready && !full;
        return (
          <button
            key={col}
            ref={(el) => void (refs.current[col] = el)}
            type="button"
            tabIndex={at === col ? 0 : -1}
            aria-label={label}
            aria-disabled={!can}
            aria-pressed={picked === col}
            className={cn('focus-visible:ring-ring min-w-0 flex-1 touch-manipulation rounded-xl focus-visible:ring-4 focus-visible:outline-none', can ? 'cursor-pointer' : 'cursor-default')}
            onPointerEnter={(e) => e.pointerType === 'mouse' && onAim(col)}
            onPointerLeave={() => onAim(null)}
            onPointerDown={() => onAim(col)}
            onFocus={(e) => {
              setAt(col);
              if (e.currentTarget.matches(':focus-visible')) onAim(col);
            }}
            onBlur={() => onAim(null)}
            onClick={() => onChoose(col)}
          />
        );
      })}
    </div>
  );
}

/** The switch between Send and one-tap play: just a lightning bolt on a phone, lit while it's on. */
function AutoSend({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Auto-send"
      title={on ? 'Auto-send is on: a tap drops your disc' : 'Auto-send is off: tap a column, then Send'}
      onClick={() => onChange(!on)}
      className={cn(
        'focus-visible:ring-ring flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors focus-visible:ring-4 focus-visible:outline-none motion-reduce:transition-none sm:px-3',
        on ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground',
      )}
    >
      <Zap className={cn('size-5', on && 'fill-current')} aria-hidden />
      <span className="hidden sm:inline">Auto-send {on ? 'on' : 'off'}</span>
    </button>
  );
}

/** Whether to say “your move” by name: on one phone, everyone is “you” in turn. */
function moveText(t: TableView<View>): string {
  const s = t.seats[t.state!.turn];
  if (t.state!.turn === t.you) return s && s.name !== 'You' ? `${s.name}, your move` : 'Your move';
  return s?.bot ? `${s.name} is thinking…` : `${s?.name ?? '?'}’s move`;
}

function endText(t: TableView<View>): string {
  const v = t.state!;
  if (!v.places) return 'Game over';
  if (!v.lines.length) return 'The board’s full: a draw';
  const s = t.seats[v.places.indexOf(1)];
  return s?.name === 'You' ? 'You line up 4!' : `${s?.name ?? '?'} lines up 4!`;
}

function announce(t: TableView<View>, last: LogEntry | null, over: boolean): string {
  const s = last && t.seats[last.seat];
  const what = last ? (last.auto ? `Time ran out: ${s?.name}’s disc dropped in column ${last.col + 1}. ` : `${s?.name} dropped in column ${last.col + 1}. `) : '';
  return what + (over ? endText(t) : moveText(t));
}

function hint(v: View, over: boolean, yourMove: boolean, auto: boolean, picked: number | null): string {
  if (over) return '';
  if (picked !== null) return 'Tap Send to drop it, or pick another column.';
  const last = v.log[v.log.length - 1];
  if (last?.auto) return 'Time ran out, so that disc dropped in a random column.';
  return yourMove ? (auto ? 'Auto-send is on: tap a column to drop your disc.' : 'Tap a column, then tap Send.') : 'First to line up 4 wins.';
}

function Status({ t, over, coming, settled }: { t: TableView<View>; over: boolean; coming?: LogEntry; settled: boolean }) {
  const v = t.state!;
  const winner = over && settled && v.lines.length ? v.places!.indexOf(1) : -1;
  const seat = coming?.seat ?? (settled ? v.turn : 1 - v.turn);
  const s = t.seats[seat];
  const text = settled ? (over ? endText(t) : moveText(t)) : s?.bot ? `${s.name} is thinking…` : s?.name === 'You' ? 'Your move' : `${s?.name ?? '?'}’s move`;
  const chip = winner >= 0 ? winner : over && settled ? null : seat;
  return (
    <span className="font-heading flex min-w-0 items-center gap-2 text-lg font-bold">
      {chip !== null && <Chip seat={chip as 0 | 1} className="size-7 shrink-0" />}
      <span className="truncate">{text}</span>
    </span>
  );
}

function Players({ t, log, landed, turn }: { t: TableView<View>; log: LogEntry[]; landed: number; turn: number | null }) {
  return (
    <section className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-4" aria-label="Players">
      {([0, 1] as const).map((i) => {
        const s = t.seats[i]!;
        const left = CELLS / 2 - log.slice(0, landed).filter((e) => e.seat === i).length;
        return (
          <div key={i} className={cn('flex items-center gap-3 rounded-xl p-2', turn === i && 'bg-highlight text-highlight-foreground')}>
            <span className="relative">
              <SeatFace seat={s} className="size-11" />
              <Chip seat={i} className="absolute -right-2 -bottom-1 size-6" />
            </span>
            <span className="min-w-0 flex-1 pl-1">
              <span className="block truncate font-semibold">
                {s.name}
                {t.you === i && s.name !== 'You' && <span className="text-xs font-normal opacity-75"> (you)</span>}
              </span>
              <span className="text-sm opacity-75">
                {SIDES[i].name} {SIDES[i].mark}s{i === 0 && ' · goes first'}
              </span>
            </span>
            <span className="text-right text-sm leading-tight opacity-75">
              <span className="font-heading block text-xl font-bold tabular-nums">{left}</span>
              left
            </span>
          </div>
        );
      })}
    </section>
  );
}

/** Every drop so far, by column. */
function Drops({ log }: { log: LogEntry[] }) {
  return (
    <section className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border p-4" aria-label="Drops so far">
      <h3 className="text-lg font-bold">Drops</h3>
      {log.length === 0 ? (
        <p className="text-muted-foreground text-sm">No discs yet. The numbers here will be the columns, 1 to 7 from the left.</p>
      ) : (
        <ol className="flex flex-wrap gap-x-3 gap-y-1.5">
          {log.map((e, i) => (
            <li key={i} className={cn('flex items-center gap-1 text-sm tabular-nums', i === log.length - 1 && 'font-bold')} title={`${SIDES[e.seat].name}, column ${e.col + 1}${e.auto ? ', time ran out' : ''}`}>
              <Chip seat={e.seat} className="size-5" />
              <span className="sr-only">{SIDES[e.seat].name}, column</span>
              {e.col + 1}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function TurnClock({ timeLeft, stamp }: { timeLeft: number | null; stamp: number }) {
  const [now, setNow] = useState(() => Date.now());
  const got = useRef({ stamp, at: Date.now() });
  if (got.current.stamp !== stamp) got.current = { stamp, at: Date.now() };
  useEffect(() => {
    if (timeLeft === null) return;
    setNow(Date.now());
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
