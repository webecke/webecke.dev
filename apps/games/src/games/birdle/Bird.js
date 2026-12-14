import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/** Birdle's bird: a round little chick, and the icon on the games list. */
import { cn } from '@webecke/ui';
export function Bird({ className, happy = false }) {
    return (_jsxs("svg", { viewBox: "0 0 64 64", className: className, "aria-hidden": true, children: [_jsx("path", { d: "M10 36 2 30l2 10z", fill: "#e07b00" }), _jsx("path", { d: "M26 54v5m-3 0h6m7-5v5m-3 0h6", stroke: "#e07b00", strokeWidth: "2.5", strokeLinecap: "round" }), _jsx("ellipse", { cx: "32", cy: "36", rx: "22", ry: "20", fill: "#ffb703" }), _jsx("ellipse", { cx: "35", cy: "42", rx: "13", ry: "11", fill: "#ffe08a" }), _jsx("path", { d: "M14 36c4-8 14-9 18-3-4 9-13 10-18 3z", fill: "#f59e0b" }), _jsx("path", { d: "M30 17c-2-6 2-9 5-8-3 2-2 5 0 8z", fill: "#f59e0b" }), happy ? (_jsx("path", { d: "M39 27q3-4 6 0", stroke: "#1f2937", strokeWidth: "2.5", fill: "none", strokeLinecap: "round" })) : (_jsxs(_Fragment, { children: [_jsx("circle", { cx: "42", cy: "28", r: "3.6", fill: "#1f2937" }), _jsx("circle", { cx: "43.2", cy: "26.8", r: "1.2", fill: "#fff" })] })), _jsx("path", { d: "M50 30l10 3-10 4z", fill: "#e85d04" }), _jsx("circle", { cx: "44", cy: "36", r: "3", fill: "#fb7185", opacity: "0.45" })] }));
}
/** Birdle on the games list: a row of eggs on the sea-blue board, and the bird on top. */
export function BirdleIcon({ className }) {
    return (_jsxs("div", { className: cn('scene-sky relative flex flex-col items-center justify-end gap-0.5 overflow-hidden rounded-2xl p-1.5 shadow-sm', className), "aria-hidden": true, children: [_jsx(Bird, { className: "w-[66%]" }), _jsxs("div", { className: "flex w-full justify-center gap-[6%]", children: [_jsx("span", { className: "egg egg-hit aspect-[4/5] w-[27%]" }), _jsx("span", { className: "egg egg-near aspect-[4/5] w-[27%]" }), _jsx("span", { className: "egg egg-miss aspect-[4/5] w-[27%]" })] })] }));
}
