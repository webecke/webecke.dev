import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Spellweave's page: the board, drawn as pieces that slide between cells, and the spells
 * going off over it. The rules are in shared/weave.ts; a move resolves there at once, and
 * this plays its stages back (`frames`) one after another, taking no input until they're
 * done.
 *
 * Swap by swiping a gem toward its neighbor, or by tapping one and then the other. On a
 * keyboard, the arrows move a cursor, Enter or Space picks up the gem under it, and an
 * arrow then swaps it that way. After a while without a move, a hint glows.
 */
import { cn } from '@webecke/ui';
import { Shield } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { newSeed } from '../../../shared/arcade';
import { BOONS, COLS, KIND_NAMES, ROWS, SPELL_NAMES, adjacent, at, canSwap, choose, colOf, findMove, need, newRun, rowOf, swap, } from '../../../shared/weave';
import { ArcadePage, BoonPick, RunOver, RunStatus, finishRun, keyDirection } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { GemArt, HexArt, SpellShape } from './Art';
/** How long each stage of a move plays, in milliseconds. */
const FRAME_MS = { swap: 170, clear: 300, fall: 280, rise: 380, shuffle: 520, chapter: 500 };
/** Quiet this long and a hint glows. */
const HINT_MS = 8000;
const SPELL_COLORS = { fire: '#ff7a45', inferno: '#ff4d2e', frost: '#7dd3fc', storm: '#ffd166', ward: '#a7f3d0' };
const viewOf = (s) => ({ grid: s.grid, score: s.score, hearts: s.hearts, enter: new Map() });
/** Pieces that weren't on the board before, and where each comes in from. */
function entering(before, after, from) {
    const old = new Set(before.map((p) => p?.id));
    const enter = new Map();
    for (let c = 0; c < COLS; c++) {
        const fresh = [];
        for (let r = 0; r < ROWS; r++) {
            const p = after[at(r, c)];
            if (p && !old.has(p.id))
                fresh.push([p.id, r]);
        }
        // From above, a column's new gems stack up over the board in the same order.
        for (const [id, r] of fresh)
            enter.set(id, from === 'above' ? r - fresh.length : r + 1);
    }
    return enter;
}
const cellVars = (i, extra) => ({ '--x': `${colOf(i) * 100}%`, '--y': `${rowOf(i) * 100}%`, ...extra });
export function WeavePlay() {
    const sim = useRef(newRun(newSeed()));
    const [view, setView] = useState(() => viewOf(sim.current));
    const [busy, setBusy] = useState(false);
    const [picked, setPicked] = useState(null);
    const [cursor, setCursor] = useState(at(ROWS - 3, 3));
    const [keyboard, setKeyboard] = useState(false);
    const [effects, setEffects] = useState([]);
    const [hint, setHint] = useState(null);
    const [nudge, setNudge] = useState(null);
    const [over, setOver] = useState(null);
    const [refresh, setRefresh] = useState(0);
    const [best, setBest] = useState(() => loadBest('weave'));
    const [, setTick] = useState(0);
    const started = useRef(null);
    const timers = useRef([]);
    const nextFx = useRef(1);
    const swipe = useRef(null);
    const s = sim.current;
    useEffect(() => () => timers.current.forEach(clearTimeout), []);
    const later = (ms, fn) => timers.current.push(setTimeout(fn, ms));
    function addFx(list, ms) {
        const made = list.map((e) => ({ ...e, id: nextFx.current++ }));
        setEffects((fx) => [...fx, ...made]);
        later(ms, () => setEffects((fx) => fx.filter((e) => !made.includes(e))));
    }
    /** Plays a move's frames, one after another. */
    function play(frames) {
        setBusy(true);
        setHint(null);
        let prev = view.grid;
        let wait = 0;
        let score = view.score;
        let hearts = view.hearts;
        for (const f of frames) {
            const before = prev;
            later(wait, () => {
                if (f.kind === 'chapter') {
                    score = f.score;
                    addFx([{ kind: 'label', text: `Chapter ${f.chapter} done!`, at: at(3, 3), color: '#f2c14e', big: true }], 1400);
                    haptic('celebrate');
                    setView((v) => ({ ...v, score }));
                    return;
                }
                if (f.kind === 'clear') {
                    score = f.score;
                    const fx = f.hits.filter((h) => h.broke).map((h) => ({ kind: 'pop', piece: h.piece, at: h.at }));
                    for (const c of f.casts) {
                        const color = SPELL_COLORS[c.spell];
                        if (c.spell === 'fire')
                            fx.push({ kind: 'beam', dir: c.dir, at: c.at, color });
                        if (c.spell === 'inferno')
                            fx.push({ kind: 'beam', dir: 'h', at: c.at, color }, { kind: 'beam', dir: 'v', at: c.at, color });
                        if (c.spell === 'storm' || c.spell === 'frost')
                            fx.push({ kind: 'flash', color });
                        fx.push({ kind: 'label', text: c.spell === 'frost' ? 'Frost! Hex held back' : `${SPELL_NAMES[c.spell]}!`, at: c.at, color, big: true });
                    }
                    if (f.chain > 1)
                        fx.push({ kind: 'label', text: `Chain ×${f.chain}`, at: at(1, 3), color: '#ffffff' });
                    addFx(fx, 900);
                    haptic('tick');
                }
                if (f.kind === 'rise') {
                    hearts = f.hearts;
                    if (f.hurt) {
                        addFx([{ kind: 'flash', color: '#e5484d' }, { kind: 'label', text: 'The hex broke through!', at: at(1, 3), color: '#ff8a8a', big: true }], 1100);
                        haptic('buzz');
                    }
                    else if (f.blocked)
                        addFx([{ kind: 'flash', color: '#a7f3d0' }, { kind: 'label', text: 'Warded', at: at(1, 3), color: '#a7f3d0', big: true }], 1000);
                }
                const from = f.kind === 'rise' ? 'below' : 'above';
                setView({ grid: f.grid, score, hearts, enter: f.kind === 'shuffle' ? new Map() : entering(before, f.grid, from) });
            });
            if (f.kind !== 'chapter')
                prev = f.grid;
            wait += FRAME_MS[f.kind];
        }
        later(wait, () => {
            setView(viewOf(sim.current));
            setBusy(false);
        });
    }
    function trySwap(a, b) {
        if (busy || s.phase !== 'play' || over)
            return;
        setPicked(null);
        if (!adjacent(a, b) || view.grid[a]?.kind !== 'gem' || view.grid[b]?.kind !== 'gem')
            return;
        if (!canSwap(s.grid, a, b)) {
            // Not a move: the two lean toward each other and back.
            setNudge({ a, b });
            later(260, () => setNudge(null));
            return;
        }
        started.current ??= Date.now();
        swap(s, a, b);
        play(s.frames);
    }
    // The end of a run, once its last frames have played.
    useEffect(() => {
        if (busy || s.phase !== 'dead' || over)
            return;
        const run = { score: s.score, reached: s.chapter, seconds: (Date.now() - (started.current ?? Date.now())) / 1000 };
        const newBest = finishRun('weave', run);
        setOver({ run, newBest });
        setBest(loadBest('weave'));
        setRefresh((n) => n + 1);
    });
    // A hint, after a while with nothing happening.
    useEffect(() => {
        if (busy || s.phase !== 'play' || hint)
            return;
        const t = setTimeout(() => setHint(findMove(s.grid)), HINT_MS);
        return () => clearTimeout(t);
    }, [busy, view, picked, hint, s]);
    function again() {
        timers.current.forEach(clearTimeout);
        timers.current = [];
        sim.current = newRun(newSeed());
        started.current = null;
        setView(viewOf(sim.current));
        setEffects([]);
        setBusy(false);
        setPicked(null);
        setHint(null);
        setOver(null);
    }
    function cellAt(e) {
        const box = e.currentTarget.getBoundingClientRect();
        const c = Math.min(COLS - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * COLS)));
        const r = Math.min(ROWS - 1, Math.max(0, Math.floor(((e.clientY - box.top) / box.height) * ROWS)));
        return at(r, c);
    }
    function down(e) {
        if (busy || s.phase !== 'play' || swipe.current)
            return;
        setKeyboard(false);
        swipe.current = { id: e.pointerId, cell: cellAt(e), x: e.clientX, y: e.clientY, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
    }
    function move(e) {
        const sw = swipe.current;
        if (!sw || sw.id !== e.pointerId || sw.moved)
            return;
        const size = e.currentTarget.getBoundingClientRect().width / COLS;
        const dx = e.clientX - sw.x;
        const dy = e.clientY - sw.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < size * 0.35)
            return;
        sw.moved = true;
        const r = rowOf(sw.cell);
        const c = colOf(sw.cell);
        const [tr, tc] = Math.abs(dx) > Math.abs(dy) ? [r, c + Math.sign(dx)] : [r + Math.sign(dy), c];
        if (tr >= 0 && tr < ROWS && tc >= 0 && tc < COLS)
            trySwap(sw.cell, at(tr, tc));
    }
    function up(e) {
        const sw = swipe.current;
        if (!sw || sw.id !== e.pointerId)
            return;
        swipe.current = null;
        if (sw.moved || e.type === 'pointercancel')
            return;
        tap(sw.cell);
    }
    /** A tap (or Enter) on a cell: pick it up, put it down, or swap with the one picked. */
    function tap(cell) {
        if (busy || s.phase !== 'play')
            return;
        setCursor(cell);
        if (picked !== null && adjacent(picked, cell))
            return trySwap(picked, cell);
        if (picked === cell || view.grid[cell]?.kind !== 'gem')
            return setPicked(null);
        setPicked(cell);
    }
    function onKey(e) {
        const dir = keyDirection(e.key);
        if (dir !== null) {
            e.preventDefault();
            setKeyboard(true);
            const r = rowOf(cursor) + [-1, 0, 1, 0][dir];
            const c = colOf(cursor) + [0, 1, 0, -1][dir];
            if (r < 0 || r >= ROWS || c < 0 || c >= COLS)
                return;
            if (picked !== null) {
                setCursor(at(r, c));
                trySwap(picked, at(r, c));
            }
            else
                setCursor(at(r, c));
            return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setKeyboard(true);
            tap(cursor);
        }
        if (e.key === 'Escape')
            setPicked(null);
    }
    const topDanger = s.phase === 'play' && s.untilRise <= 1 && s.grid.slice(0, COLS).some((p) => p?.kind === 'hex');
    return (_jsx(ArcadePage, { game: "weave", best: best, refresh: refresh, status: _jsx(RunStatus, { hearts: view.hearts, maxHearts: s.maxHearts, score: view.score, detail: `Chapter ${s.chapter}`, extra: s.ward > 0 ? (_jsxs("span", { className: "flex items-center gap-0.5 text-sm font-semibold text-[#0f9f6e] dark:text-[#a7f3d0]", "aria-label": `${s.ward} ${s.ward === 1 ? 'ward' : 'wards'}`, children: [_jsx(Shield, { className: "size-4 fill-current", "aria-hidden": true }), s.ward > 1 && s.ward] })) : null }), stage: _jsxs(_Fragment, { children: [_jsxs("div", { className: "relative mx-auto aspect-[7/9] w-full max-w-[calc((100svh-17rem)*7/9)] min-w-64", children: [_jsxs("div", { role: "application", "aria-roledescription": "game board", "aria-label": `Spellweave board. ${keyboard || picked !== null ? describe(view.grid, cursor, picked) : 'Swipe a gem to swap it with its neighbor, or use the arrow keys and Enter.'}`, tabIndex: 0, onKeyDown: onKey, onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, className: "weave-board focus-visible:ring-ring relative size-full touch-none overflow-hidden rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none focus-visible:ring-2 focus-visible:outline-none", children: [topDanger && _jsx("div", { className: "weave-danger pointer-events-none absolute inset-x-0 top-0 h-[11.11%]", "aria-hidden": true }), view.grid.map((p, i) => {
                                    if (!p)
                                        return null;
                                    const from = view.enter.get(p.id);
                                    const isNudged = nudge && (nudge.a === i || nudge.b === i);
                                    const toward = isNudged ? (nudge.a === i ? nudge.b : nudge.a) : -1;
                                    return (_jsx("div", { className: cn('weave-piece', from !== undefined && 'weave-enter', isNudged && 'weave-nudge', hint && (hint[0] === i || hint[1] === i) && 'weave-hint'), style: cellVars(i, {
                                            ...(from !== undefined ? { '--from': `${from * 100}%` } : {}),
                                            ...(isNudged ? { '--nx': `${(colOf(toward) - colOf(i)) * 22}%`, '--ny': `${(rowOf(toward) - rowOf(i)) * 22}%` } : {}),
                                        }), children: _jsx("div", { className: cn('weave-inner', picked === i && 'weave-picked'), children: p.kind === 'gem' ? _jsx(GemArt, { color: p.color, className: "size-full" }) : _jsx(HexArt, { hp: p.hp, className: "size-full" }) }) }, p.id));
                                }), keyboard && _jsx("div", { className: "weave-cursor pointer-events-none", style: cellVars(cursor), "aria-hidden": true }), effects.map((e) => {
                                    if (e.kind === 'pop')
                                        return (_jsx("div", { className: "weave-piece weave-pop pointer-events-none", style: cellVars(e.at), "aria-hidden": true, children: e.piece.kind === 'gem' ? _jsx(GemArt, { color: e.piece.color, className: "size-full" }) : _jsx(HexArt, { hp: 1, className: "size-full" }) }, e.id));
                                    if (e.kind === 'beam')
                                        return (_jsx("div", { className: cn('weave-beam pointer-events-none absolute', e.dir === 'h' ? 'inset-x-0 h-[11.11%]' : 'inset-y-0 w-[14.2857%]'), style: { ...(e.dir === 'h' ? { top: `${(rowOf(e.at) * 100) / ROWS}%` } : { left: `${(colOf(e.at) * 100) / COLS}%` }), ['--beam']: e.color }, "aria-hidden": true }, e.id));
                                    if (e.kind === 'flash')
                                        return _jsx("div", { className: "weave-flash pointer-events-none absolute inset-0", style: { '--flash': e.color }, "aria-hidden": true }, e.id);
                                    return (_jsx("div", { className: cn('weave-label pointer-events-none absolute -translate-x-1/2 font-extrabold whitespace-nowrap', e.big ? 'text-2xl' : 'text-lg'), style: { left: `${Math.min(80, Math.max(20, ((colOf(e.at) + 0.5) * 100) / COLS))}%`, top: `${((rowOf(e.at) + 0.1) * 100) / ROWS}%`, color: e.color }, "aria-hidden": true, children: e.text }, e.id));
                                })] }), s.phase === 'boon' && !busy && (_jsx(BoonPick, { title: `Chapter ${s.chapter} done! Pick one:`, boons: s.offer.map((id) => ({ id, ...BOONS[id] })), onPick: (id) => {
                                choose(s, id);
                                if (s.frames.length)
                                    play(s.frames);
                                else
                                    setView(viewOf(s));
                                setTick((n) => n + 1);
                            } })), over && _jsx(RunOver, { game: "weave", run: over.run, newBest: over.newBest, onAgain: again })] }), _jsx(Progress, { s: s })] }), howTo: _jsxs(_Fragment, { children: [_jsxs("p", { children: ["Swap two gems side by side to line up ", _jsx("b", { children: "three or more" }), " of a kind. Swipe a gem toward its neighbor, or tap one and then the other. Every ", _jsx("b", { children: "hex stone" }), " next to a gem you clear cracks; gold-ringed ones take two."] }), _jsxs("p", { children: ["Every few moves the hex ", _jsx("b", { children: "rises" }), " a row. Hex pushed off the top costs a heart. Break enough to finish the chapter and pick a boon."] }), _jsx("p", { children: "The shape of a match casts a spell:" }), _jsx("ul", { className: "flex flex-col gap-1.5", children: [
                        ['fire', 0, '4 in a line: burns its row or column'],
                        ['inferno', 0, '5 in a line: burns its row and column'],
                        ['frost', 1, 'An L: holds the hex back two moves'],
                        ['storm', 2, 'A T: strikes every gem of that kind'],
                        ['ward', 3, 'A square: blocks the next breakthrough'],
                    ].map(([spell, color, text]) => (_jsxs("li", { className: "flex items-center gap-2", children: [_jsx(SpellShape, { spell: spell, color: color, className: "h-6 w-10 shrink-0" }), _jsxs("span", { children: [_jsx("b", { children: SPELL_NAMES[spell] }), " \u00B7 ", text] })] }, spell))) }), _jsxs("p", { children: ["On a keyboard: arrows move, ", _jsx("kbd", { children: "Enter" }), " picks up a gem, then an arrow swaps it. A hint glows if you wait a while."] })] }) }));
}
/** Under the board: hex broken toward the chapter, and moves until the next rise. */
function Progress({ s }) {
    const goal = need(s.chapter);
    const done = Math.min(goal, s.broken);
    return (_jsxs("div", { className: "mx-auto flex w-full max-w-sm items-center gap-3 text-sm", children: [_jsxs("div", { className: "flex min-w-0 flex-1 flex-col gap-1", children: [_jsxs("span", { className: "text-muted-foreground flex justify-between", children: [_jsx("span", { children: "Hex broken" }), _jsxs("span", { className: "text-foreground font-semibold tabular-nums", children: [done, " / ", goal] })] }), _jsx("div", { className: "bg-muted h-2 overflow-hidden rounded-full", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": goal, "aria-valuenow": done, "aria-label": "Hex broken this chapter", children: _jsx("div", { className: "bg-primary h-full rounded-full transition-[width] duration-300", style: { width: `${(done / goal) * 100}%` } }) })] }), _jsxs("div", { className: cn('flex shrink-0 flex-col items-end gap-1', s.untilRise <= 1 && 'text-[#c2410c] dark:text-[#fb923c]'), children: [_jsx("span", { className: cn(s.untilRise > 1 && 'text-muted-foreground'), children: s.untilRise <= 1 ? 'Rises next move' : `Rises in ${s.untilRise}` }), _jsx("span", { className: "flex gap-1", "aria-hidden": true, children: Array.from({ length: Math.min(6, s.untilRise) }, (_, n) => (_jsx("span", { className: cn('size-2 rounded-full', s.untilRise <= 1 ? 'bg-[#ea580c]' : 'bg-primary/70') }, n))) })] })] }));
}
/** The cursor's cell, for screen readers. */
function describe(grid, cursor, picked) {
    const name = (i) => {
        const p = grid[i];
        if (!p)
            return 'empty';
        return p.kind === 'gem' ? KIND_NAMES[p.color] : p.hp > 1 ? 'thick hex stone' : 'hex stone';
    };
    const where = `row ${rowOf(cursor) + 1}, column ${colOf(cursor) + 1}`;
    return `${name(cursor)}, ${where}.${picked !== null ? ` Holding the ${name(picked)}; press an arrow to swap.` : ''}`;
}
