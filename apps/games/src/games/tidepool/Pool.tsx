/**
 * Tidepool's board: the rock pool of hexes, the shells and rocks, picking shells (one, or a
 * line of 2 or 3) and an arrow for each way they can go, each move sliding into place one
 * after another, and beside it the players, the shells each has lost and what happened.
 */
import { Button, cn } from '@webecke/ui';
import { Hourglass, Timer, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { CELLS, DIRS, DIR_NAMES, MAX_PLY, NEXT, RADIUS, SEA_WIN, checkMove, type LogEntry, type Move, type Options, type Piece, type State, type View } from '../../../shared/tidepool';
import type { SeatView, TableView } from '../../../shared/table/online';
import type { BoardProps } from '../../table/pages';
import { SeatFace } from '../../table/parts';

/** One hex's size: centre to corner. */
const S = 40;
const SQ3 = Math.sqrt(3);
/** How long one move takes to slide, and the pause before the next. */
const SLIDE_MS = 380;
const STEP_MS = 750;

export const SIDES = [
  { name: 'Coral', light: '#ffb59c', dark: '#e2543a', edge: '#9c2f1c' },
  { name: 'Pearl', light: '#ffffff', dark: '#cfc5b0', edge: '#7c7262' },
];

const px = (q: number, r: number) => ({ x: S * SQ3 * (q + r / 2), y: S * 1.5 * r });
const cellXY = (c: number) => px(CELLS[c]!.q, CELLS[c]!.r);
const hexPoints = (x: number, y: number, size: number) =>
  Array.from({ length: 6 }, (_, k) => {
    const a = ((60 * k + 30) * Math.PI) / 180;
    return `${(x + size * Math.cos(a)).toFixed(1)},${(y + size * Math.sin(a)).toFixed(1)}`;
  }).join(' ');

export function Pool({ t: table, onMove, stamp }: BoardProps<View, Options>) {
  const t = table as TableView<View>;
  const v = t.state!;
  const you = t.you;
  const shown = useReplay(v.log);
  const replaying = shown < v.log.length;
  const pieces = useMemo(() => piecesAt(v.pieces, v.log, shown), [v.pieces, v.log, shown]);
  const sunkAt = useMemo(() => sinkSpots(v.log), [v.log]);
  const yourMove = !!onMove && you !== null && v.turn === you && !v.places && !replaying;
  const [picked, setPicked] = useState<number[]>([]);

  // A new position clears the pick.
  useEffect(() => setPicked([]), [v.log.length]);

  const asState: State = { pieces: v.pieces, rocks: v.rocks, turn: v.turn, log: v.log, deadline: null, clock: 0, places: v.places };
  const arrows = useMemo(() => {
    if (!yourMove || !picked.length) return [];
    return DIRS.flatMap((_, dir) => {
      const move: Move = { cells: picked, dir };
      if (checkMove(asState, you!, move)) return [];
      return [{ dir, at: arrowSpot(picked, dir), shove: shoves(asState, picked, dir) }];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yourMove, picked, v]);

  function tapShell(cell: number) {
    if (!yourMove) return;
    setPicked((p) => {
      if (p.includes(cell)) return p.length === 1 ? [] : p[0] === cell || p[p.length - 1] === cell ? p.filter((c) => c !== cell) : [cell];
      const grown = inLine([...p, cell]);
      return grown && grown.length <= 3 ? grown : [cell];
    });
  }

  const last = shown > 0 ? v.log[shown - 1] : null;
  const lastCells = new Set(last?.steps.flatMap((s) => (s.to === null ? [] : [s.to])) ?? []);
  const lost = lostAt(pieces);
  const view = 2 * (S * SQ3 * RADIUS + S * 1.6);
  const rim = rimPoints();

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex flex-col gap-3">
        <div className="flex min-h-9 items-center justify-between gap-2">
          <Status t={t} replaying={replaying} />
          <TurnClock timeLeft={replaying ? null : v.timeLeft} stamp={stamp} />
        </div>
        <div className="relative mx-auto w-full max-w-[min(100%,calc((100svh-11rem)*1.1))]">
          <svg viewBox={`${-view / 2} ${-view / 2 + 10} ${view} ${view - 20}`} className="block w-full select-none" role="group" aria-label="The rock pool">
            <defs>
              <radialGradient id="tide-water" cx="50%" cy="45%" r="60%">
                <stop offset="0%" stopColor="#7fd6cf" />
                <stop offset="70%" stopColor="#2a9d99" />
                <stop offset="100%" stopColor="#17706f" />
              </radialGradient>
              {SIDES.map((s, i) => (
                <radialGradient key={i} id={`tide-shell-${i}`} cx="35%" cy="30%" r="75%">
                  <stop offset="0%" stopColor={s.light} />
                  <stop offset="100%" stopColor={s.dark} />
                </radialGradient>
              ))}
            </defs>
            {/* Sand round the pool, then the water. */}
            <polygon points={rim.outer} fill="#e9d6ae" stroke="#cdb283" strokeWidth={4} strokeLinejoin="round" />
            <polygon points={rim.inner} fill="url(#tide-water)" stroke="#b89a66" strokeWidth={3} strokeLinejoin="round" />
            {CELLS.map((c, i) => {
              const { x, y } = px(c.q, c.r);
              return <polygon key={i} points={hexPoints(x, y, S * 0.93)} fill={lastCells.has(i) && !replaying ? 'rgb(255 255 255 / 0.28)' : 'rgb(255 255 255 / 0.1)'} stroke="rgb(255 255 255 / 0.22)" strokeWidth={1.5} />;
            })}
            {v.rocks.map((r) => (
              <Rock key={r} cell={r} />
            ))}
            {pieces.map((p) => {
              const cell = p.cell;
              const spot = cell !== null ? cellXY(cell) : (sunkAt.get(p.id) ?? { x: 0, y: 0 });
              const isPicked = cell !== null && picked.includes(cell);
              const mine = cell !== null && yourMove && p.seat === you;
              return (
                <Shell
                  key={p.id}
                  seat={p.seat}
                  x={spot.x}
                  y={spot.y}
                  sunk={cell === null}
                  picked={isPicked}
                  tappable={mine}
                  label={`${SIDES[p.seat]!.name} shell${isPicked ? ', picked' : ''}`}
                  onTap={() => cell !== null && tapShell(cell)}
                />
              );
            })}
            {arrows.map((a) => (
              <Arrow key={a.dir} x={a.at.x} y={a.at.y} dir={a.dir} shove={a.shove} onTap={() => onMove?.({ cells: picked, dir: a.dir })} />
            ))}
          </svg>
        </div>
        <Hint yourMove={yourMove} picked={picked.length} canGo={arrows.length > 0} clear={() => setPicked([])} />
      </div>
      <div className="flex flex-col gap-4">
        <Players t={t} lost={lost} turn={replaying ? null : v.turn} over={!!v.places} />
        <Tally moves={shown} />
        <History log={v.log.slice(0, shown)} seats={t.seats} />
      </div>
    </div>
  );
}

/** Steps through moves that arrived together (yours, then the computer's), one at a time. */
function useReplay(log: LogEntry[]): number {
  const [shown, setShown] = useState(log.length);
  const lastStep = useRef(0);
  useEffect(() => {
    if (shown > log.length) {
      setShown(log.length);
      return;
    }
    if (shown === log.length) return;
    const wait = Math.max(30, lastStep.current + STEP_MS - Date.now());
    const id = setTimeout(() => {
      lastStep.current = Date.now();
      setShown((s) => Math.min(s + 1, log.length));
    }, wait);
    return () => clearTimeout(id);
  }, [shown, log.length]);
  return Math.min(shown, log.length);
}

/** The shells as they stood after the first `shown` moves. */
function piecesAt(now: Piece[], log: LogEntry[], shown: number): Piece[] {
  if (shown >= log.length) return now;
  const cell = new Map(now.map((p) => [p.id, p.cell]));
  for (let i = log.length - 1; i >= shown; i--) for (const s of log[i]!.steps) cell.set(s.id, s.from);
  return now.map((p) => ({ ...p, cell: cell.get(p.id) ?? null }));
}

/** Where each sunk shell went: one step past the edge, the way it was shoved. */
function sinkSpots(log: LogEntry[]): Map<number, { x: number; y: number }> {
  const out = new Map<number, { x: number; y: number }>();
  for (const e of log) {
    if (!e.move) continue;
    const d = DIRS[e.move.dir]!;
    for (const s of e.steps) if (s.to === null) out.set(s.id, px(CELLS[s.from]!.q + d.q * 1.3, CELLS[s.from]!.r + d.r * 1.3));
  }
  return out;
}

function lostAt(pieces: Piece[]): [number, number] {
  const lost: [number, number] = [0, 0];
  for (const p of pieces) if (p.cell === null) lost[p.seat]++;
  return lost;
}

/** The cells, put in order as a straight touching line, or null if they aren't one. */
function inLine(cells: number[]): number[] | null {
  if (cells.length === 1) return cells;
  for (const start of cells)
    for (let d = 0; d < 6; d++) {
      const line = [start];
      while (line.length < cells.length) {
        const n = NEXT[line[line.length - 1]!]![d]!;
        if (n < 0) break;
        line.push(n);
      }
      if (line.length === cells.length && cells.every((c) => line.includes(c))) return line;
    }
  return null;
}

/** Whether moving these shells this way shoves someone. */
function shoves(s: State, cells: number[], dir: number): boolean {
  const occupied = new Map(s.pieces.flatMap((p) => (p.cell === null ? [] : [[p.cell, p.seat] as const])));
  const seat = occupied.get(cells[0]!);
  return cells.some((c) => {
    const n = NEXT[c]![dir]!;
    return n >= 0 && occupied.has(n) && occupied.get(n) !== seat;
  });
}

/** Where a direction's arrow goes: just past the shells, that way. */
function arrowSpot(cells: number[], dir: number): { x: number; y: number } {
  const d = DIRS[dir]!;
  const pts = cells.map(cellXY);
  const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
  const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  const step = px(d.q, d.r);
  // How far the shells reach that way, then most of one more cell.
  const reach = Math.max(...pts.map((p) => ((p.x - cx) * step.x + (p.y - cy) * step.y) / (S * SQ3)));
  const k = reach / (S * SQ3) + 0.95;
  return { x: cx + step.x * k, y: cy + step.y * k };
}

function rimPoints() {
  const corners = [
    [RADIUS, 0],
    [0, RADIUS],
    [-RADIUS, RADIUS],
    [-RADIUS, 0],
    [0, -RADIUS],
    [RADIUS, -RADIUS],
  ].map(([q, r]) => px(q!, r!));
  const ring = (k: number) => corners.map((p) => `${(p.x * k).toFixed(1)},${(p.y * k).toFixed(1)}`).join(' ');
  const base = S * SQ3 * RADIUS;
  return { inner: ring((base + S * 0.95) / base), outer: ring((base + S * 1.45) / base) };
}

function Shell({ seat, x, y, sunk, picked, tappable, label, onTap }: { seat: 0 | 1; x: number; y: number; sunk: boolean; picked: boolean; tappable: boolean; label: string; onTap: () => void }) {
  const side = SIDES[seat]!;
  const r = S * 0.74;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onTap();
    }
  };
  return (
    <g
      style={{ transform: `translate(${x}px, ${y}px)`, transition: `transform ${SLIDE_MS}ms ease-out, opacity 600ms ease-in ${SLIDE_MS / 2}ms`, opacity: sunk ? 0 : 1 }}
      className={cn('tide-shell', tappable && 'cursor-pointer')}
      onClick={tappable ? onTap : undefined}
      onKeyDown={tappable ? onKey : undefined}
      tabIndex={tappable ? 0 : undefined}
      role={tappable ? 'button' : undefined}
      aria-label={tappable ? label : undefined}
      aria-pressed={tappable ? picked : undefined}
      aria-hidden={sunk || undefined}
    >
      {/* A bigger invisible circle, so the whole cell is easy to tap. */}
      <circle r={S * 0.9} fill="transparent" />
      <ellipse cx={3} cy={6} rx={r} ry={r * 0.9} fill="rgb(0 40 40 / 0.35)" />
      <circle className="tide-focus" r={r + 8} fill="none" stroke="transparent" strokeWidth={4} strokeDasharray="6 5" />
      {picked && <circle r={r + 7} fill="none" stroke="#fff6a8" strokeWidth={5} />}
      <circle r={r} fill={`url(#tide-shell-${seat})`} stroke={side.edge} strokeWidth={2.5} />
      {/* The shell's ridges, fanning from its hinge. */}
      <g stroke={side.edge} strokeOpacity={0.45} strokeWidth={2} fill="none" strokeLinecap="round">
        <path d={`M0 ${r * 0.62}L${-r * 0.55} ${-r * 0.35}`} />
        <path d={`M0 ${r * 0.62}L${-r * 0.2} ${-r * 0.62}`} />
        <path d={`M0 ${r * 0.62}L${r * 0.2} ${-r * 0.62}`} />
        <path d={`M0 ${r * 0.62}L${r * 0.55} ${-r * 0.35}`} />
      </g>
      <rect x={-r * 0.3} y={r * 0.5} width={r * 0.6} height={r * 0.28} rx={4} fill={side.dark} stroke={side.edge} strokeWidth={2} />
    </g>
  );
}

