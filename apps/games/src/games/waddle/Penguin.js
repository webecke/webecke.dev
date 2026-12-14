import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The penguin, drawn with plain shapes so it stays sharp at any size. Its mood shows
 * what's going on: calm on the board, cross when it's breaking a rule, happy when the
 * puzzle is solved.
 */
import { cn } from '@webecke/ui';
const INK = '#1b2742';
const ORANGE = '#f59e0b';
export function Penguin({ className, title, mood = 'calm' }) {
    return (_jsxs("svg", { viewBox: "0 0 100 100", className: cn('block overflow-visible', className), role: title ? 'img' : undefined, "aria-hidden": title ? undefined : true, children: [title && _jsx("title", { children: title }), _jsx("ellipse", { cx: "50", cy: "95", rx: "24", ry: "3.5", fill: "#000", opacity: "0.13" }), _jsx("path", { d: "M26 92c0-5 5-8 11-8s10 3 10 7c0 2-2 3-4 3H29c-2 0-3-1-3-2z", fill: ORANGE }), _jsx("path", { d: "M74 92c0-5-5-8-11-8s-10 3-10 7c0 2 2 3 4 3h14c2 0 3-1 3-2z", fill: ORANGE }), _jsxs("g", { fill: INK, children: [_jsx("ellipse", { cx: "20", cy: "60", rx: "7.5", ry: "19", transform: `rotate(${mood === 'happy' ? 48 : 16} 24 48)` }), _jsx("ellipse", { cx: "80", cy: "60", rx: "7.5", ry: "19", transform: `rotate(${mood === 'happy' ? -48 : -16} 76 48)` })] }), _jsx("path", { d: "M50 14c-19 0-31 16-31 38 0 22 11 38 31 38s31-16 31-38C81 30 69 14 50 14z", fill: INK }), _jsx("ellipse", { cx: "37", cy: "30", rx: "7", ry: "10", fill: "#fff", opacity: "0.1", transform: "rotate(-25 37 30)" }), _jsx("path", { d: "M48 15c-1-5 2-8 6-8-3 2-3 5-1 8z", fill: INK }), _jsx("path", { d: "M50 29c-6-6-20-5-20 8 0 4 2 7 3 9-2 5-3 10-3 15 0 15 9 24 20 24s20-9 20-24c0-5-1-10-3-15 1-2 3-5 3-9 0-13-14-14-20-8z", fill: "#fbfdff" }), _jsx("path", { d: "M33 64c2 12 9 19 17 19s15-7 17-19c-4 6-10 9-17 9s-13-3-17-9z", fill: "#dfe9f3" }), mood === 'happy' ? (_jsxs("g", { fill: "none", stroke: INK, strokeWidth: "3.2", strokeLinecap: "round", children: [_jsx("path", { d: "M36 42q4-5 8 0" }), _jsx("path", { d: "M56 42q4-5 8 0" })] })) : (_jsxs("g", { children: [_jsx("ellipse", { cx: "41", cy: "42", rx: "4.2", ry: "5", fill: INK }), _jsx("ellipse", { cx: "59", cy: "42", rx: "4.2", ry: "5", fill: INK }), _jsx("circle", { cx: "42.6", cy: "40", r: "1.6", fill: "#fff" }), _jsx("circle", { cx: "60.6", cy: "40", r: "1.6", fill: "#fff" })] })), mood === 'cross' && (_jsxs("g", { stroke: INK, strokeWidth: "3", strokeLinecap: "round", children: [_jsx("path", { d: "M35 33l10 4" }), _jsx("path", { d: "M65 33l-10 4" })] })), _jsx("circle", { cx: "34", cy: "51", r: "3.6", fill: "#fb8fa4", opacity: mood === 'cross' ? 0.95 : 0.6 }), _jsx("circle", { cx: "66", cy: "51", r: "3.6", fill: "#fb8fa4", opacity: mood === 'cross' ? 0.95 : 0.6 }), mood === 'happy' ? (_jsx("path", { d: "M43.5 48h13q-1 9-6.5 9t-6.5-9z", fill: ORANGE })) : (_jsx("path", { d: "M44 48.5q6-3 12 0l-4.6 6.3q-1.4 1.6-2.8 0z", fill: ORANGE }))] }));
}
/** The "no penguin here" mark. */
export function Mark({ className }) {
    return (_jsx("svg", { viewBox: "0 0 10 10", className: cn('block', className), "aria-hidden": true, children: _jsx("path", { d: "M3 3l4 4M7 3l-4 4", stroke: "currentColor", strokeWidth: "1.5", strokeLinecap: "round" }) }));
}
