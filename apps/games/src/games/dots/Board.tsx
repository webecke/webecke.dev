/**
 * Dots and Boxes' board: ink on graph paper. Every line has a diamond round it that takes
 * the tap, so the diamonds tile the board. A tap picks a line and Send, at the top right,
 * draws it; with Auto-send on, the tap does both. On a keyboard the arrows move from line
 * to line and Enter is the tap. Lines sketch themselves in one after another, and closed
 * boxes get scribbled in. Beside it: the players, the score and the boxes closed.
 */
import { cn } from '@webecke/ui';
import { Timer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { gridOf, scoreOf, type Grid, type LogEntry, type Options, type Seat, type View } from '../../../shared/dots';
import type { SeatView, TableView } from '../../../shared/table/online';
import type { BoardProps } from '../../table/pages';
import { SeatFace } from '../../table/parts';
import { SendControls, useAutoSend } from '../../table/send';
import { Box, Dots, INKS, Ink, M, Mark, U, diamond, ends, lineName, sketch } from './draw';

/** The pause before a line that arrived with others: the first of someone's turn, and each one after. */
const TURN_MS = 550;
const LINE_MS = 230;

export function Board({ t: table, onMove, stamp }: BoardProps<View, Options>) {
  const t = table as TableView<View>;
  const v = t.state!;
  const you = t.you;
  const grid = gridOf(v.size);
  const over = t.phase === 'over';
  const { shown, since } = useReplay(v.log);
  const replaying = shown < v.log.length;
  const log = useMemo(() => v.log.slice(0, shown), [v.log, shown]);
  const drawnBy = useMemo(() => new Map(log.map((e, i) => [e.edge, i])), [log]);
  const boxes = useMemo(() => {
    const out = grid.around.map((): { seat: Seat; at: number } | null => null);
    log.forEach((e, at) => e.closed.forEach((b) => (out[b] = { seat: e.seat, at })));
    return out;
  }, [grid, log]);
  const score = scoreOf(boxes.map((b) => b?.seat ?? null));
  const marks = marksFor(t.seats);
  const last = log.at(-1);

  const [sent, setSent] = useState<number | null>(null);
  const yourMove = !!onMove && you !== null && v.turn === you && !v.places && !replaying && sent === null;
  const [auto, setAuto] = useAutoSend('dots');
  /** The line picked but not sent yet. */
  const [pick, setPick] = useState<number | null>(null);
  const picked = yourMove && !auto && pick !== null && !drawnBy.has(pick) ? pick : null;
  const [hover, setHover] = useState<number | null>(null);
  /** The line the keyboard is on, while the keyboard is in use. */
  const [cursor, setCursor] = useState<number | null>(null);
  const [keys, setKeys] = useState(false);
  const pointer = useRef('mouse');

  // A pick is for one move: it goes once any line is drawn or a new game starts.
  useEffect(() => {
    setPick(null);
    setSent(null);
  }, [v.log.length, t.round]);
  // A line that never got there (the connection dropped, or it was refused) can be tried again.
  useEffect(() => {
    if (sent === null) return;
    const id = setTimeout(() => setSent(null), 3000);
    return () => clearTimeout(id);
  }, [sent]);

  const open = (e: number) => !drawnBy.has(e);
  function drawLine(e: number) {
    if (!yourMove || !open(e)) return;
    setSent(e);
    setPick(null);
    setHover(null);
    onMove!({ edge: e });
  }
  function choose(e: number) {
    if (!yourMove || !open(e)) return;
    if (auto) drawLine(e);
    else setPick(e);
  }

  const at = cursor !== null && open(cursor) ? cursor : cursor !== null ? nearest(grid, cursor, open) : firstOpen(grid, open);
  function onKey(ev: KeyboardEvent) {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (way) {
      ev.preventDefault();
      setKeys(true);
      if (at === null) return;
      setCursor(keys ? step(grid, at, way[0]!, way[1]!, open) : at);
    } else if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === ev.currentTarget) {
      ev.preventDefault();
      if (keys && at !== null) {
        setCursor(at);
        choose(at);
      }
      setKeys(true);
    } else if (ev.key === 'Escape') {
      setPick(null);
    }
  }

  const view = v.size * U + 2 * M;
  const ghost = sent ?? picked ?? hover;
  const winner = over && !replaying ? t.seats.findIndex((s, i) => s.place === 1 && t.seats[1 - i]?.place !== 1) : -1;
  const keyLine = keys && yourMove ? at : null;

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] lg:gap-4">
      <Players t={t} score={score} marks={marks} turn={over ? null : replaying ? v.log[shown]!.seat : v.turn} total={v.boxes.length} />
      <div className="flex min-w-0 flex-col gap-2 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <div className="flex min-h-11 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4">
            <Status t={t} next={replaying ? v.log[shown]! : null} last={last} score={score} />
            <TurnClock timeLeft={replaying || over ? null : v.timeLeft} stamp={stamp} />
          </div>
          {you !== null && !over && (
            <SendControls
              auto={auto}
              setAuto={(on) => (setPick(null), setAuto(on))}
              ready={picked !== null}
              label={picked === null ? 'pick a line first' : `draw the ${lineName(grid, picked).toLowerCase()}`}
              does="draws the line"
              onSend={() => picked !== null && drawLine(picked)}
            />
          )}
        </div>
        <div className="-mx-2 sm:mx-auto sm:w-full sm:max-w-[min(100%,max(20rem,calc(100svh-17.5rem)))]">
          <div
            role="application"
            tabIndex={yourMove || keys ? 0 : -1}
            aria-label={`The board, ${v.size} by ${v.size} boxes. Arrow keys move from line to line. Enter ${auto ? 'draws the line' : 'picks the line, and Send draws it'}.`}
            aria-activedescendant={keyLine !== null ? `dots-line-${keyLine}` : undefined}
            className={cn('dots-paper dots-board overflow-hidden rounded-xl border shadow-sm outline-none', keys && 'dots-keys')}
            onKeyDown={onKey}
            onFocus={(e) => e.currentTarget.matches(':focus-visible') && pointer.current !== 'touch' && setKeys(true)}
            onBlur={() => setKeys(false)}
            onPointerDownCapture={(e: PointerEvent) => {
              pointer.current = e.pointerType;
              setKeys(false);
            }}
          >
            <svg viewBox={`${-M} ${-M} ${view} ${view}`} className="block w-full touch-manipulation select-none">
              {boxes.map((b, i) => b && <Box key={i} box={i} size={v.size} seat={b.seat} mark={marks[b.seat]} fresh={b.at >= since} faded={winner >= 0 && b.seat !== winner} won={winner === b.seat} />)}
              {last && !over && <path d={sketch(grid, last.edge)} fill="none" stroke="var(--dots-marker)" strokeWidth={26} strokeLinecap="round" />}
              {log.map((e, i) => (
                <Ink key={e.edge} d={sketch(grid, e.edge)} seat={e.seat} fresh={i >= since} />
              ))}
              {ghost !== null && open(ghost) && yourMoveOrSent(yourMove, sent) && (
                <path d={sketch(grid, ghost)} fill="none" stroke={INKS[v.turn]} strokeWidth={sent !== null ? 9 : 11} strokeLinecap="round" strokeDasharray={sent !== null ? undefined : '1 17'} opacity={sent !== null ? 0.55 : 0.9} />
              )}
              {picked !== null && <Ring grid={grid} edge={picked} className="stroke-foreground/50" />}
              {keyLine !== null && (
                <>
                  <path d={sketch(grid, keyLine)} fill="none" stroke={INKS[v.turn]} strokeWidth={11} strokeLinecap="round" strokeDasharray="1 17" />
                  <Ring grid={grid} edge={keyLine} className="stroke-ring" />
                </>
              )}
              <Dots size={v.size} />
              {grid.lines.map(
                (_, e) =>
                  open(e) && (
                    <polygon
                      key={e}
                      id={`dots-line-${e}`}
                      data-line={e}
                      role="button"
                      aria-label={lineName(grid, e)}
                      aria-disabled={!yourMove}
                      aria-pressed={picked === e}
                      points={diamond(grid, e)}
                      fill="transparent"
                      className={yourMove ? 'cursor-pointer' : undefined}
                      onClick={() => choose(e)}
                      onPointerEnter={(ev) => ev.pointerType === 'mouse' && setHover(e)}
                      onPointerLeave={() => setHover((h) => (h === e ? null : h))}
                    />
                  ),
              )}
            </svg>
          </div>
        </div>
        <p className="text-muted-foreground min-h-5 text-center text-sm">{hint(yourMove, auto, picked !== null, over, v.lines.length - shown)}</p>
        <p className="sr-only" aria-live="polite">
          {picked !== null ? `${lineName(grid, picked)} picked. Press Send to draw it.` : ''}
        </p>
      </div>
      <History log={log} seats={t.seats} marks={marks} />
      <Live t={t} log={replaying ? null : v.log} score={score} />
    </div>
  );
}

