/**
 * Gambit Grove's board. Tap a piece to pick it (it stays picked, with its moves shown,
 * once you let go), then tap a square; or drag the piece there with a mouse or finger.
 * While the other side is thinking you can queue a premove the same way. Arrows and
 * marked squares are how the coach points things out. Legal moves come from our engine.
 */
import { cn } from '@webecke/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Position, moveFrom, moveTo, movePromo, parseSquare, sideOf, squareName, typeOf } from '../../../shared/gambit/engine';
import { playablePremove, premoveTargets } from '../../../shared/gambit/premove';

const FILES = 'abcdefgh';
/** The filled glyphs for both sides (colored in CSS); ︎ keeps phones from drawing emoji. */
const GLYPH = ['', '♟︎', '♞︎', '♝︎', '♜︎', '♛︎', '♚︎'];
const NAME = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

export type ArrowColor = 'good' | 'bad' | 'hint' | 'info';
export interface BoardArrow {
  from: string;
  to: string;
  color: ArrowColor;
}

interface Props {
  fen: string;
  /** Which side is at the bottom. */
  orientation: 'w' | 'b';
  /** The side the person may move now, or null to only look. */
  canMove: 'w' | 'b' | null;
  /** The last move (UCI), lit up. */
  lastMove?: string | null;
  arrows?: BoardArrow[];
  /** Squares to light up (a hint's piece, a lesson's point). */
  marks?: string[];
  /** A square that flashes red: a wrong try. */
  wrong?: string | null;
  onMove?(uci: string): void;
  /**
   * Your side, when you may queue a premove while the other side is to move. The
   * premove plays as soon as it's your turn, if it's legal then.
   */
  premoveAs?: 'w' | 'b';
  label?: string;
}

/** How far a press has to travel (px) before it counts as a drag, not a tap. */
const DRAG_START = 6;

interface Drag {
  from: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  moved: boolean;
  /** The piece was already picked when the press began, so a plain tap lets go of it. */
  wasPicked: boolean;
}

const ARROW_FILL: Record<ArrowColor, string> = {
  good: 'rgb(46 139 87 / 0.85)',
  bad: 'rgb(214 69 65 / 0.85)',
  hint: 'rgb(232 147 58 / 0.9)',
  info: 'rgb(52 110 190 / 0.8)',
};

