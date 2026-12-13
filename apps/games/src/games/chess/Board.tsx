/**
 * The chess board. Tap one of your pieces to see where it can go, then tap a square to
 * move there (no dragging: tapping is easier on a phone). Legal moves come from chess.js
 * here for the highlights; the Worker checks every move again.
 */
import { cn } from '@webecke/ui';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { useMemo, useState } from 'react';
import type { Color } from '../../../shared/chess';

const FILES = 'abcdefgh';
/** The filled glyphs for both sides (coloured in CSS); ︎ keeps phones from drawing emoji. */
export const GLYPH: Record<PieceSymbol, string> = { k: '♚︎', q: '♛︎', r: '♜︎', b: '♝︎', n: '♞︎', p: '♟︎' };
const NAME: Record<PieceSymbol, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };

interface Props {
  fen: string;
  /** Which side is at the bottom. */
  orientation: Color;
  /** The side the person may move now, or null if they can't move. */
  canMove: Color | null;
  /** The last move, in UCI, to highlight. */
  lastMove?: string;
  onMove(uci: string): void;
}

export function Board({ fen, orientation, canMove, lastMove, onMove }: Props) {
  const chess = useMemo(() => new Chess(fen), [fen]);
  const [selected, setSelected] = useState<Square | null>(null);
  const [promoting, setPromoting] = useState<{ from: Square; to: Square } | null>(null);
  // A new position (someone moved) clears what was picked.
  const [seenFen, setSeenFen] = useState(fen);
  if (seenFen !== fen) {
    setSeenFen(fen);
    setSelected(null);
    setPromoting(null);
  }

  const targets = useMemo(() => {
    if (!selected) return new Map<Square, boolean>();
    // Map of target square → is it a capture.
    return new Map(chess.moves({ square: selected, verbose: true }).map((m) => [m.to as Square, !!m.captured] as const));
  }, [chess, selected]);

  const ranks = orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const files = orientation === 'w' ? [...FILES] : [...FILES].reverse();
  const checkedKing = chess.inCheck()
    ? (chess.board().flat().find((p) => p?.type === 'k' && p.color === chess.turn())?.square ?? null)
    : null;
  const myTurn = canMove !== null && chess.turn() === canMove;

  function tap(sq: Square) {
    if (!myTurn) return;
    const piece = chess.get(sq);
    if (selected && targets.has(sq)) {
      const moving = chess.get(selected);
      const lastRank = sq[1] === '8' || sq[1] === '1';
      if (moving?.type === 'p' && lastRank) {
        setPromoting({ from: selected, to: sq });
        return;
      }
      onMove(`${selected}${sq}`);
      setSelected(null);
      return;
    }
    setSelected(piece && piece.color === canMove && sq !== selected ? sq : null);
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        className="grid aspect-square w-full touch-manipulation grid-cols-8 overflow-hidden rounded-md border-2 border-[var(--board-edge)] select-none"
        role="grid"
        aria-label="Chess board"
      >
        {ranks.map((rank, r) =>
          files.map((file, f) => {
            const sq = `${file}${rank}` as Square;
            const piece = chess.get(sq);
            const light = (FILES.indexOf(file) + rank) % 2 === 1;
            const isTarget = targets.has(sq);
            const isLast = !!lastMove && (lastMove.slice(0, 2) === sq || lastMove.slice(2, 4) === sq);
            return (
              <button
                key={sq}
                type="button"
                onClick={() => tap(sq)}
                aria-label={`${sq}${piece ? `, ${piece.color === 'w' ? 'white' : 'black'} ${NAME[piece.type]}` : ''}${isTarget ? ', can move here' : ''}`}
                aria-pressed={selected === sq}
                className={cn(
                  'relative flex aspect-square items-center justify-center leading-none',
                  light ? 'bg-[var(--sq-light)]' : 'bg-[var(--sq-dark)]',
                  myTurn ? 'cursor-pointer' : 'cursor-default',
                  'focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-[var(--brand-accent)] focus-visible:outline-none focus-visible:ring-inset',
                )}
              >
                {isLast && <span className="absolute inset-0 bg-[var(--sq-last)]" />}
                {selected === sq && <span className="absolute inset-0 bg-[var(--sq-selected)]" />}
                {checkedKing === sq && <span className="absolute inset-0 bg-[radial-gradient(circle,_rgb(239_68_68)_0%,_rgb(239_68_68/0.6)_40%,_transparent_75%)]" />}
                {piece && <span className={cn('piece relative', piece.color === 'w' ? 'piece-w' : 'piece-b')}>{GLYPH[piece.type]}</span>}
                {isTarget &&
                  (targets.get(sq) ? (
                    <span className="absolute inset-[6%] rounded-full border-[5px] border-black/30" />
                  ) : (
                    <span className="absolute size-[30%] rounded-full bg-black/30" />
                  ))}
                {f === 0 && <span className={cn('absolute top-0.5 left-1 text-[10px] font-semibold', light ? 'text-[var(--sq-dark)]' : 'text-[var(--sq-light)]')}>{rank}</span>}
                {r === 7 && <span className={cn('absolute right-1 bottom-0 text-[10px] font-semibold', light ? 'text-[var(--sq-dark)]' : 'text-[var(--sq-light)]')}>{file}</span>}
              </button>
            );
          }),
        )}
      </div>

      {promoting && (
        <div className="bg-card shadow-card flex flex-col gap-2 rounded-lg border p-3" role="dialog" aria-label="Promote your pawn">
          <p className="font-semibold">Promote your pawn to:</p>
          <div className="grid grid-cols-5 gap-2">
            {(['q', 'r', 'b', 'n'] as const).map((p) => (
              <button
                key={p}
                type="button"
                aria-label={NAME[p]}
                onClick={() => {
                  onMove(`${promoting.from}${promoting.to}${p}`);
                  setPromoting(null);
                  setSelected(null);
                }}
                className="flex h-14 items-center justify-center rounded-md bg-[var(--sq-light)] text-4xl leading-none focus-visible:ring-3 focus-visible:ring-[var(--brand-accent)] focus-visible:outline-none"
              >
                <span className={cn('piece', canMove === 'w' ? 'piece-w' : 'piece-b')}>{GLYPH[p]}</span>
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