const yourMoveOrSent = (yourMove: boolean, sent: number | null) => yourMove || sent !== null;

/**
 * Steps through lines that arrived together (yours, then a whole chain of the computer's),
 * one at a time. `since`: lines from here on were drawn while the page was open, so they
 * sketch themselves in.
 */
function useReplay(log: LogEntry[]): { shown: number; since: number } {
  const [shown, setShown] = useState(log.length);
  const [since, setSince] = useState(log.length);
  const lastStep = useRef(0);
  const caughtUp = useRef(true);
  useEffect(() => {
    if (shown > log.length) {
      // A new game.
      setShown(log.length);
      setSince(log.length);
      return;
    }
    if (shown === log.length) {
      caughtUp.current = true;
      return;
    }
    // The first line to arrive shows at once; only the ones that came with it wait their turn.
    const pause = caughtUp.current ? 0 : log[shown]!.seat === log[shown - 1]?.seat ? LINE_MS : TURN_MS;
    const wait = Math.max(0, lastStep.current + pause - Date.now());
    const id = setTimeout(() => {
      lastStep.current = Date.now();
      caughtUp.current = false;
      setShown((s) => Math.min(s + 1, log.length));
    }, wait);
    return () => clearTimeout(id);
  }, [shown, log]);
  return { shown: Math.min(shown, log.length), since };
}

