import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Tack's board, for both games, drawn in chalk.
 *
 * Classic is a plain 3×3. Ultimate's 9×9 is too small to tap on a phone (about 36px a
 * square at 375px wide), so on phones it zooms: the whole board shows while it's not
 * your move, and when you're sent to a small board it zooms into it, with a mini map of
 * the whole board beside it (what's won, and which board you're in). When you can play
 * anywhere, tap a board to zoom in. After your move it zooms back out, so you see where
 * you sent the other player. From `sm` up, the whole board is big enough to play on.
 *
 * The newest mark draws itself in; three in a row gets a yellow chalk strike.
 */
import { Button, cn } from '@webecke/ui';
import { Grid3x3 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { playableBoards } from '../../../shared/tack/rules';
import { ChalkGrid, ChalkMark, StrikeLine } from './chalk';
export const BOARD_NAMES = ['top-left', 'top', 'top-right', 'left', 'middle', 'right', 'bottom-left', 'bottom', 'bottom-right'];
/** Each small board zooms out of its own corner. */
const ORIGINS = ['origin-top-left', 'origin-top', 'origin-top-right', 'origin-left', 'origin-center', 'origin-right', 'origin-bottom-left', 'origin-bottom', 'origin-bottom-right'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
export function TackBoard(props) {
    return props.game.variant === 'classic' ? _jsx(ClassicBoard, { ...props }) : _jsx(UltimateBoard, { ...props });
}
function squareLabel(game, cell) {
    const c = game.cells[cell];
    const where = game.variant === 'classic' ? `Square ${cell + 1}` : `${cap(BOARD_NAMES[Math.floor(cell / 9)])} board, square ${(cell % 9) + 1}`;
    return `${where}, ${c ?? 'empty'}`;
}
/**
 * One 3×3 of squares over hand-drawn lines: a classic board, a zoomed-in small board,
 * or one small board of the whole ultimate board. With `onPlay`, open squares are
 * buttons; without it, they're just drawings.
 */
function Squares({ game, board, open, onPlay, wobble, small = false, label }) {
    const last = game.moves.at(-1);
    const won = game.boards[board];
    const line = game.boardLines[board];
    return (_jsxs("div", { className: "relative aspect-square w-full", role: "group", "aria-label": label, children: [_jsx(ChalkGrid, { wobble: wobble, className: small ? 'text-foreground/55' : 'text-foreground/85' }), _jsx("div", { className: cn('relative grid size-full grid-cols-3 grid-rows-3', small ? 'gap-[7%] p-[2%]' : 'gap-[6%] p-[1%]'), children: Array.from({ length: 9 }, (_, s) => {
                    const cell = board * 9 + s;
                    const c = game.cells[cell];
                    const mark = c && _jsx(ChalkMark, { mark: c, draw: cell === last, className: cn('size-full', won && won !== 'draw' && game.variant === 'ultimate' && 'opacity-30') });
                    if (!onPlay)
                        return _jsx("span", { className: "flex items-center justify-center", children: mark }, s);
                    const can = open && !c;
                    return (_jsx("button", { type: "button", "aria-label": squareLabel(game, cell), disabled: !can, onClick: () => onPlay(cell), className: cn('flex items-center justify-center transition-colors', small ? 'rounded-[3px]' : 'rounded-lg', 'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none', can && 'hover:bg-white/8 active:bg-white/12 cursor-pointer'), children: mark }, s));
                }) }), line && _jsx(StrikeLine, { line: line, className: game.variant === 'ultimate' ? 'opacity-70' : undefined })] }));
}
function ClassicBoard({ game, canPlay, onPlay }) {
    return (_jsx("div", { className: "w-full max-w-[22rem] sm:max-w-[26rem]", children: _jsx(Squares, { game: game, board: 0, open: canPlay && !game.result, onPlay: onPlay, wobble: 0, label: "Board" }) }));
}
/** True from `sm` (640px) up, where the whole ultimate board is big enough to tap. */
function useWide() {
    const query = '(min-width: 640px)';
    const [wide, setWide] = useState(() => window.matchMedia(query).matches);
    useEffect(() => {
        const m = window.matchMedia(query);
        const update = () => setWide(m.matches);
        m.addEventListener('change', update);
        return () => m.removeEventListener('change', update);
    }, []);
    return wide;
}
function UltimateBoard(props) {
    const { game, canPlay, onPlay } = props;
    const wide = useWide();
    /** The small board zoomed into (phones only), or null for the whole board. */
    const [focus, setFocus] = useState(null);
    const first = useRef(true);
    const playable = new Set(props.ended ? [] : playableBoards(game));
    // Zoom to where the move goes when it's yours; otherwise show the whole board. After
    // a move, zoom out first, so everyone sees where the next move was sent.
    const target = canPlay && !game.result && !props.ended && game.active !== null ? game.active : null;
    useEffect(() => {
        if (wide)
            return;
        if (first.current) {
            first.current = false;
            setFocus(target);
            return;
        }
        // When the game ends, show the whole board at once.
        const out = setTimeout(() => setFocus(null), game.result || props.ended ? 0 : 320);
        const into = target === null ? undefined : setTimeout(() => setFocus(target), 1000);
        return () => {
            clearTimeout(out);
            clearTimeout(into);
        };
    }, [wide, target, game.moves.length, game.result, props.ended]);
    if (wide || focus === null) {
        return (_jsx(Overview, { game: game, playable: playable, canPlay: canPlay, onCell: wide ? onPlay : undefined, onBoard: wide ? undefined : (b) => game.boards[b] === null && setFocus(b) }));
    }
    const here = canPlay && playable.has(focus);
    const hint = !canPlay
        ? 'Just looking.'
        : here
            ? game.active === null
                ? 'Play anywhere open: here, or pick another board.'
                : 'You were sent here.'
            : 'You can’t play here. See all boards to pick another.';
    return (_jsxs("div", { className: "flex w-full max-w-[22rem] flex-col gap-3", children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx(MiniMap, { game: game, focus: focus, playable: playable, onBoard: canPlay && game.active === null ? setFocus : undefined }), _jsxs("div", { className: "flex min-w-0 flex-1 flex-col items-start gap-1", children: [_jsxs("p", { className: "chalk-text font-heading text-lg font-bold", children: [cap(BOARD_NAMES[focus]), " board"] }), _jsx("p", { className: "text-muted-foreground text-sm", children: hint }), _jsxs(Button, { variant: "outline", className: "mt-1 bg-transparent", onClick: () => setFocus(null), children: [_jsx(Grid3x3, {}), " All boards"] })] })] }), _jsx("div", { className: cn('zoom-in rounded-xl p-1', here && 'bg-chalk-yellow/6', ORIGINS[focus]), children: _jsx(Squares, { game: game, board: focus, open: here, onPlay: onPlay, wobble: focus, label: `${cap(BOARD_NAMES[focus])} board` }) }, focus)] }));
}
/**
 * The whole 9×9. With `onCell`, squares are tapped to play (wide screens); with
 * `onBoard`, small boards are tapped to zoom in (phones).
 */
