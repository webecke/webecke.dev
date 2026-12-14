import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Parry's page: the arena on a canvas, drawn every frame. The rules are in
 * shared/parry.ts; this runs the clock, draws, and passes your parries in.
 *
 * Parry with the arrow keys or WASD, or tap the side of the arena an attacker is coming
 * from. The clock stops while the page is hidden, while you pick a boon, and on Pause
 * (Escape or P).
 */
import { Button } from '@webecke/ui';
import { Pause, Play, Shield } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { newSeed } from '../../../shared/arcade';
import { BOONS, GOOD_MS, choose, distance, multiplier, newRun, parry, step } from '../../../shared/parry';
import { ArcadePage, BoonPick, Overlay, RunOver, RunStatus, finishRun, keyDirection, useKeys } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
/** Unit vectors for up, right, down, left (canvas y grows downward). */
const VEC = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
];
export function ParryPlay() {
    const sim = useRef(newRun(newSeed()));
    const fx = useRef({ sparks: [], labels: [], flash: null, swing: 0 });
    const canvas = useRef(null);
    const last = useRef(null);
    const [mode, setMode] = useState('ready');
    const [, setTick] = useState(0);
    const [over, setOver] = useState(null);
    const [refresh, setRefresh] = useState(0);
    const [best, setBest] = useState(() => loadBest('parry'));
    const rerender = () => setTick((n) => n + 1);
    const s = sim.current;
    const running = mode === 'play' && s.phase === 'play';
    /** What just happened: sparks, words, buzzes, and the end of the run. */
    function show(events) {
        if (!events.length)
            return;
        const size = canvas.current?.clientWidth ?? 360;
        const gate = gateRadius(size);
        const f = fx.current;
        for (const e of events) {
            if (e.type === 'boon')
                continue;
            const [vx, vy] = VEC[e.dir];
            const x = size / 2 + vx * gate;
            const y = size / 2 + vy * gate;
            if (e.type === 'parry') {
                f.swing = 1;
                const color = e.perfect ? '#ffd166' : '#e2e8f0';
                for (let i = 0; i < (e.perfect ? 18 : 9); i++) {
                    const a = Math.random() * Math.PI * 2;
                    const v = 60 + Math.random() * (e.perfect ? 220 : 120);
                    f.sparks.push({ x, y, vx: Math.cos(a) * v + vx * 80, vy: Math.sin(a) * v + vy * 80, life: 1, color });
                }
                f.labels.push({ text: e.perfect ? 'PERFECT' : 'GOOD', x, y: y - 18, life: 1, color, size: e.perfect ? 20 : 16 });
                f.labels.push({ text: `+${e.points}`, x, y: y + 6, life: 1, color: '#ffffff', size: 14 });
            }
            else if (e.type === 'whiff') {
                f.labels.push({ text: 'Whiff!', x, y: y - 10, life: 1, color: '#94a3b8', size: 15 });
            }
            else if (e.type === 'hurt') {
                f.flash = { color: '229 72 77', life: 1 };
                haptic(sim.current.phase === 'dead' ? 'buzz' : 'tick');
            }
            else if (e.type === 'blocked') {
                f.flash = { color: '76 201 240', life: 0.8 };
                f.labels.push({ text: 'Blocked', x, y: y - 10, life: 1, color: '#7dd3fc', size: 16 });
            }
        }
        rerender();
    }
    /** You parry: catch the clock up to this moment first, so the timing is exact. */
    function press(dir) {
        if (!running)
            return;
        const now = performance.now();
        if (last.current !== null)
            step(s, Math.min(50, now - last.current));
        last.current = now;
        const before = s.events;
        parry(s, dir);
        show([...before, ...s.events]);
    }
    // The clock: a frame at a time while playing. Effects keep fading even when it's stopped.
    useEffect(() => {
        let raf = 0;
        let prev = null;
        const frame = (now) => {
            const s = sim.current;
            const ms = prev === null ? 0 : Math.min(50, now - prev);
            prev = now;
            if (running && last.current !== null) {
                step(s, Math.min(50, now - last.current));
                show(s.events);
            }
            last.current = now;
            draw(canvas.current, s, fx.current, ms);
            raf = requestAnimationFrame(frame);
        };
        last.current = null;
        raf = requestAnimationFrame(frame);
        return () => cancelAnimationFrame(raf);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [running]);
    // A hidden page pauses the run.
    useEffect(() => {
        const hide = () => {
            if (document.hidden && mode === 'play' && sim.current.phase === 'play')
                setMode('paused');
        };
        document.addEventListener('visibilitychange', hide);
        return () => document.removeEventListener('visibilitychange', hide);
    }, [mode]);
    // The run's over.
    useEffect(() => {
        if (s.phase !== 'dead' || over)
            return;
        const run = { score: s.score, reached: s.parries, seconds: s.t / 1000 };
        const newBest = finishRun('parry', run);
        setOver({ run, newBest });
        setBest(loadBest('parry'));
        setRefresh((n) => n + 1);
    });
    function again() {
        sim.current = newRun(newSeed());
        fx.current = { sparks: [], labels: [], flash: null, swing: 0 };
        setOver(null);
        setMode('play');
    }
    useKeys((e) => {
        if (over)
            return;
        if (mode === 'ready' && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setMode('play');
            return;
        }
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
            if (mode === 'play' && s.phase === 'play')
                setMode('paused');
            else if (mode === 'paused')
                setMode('play');
            return;
        }
        const dir = keyDirection(e.key);
        if (dir !== null && !e.repeat) {
            e.preventDefault();
            press(dir);
        }
    });
    function tap(e) {
        e.preventDefault();
        if (mode === 'ready')
            return setMode('play');
        const box = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - box.left - box.width / 2;
        const y = e.clientY - box.top - box.height / 2;
        press(Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y > 0 ? 2 : 0);
    }
    return (_jsx(ArcadePage, { game: "parry", best: best, refresh: refresh, status: _jsx(RunStatus, { hearts: s.hearts, maxHearts: s.maxHearts, score: s.score, detail: `${s.parries} parried`, extra: _jsxs(_Fragment, { children: [s.guard > 0 && (_jsxs("span", { className: "flex items-center gap-0.5 text-sm font-semibold text-[#0ea5e9]", "aria-label": `${s.guard} shield`, children: [_jsx(Shield, { className: "size-4 fill-current", "aria-hidden": true }), s.guard > 1 && s.guard] })), running || mode === 'paused' ? (_jsx(Button, { variant: "ghost", size: "icon", className: "-my-2", "aria-label": mode === 'paused' ? 'Carry on' : 'Pause', onClick: () => setMode(mode === 'paused' ? 'play' : 'paused'), children: mode === 'paused' ? _jsx(Play, {}) : _jsx(Pause, {}) })) : null] }) }), stage: _jsxs("div", { className: "relative mx-auto aspect-square w-full max-w-[calc(100svh-12rem)] min-w-64", children: [_jsx("canvas", { ref: canvas, className: "block size-full touch-none rounded-2xl shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)] select-none", onPointerDown: tap, "aria-label": "The arena. Parry with the arrow keys, or tap the side an attacker comes from.", role: "img" }), mode === 'ready' && !over && (_jsxs(Overlay, { children: [_jsx("p", { className: "text-lg font-bold text-white", children: "Ready?" }), _jsx("p", { className: "max-w-64 text-center text-sm text-white/80", children: "Parry each attacker just as it reaches the gate in front of you." }), _jsxs(Button, { size: "lg", autoFocus: true, onClick: () => setMode('play'), children: [_jsx(Play, {}), " Start"] })] })), mode === 'paused' && s.phase === 'play' && (_jsxs(Overlay, { children: [_jsx("p", { className: "text-lg font-bold text-white", children: "Paused" }), _jsxs(Button, { size: "lg", autoFocus: true, onClick: () => setMode('play'), children: [_jsx(Play, {}), " Carry on"] })] })), s.phase === 'boon' && (_jsx(BoonPick, { title: `${s.parries} parries! Pick one:`, boons: s.offer.map((id) => ({ id, ...BOONS[id] })), onPick: (id) => {
                        choose(s, id);
                        last.current = null;
                        rerender();
                    } })), over && _jsx(RunOver, { game: "parry", run: over.run, newBest: over.newBest, onAgain: again })] }), howTo: _jsxs(_Fragment, { children: [_jsxs("p", { children: ["Attackers rush you down four lanes. ", _jsx("b", { children: "Parry" }), " each one, in its direction, just as it reaches the ", _jsx("b", { children: "gate" }), " in front of you: the arrow keys (or ", _jsx("kbd", { children: "W" }), " ", _jsx("kbd", { children: "A" }), " ", _jsx("kbd", { children: "S" }), " ", _jsx("kbd", { children: "D" }), "), or tap that side of the arena."] }), _jsxs("p", { children: ["Spot on is ", _jsx("b", { children: "perfect" }), " (25 points), a little off is ", _jsx("b", { children: "good" }), " (10). Every 10 parries in a row adds to your multiplier, up to \u00D75. Parry at nothing and you ", _jsx("b", { children: "stagger" }), " for a moment."] }), _jsxs("p", { children: ["Miss one and you lose a heart. Yellow darts are quick; big purple brutes take two parries. Every 20 parries, pick a boon. ", _jsx("kbd", { children: "Esc" }), " pauses."] })] }) }));
}
/** How far the gates sit from the middle. */
const gateRadius = (size) => size * 0.17;
/** Draws the arena: lanes and gates, the attackers, you, and the effects. */
function draw(el, s, fx, ms) {
    if (!el)
        return;
    const size = el.clientWidth;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (el.width !== Math.round(size * dpr)) {
        el.width = Math.round(size * dpr);
        el.height = Math.round(size * dpr);
    }
    const c = el.getContext('2d');
    if (!c)
        return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mid = size / 2;
    const gate = gateRadius(size);
    const edge = size * 0.5;
    const dt = ms / 1000;
    // The floor.
    const bg = c.createRadialGradient(mid, mid, 0, mid, mid, size * 0.72);
    bg.addColorStop(0, '#1b2a3f');
    bg.addColorStop(1, '#070d16');
    c.fillStyle = bg;
    c.fillRect(0, 0, size, size);
    c.strokeStyle = 'rgb(255 255 255 / 0.05)';
    c.lineWidth = 1;
    for (let r = gate; r < size; r += size * 0.09) {
        c.beginPath();
        c.arc(mid, mid, r, 0, Math.PI * 2);
        c.stroke();
    }
    // The lanes, lit when something's coming, and a gate across each.
    for (let d = 0; d < 4; d++) {
        const [vx, vy] = VEC[d];
        const busy = s.strikes.some((x) => x.dir === d);
        const lane = c.createLinearGradient(mid + vx * gate, mid + vy * gate, mid + vx * edge, mid + vy * edge);
        lane.addColorStop(0, busy ? 'rgb(255 183 3 / 0.22)' : 'rgb(255 255 255 / 0.06)');
        lane.addColorStop(1, 'rgb(255 255 255 / 0)');
        c.fillStyle = lane;
        const w = size * 0.075;
        c.fillRect(vx === 0 ? mid - w : vx > 0 ? mid + gate : 0, vy === 0 ? mid - w : vy > 0 ? mid + gate : 0, vx === 0 ? w * 2 : edge - gate, vy === 0 ? w * 2 : edge - gate);
        // Arrows near the edge show where to tap.
        c.save();
        c.translate(mid + vx * (edge - size * 0.06), mid + vy * (edge - size * 0.06));
        c.rotate(Math.atan2(vy, vx));
        c.fillStyle = 'rgb(255 255 255 / 0.12)';
        c.beginPath();
        c.moveTo(8, 0);
        c.lineTo(-6, -9);
        c.lineTo(-6, 9);
        c.closePath();
        c.fill();
        c.restore();
        // The gate: brighter as the next attacker in this lane nears it.
        const next = s.strikes.filter((x) => x.dir === d).sort((a, b) => a.hitAt - b.hitAt)[0];
        const close = next ? Math.max(0, 1 - Math.abs(next.hitAt - s.t) / (GOOD_MS * 3)) : 0;
        c.strokeStyle = `rgb(255 ${Math.round(255 - 72 * close)} ${Math.round(255 - 252 * close)} / ${0.35 + 0.65 * close})`;
        c.lineWidth = 3 + 3 * close;
        c.lineCap = 'round';
        c.beginPath();
        const gx = mid + vx * gate;
        const gy = mid + vy * gate;
        c.moveTo(gx - vy * size * 0.06, gy - vx * size * 0.06);
        c.lineTo(gx + vy * size * 0.06, gy + vx * size * 0.06);
        c.stroke();
    }
    // The attackers, nearest last so they're on top.
    for (const x of [...s.strikes].sort((a, b) => b.hitAt - a.hitAt)) {
        const [vx, vy] = VEC[x.dir];
        const r = gate + distance(x, s.t) * (edge - gate) + (x.kind === 'brute' ? size * 0.03 : size * 0.02);
        const px = mid + vx * r;
        const py = mid + vy * r;
        c.save();
        c.translate(px, py);
        c.rotate(Math.atan2(-vy, -vx));
        const u = size / 100;
        if (x.kind === 'dart') {
            c.fillStyle = '#facc15';
            c.beginPath();
            c.moveTo(3.5 * u, 0);
            c.lineTo(-3 * u, -2.2 * u);
            c.lineTo(-1.8 * u, 0);
            c.lineTo(-3 * u, 2.2 * u);
            c.closePath();
            c.fill();
            c.strokeStyle = 'rgb(250 204 21 / 0.4)';
            c.lineWidth = 1.2 * u;
            c.beginPath();
            c.moveTo(-3 * u, 0);
            c.lineTo(-9 * u, 0);
            c.stroke();
        }
        else if (x.kind === 'brute') {
            c.fillStyle = '#7c3aed';
            roundRect(c, -4.5 * u, -4.5 * u, 9 * u, 9 * u, 2 * u);
            c.fill();
            c.fillStyle = '#c4b5fd';
            c.beginPath();
            c.moveTo(6.5 * u, 0);
            c.lineTo(4 * u, -2.5 * u);
            c.lineTo(4 * u, 2.5 * u);
            c.closePath();
            c.fill();
            for (let i = 0; i < x.hp; i++) {
                c.fillStyle = '#fde68a';
                c.beginPath();
                c.arc(-1.5 * u, (i - (x.hp - 1) / 2) * 3 * u, 1 * u, 0, Math.PI * 2);
                c.fill();
            }
        }
        else {
            c.fillStyle = '#e5484d';
            c.beginPath();
            c.moveTo(4.5 * u, 0);
            c.lineTo(-2.5 * u, -3.5 * u);
            c.lineTo(-1 * u, 0);
            c.lineTo(-2.5 * u, 3.5 * u);
            c.closePath();
            c.fill();
            c.fillStyle = '#ff9a9e';
            c.beginPath();
            c.arc(-0.6 * u, 0, 1.2 * u, 0, Math.PI * 2);
            c.fill();
        }
        c.restore();
    }
    // You, with your shield toward the way you last parried.
    const staggered = s.t < s.staggeredUntil;
    const u = size / 100;
    c.fillStyle = 'rgb(0 0 0 / 0.35)';
    c.beginPath();
    c.ellipse(mid, mid + 6 * u, 7 * u, 2.5 * u, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = staggered ? '#94a3b8' : '#ffb703';
    c.beginPath();
    c.arc(mid, mid, 6.5 * u, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgb(255 255 255 / 0.4)';
    c.beginPath();
    c.arc(mid - 2 * u, mid - 2 * u, 2 * u, 0, Math.PI * 2);
    c.fill();
    const [fx0, fy0] = VEC[s.facing];
    const reach = 8.5 * u + 2.5 * u * fx.swing;
    c.save();
    c.translate(mid + fx0 * reach, mid + fy0 * reach);
    c.rotate(Math.atan2(fy0, fx0));
    c.fillStyle = s.guard > 0 ? '#38bdf8' : '#e2e8f0';
    roundRect(c, -1.5 * u, -6 * u, 3 * u, 12 * u, 1.5 * u);
    c.fill();
    c.restore();
    fx.swing = Math.max(0, fx.swing - dt * 6);
    if (staggered) {
        c.fillStyle = '#fde68a';
        const a = s.t / 120;
        for (let i = 0; i < 3; i++) {
            c.beginPath();
            c.arc(mid + Math.cos(a + (i * Math.PI * 2) / 3) * 8 * u, mid - 9 * u + Math.sin(a + (i * Math.PI * 2) / 3) * 2 * u, 1.1 * u, 0, Math.PI * 2);
            c.fill();
        }
    }
    // The combo, across the top.
    if (s.combo >= 2) {
        c.textAlign = 'center';
        c.fillStyle = 'rgb(255 255 255 / 0.85)';
        c.font = `700 ${Math.round(size * 0.045)}px Inter, sans-serif`;
        c.fillText(`${s.combo} in a row${multiplier(s.combo) > 1 ? `  ×${multiplier(s.combo)}` : ''}`, mid, size * 0.08);
    }
    // Sparks and words.
    for (const p of fx.sparks) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - dt * 3;
        p.vy *= 1 - dt * 3;
        p.life -= dt * 2.2;
        c.globalAlpha = Math.max(0, p.life);
        c.fillStyle = p.color;
        c.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
    fx.sparks = fx.sparks.filter((p) => p.life > 0);
    c.textAlign = 'center';
    for (const l of fx.labels) {
        l.y -= 30 * dt;
        l.life -= dt * 1.4;
        c.globalAlpha = Math.max(0, Math.min(1, l.life * 2));
        c.font = `800 ${l.size}px Inter, sans-serif`;
        c.lineWidth = 4;
        c.strokeStyle = 'rgb(5 16 26 / 0.8)';
        c.strokeText(l.text, l.x, l.y);
        c.fillStyle = l.color;
        c.fillText(l.text, l.x, l.y);
    }
    fx.labels = fx.labels.filter((l) => l.life > 0);
    c.globalAlpha = 1;
    if (fx.flash) {
        const g = c.createRadialGradient(mid, mid, size * 0.25, mid, mid, size * 0.75);
        g.addColorStop(0, `rgb(${fx.flash.color} / 0)`);
        g.addColorStop(1, `rgb(${fx.flash.color} / ${0.55 * fx.flash.life})`);
        c.fillStyle = g;
        c.fillRect(0, 0, size, size);
        fx.flash.life -= dt * 2.5;
        if (fx.flash.life <= 0)
            fx.flash = null;
    }
}
function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
}
