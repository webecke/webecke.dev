import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Spellweave's pictures: the five gems (each its own shape as well as its own color, so
 * they tell apart without color), the hex stone, the spells' shapes for how to play, and
 * the icon on the games list.
 */
import { cn } from '@webecke/ui';
/** Each gem's color: the fill, a lighter top and a darker edge. */
export const GEM_COLORS = [
    { fill: '#ff5a36', light: '#ffb199', dark: '#a8240c' }, // Flame
    { fill: '#2f9bff', light: '#a6d4ff', dark: '#0d4f99' }, // Tide
    { fill: '#ffc93c', light: '#fff0b3', dark: '#b07800' }, // Spark
    { fill: '#3fcf6a', light: '#b5f5c6', dark: '#167a35' }, // Leaf
    { fill: '#b07cff', light: '#e3d0ff', dark: '#5b2bb0' }, // Dusk
];
/** The shape of each gem, in a 100 × 100 box. */
const GEM_SHAPES = [
    // Flame: a flame with a curl at the tip.
    'M50 8C58 26 80 38 80 62A30 30 0 0 1 20 62C20 46 30 38 36 28C38 40 44 46 50 46C46 32 46 20 50 8Z',
    // Tide: a drop.
    'M50 8C64 30 82 46 82 64A32 32 0 0 1 18 64C18 46 36 30 50 8Z',
    // Spark: a four-pointed star.
    'M50 6L61 39L94 50L61 61L50 94L39 61L6 50L39 39Z',
    // Leaf: a leaf on a slant.
    'M18 82C14 50 34 18 84 14C86 60 58 86 18 82Z',
    // Dusk: a crescent moon.
    'M62 10A40 40 0 1 0 90 64A32 32 0 1 1 62 10Z',
];
export function GemArt({ color, className }) {
    const c = GEM_COLORS[color];
    const id = `wg${color}`;
    return (_jsxs("svg", { viewBox: "0 0 100 100", className: className, "aria-hidden": true, children: [_jsx("defs", { children: _jsxs("linearGradient", { id: id, x1: "0", y1: "0", x2: "0.4", y2: "1", children: [_jsx("stop", { offset: "0", stopColor: c.light }), _jsx("stop", { offset: "0.45", stopColor: c.fill }), _jsx("stop", { offset: "1", stopColor: c.dark })] }) }), _jsx("path", { d: GEM_SHAPES[color], fill: `url(#${id})`, stroke: c.dark, strokeWidth: "4", strokeLinejoin: "round" }), _jsx("ellipse", { cx: "40", cy: "40", rx: "9", ry: "6", fill: "#fff", opacity: "0.55", transform: "rotate(-30 40 40)" })] }));
}
/** A hex stone. Thick ones (two cracks to break) wear a second, gold ring. */
export function HexArt({ hp, className }) {
    return (_jsxs("svg", { viewBox: "0 0 100 100", className: className, "aria-hidden": true, children: [_jsx("rect", { x: "7", y: "7", width: "86", height: "86", rx: "18", fill: "#2a1631", stroke: hp > 1 ? '#d9a441' : '#6d2a7f', strokeWidth: hp > 1 ? 7 : 5 }), _jsx("rect", { x: "16", y: "16", width: "68", height: "68", rx: "12", fill: "#1c0e22" }), _jsxs("g", { fill: "none", stroke: "#ff4fd8", strokeWidth: "5", strokeLinecap: "round", opacity: "0.9", children: [_jsx("path", { d: "M30 50Q50 28 70 50Q50 72 30 50Z" }), _jsx("circle", { cx: "50", cy: "50", r: "6", fill: "#ff4fd8" }), _jsx("path", { d: "M50 22V30M50 70V78M24 50H18M82 50H76" })] }), hp > 1 && _jsx("rect", { x: "2", y: "2", width: "96", height: "96", rx: "22", fill: "none", stroke: "#d9a441", strokeWidth: "2", opacity: "0.7" })] }));
}
/** A spell's shape as dots on a little grid, for how to play. */
export function SpellShape({ spell, color, className }) {
    const cells = {
        fire: [
            [0, 1],
            [1, 1],
            [2, 1],
            [3, 1],
        ],
        inferno: [
            [0, 1],
            [1, 1],
            [2, 1],
            [3, 1],
            [4, 1],
        ],
        frost: [
            [0, 0],
            [0, 1],
            [0, 2],
            [1, 2],
            [2, 2],
        ],
        storm: [
            [0, 0],
            [1, 0],
            [2, 0],
            [1, 1],
            [1, 2],
        ],
        ward: [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1],
        ],
    }[spell];
    return (_jsxs("svg", { viewBox: "0 0 50 30", className: className, "aria-hidden": true, children: [Array.from({ length: 15 }, (_, n) => (_jsx("circle", { cx: 5 + (n % 5) * 10, cy: 5 + Math.floor(n / 5) * 10, r: "2", fill: "currentColor", opacity: "0.25" }, n))), cells.map(([x, y]) => (_jsx("circle", { cx: 5 + x * 10, cy: 5 + y * 10, r: "4.2", fill: GEM_COLORS[color].fill, stroke: GEM_COLORS[color].dark, strokeWidth: "1" }, `${x},${y}`)))] }));
}
/** Spellweave on the games list: gems in a row over an open spellbook, a hex stone below. */
export function WeaveIcon({ className }) {
    return (_jsxs("svg", { viewBox: "0 0 512 512", className: cn('rounded-2xl', className), "aria-hidden": true, children: [_jsx("rect", { width: "512", height: "512", fill: "#0f2a22" }), _jsx("circle", { cx: "256", cy: "230", r: "190", fill: "#f2c14e", opacity: "0.12" }), _jsx("path", { d: "M64 360Q160 320 256 360Q352 320 448 360V420Q352 380 256 420Q160 380 64 420Z", fill: "#e9dfc4" }), _jsx("path", { d: "M256 360V420", stroke: "#b9a77a", strokeWidth: "8" }), _jsx("g", { transform: "translate(76 120) scale(1.2)", children: _jsx("path", { d: GEM_SHAPES[0], fill: GEM_COLORS[0].fill, stroke: GEM_COLORS[0].dark, strokeWidth: "5" }) }), _jsx("g", { transform: "translate(196 92) scale(1.2)", children: _jsx("path", { d: GEM_SHAPES[2], fill: GEM_COLORS[2].fill, stroke: GEM_COLORS[2].dark, strokeWidth: "5" }) }), _jsx("g", { transform: "translate(316 120) scale(1.2)", children: _jsx("path", { d: GEM_SHAPES[1], fill: GEM_COLORS[1].fill, stroke: GEM_COLORS[1].dark, strokeWidth: "5" }) }), _jsx("path", { d: "M96 230H416", stroke: "#f2c14e", strokeWidth: "10", strokeLinecap: "round", opacity: "0.8" })] }));
}