// ---------------------------------------------------------------------------------------
// Where things are (the drawing itself is in draw.tsx).

function Ring({ grid, edge, className }: { grid: Grid; edge: number; className: string }) {
  const [x1, y1, x2, y2] = ends(grid, edge);
  return <rect x={x1 - 17} y={y1 - 17} width={x2 - x1 + 34} height={y2 - y1 + 34} rx={17} fill="none" strokeWidth={5} className={className} />;
}

/** A line's middle in half steps: rows of lines going across are even, going down odd. */
const middle = (grid: Grid, e: number) => {
  const l = grid.lines[e]!;
  return l.across ? { x: 2 * l.col + 1, y: 2 * l.row } : { x: 2 * l.col, y: 2 * l.row + 1 };
};

type Open = (e: number) => boolean;
const firstOpen = (grid: Grid, open: Open): number | null => nearest(grid, Math.floor(grid.size * (grid.size + 1) / 2), open);

function nearest(grid: Grid, from: number, open: Open): number | null {
  const a = middle(grid, from);
  return best(grid, open, (p) => Math.abs(p.x - a.x) + Math.abs(p.y - a.y));
}

/** The next undrawn line that way: along the row, or in the nearest row up or down that has one. */
function step(grid: Grid, from: number, dx: number, dy: number, open: Open): number {
  const a = middle(grid, from);
  return (
    best(grid, open, (p) => {
      if (dx) return p.y === a.y && (p.x - a.x) * dx > 0 ? Math.abs(p.x - a.x) : Infinity;
      return (p.y - a.y) * dy > 0 ? Math.abs(p.y - a.y) * 100 + Math.abs(p.x - a.x) : Infinity;
    }) ?? from
  );
}

function best(grid: Grid, open: Open, cost: (p: { x: number; y: number }) => number): number | null {
  let out: number | null = null;
  let least = Infinity;
  grid.lines.forEach((_, e) => {
    const c = open(e) ? cost(middle(grid, e)) : Infinity;
    if (c < least) [least, out] = [c, e];
  });
  return out;
}

