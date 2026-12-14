import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Pieces Tack's pages share: the chalkboard page frame, big choice tiles, the players
 * bar, the end-of-game panel, the game screen's layout, and how to play.
 */
import { Avatar, Container, cn } from '@webecke/ui';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { Link } from '../../router';
import { ChalkDefs, ChalkMark, Confetti } from './chalk';
import { ComputerFace } from './computers';
export const VARIANT_NAMES = { classic: 'Classic', ultimate: 'Ultimate' };
export const VARIANT_BLURBS = {
    classic: 'Tic-tac-toe. Three in a row wins.',
    ultimate: 'Nine boards in one. Where you play sends the other player.',
};
/**
 * A Tack page, on the chalkboard: a back link, a title, and the page. `wide` for pages
 * that use a desktop's room (the hub, a game).
 */
export function TackPage({ title, back = '/tack', backLabel = 'Back to Tack', children, action, wide = false, }) {
    return (_jsxs("div", { className: "chalk flex flex-1 flex-col", children: [_jsx(ChalkDefs, {}), _jsxs(Container, { wide: wide, className: "flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6 sm:py-8", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx(Link, { href: back, "aria-label": backLabel, className: "focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10 focus-visible:ring-2 focus-visible:outline-none", children: _jsx(ArrowLeft, { className: "size-5" }) }), _jsx("h2", { className: "chalk-text font-heading min-w-0 flex-1 truncate text-2xl font-bold", children: title }), action] }), children] })] }));
}
/** A section's heading, in chalk. */
export function ChalkHeading({ children, className }) {
    return _jsx("h3", { className: cn('chalk-text font-heading text-lg font-bold', className), children: children });
}
/** "Step 2 of 3", as dots. */
export function Steps({ at, of }) {
    return (_jsx("div", { className: "flex items-center gap-2", role: "img", "aria-label": `Step ${at} of ${of}`, children: Array.from({ length: of }, (_, i) => (_jsx("span", { className: cn('h-1.5 rounded-full transition-all', i + 1 === at ? 'bg-chalk-yellow w-8' : i + 1 < at ? 'bg-foreground/60 w-4' : 'bg-foreground/20 w-4') }, i))) }));
}
/**
 * A big choice drawn on the board: a picture, a title, a line about it. A link with
 * `href`, a button with `onClick`. `picked` outlines it in yellow chalk.
 */
