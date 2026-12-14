import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Dungeon Dash's page: the dungeon floor, the arrow pad, and the run's end. The rules
 * are in shared/dash.ts; this draws them and passes your moves in.
 *
 * Moves: arrow keys, WASD or hjkl (space waits), the pad under the board, or a tap on the
 * board, which steps toward where you tapped.
 */
import { cn } from '@webecke/ui';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Hourglass } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { newSeed } from '../../../shared/arcade';
import { BOONS, H, KINDS, W, act, choose, leechEvery, newRun, score } from '../../../shared/dash';
import { ArcadePage, BoonPick, RunOver, RunStatus, finishRun, keyDirection, useKeys } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { Gold, Hero, Monster, Potion, Stairs } from './Sprites';
const CELL = 100;
export function DashPlay() {
    const [state, setState] = useState(() => newRun(newSeed()));
    const [facing, setFacing] = useState(1);
    const [over, setOver] = useState(null);
    const [refresh, setRefresh] = useState(0);
    const [best, setBest] = useState(() => loadBest('dash'));
    const started = useRef(null);
    function move(action) {
        if (state.phase !== 'play')
            return;
        started.current ??= Date.now();
        if (action === 1)
            setFacing(1);
        if (action === 3)
            setFacing(-1);
        const next = act(state, action);
        if (next.events.some((e) => e.type === 'hurt'))
            haptic(next.phase === 'dead' ? 'buzz' : 'tick');
        setState(next);
    }
    // The run's over: keep it, queue it for the leaderboards, and show how it went.
    useEffect(() => {
        if (state.phase !== 'dead' || over)
            return;
        const run = { score: score(state), reached: state.depth, seconds: (Date.now() - (started.current ?? Date.now())) / 1000 };
        const newBest = finishRun('dash', run);
        setOver({ run, newBest });
        setBest(loadBest('dash'));
        setRefresh((n) => n + 1);
    }, [state, over]);
    function again() {
        started.current = null;
        setOver(null);
        setFacing(1);
        setState(newRun(newSeed()));
    }
    useKeys((e) => {
        // At the end of a run, the focused Play again button takes Enter.
        if (over || state.phase !== 'play')
            return;
        const dir = keyDirection(e.key);
        if (dir !== null) {
            e.preventDefault();
            move(dir);
        }
        else if (e.key === ' ' || e.key === '.') {
            e.preventDefault();
            move('wait');
        }
    });
    /** A tap on the board steps toward it, along whichever way is further. */
    function tap(e) {
        if (state.phase !== 'play')
            return;
        const box = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - box.left) / box.width) * W - 0.5 - state.player.x;
        const y = ((e.clientY - box.top) / box.height) * H - 0.5 - state.player.y;
        if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5)
            return move('wait');
        move(Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y > 0 ? 2 : 0);
    }
    const hurt = state.events.some((e) => e.type === 'hurt');
    const p = state.player;
    const perks = [
        p.atk > 1 && `Sword ${p.atk}`,
        state.thorns > 0 && `Spikes ${state.thorns}`,
        state.greed > 0 && `Gold ×${1 + state.greed * 0.5}`,
        leechEvery(state) !== null && `Heal every ${leechEvery(state)} kills`,
    ].filter(Boolean);
    return (_jsx(ArcadePage, { game: "dash", best: best, refresh: refresh, status: _jsx(RunStatus, { hearts: p.hp, maxHearts: p.maxHp, score: score(state), detail: `Floor ${state.depth}` }), stage: _jsxs(_Fragment, { children: [_jsxs("div", { className: "relative mx-auto aspect-[7/9] w-full max-w-[calc((100svh-14rem)*7/9)] min-w-64", children: [_jsxs("svg", { viewBox: `0 0 ${W * CELL} ${H * CELL}`, className: "block size-full touch-manipulation rounded-2xl bg-[#262a35] shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none", onPointerDown: tap, role: "img", "aria-label": `Floor ${state.depth}. You have ${p.hp} of ${p.maxHp} hearts, ${state.enemies.length} ${state.enemies.length === 1 ? 'monster' : 'monsters'} left.`, children: [_jsx(Floor, { state: state }), _jsx(Thing, { x: state.stairs.x, y: state.stairs.y, children: _jsx(Stairs, {}) }), state.items.map((it) => (_jsx(Thing, { x: it.x, y: it.y, children: it.kind === 'gold' ? _jsx(Gold, {}) : _jsx(Potion, {}) }, it.id))), state.enemies.map((e) => (_jsxs(Thing, { x: e.x, y: e.y, className: cn(state.events.some((ev) => ev.type === 'hit' && ev.x === e.x && ev.y === e.y) && 'dash-flash'), flashKey: state.turns, children: [_jsx(Monster, { kind: e.kind, resting: KINDS[e.kind].slow && e.resting }), e.maxHp > 1 && _jsx(HpBar, { hp: e.hp, max: e.maxHp })] }, e.id))), _jsx(Thing, { x: p.x, y: p.y, children: _jsx(Hero, { facing: facing, dead: state.phase === 'dead' }) }), _jsx(Popups, { events: state.events, turn: state.turns }), hurt && _jsx("rect", { className: "dash-hurt", width: W * CELL, height: H * CELL, rx: "40", fill: "none", stroke: "#e5484d", strokeWidth: "40", pointerEvents: "none" }, `hurt-${state.turns}`)] }), state.phase === 'boon' && _jsx(BoonPick, { title: `Down to floor ${state.depth}. Pick one:`, boons: state.offer.map((id) => ({ id, ...BOONS[id] })), onPick: (id) => setState(choose(state, id)) }), over && _jsx(RunOver, { game: "dash", run: over.run, newBest: over.newBest, onAgain: again })] }), _jsx("p", { className: "text-muted-foreground min-h-5 text-sm", children: perks.length ? perks.join(' · ') : state.phase === 'dead' && state.killedBy ? `Done in by a ${KINDS[state.killedBy].name}.` : ' ' }), _jsx(Pad, { onMove: move, disabled: state.phase !== 'play' })] }), howTo: _jsxs(_Fragment, { children: [_jsxs("p", { children: ["Find the ", _jsx("b", { children: "stairs" }), " down on every floor. Move with the arrow keys (or ", _jsx("kbd", { children: "W" }), " ", _jsx("kbd", { children: "A" }), " ", _jsx("kbd", { children: "S" }), " ", _jsx("kbd", { children: "D" }), "), the pad, or tap the board. ", _jsx("kbd", { children: "Space" }), " waits a turn."] }), _jsxs("p", { children: ["Step into a monster to ", _jsx("b", { children: "hit it" }), ". Each time you move, every monster moves or hits you. Slimes, ogres and ghosts are slow: they rest (", _jsx("b", { children: "z" }), ") every other turn. Ghosts float through walls."] }), _jsxs("p", { children: ["Grab ", _jsx("b", { children: "gold" }), " and ", _jsx("b", { children: "potions" }), " (+2 hearts). Each time you go down, pick one of three boons."] }), _jsx("p", { children: "Score: your gold, plus 100 for each floor." })] }) }));
}
/** The floor: checkered tiles, and walls as raised blocks. */
function Floor({ state }) {
    const tiles = [];
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const wall = state.walls[y * W + x];
            tiles.push(wall ? (_jsxs("g", { children: [_jsx("rect", { x: x * CELL, y: y * CELL, width: CELL, height: CELL, fill: "#14161d" }), _jsx("rect", { x: x * CELL + 4, y: y * CELL + 4, width: CELL - 8, height: CELL - 14, rx: "8", fill: "#3b4150" }), _jsx("rect", { x: x * CELL + 4, y: y * CELL + 4, width: CELL - 8, height: "8", rx: "4", fill: "#4d5466" })] }, `${x},${y}`)) : ((x + y) % 2 === 0 && _jsx("rect", { x: x * CELL, y: y * CELL, width: CELL, height: CELL, fill: "#2d313d" }, `${x},${y}`)));
        }
    }
    return _jsx("g", { children: tiles });
}
/** Something on the board, sliding from square to square. */
function Thing({ x, y, children, className, flashKey }) {
    return (_jsx("g", { className: "dash-slide", style: { transform: `translate(${x * CELL}px, ${y * CELL}px)` }, children: _jsx("g", { className: className, children: children }, className ? flashKey : undefined) }));
}
function HpBar({ hp, max }) {
    const w = 60 / max;
    return (_jsx("g", { children: Array.from({ length: max }, (_, i) => (_jsx("rect", { x: 20 + i * w + 1, y: "4", width: w - 2, height: "7", rx: "2", fill: i < hp ? '#e5484d' : '#4b5563' }, i))) }));
}
/** Little numbers that float up from where something happened. */
function Popups({ events, turn }) {
    const pops = events.flatMap((e, i) => {
        if (e.type === 'gold' || e.type === 'kill')
            return e.gold ? [{ i, x: e.x, y: e.y, text: `+${e.gold}`, color: '#f5c542' }] : [];
        if (e.type === 'potion')
            return [{ i, x: e.x, y: e.y, text: '+2♥', color: '#ff8a8f' }];
        if (e.type === 'hit')
            return [{ i, x: e.x, y: e.y, text: `-${e.damage}`, color: '#ffffff' }];
        return [];
    });
    return (_jsx("g", { pointerEvents: "none", children: pops.map((p) => (_jsx("text", { className: "dash-pop", x: p.x * CELL + CELL / 2, y: p.y * CELL + 30, textAnchor: "middle", fontSize: "30", fontWeight: "800", fontFamily: "Inter, sans-serif", fill: p.color, stroke: "#111827", strokeWidth: "5", paintOrder: "stroke", children: p.text }, `${turn}-${p.i}`))) }));
}
/** The arrow buttons under the board, with Wait in the middle. */
function Pad({ onMove, disabled }) {
    const button = (action, label, icon) => (_jsx("button", { type: "button", "aria-label": label, disabled: disabled, onClick: () => onMove(action), className: cn('bg-card shadow-card focus-visible:ring-ring active:bg-muted hover:bg-muted flex h-12 touch-manipulation items-center justify-center rounded-xl border disabled:opacity-50 focus-visible:ring-2 focus-visible:outline-none'), children: icon }));
    return (_jsxs("div", { className: "mx-auto grid w-full max-w-sm grid-cols-5 gap-2", role: "group", "aria-label": "Move", children: [button(3, 'Left', _jsx(ArrowLeft, { className: "size-6" })), button(0, 'Up', _jsx(ArrowUp, { className: "size-6" })), button('wait', 'Wait a turn', _jsx(Hourglass, { className: "size-5" })), button(2, 'Down', _jsx(ArrowDown, { className: "size-6" })), button(1, 'Right', _jsx(ArrowRight, { className: "size-6" }))] }));
}