function Rock({ cell }: { cell: number }) {
  const { x, y } = cellXY(cell);
  const r = S * 0.82;
  return (
    <g transform={`translate(${x} ${y})`} aria-label="A rock">
      <ellipse cx={3} cy={8} rx={r} ry={r * 0.7} fill="rgb(0 40 40 / 0.35)" />
      <path d={`M${-r} ${r * 0.25}L${-r * 0.7} ${-r * 0.5}L${-r * 0.1} ${-r * 0.8}L${r * 0.6} ${-r * 0.55}L${r} ${r * 0.1}L${r * 0.55} ${r * 0.65}L${-r * 0.5} ${r * 0.7}Z`} fill="#6b6f72" stroke="#3f4244" strokeWidth={3} strokeLinejoin="round" />
      <path d={`M${-r * 0.6} ${-r * 0.35}L${-r * 0.1} ${-r * 0.62}L${r * 0.45} ${-r * 0.42}`} fill="none" stroke="#a3a8ab" strokeWidth={4} strokeLinecap="round" />
      <circle cx={r * 0.35} cy={r * 0.2} r={5} fill="#4f8a5b" />
      <circle cx={-r * 0.35} cy={r * 0.35} r={4} fill="#4f8a5b" />
    </g>
  );
}

function Arrow({ x, y, dir, shove, onTap }: { x: number; y: number; dir: number; shove: boolean; onTap: () => void }) {
  const angle = (Math.atan2(px(DIRS[dir]!.q, DIRS[dir]!.r).y, px(DIRS[dir]!.q, DIRS[dir]!.r).x) * 180) / Math.PI;
  return (
    <g
      transform={`translate(${x} ${y})`}
      className="tide-arrow cursor-pointer"
      role="button"
      tabIndex={0}
      aria-label={`Move ${DIR_NAMES[dir]}${shove ? ', shoving' : ''}`}
      onClick={onTap}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTap();
        }
      }}
    >
      <circle className="tide-focus" r={S * 0.62 + 6} fill="none" stroke="transparent" strokeWidth={4} />
      <circle r={S * 0.62} fill={shove ? '#ff7a59' : '#fff6a8'} stroke={shove ? '#7a1f0d' : '#6b5a12'} strokeWidth={3} opacity={0.95} />
      <path d="M-13 0H11M2 -10L13 0L2 10" transform={`rotate(${angle})`} fill="none" stroke={shove ? '#fff' : '#3d3408'} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