// ---------------------------------------------------------------------------------------
// The marks.

/** A letter for each player: their initial, or 1 and 2 if those are the same. */
function marksFor(seats: SeatView[]): [string, string] {
  const [a, b] = [0, 1].map((i) => [...(seats[i]?.name.trim().toUpperCase() ?? '')][0] ?? '?');
  return a === b ? ['1', '2'] : [a!, b!];
}

// ---------------------------------------------------------------------------------------
// The words and panels round it.

const nameOf = (t: TableView, i: number) => t.seats[i]?.name ?? '?';
const countBoxes = (n: number) => (n === 1 ? 'a box' : `${n} boxes`);

function endText(t: TableView, score: [number, number]): string {
  const gaveUp = t.seats.findIndex((s) => s.resigned);
  if (gaveUp >= 0) return `${nameOf(t, gaveUp)} gave up`;
  if (score[0] === score[1]) return `A draw, ${score[0]} each`;
  const w = score[0] > score[1] ? 0 : 1;
  const line = `${score[w]} to ${score[1 - w]}`;
  return t.you === w ? `You win, ${line}` : `${nameOf(t, w)} wins, ${line}`;
}

function turnText(t: TableView<View>, last: LogEntry | undefined): string {
  const turn = t.state!.turn;
  const s = t.seats[turn];
  const again = last?.seat === turn;
  if (turn !== t.you) return s?.bot ? `${s.name} is thinking…` : again ? `${s?.name ?? '?'} goes again` : `${s?.name ?? '?'}’s move`;
  const own = again ? 'go again!' : 'your move';
  return s?.name && s.name !== 'You' ? `${s.name}, ${own}` : own[0]!.toUpperCase() + own.slice(1);
}

function Status({ t, next, last, score }: { t: TableView<View>; next: LogEntry | null; last: LogEntry | undefined; score: [number, number] }) {
  const over = t.phase === 'over';
  const seat = next?.seat ?? t.state!.turn;
  return (
    <span className="font-heading flex min-w-0 items-center gap-2 leading-tight font-bold sm:text-lg" aria-hidden>
      {(!over || next) && <span className={cn('size-3 shrink-0 border', seat === 0 ? 'rounded-full' : 'rounded-[2px]')} style={{ background: INKS[seat] }} />}
      <span className="line-clamp-2">{next ? (next.seat === t.you ? 'Drawing…' : `${nameOf(t, next.seat)} is drawing…`) : over ? endText(t, score) : turnText(t, last)}</span>
    </span>
  );
}

/** For screen readers: what the last player did, and who's next. */
function Live({ t, log, score }: { t: TableView<View>; log: LogEntry[] | null; score: [number, number] }) {
  const said = useRef('');
  if (log) {
    const last = log.at(-1);
    let did = '';
    if (last) {
      let boxes = 0;
      for (let i = log.length - 1; i >= 0 && log[i]!.seat === last.seat; i--) boxes += log[i]!.closed.length;
      const who = last.seat === t.you && nameOf(t, last.seat) === 'You' ? 'You' : nameOf(t, last.seat);
      did = last.late ? `${who} ran out of time, so a line was drawn for them. ` : `${who} drew the ${lineName(gridOf(t.state!.size), last.edge).toLowerCase()}. `;
      if (boxes) did += `${who} closed ${countBoxes(boxes)} this turn. `;
    }
    said.current = `${did}${t.phase === 'over' ? endText(t, score) : turnText(t, last)}`.replace(/[!…]?$/, '.') + ` ${nameOf(t, 0)} ${score[0]}, ${nameOf(t, 1)} ${score[1]}.`;
  }
  return (
    <p className="sr-only" aria-live="polite">
      {said.current}
    </p>
  );
}

function hint(yourMove: boolean, auto: boolean, picked: boolean, over: boolean, left: number): string {
  if (picked) return 'Tap Send to draw it, or pick another line.';
  if (yourMove) return auto ? 'Auto-send is on: tap to draw a line.' : 'Tap between two dots, then tap Send.';
  if (over && left) return '';
  return left ? `${left} ${left === 1 ? 'line' : 'lines'} left. Most boxes wins.` : 'Every line is drawn.';
}