function Overview({ game, playable, canPlay, onCell, onBoard }) {
    const bigLine = game.result && game.result.winner !== 'draw' ? game.result.line : null;
    return (_jsxs("div", { className: "relative aspect-square w-full max-w-[22rem] sm:max-w-[32rem]", role: "grid", "aria-label": "Board", children: [_jsx(ChalkGrid, { thick: true, wobble: 1, className: "text-foreground/90" }), _jsx("div", { className: "relative grid size-full grid-cols-3 grid-rows-3", children: game.boards.map((result, b) => {
                    const next = playable.has(b) && !game.result;
                    const won = result === 'X' || result === 'O' ? result : null;
                    const label = `${cap(BOARD_NAMES[b])} board${won ? `, won by ${won}` : result === 'draw' ? ', full' : next ? ', next move goes here' : ''}`;
                    const inner = (_jsxs(_Fragment, { children: [_jsx(Squares, { game: game, board: b, open: canPlay && next, onPlay: onCell, wobble: b, small: true, label: label }), won && (_jsx("span", { className: "pointer-events-none absolute inset-0 flex items-center justify-center", children: _jsx(ChalkMark, { mark: won, draw: game.moves.at(-1) !== undefined && Math.floor(game.moves.at(-1) / 9) === b, className: "size-[92%]" }) }))] }));
                    const cls = cn('relative m-[9%] rounded-lg p-[3%] transition-colors', next && 'tack-next bg-chalk-yellow/6', result === 'draw' && 'opacity-40');
                    if (onBoard && result === null)
                        return (_jsx("button", { type: "button", className: cn(cls, 'focus-visible:ring-ring cursor-pointer focus-visible:ring-2 focus-visible:outline-none'), "aria-label": `${label}. Zoom in`, onClick: () => onBoard(b), children: inner }, b));
                    return (_jsx("div", { className: cls, children: inner }, b));
                }) }), bigLine && _jsx(StrikeLine, { line: bigLine })] }));
}
/** The whole board, small: what's won and which board you're in. Tap a board to move there when you can play anywhere. */
export function MiniMap({ game, focus, playable, onBoard, className }) {
    return (_jsx("div", { className: cn('relative grid aspect-square w-[8.5rem] shrink-0 grid-cols-3 gap-1', className), role: "group", "aria-label": "The whole board", children: game.boards.map((result, b) => {
            const won = result === 'X' || result === 'O' ? result : null;
            const cls = cn('relative grid aspect-square grid-cols-3 gap-px rounded-[4px] border border-foreground/30 p-px', playable?.has(b) && !game.result && 'tack-next', 
            // An outline, not a ring: the glow on the next board is a box-shadow too.
            b === focus && 'outline-foreground z-10 outline-2 outline-offset-1', result === 'draw' && 'opacity-40');
            const inner = (_jsxs(_Fragment, { children: [Array.from({ length: 9 }, (_, s) => {
                        const c = game.cells[b * 9 + s];
                        return _jsx("span", { className: cn('rounded-[1px]', c === 'X' ? 'bg-tack-x' : c === 'O' ? 'bg-tack-o' : 'bg-white/6', won && 'opacity-30') }, s);
                    }), won && (_jsx("span", { className: "absolute inset-0 flex items-center justify-center", children: _jsx(ChalkMark, { mark: won, className: "size-full" }) }))] }));
            if (onBoard && result === null && b !== focus)
                return (_jsx("button", { type: "button", className: cls, "aria-label": `Go to the ${BOARD_NAMES[b]} board`, onClick: () => onBoard(b), children: inner }, b));
            return (_jsx("div", { className: cls, "aria-hidden": true, children: inner }, b));
        }) }));
}
/** A small picture of a game in progress, for lists: the classic board, or ultimate's mini map. */
export function Thumbnail({ game, className }) {
    if (game.variant === 'ultimate')
        return _jsx(MiniMap, { game: game, className: cn('w-14', className) });
    return (_jsx("div", { className: cn('w-14 shrink-0', className), "aria-hidden": true, children: _jsx(Squares, { game: game, board: 0, open: false, wobble: 2, small: true, label: "" }) }));
}