function Status({ t, replaying }: { t: TableView<View>; replaying: boolean }) {
  const v = t.state!;
  let text: string;
  if (v.places && !replaying) text = 'The tide is out: game over';
  else {
    const turn = replaying ? (v.log[v.log.length - 1]?.seat ?? v.turn) : v.turn;
    const s = t.seats[turn];
    text = turn === t.you && !replaying ? (s?.name && s.name !== 'You' ? `${s.name}, your move` : 'Your move') : s?.bot ? `${s.name} is thinking…` : `${s?.name ?? '?'}’s move`;
  }
  return (
    <span className="font-heading flex items-center gap-2 text-lg font-bold">
      {!v.places && !replaying && <span className="size-3 rounded-full border" style={{ background: SIDES[v.turn]!.dark }} aria-hidden />}
      {text}
    </span>
  );
}

function Hint({ yourMove, picked, canGo, clear }: { yourMove: boolean; picked: number; canGo: boolean; clear: () => void }) {
  if (!yourMove) return <p className="text-muted-foreground min-h-11 text-center text-sm">Shove {SEA_WIN} of the other side’s shells into the sea to win.</p>;
  return (
    <div className="flex min-h-11 items-center justify-center gap-3 text-center text-sm">
      <span className="text-muted-foreground">
        {picked === 0 ? 'Tap one of your shells, or up to 3 in a straight line.' : canGo ? 'Tap an arrow to move. Coral arrows shove.' : 'Those can’t go anywhere. Pick others.'}
      </span>
      {picked > 0 && (
        <Button variant="outline" size="sm" onClick={clear}>
          <Undo2 /> Clear
        </Button>
      )}
    </div>
  );
}