function Players({ t, score, marks, turn, total }: { t: TableView<View>; score: [number, number]; marks: [string, string]; turn: number | null; total: number }) {
  const need = Math.floor(total / 2) + 1;
  return (
    <section className="flex flex-col gap-2 lg:col-start-2 lg:row-start-1" aria-label="Players">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
        {([0, 1] as const).map((i) => {
          const s = t.seats[i]!;
          return (
            <div key={i} className={cn('bg-card shadow-card flex min-w-0 items-center gap-2 rounded-2xl border p-2 lg:gap-3 lg:p-3', turn === i && 'bg-highlight text-highlight-foreground')} style={turn === i ? { borderColor: INKS[i] } : undefined}>
              <SeatFace seat={s} className="hidden size-10 sm:inline-flex" />
              <svg viewBox="0 0 100 100" className="size-8 shrink-0 lg:size-10" aria-hidden>
                <Box box={0} size={1} seat={i} mark={marks[i]} fresh={false} faded={false} won={false} />
              </svg>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{s.name}</span>
                <span className="block truncate text-sm opacity-75">
                  {turn === null ? 'boxes' : score[i] >= need ? 'Over half' : `${t.you === i ? 'You need' : 'Needs'} ${need - score[i]}`}
                </span>
              </span>
              <span className="font-heading text-2xl font-bold tabular-nums lg:text-3xl" aria-label={`${score[i]} boxes`}>
                {score[i]}
              </span>
            </div>
          );
        })}
      </div>
      {/* Each player's share of the boxes, in from their own end; the mark is half. */}
      <div className="bg-muted relative flex h-2.5 justify-between overflow-hidden rounded-full border" aria-hidden>
        <span className="h-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(score[0] / total) * 100}%`, background: INKS[0] }} />
        <span className="h-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(score[1] / total) * 100}%`, background: INKS[1] }} />
        <span className="bg-foreground/60 absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2" />
      </div>
    </section>
  );
}

/** Each go that closed boxes, or that the clock took. */
function History({ log, seats, marks }: { log: LogEntry[]; seats: SeatView[]; marks: [string, string] }) {
  const goes: { seat: Seat; boxes: number; late: boolean; at: number }[] = [];
  log.forEach((e, at) => {
    if (log[at - 1]?.seat !== e.seat) goes.push({ seat: e.seat, boxes: 0, late: false, at });
    const g = goes.at(-1)!;
    g.boxes += e.closed.length;
    g.late ||= !!e.late;
  });
  const told = goes.filter((g) => g.boxes || g.late).reverse();
  return (
    <section className="bg-card shadow-card flex max-h-64 flex-col gap-2 self-start overflow-y-auto rounded-2xl border p-4 lg:col-start-2 lg:row-start-2 lg:max-h-96" aria-label="What happened">
      <h3 className="text-lg font-bold">Boxes closed</h3>
      {told.length === 0 && <p className="text-muted-foreground text-sm">None yet. Watch those third sides.</p>}
      <ol className="flex flex-col gap-1.5 text-sm">
        {told.map((g) => (
          <li key={g.at} className="flex items-center gap-2">
            <svg viewBox="18 18 64 64" className="size-6 shrink-0" aria-hidden>
              <Mark seat={g.seat} mark={marks[g.seat]} />
            </svg>
            <span className="text-muted-foreground">
              <span className="text-foreground font-semibold">{seats[g.seat]?.name ?? '?'}</span> {g.late ? 'ran out of time' : ''}
              {g.late && g.boxes ? ', and ' : ''}
              {g.boxes ? `closed ${countBoxes(g.boxes)}` : ''}
              {g.boxes >= 3 ? ' in one go!' : '.'}
            </span>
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
  const secs = Math.max(0, Math.ceil((got.current.at + timeLeft - Math.max(now, got.current.at)) / 1000));
  return (
    <span className={cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 5 && 'text-destructive')} role="timer" aria-label={`${secs} seconds left`}>
      <Timer className="size-4" /> {secs}s
    </span>
  );
}
