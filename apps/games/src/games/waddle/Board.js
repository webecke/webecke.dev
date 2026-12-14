import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The board. Tap a square to mark it (×), tap again to clear it, or double-tap for a
 * penguin (`tapSquare` in shared/waddle.ts has the timing). Hold a square for a second to
 * put a question mark on it (a note that means nothing to the rules); tap it to clear
 * it. Drag across squares to mark them all, or start on a mark and drag to rub marks
 * out. Drags never change penguins or question marks.
 */
import { cn } from '@webecke/ui';
import { useEffect, useId, useRef } from 'react';
import { EMPTY, HOLD_MS, MARK, PENGUIN, QUESTION, holdSquare, tapSquare } from '../../../shared/waddle';
import { asSwitch, startTap, takeTick, tapThroughWanted } from './haptics';
import { Mark, Penguin } from './Penguin';
import { slab } from './slab';
const COLS = {
    4: 'grid-cols-4 grid-rows-4',
    5: 'grid-cols-5 grid-rows-5',
    6: 'grid-cols-6 grid-rows-6',
    7: 'grid-cols-7 grid-rows-7',
    8: 'grid-cols-8 grid-rows-8',
    9: 'grid-cols-9 grid-rows-9',
    10: 'grid-cols-10 grid-rows-10',
};
const NAMES = ['pink', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'gray', 'tan', 'lilac'];
export function Board({ puzzle, colors, board, clashes, flash, oops, done, locked, onChange, onCommit }) {
    const { size, regions } = puzzle;
    const grid = useRef(null);
    const current = useRef(board);
    current.current = board;
    // A finger (or mouse) on the board: where it went down, where it is, what a drag is
    // doing, and whether holding it still has put a question mark down.
    const drag = useRef(null);
    const holdTimer = useRef(undefined);
    useEffect(() => () => clearTimeout(holdTimer.current), []);
    // The last single tap, so a quick second tap on the same square makes a penguin.
    const lastTap = useRef(null);
    // iPhone haptics: a see-through label over the squares, for a hidden switch (see haptics.ts).
    const tapThrough = tapThroughWanted();
    const switchId = useId();
    /** A penguin that's breaking a rule itself (not just standing in a striped row). */
    function clashingPenguin(cell) {
        return board[cell] === PENGUIN && clashes.has(cell);
    }
    function cellAt(e) {
        const box = grid.current.getBoundingClientRect();
        const col = Math.floor(((e.clientX - box.left) / box.width) * size);
        const row = Math.floor(((e.clientY - box.top) / box.height) * size);
        return row >= 0 && row < size && col >= 0 && col < size ? row * size + col : null;
    }
    function paint(cells, mode) {
        const from = mode === 'mark' ? EMPTY : MARK;
        const to = mode === 'mark' ? MARK : EMPTY;
        if (mode === 'none' || !cells.some((c) => current.current[c] === from))
            return;
        const next = [...current.current];
        for (const c of cells)
            if (next[c] === from)
                next[c] = to;
        update(next);
    }
    function down(e) {
        if (done || locked || (e.pointerType === 'mouse' && e.button !== 0))
            return;
        const cell = cellAt(e);
        if (cell === null)
            return;
        // Over the iPhone's see-through label, a finger's tap must stay a real click on the
        // label, so leave it alone: touches are captured by the label anyway, and the board
        // can't scroll (touch-none).
        if (!(tapThrough && e.pointerType !== 'mouse')) {
            e.preventDefault();
            grid.current.setPointerCapture(e.pointerId);
        }
        drag.current = { start: cell, last: cell, mode: null, before: current.current, held: false };
        clearTimeout(holdTimer.current);
        holdTimer.current = setTimeout(() => {
            const d = drag.current;
            if (!d || d.mode !== null || d.start !== cell)
                return;
            d.held = true;
            lastTap.current = null;
            hold(cell);
        }, HOLD_MS);
    }
    /** Holding a square: a question mark on it, as its own undo step. */
    function hold(cell) {
        const before = current.current;
        const square = holdSquare(before[cell]);
        if (square === before[cell])
            return;
        const next = [...before];
        next[cell] = square;
        update(next);
        onCommit(before, next);
    }
    function move(e) {
        const d = drag.current;
        if (!d)
            return;
        const cell = cellAt(e);
        if (cell === null || cell === d.last)
            return;
        if (d.held)
            return; // the question mark is down; the finger sliding off does nothing
        if (d.mode === null) {
            clearTimeout(holdTimer.current);
            lastTap.current = null;
            const s = current.current[d.start];
            d.mode = s === EMPTY ? 'mark' : s === MARK ? 'erase' : 'none';
            paint([d.start, cell], d.mode);
        }
        else {
            paint([cell], d.mode);
        }
        d.last = cell;
    }
    function up() {
        const d = drag.current;
        drag.current = null;
        clearTimeout(holdTimer.current);
        if (!d || d.held)
            return;
        if (d.mode === null)
            onCommit(d.before, ...tap(d.start));
        else
            onCommit(d.before, current.current);
    }
    /** One tap on a square; returns the board after it, and whether it was a double tap. */
    function tap(cell) {
        const t = tapSquare(current.current[cell], lastTap.current, cell, performance.now());
        lastTap.current = t.tap;
        const next = [...current.current];
        next[cell] = t.square;
        update(next);
        return [next, t.double];
    }
    // Kept here too, so a tap's commit sees the new board before React re-renders.
    function update(next) {
        current.current = next;
        onChange(next);
    }
    // Keyboards: arrow keys move between squares; Enter or Space taps one, and pressing it
    // twice quickly is a double tap.
    function key(e, cell) {
        const r = Math.floor(cell / size);
        const c = cell % size;
        const to = {
            ArrowUp: r > 0 ? cell - size : null,
            ArrowDown: r < size - 1 ? cell + size : null,
            ArrowLeft: c > 0 ? cell - 1 : null,
            ArrowRight: c < size - 1 ? cell + 1 : null,
        };
        if (e.key in to) {
            e.preventDefault();
            const n = to[e.key];
            if (n != null)
                grid.current.querySelectorAll('button')[n]?.focus();
        }
        else if ((e.key === 'Enter' || e.key === ' ') && !done && !locked) {
            e.preventDefault();
            const before = current.current;
            onCommit(before, ...tap(cell));
        }
        else if (e.key === '?' && !done && !locked) {
            // The keyboard's hold: a question mark.
            e.preventDefault();
            lastTap.current = null;
            hold(cell);
        }
    }
    return (_jsxs("div", { className: "ice-board rounded-2xl p-1.5", children: [tapThrough && (_jsx("input", { id: switchId, ref: asSwitch, type: "checkbox", tabIndex: -1, "aria-hidden": true, className: "pointer-events-none fixed top-0 left-0 opacity-0" })), _jsxs("div", { ref: grid, role: "grid", "aria-label": `${size} by ${size} board`, className: cn('relative grid aspect-square w-full touch-none overflow-hidden rounded-xl select-none', COLS[size]), onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, children: [board.map((square, cell) => {
                        const row = Math.floor(cell / size);
                        const col = cell % size;
                        const region = regions[cell];
                        const ice = slab(regions, size, cell, colors);
                        const label = `Row ${row + 1}, column ${col + 1}, ${NAMES[colors[region] ?? region]}${square === PENGUIN ? ', penguin' : square === MARK ? ', marked' : square === QUESTION ? ', question mark' : ''}`;
                        return (_jsxs("button", { type: "button", role: "gridcell", tabIndex: cell === 0 ? 0 : -1, "aria-label": label, onKeyDown: (e) => key(e, cell), className: "group relative flex items-center justify-center outline-none", children: [_jsx("span", { "aria-hidden": true, className: cn(ice.className, clashes.has(cell) && 'clash', flash === cell && 'flash', oops === cell && 'oops'), style: ice.style }), _jsx("span", { "aria-hidden": true, className: "pointer-events-none absolute inset-0 hidden ring-4 ring-slate-900 ring-inset group-focus-visible:block" }), square === PENGUIN && (_jsx(Penguin, { mood: done ? 'happy' : clashes.has(cell) && clashingPenguin(cell) ? 'cross' : 'calm', className: cn('relative size-[80%]', done ? cn('motion-safe:animate-[hop_0.7s_ease-in-out_infinite]', HOP_DELAY[row % HOP_DELAY.length]) : clashingPenguin(cell) ? 'shake' : 'pop') })), square === QUESTION && (_jsx("span", { "aria-hidden": true, className: "pop relative font-heading text-[min(7vw,2rem)] leading-none font-bold text-[#0d4a66]/80", children: "?" })), square === MARK && _jsx(Mark, { className: cn('relative size-[40%]', oops === cell ? 'text-red-700' : 'text-[#0d4a66]/70') }), oops === cell && _jsx(Penguin, { mood: "cross", className: "slip absolute size-[80%]" })] }, cell));
                    }), tapThrough && (
                    // The iPhone's tap lands here; its click reaches the switch (and ticks) only if
                    // the tap placed something. The board reads taps from pointer events on the grid.
                    _jsx("label", { htmlFor: switchId, "aria-hidden": true, className: "absolute inset-0 z-20 [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]", onPointerDown: startTap, onClick: (e) => {
                            if (!takeTick())
                                e.preventDefault();
                        } }))] })] }));
}
const HOP_DELAY = ['[animation-delay:0ms]', '[animation-delay:90ms]', '[animation-delay:180ms]', '[animation-delay:270ms]', '[animation-delay:360ms]'];
