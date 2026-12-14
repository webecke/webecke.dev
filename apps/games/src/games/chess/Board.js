import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The chess board. Tap one of your pieces to see where it can go, then tap a square to
 * move there (no dragging: tapping is easier on a phone). Legal moves come from chess.js
 * here for the highlights; the Worker checks every move again.
 */
import { cn } from '@webecke/ui';
import { Chess } from 'chess.js';
import { useMemo, useState } from 'react';
const FILES = 'abcdefgh';
/** The filled glyphs for both sides (coloured in CSS); ︎ keeps phones from drawing emoji. */
export const GLYPH = { k: '♚︎', q: '♛︎', r: '♜︎', b: '♝︎', n: '♞︎', p: '♟︎' };
const NAME = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
export function Board({ fen, orientation, canMove, lastMove, onMove }) {
    const chess = useMemo(() => new Chess(fen), [fen]);
    const [selected, setSelected] = useState(null);
    const [promoting, setPromoting] = useState(null);
    // A new position (someone moved) clears what was picked.
    const [seenFen, setSeenFen] = useState(fen);
    if (seenFen !== fen) {
        setSeenFen(fen);
        setSelected(null);
        setPromoting(null);
    }
    const targets = useMemo(() => {
        if (!selected)
            return new Map();
        // Map of target square → is it a capture.
        return new Map(chess.moves({ square: selected, verbose: true }).map((m) => [m.to, !!m.captured]));
    }, [chess, selected]);
    const ranks = orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
    const files = orientation === 'w' ? [...FILES] : [...FILES].reverse();
    const checkedKing = chess.inCheck()
        ? (chess.board().flat().find((p) => p?.type === 'k' && p.color === chess.turn())?.square ?? null)
        : null;
    const myTurn = canMove !== null && chess.turn() === canMove;
    function tap(sq) {
        if (!myTurn)
            return;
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
    return (_jsxs("div", { className: "flex flex-col gap-3", children: [_jsx("div", { className: "grid aspect-square w-full touch-manipulation grid-cols-8 overflow-hidden rounded-md border-2 border-[var(--board-edge)] select-none", role: "grid", "aria-label": "Chess board", children: ranks.map((rank, r) => files.map((file, f) => {
                    const sq = `${file}${rank}`;
                    const piece = chess.get(sq);
                    const light = (FILES.indexOf(file) + rank) % 2 === 1;
                    const isTarget = targets.has(sq);
                    const isLast = !!lastMove && (lastMove.slice(0, 2) === sq || lastMove.slice(2, 4) === sq);
                    return (_jsxs("button", { type: "button", onClick: () => tap(sq), "aria-label": `${sq}${piece ? `, ${piece.color === 'w' ? 'white' : 'black'} ${NAME[piece.type]}` : ''}${isTarget ? ', can move here' : ''}`, "aria-pressed": selected === sq, className: cn('relative flex aspect-square items-center justify-center leading-none', light ? 'bg-[var(--sq-light)]' : 'bg-[var(--sq-dark)]', myTurn ? 'cursor-pointer' : 'cursor-default', 'focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-[var(--brand-accent)] focus-visible:outline-none focus-visible:ring-inset'), children: [isLast && _jsx("span", { className: "absolute inset-0 bg-[var(--sq-last)]" }), selected === sq && _jsx("span", { className: "absolute inset-0 bg-[var(--sq-selected)]" }), checkedKing === sq && _jsx("span", { className: "absolute inset-0 bg-[radial-gradient(circle,_rgb(239_68_68)_0%,_rgb(239_68_68/0.6)_40%,_transparent_75%)]" }), piece && _jsx("span", { className: cn('piece relative', piece.color === 'w' ? 'piece-w' : 'piece-b'), children: GLYPH[piece.type] }), isTarget &&
                                (targets.get(sq) ? (_jsx("span", { className: "absolute inset-[6%] rounded-full border-[5px] border-black/30" })) : (_jsx("span", { className: "absolute size-[30%] rounded-full bg-black/30" }))), f === 0 && _jsx("span", { className: cn('absolute top-0.5 left-1 text-[10px] font-semibold', light ? 'text-[var(--sq-dark)]' : 'text-[var(--sq-light)]'), children: rank }), r === 7 && _jsx("span", { className: cn('absolute right-1 bottom-0 text-[10px] font-semibold', light ? 'text-[var(--sq-dark)]' : 'text-[var(--sq-light)]'), children: file })] }, sq));
                })) }), promoting && (_jsxs("div", { className: "bg-card shadow-card flex flex-col gap-2 rounded-lg border p-3", role: "dialog", "aria-label": "Promote your pawn", children: [_jsx("p", { className: "font-semibold", children: "Promote your pawn to:" }), _jsxs("div", { className: "grid grid-cols-5 gap-2", children: [['q', 'r', 'b', 'n'].map((p) => (_jsx("button", { type: "button", "aria-label": NAME[p], onClick: () => {
                                    onMove(`${promoting.from}${promoting.to}${p}`);
                                    setPromoting(null);
                                    setSelected(null);
                                }, className: "flex h-14 items-center justify-center rounded-md bg-[var(--sq-light)] text-4xl leading-none focus-visible:ring-3 focus-visible:ring-[var(--brand-accent)] focus-visible:outline-none", children: _jsx("span", { className: cn('piece', canMove === 'w' ? 'piece-w' : 'piece-b'), children: GLYPH[p] }) }, p))), _jsx("button", { type: "button", onClick: () => setPromoting(null), className: "text-muted-foreground h-14 rounded-md border text-sm font-semibold", children: "Cancel" })] })] }))] }));
}