export function ChoiceTile({ href, onClick, picture, title, detail, aside, picked, className, }) {
    const cls = cn('chalk-card flex min-h-20 w-full items-center gap-4 p-4 text-left transition-colors', 'hover:bg-white/6 active:bg-white/10 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none cursor-pointer', picked && 'chalk-card-active', className);
    const inner = (_jsxs(_Fragment, { children: [picture, _jsxs("span", { className: "flex min-w-0 flex-1 flex-col gap-0.5", children: [_jsx("span", { className: "chalk-text font-heading text-xl leading-tight font-bold", children: title }), detail && _jsx("span", { className: "text-muted-foreground text-sm", children: detail })] }), aside ?? (href && _jsx(ChevronRight, { className: "text-muted-foreground size-5 shrink-0" }))] }));
    if (href)
        return (_jsx(Link, { href: href, className: cls, children: inner }));
    return (_jsx("button", { type: "button", onClick: onClick, "aria-pressed": picked, className: cls, children: inner }));
}
/** Who plays X and O, the score between them, and whose turn it is. */
export function PlayersBar({ x, o, turn, draws }) {
    const one = (mark, side) => (_jsxs("div", { className: cn('chalk-card flex min-w-0 flex-1 items-center gap-1.5 p-2 transition-shadow sm:gap-2', turn === mark && (mark === 'X' ? 'border-tack-x shadow-[0_0_16px_-4px_var(--tack-x)]' : 'border-tack-o shadow-[0_0_16px_-4px_var(--tack-o)]'), mark === 'O' && 'flex-row-reverse text-right'), children: [_jsxs("span", { className: "relative shrink-0", children: [side.person ? (_jsx(Avatar, { name: side.name, src: side.picture, className: "size-8 sm:size-9" })) : side.computer ? (_jsx(ComputerFace, { level: side.computer, className: "size-8 sm:size-9" })) : (_jsx(ChalkMark, { mark: mark, className: "size-8 sm:size-9" })), (side.person || side.computer) && (_jsx("span", { className: cn('bg-background absolute -bottom-1 flex size-5 items-center justify-center rounded-full', mark === 'X' ? '-right-1' : '-left-1'), children: _jsx(ChalkMark, { mark: mark, className: "size-4" }) }))] }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("p", { className: "line-clamp-2 text-sm leading-tight font-semibold [overflow-wrap:normal] sm:text-base", children: side.name }), side.note && _jsx("p", { className: "text-muted-foreground truncate text-sm", children: side.note })] })] }));
    return (_jsxs("div", { className: "flex w-full items-stretch gap-2", "aria-label": "Players", children: [one('X', x), _jsxs("div", { className: "text-muted-foreground flex shrink-0 flex-col items-center justify-center px-1 text-center text-xs", "aria-label": `Score ${x.score} to ${o.score}, ${draws} ${draws === 1 ? 'draw' : 'draws'}`, children: [_jsxs("span", { className: "chalk-text text-foreground font-heading text-xl leading-tight font-bold tabular-nums", children: [x.score, "\u2013", o.score] }), _jsxs("span", { className: "tabular-nums", children: [draws, " ", draws === 1 ? 'draw' : 'draws'] })] }), one('O', o)] }));
}
/** Whose turn, or how it ended, big; and a line under it. */
export function Status({ title, detail }) {
    return (_jsxs("div", { className: "flex min-h-16 flex-col items-center justify-center text-center lg:items-start lg:text-left", "aria-live": "polite", children: [_jsx("p", { className: "chalk-text font-heading text-3xl font-bold", children: title }), detail && _jsx("p", { className: "text-muted-foreground", children: detail })] }));
}
/**
 * What to do when a game is over (`children`, the buttons), with confetti when it's
 * worth celebrating. `burst` names the game, so confetti falls once for each.
 */
export function ResultPanel({ title, celebrate, burst, children }) {
    return (_jsxs("div", { className: "chalk-card chalk-card-active step-in flex w-full flex-col gap-3 p-4", children: [celebrate && _jsx(Confetti, { burst: burst }), title && _jsx("p", { className: "chalk-text font-heading text-xl font-bold", children: title }), children] }));
}
/**
 * A game screen: on phones, top to bottom (players, status, board, the rest); from
 * `lg` up, the board on the left and the rest beside it.
 */
