import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * What the arcade games' pages share: the page frame (title, best, how to play, today's
 * leaderboard), hearts, the 1-of-3 boon pick, the end of a run, and keyboard handling.
 */
import { Button, Container, cn } from '@webecke/ui';
import { ArrowLeft, Heart, RotateCcw, Trophy } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { ARCADE_NAMES, reachedLabel } from '../../../shared/arcade';
import { Link } from '../../router';
import { clock, today } from '../../../shared/boards';
import { TodayLeaderboard } from './Leaderboard';
import { loadBest, queueRun, saveIfBest } from './storage';
/** The page: the game on the left (on top on phones), how to play and the leaderboard beside it. */
export function ArcadePage({ game, best, status, stage, howTo, refresh }) {
    return (_jsxs(Container, { className: "flex flex-1 flex-col gap-4 py-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx(Link, { href: "/", "aria-label": "All games", className: "hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none", children: _jsx(ArrowLeft, { className: "size-5" }) }), _jsx("h2", { className: "min-w-0 flex-1 truncate text-xl font-bold", children: ARCADE_NAMES[game] }), best && (_jsxs("span", { className: "text-muted-foreground shrink-0 text-sm", children: ["Best ", _jsx("span", { className: "text-foreground font-semibold tabular-nums", children: best.score.toLocaleString() })] })), _jsx(Link, { href: `/${game}/leaderbird`, "aria-label": "Leader birds", className: "hover:bg-muted focus-visible:ring-ring -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none", children: _jsx(Trophy, { className: "size-5 text-[#f59e0b]" }) })] }), _jsxs("div", { className: "flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:items-start", children: [_jsxs("div", { className: "flex flex-col gap-2", children: [status, stage] }), _jsxs("div", { className: "flex flex-col gap-6", children: [_jsxs("section", { className: "flex flex-col gap-2", "aria-label": "How to play", children: [_jsx("h3", { className: "text-lg font-bold", children: "How to play" }), _jsx("div", { className: "text-muted-foreground flex flex-col gap-2 text-sm [&_b]:text-foreground [&_kbd]:bg-muted [&_kbd]:text-foreground [&_kbd]:rounded [&_kbd]:px-1.5 [&_kbd]:py-0.5 [&_kbd]:font-mono [&_kbd]:text-xs", children: howTo })] }), _jsx(TodayLeaderboard, { game: game, refresh: refresh })] })] })] }));
}
/** The bar above a game: hearts on the left, the score and how far you've got on the right. */
export function RunStatus({ hearts, maxHearts, score, detail, extra }) {
    return (_jsxs("div", { className: "flex items-center gap-3", children: [_jsx(Hearts, { hearts: hearts, max: maxHearts }), extra, _jsxs("span", { className: "ml-auto flex items-baseline gap-2", children: [_jsx("span", { className: "text-muted-foreground text-sm", children: detail }), _jsx("span", { className: "text-xl font-bold tabular-nums", "aria-label": `Score ${score}`, children: score.toLocaleString() })] })] }));
}
export function Hearts({ hearts, max }) {
    return (_jsx("span", { className: "flex items-center gap-0.5", role: "img", "aria-label": `${hearts} of ${max} hearts`, children: Array.from({ length: max }, (_, i) => (_jsx(Heart, { className: cn('size-5', i < hearts ? 'fill-[#e5484d] text-[#e5484d]' : 'text-muted-foreground/40'), "aria-hidden": true }, i))) }));
}
/** Over the game: pick one of three boons. 1, 2 or 3 on a keyboard picks too. */
export function BoonPick({ title, boons, onPick }) {
    const first = useRef(null);
    useEffect(() => first.current?.focus(), [boons]);
    useKeys((e) => {
        const n = Number(e.key);
        if (n >= 1 && n <= boons.length) {
            e.preventDefault();
            onPick(boons[n - 1].id);
        }
    });
    return (_jsxs(Overlay, { children: [_jsx("p", { className: "text-center text-lg font-bold text-white", children: title }), _jsx("div", { className: "flex w-full flex-col gap-2", children: boons.map((b, i) => (_jsxs("button", { ref: i === 0 ? first : undefined, type: "button", onClick: () => onPick(b.id), className: "bg-card text-card-foreground shadow-card focus-visible:ring-ring active:bg-muted hover:bg-muted flex min-h-14 w-full items-center gap-3 rounded-xl border p-3 text-left focus-visible:ring-2 focus-visible:outline-none", children: [_jsx("span", { className: "bg-highlight text-highlight-foreground flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold", "aria-hidden": true, children: i + 1 }), _jsxs("span", { className: "flex min-w-0 flex-col", children: [_jsx("span", { className: "font-bold", children: b.name }), _jsx("span", { className: "text-muted-foreground text-sm", children: b.text })] })] }, b.id))) })] }));
}
/** Over the game, when a run ends: the score, your best, and Play again (Enter). */
export function RunOver({ game, run, newBest, onAgain }) {
    const again = useRef(null);
    useEffect(() => {
        // A moment's pause, so a tap or key meant for the game doesn't start the next run.
        const t = setTimeout(() => again.current?.focus(), 400);
        return () => clearTimeout(t);
    }, []);
    const best = loadBest(game);
    return (_jsxs(Overlay, { children: [_jsx("p", { className: "text-sm font-semibold tracking-widest text-white/70 uppercase", children: "Run over" }), _jsx("p", { className: "text-5xl font-bold text-white tabular-nums", children: run.score.toLocaleString() }), newBest ? (_jsx("p", { className: "bg-highlight text-highlight-foreground rounded-full px-3 py-1 text-sm font-bold", children: "New best!" })) : (best && _jsxs("p", { className: "text-sm text-white/80", children: ["Your best: ", best.score.toLocaleString()] })), _jsxs("p", { className: "text-white/80", children: [reachedLabel(game, run.reached), " \u00B7 ", clock(Math.max(1, Math.round(run.seconds)))] }), _jsxs(Button, { ref: again, size: "lg", className: "mt-2", onClick: onAgain, children: [_jsx(RotateCcw, {}), " Play again"] })] }));
}
/** A dark sheet over the game, for picks, pauses and the end of a run. */
export function Overlay({ children, className }) {
    return (_jsx("div", { className: cn('absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-2xl bg-[#05101a]/80 p-4 backdrop-blur-[2px]', className), role: "dialog", "aria-modal": "false", children: children }));
}
/**
 * A run has ended: keep it if it's your best, and queue it for the leaderboards. True if
 * it's a new best. A run that scored nothing isn't worth either.
 */
export function finishRun(game, run) {
    if (run.score <= 0)
        return false;
    const seconds = Math.max(1, Math.round(run.seconds));
    queueRun({ game, day: today(), score: run.score, reached: run.reached, seconds, playedAt: Date.now() });
    return saveIfBest(game, { score: run.score, reached: run.reached });
}
/** Calls `handler` for keys pressed anywhere on the page, but not while typing in a field. */
export function useKeys(handler) {
    const ref = useRef(handler);
    ref.current = handler;
    useEffect(() => {
        const on = (e) => {
            if (e.metaKey || e.ctrlKey || e.altKey)
                return;
            const t = e.target;
            if (t && (t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'))
                return;
            ref.current(e);
        };
        window.addEventListener('keydown', on);
        return () => window.removeEventListener('keydown', on);
    }, []);
}
/** Arrow keys, WASD and hjkl, as a direction: 0 up, 1 right, 2 down, 3 left. */
export function keyDirection(key) {
    switch (key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
        case 'k':
            return 0;
        case 'ArrowRight':
        case 'd':
        case 'D':
        case 'l':
            return 1;
        case 'ArrowDown':
        case 's':
        case 'S':
        case 'j':
            return 2;
        case 'ArrowLeft':
        case 'a':
        case 'A':
        case 'h':
            return 3;
        default:
            return null;
    }
}
