import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The games app's own look: a carnival. The big-top tent is the app's mark (header, games
 * list, icon.svg draws the same); bunting strings across the games list. Each game can
 * have its own look on its own pages (see `theme` in src/games/index.ts).
 */
import { cn } from '@webecke/ui';
const RED = '#c8102e';
const CREAM = '#fff3e0';
const STRIPES = 8;
/** A striped big-top tent with a flag. Decorative: the words next to it say what it is. */
export function Tent({ className }) {
    // The roof: wedges from the peak to the eaves, red and cream in turn.
    const roof = Array.from({ length: STRIPES }, (_, i) => {
        const x0 = 6 + i * 11;
        return _jsx("path", { d: `M50 14 L${x0} 50 L${x0 + 11} 50 Z`, fill: i % 2 ? CREAM : RED }, i);
    });
    // Scallops under the eaves.
    const scallops = Array.from({ length: STRIPES }, (_, i) => {
        const x0 = 6 + i * 11;
        return _jsx("path", { d: `M${x0} 50 a5.5 5.5 0 0 0 11 0 Z`, fill: i % 2 ? RED : CREAM }, i);
    });
    // The walls: upright stripes.
    const walls = Array.from({ length: 6 }, (_, i) => _jsx("rect", { x: 14 + i * 12, y: 50, width: 12, height: 36, fill: i % 2 ? CREAM : RED }, i));
    return (_jsxs("svg", { viewBox: "0 0 100 100", className: className, "aria-hidden": true, children: [_jsx("path", { d: "M50 14V3", stroke: "#3b1d2a", strokeWidth: "2.5", strokeLinecap: "round" }), _jsx("path", { d: "M50 3l14 4.5L50 12z", fill: "#13a89e" }), walls, roof, scallops, _jsx("path", { d: "M38 86Q50 58 62 86z", fill: "#3b0d1a" }), _jsx("path", { d: "M8 86h84", stroke: "#3b1d2a", strokeWidth: "3", strokeLinecap: "round", opacity: "0.35" })] }));
}
const FLAGS = ['#c8102e', '#ffc233', '#13a89e', '#fff3e0', '#7b4fd6'];
/** A string of pennant flags, for across the top of a card. */
export function Bunting({ className, flags = 14 }) {
    const w = 100 / flags;
    return (_jsxs("svg", { viewBox: "0 0 100 10", preserveAspectRatio: "none", className: cn('block w-full', className), "aria-hidden": true, children: [_jsx("path", { d: "M0 1.2Q50 4.5 100 1.2", stroke: "#3b1d2a", strokeWidth: "0.35", fill: "none", opacity: "0.5", vectorEffect: "non-scaling-stroke" }), Array.from({ length: flags }, (_, i) => {
                const x = i * w;
                // Follow the string's sag.
                const sag = (t) => 1.2 + 3.3 * (1 - (2 * t - 1) ** 2);
                const y0 = sag(x / 100);
                const y1 = sag((x + w) / 100);
                const tip = sag((x + w / 2) / 100) + 6;
                return _jsx("path", { d: `M${x + w * 0.08} ${y0} L${x + w * 0.92} ${y1} L${x + w / 2} ${tip} Z`, fill: FLAGS[i % FLAGS.length] }, i);
            })] }));
}