export function GameLayout({ players, status, board, children }) {
    return (_jsxs("div", { className: "grid w-full grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_auto_1fr] lg:gap-x-10", children: [_jsx("div", { className: "lg:col-start-2", children: players }), _jsx("div", { className: "lg:col-start-2", children: status }), _jsx("div", { className: "flex justify-center lg:col-start-1 lg:row-span-3 lg:row-start-1 lg:items-start", children: board }), _jsx("div", { className: "flex flex-col gap-3 lg:col-start-2", children: children })] }));
}
/** "3 wins · 1 loss · 0 draws". */
export function tallyText(t) {
    const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
    return `${n(t.wins, 'win', 'wins')} · ${n(t.losses, 'loss', 'losses')} · ${n(t.draws, 'draw', 'draws')}`;
}
/** A tally, short: "3 W  1 L  0 D". */
export function TallyLine({ tally, className }) {
    return (_jsxs("span", { className: cn('text-muted-foreground flex gap-3 text-sm tabular-nums', className), "aria-label": tallyText(tally), children: [_jsxs("span", { "aria-hidden": true, children: [_jsx("strong", { className: "text-foreground", children: tally.wins }), " W"] }), _jsxs("span", { "aria-hidden": true, children: [_jsx("strong", { className: "text-foreground", children: tally.losses }), " L"] }), _jsxs("span", { "aria-hidden": true, children: [_jsx("strong", { className: "text-foreground", children: tally.draws }), " D"] })] }));
}
/** How to play, folded away. */
export function HowToPlay({ variant }) {
    return (_jsxs("details", { className: "chalk-card w-full", children: [_jsxs("summary", { className: "flex min-h-11 cursor-pointer items-center px-4 font-semibold", children: ["How to play ", VARIANT_NAMES[variant].toLowerCase()] }), _jsx("div", { className: "text-muted-foreground flex flex-col gap-2 px-4 pb-4", children: variant === 'classic' ? (_jsx("p", { children: "Take turns putting your mark in a square. Three in a row (across, down or corner to corner) wins. X goes first." })) : (_jsxs(_Fragment, { children: [_jsx("p", { children: "Nine small tic-tac-toe boards make one big one. Win three small boards in a row to win the game." }), _jsxs("p", { children: ["Where you play sends the other player: play the ", _jsx("strong", { className: "text-foreground", children: "top-right square" }), " of any board, and their next move must go in the ", _jsx("strong", { className: "text-foreground", children: "top-right board" }), ". The board they\u2019re sent to glows yellow."] }), _jsx("p", { children: "Three in a row wins a small board, and then it\u2019s closed: nobody plays there again. A full board with no winner counts for nobody." }), _jsx("p", { children: "If you\u2019re sent to a closed board, you can play in any open board." })] })) })] }));
}
/** A little chalk picture of each game, for choosing between them. */
export function VariantPicture({ variant, className }) {
    const small = (x, y) => `M${x + 7} ${y + 2} V${y + 20} M${x + 14} ${y + 2} V${y + 20} M${x + 1} ${y + 8} H${x + 20} M${x + 1} ${y + 15} H${x + 20}`;
    return (_jsx("svg", { viewBox: "0 0 100 100", className: cn('size-16 shrink-0', className), "aria-hidden": true, fill: "none", stroke: "currentColor", strokeLinecap: "round", children: _jsx("g", { filter: "url(#tack-chalk)", children: variant === 'classic' ? (_jsxs(_Fragment, { children: [_jsx("path", { d: "M36 10 C35 40 37 70 36 90 M65 10 C66 40 64 70 65 90 M10 36 C40 35 70 37 90 36 M10 65 C40 66 70 64 90 65", strokeWidth: "4", className: "text-foreground/80" }), _jsx("path", { d: "M14 14 L29 29 M29 14 L14 29", strokeWidth: "6", className: "text-tack-x" }), _jsx("circle", { cx: "50", cy: "50", r: "8", strokeWidth: "6", className: "text-tack-o" }), _jsx("path", { d: "M72 72 L86 86 M86 72 L72 86", strokeWidth: "6", className: "text-tack-x" })] })) : (_jsxs(_Fragment, { children: [_jsx("path", { d: "M34 4 C33 40 35 70 34 96 M66 4 C67 40 65 70 66 96 M4 34 C40 33 70 35 96 34 M4 66 C40 67 70 65 96 66", strokeWidth: "4", className: "text-foreground/85" }), [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => _jsx("path", { d: small(6 + c * 32, 6 + r * 32), strokeWidth: "1.6", className: "text-foreground/50" }, `${r}${c}`))), _jsx("path", { d: "M8 8 L22 22 M22 8 L8 22", strokeWidth: "4", className: "text-tack-x" }), _jsx("circle", { cx: "49", cy: "49", r: "9", strokeWidth: "4", className: "text-tack-o" }), _jsx("path", { d: "M72 72 L88 88 M88 72 L72 88", strokeWidth: "4", className: "text-tack-x" })] })) }) }));
}