export function Board({ fen, orientation, canMove, lastMove, arrows = [], marks = [], wrong, onMove, premoveAs, label = 'Chess board' }: Props) {
  const pos = useMemo(() => new Position(fen), [fen]);
  const [selected, setSelected] = useState<number | null>(null);
  const [promoting, setPromoting] = useState<{ from: number; to: number } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [premove, setPremove] = useState<{ from: number; to: number } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const sideToMove = pos.side === 0 ? 'w' : 'b';
  const myTurn = canMove !== null && sideToMove === canMove;
  /** Queuing a premove: it's the other side's move and you may premove. */
  const premoving = !myTurn && !!premoveAs && sideToMove !== premoveAs;
  /** Whose pieces you can pick now. */
  const you = myTurn ? canMove : premoving ? premoveAs : null;

  // A new position: keep what you picked (or are dragging) only if it's still your piece.
  const [seenFen, setSeenFen] = useState(fen);
  if (seenFen !== fen) {
    setSeenFen(fen);
    setPromoting(null);
    const stillMine = (sq: number | null | undefined) => sq != null && pos.board[sq] !== 0 && (sideOf(pos.board[sq]) === 0 ? 'w' : 'b') === you;
    if (!stillMine(selected)) setSelected(null);
    if (!stillMine(drag?.from)) setDrag(null);
  }

  // Your turn came: play the premove if it's legal now, or drop it.
  useEffect(() => {
    if (!premove) return;
    if (myTurn) {
      setPremove(null);
      const uci = playablePremove(pos, premove.from, premove.to);
      if (uci) {
        setSelected(null);
        onMove?.(uci);
      }
    } else if (!premoving) setPremove(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, myTurn, premoving]);

  const legal = useMemo(() => pos.legal(), [pos]);
  /** Where the picked piece can go; true marks a capture (drawn as a ring). */
  const targets = useMemo(() => {
    const out = new Map<number, boolean>();
    if (selected === null) return out;
    if (premoving) {
      for (const to of premoveTargets(pos.board, selected)) out.set(to, !!pos.board[to]);
      return out;
    }
    for (const m of legal) if (moveFrom(m) === selected) out.set(moveTo(m), !!pos.board[moveTo(m)] || (typeOf(pos.board[selected]) === 1 && (moveTo(m) & 7) !== (selected & 7)));
    return out;
  }, [legal, selected, pos, premoving]);

  const ranks = orientation === 'w' ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const files = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const checked = pos.inCheck() ? pos.kings[pos.side] : -1;
  const lastFrom = lastMove ? parseSquare(lastMove.slice(0, 2)) : -1;
  const lastTo = lastMove ? parseSquare(lastMove.slice(2, 4)) : -1;
  const markSet = new Set(marks.map(parseSquare));
  const wrongSq = wrong ? parseSquare(wrong) : -1;

  const mine = (sq: number) => {
    const p = pos.board[sq];
    return p !== 0 && you !== null && (sideOf(p) === 0 ? 'w' : 'b') === you;
  };

  /** Move the picked piece to `to` (or queue it, while premoving). False if it can't go there. */
  function tryMove(from: number, to: number): boolean {
    if (premoving) {
      if (!premoveTargets(pos.board, from).includes(to)) return false;
      setPremove({ from, to });
      setSelected(null);
      return true;
    }
    const options = legal.filter((m) => moveFrom(m) === from && moveTo(m) === to);
    if (!options.length) return false;
    if (options.some((m) => movePromo(m))) {
      setPromoting({ from, to });
      setSelected(null);
      return true;
    }
    onMove?.(squareName(from) + squareName(to));
    setSelected(null);
    return true;
  }

  /** A press on a square that isn't the start of a drag: move there, pick, or let go. */
  function press(sq: number, toggle: boolean): void {
    if (selected !== null && targets.has(sq)) {
      tryMove(selected, sq);
      return;
    }
    if (mine(sq)) {
      setSelected(toggle && sq === selected ? null : sq);
      return;
    }
    setSelected(null);
    // Tapping an empty or enemy square drops a queued premove.
    setPremove(null);
  }

  // Dragging: press on your piece, move, let go on a square.
  function squareAt(clientX: number, clientY: number): number {
    const r = boardRef.current?.getBoundingClientRect();
    if (!r) return -1;
    const c = Math.floor(((clientX - r.left) / r.width) * 8);
    const rr = Math.floor(((clientY - r.top) / r.height) * 8);
    if (c < 0 || c > 7 || rr < 0 || rr > 7) return -1;
    return ranks[rr]! * 16 + files[c]!;
  }

  const coord = (sq: number) => {
    const c = files.indexOf(sq & 7);
    const r = ranks.indexOf(sq >> 4);
    return { x: c + 0.5, y: r + 0.5 };
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={boardRef}
        className="gambit-board relative grid aspect-square w-full touch-manipulation grid-cols-8 overflow-hidden rounded-lg select-none"
        role="grid"
        aria-label={label}
        onPointerMove={(e) => {
          if (!drag) return;
          const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > DRAG_START;
          setDrag({ ...drag, x: e.clientX, y: e.clientY, moved });
        }}
        onPointerUp={(e) => {
          if (!drag) return;
          const from = drag.from;
          setDrag(null);
          // A quick flick can end before the last move event is drawn, so measure here too.
          const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > DRAG_START;
          if (!moved) {
            // A tap: the piece stays picked, unless it was already picked.
            if (drag.wasPicked) setSelected(null);
            return;
          }
          const to = squareAt(e.clientX, e.clientY);
          if (to === from) return;
          if (to < 0 || !tryMove(from, to)) setSelected(null);
        }}
        onPointerCancel={() => setDrag(null)}
        onContextMenu={(e) => {
          // Right-click drops a queued premove, as on most chess sites.
          if (!premove) return;
          e.preventDefault();
          setPremove(null);
          setSelected(null);
        }}
      >
        {ranks.map((rank, r) =>
          files.map((file, f) => {
            const sq = rank * 16 + file;
            const p = pos.board[sq];
            const light = (file + rank) % 2 === 1;
            const isTarget = targets.has(sq);
            const name = squareName(sq);
            const dragging = drag?.moved && drag.from === sq;
            const queued = premove !== null && (premove.from === sq || premove.to === sq);
            return (
              <button
                key={sq}
                type="button"
                onClick={(e) => {
                  // Keyboards (Enter or Space) only; mice and fingers are handled on press.
                  if (e.detail === 0 && you !== null) press(sq, true);
                }}
                onPointerDown={(e) => {
                  if (you === null || e.button !== 0) return;
                  if (selected !== null && targets.has(sq)) {
                    tryMove(selected, sq);
                    return;
                  }
                  if (!mine(sq)) {
                    press(sq, false);
                    return;
                  }
                  setSelected(sq);
                  setDrag({ from: sq, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false, wasPicked: selected === sq });
                  (e.currentTarget.parentElement as HTMLElement).setPointerCapture?.(e.pointerId);
                }}
                aria-label={`${name}${p ? `, ${sideOf(p) === 0 ? 'white' : 'black'} ${NAME[typeOf(p)]}` : ''}${isTarget ? (premoving ? ', can premove here' : ', can move here') : ''}${queued ? ', premove' : ''}`}
                aria-pressed={selected === sq}
                className={cn(
                  'relative flex aspect-square items-center justify-center leading-none',
                  light ? 'bg-[var(--gg-light)]' : 'bg-[var(--gg-dark)]',
                  you !== null ? 'cursor-pointer' : 'cursor-default',
                  'focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-[var(--brand-accent)] focus-visible:outline-none focus-visible:ring-inset',
                )}
              >
                {(sq === lastFrom || sq === lastTo) && <span className="absolute inset-0 bg-[var(--gg-last)]" />}
                {markSet.has(sq) && <span className="gambit-mark absolute inset-0" />}
                {queued && <span className="absolute inset-0 bg-[var(--gg-premove)]" />}
                {selected === sq && <span className={cn('absolute inset-0', premoving ? 'bg-[var(--gg-premove)]' : 'bg-[var(--gg-selected)]')} />}
                {sq === wrongSq && <span className="gambit-wrong absolute inset-0" />}
                {sq === checked && <span className="absolute inset-0 bg-[radial-gradient(circle,_rgb(239_68_68)_0%,_rgb(239_68_68/0.6)_40%,_transparent_75%)]" />}
                {p !== 0 && (
                  <span className={cn('piece relative', sideOf(p) === 0 ? 'piece-w' : 'piece-b', dragging && 'opacity-30')}>{GLYPH[typeOf(p)]}</span>
                )}
                {isTarget &&
                  (targets.get(sq) ? (
                    <span className="absolute inset-[6%] rounded-full border-[5px] border-black/25" />
                  ) : (
                    <span className="absolute size-[28%] rounded-full bg-black/25" />
                  ))}
                {f === 0 && <span className={cn('absolute top-0.5 left-1 text-[10px] font-semibold', light ? 'text-[var(--gg-dark)]' : 'text-[var(--gg-light)]')}>{rank + 1}</span>}
                {r === 7 && <span className={cn('absolute right-1 bottom-0 text-[10px] font-semibold', light ? 'text-[var(--gg-dark)]' : 'text-[var(--gg-light)]')}>{FILES[file]}</span>}
              </button>
            );
          }),
        )}
        {arrows.length > 0 && (
          <svg viewBox="0 0 8 8" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
            {arrows.map((a, i) => {
              const from = parseSquare(a.from);
              const to = parseSquare(a.to);
              if (from < 0 || to < 0) return null;
              const p = coord(from);
              const q = coord(to);
              const dx = q.x - p.x;
              const dy = q.y - p.y;
              const len = Math.hypot(dx, dy) || 1;
              const ux = dx / len;
              const uy = dy / len;
              const head = 0.42;
              const ex = q.x - ux * head;
              const ey = q.y - uy * head;
              const w = 0.17;
              return (
                <g key={i} fill={ARROW_FILL[a.color]} stroke="none">
                  <line x1={p.x + ux * 0.15} y1={p.y + uy * 0.15} x2={ex} y2={ey} stroke={ARROW_FILL[a.color]} strokeWidth={w} strokeLinecap="round" />
                  <polygon points={`${q.x},${q.y} ${ex - uy * 0.27},${ey + ux * 0.27} ${ex + uy * 0.27},${ey - ux * 0.27}`} />
                </g>
              );
            })}
          </svg>
        )}
        {drag?.moved && boardRef.current && pos.board[drag.from] !== 0 && (
          <span
            className={cn('piece pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2', sideOf(pos.board[drag.from]) === 0 ? 'piece-w' : 'piece-b')}
            style={{ left: drag.x, top: drag.y, fontSize: `${boardRef.current.getBoundingClientRect().width / 8 * 0.95}px` }}
          >
            {GLYPH[typeOf(pos.board[drag.from])]}
          </span>
        )}
      </div>

      {/* The blue squares show a queued premove; tapping any empty square drops it. */}
      <p className="sr-only" aria-live="polite">
        {premove && premoving ? `Premove queued: ${squareName(premove.from)} to ${squareName(premove.to)}. Tap an empty square to cancel.` : ''}
      </p>

      {promoting && (
        <div className="bg-card shadow-card flex flex-col gap-2 rounded-lg border p-3" role="dialog" aria-label="Promote your pawn">
          <p className="font-semibold">Promote your pawn to:</p>
          <div className="grid grid-cols-5 gap-2">
            {[5, 4, 3, 2].map((t) => (
              <button
                key={t}
                type="button"
                aria-label={NAME[t]}
                onClick={() => {
                  onMove?.(squareName(promoting.from) + squareName(promoting.to) + ' pnbrq'[t]);
                  setPromoting(null);
                  setSelected(null);
                }}
                className="flex h-14 items-center justify-center rounded-md bg-[var(--gg-light)] text-4xl leading-none focus-visible:ring-3 focus-visible:ring-[var(--brand-accent)] focus-visible:outline-none"
              >
                <span className={cn('piece', canMove === 'w' ? 'piece-w' : 'piece-b')}>{GLYPH[t]}</span>
              </button>
            ))}
            <button type="button" onClick={() => setPromoting(null)} className="text-muted-foreground h-14 rounded-md border text-sm font-semibold">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