function Players({ t, lost, turn, over }: { t: TableView<View>; lost: [number, number]; turn: number | null; over: boolean }) {
  return (
    <section className="bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4" aria-label="Players">
      {[0, 1].map((i) => {
        const s = t.seats[i]!;
        return (
          <div key={i} className={cn('flex items-center gap-3 rounded-xl p-1', turn === i && !over && 'bg-highlight')}>
            <span className="relative">
              <SeatFace seat={s} className="size-10" />
              <span className="border-card absolute -right-0.5 -bottom-0.5 size-4 rounded-full border-2" style={{ background: SIDES[i]!.dark }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {s.name}
                {t.you === i && s.name !== 'You' && <span className="text-muted-foreground text-xs font-normal"> (you)</span>}
              </span>
              <span className="text-muted-foreground text-sm">
                {SIDES[i]!.name} · {i === 0 ? 'starts at the bottom' : 'starts at the top'}
              </span>
            </span>
            <span className="flex gap-0.5" aria-label={`${lost[i]} of ${SEA_WIN} shells lost`} title={`${lost[i]} of ${SEA_WIN} shells lost`}>
              {Array.from({ length: SEA_WIN }, (_, k) => (
                <span key={k} className={cn('size-3 rounded-full border', k < lost[i] ? 'bg-destructive border-destructive' : 'bg-muted border-muted-foreground/40')} />
              ))}
            </span>
          </div>
        );
      })}
      <p className="text-muted-foreground text-xs">Red dots are shells lost to the sea. {SEA_WIN} and you’re out.</p>
    </section>
  );
}

function Tally({ moves }: { moves: number }) {
  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <Hourglass className="size-4" /> Move {Math.min(moves + 1, MAX_PLY)} of {MAX_PLY}. Then fewest shells lost wins.
    </p>
  );
}

function History({ log, seats }: { log: LogEntry[]; seats: SeatView[] }) {
  const name = (i: number) => seats[i]?.name ?? '?';
  const recent = log.map((e, i) => ({ e, i })).filter(({ e }) => e.sunk > 0 || !e.move);
  return (
    <section className="bg-card shadow-card flex max-h-64 flex-col gap-2 overflow-y-auto rounded-2xl border p-4" aria-label="What happened">
      <h3 className="text-lg font-bold">Splashes</h3>
      {recent.length === 0 && <p className="text-muted-foreground text-sm">No shell has gone in the sea yet.</p>}
      <ol className="text-muted-foreground flex flex-col gap-1 text-sm">
        {[...recent].reverse().map(({ e, i }) => (
          <li key={i}>
            <span className="font-semibold">Move {i + 1}:</span> {e.move ? `${name(e.seat)} shoved a ${SIDES[1 - e.seat]!.name.toLowerCase()} shell into the sea!` : `${name(e.seat)} ran out of time.`}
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
