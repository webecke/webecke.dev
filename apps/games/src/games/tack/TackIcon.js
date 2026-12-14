import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Tack on the games list: a tic-tac-toe board with two X's and an O. */
import { cn } from '@webecke/ui';
export function TackIcon({ className }) {
    return (_jsxs("svg", { viewBox: "0 0 512 512", className: cn('rounded-2xl', className), "aria-hidden": true, children: [_jsx("rect", { width: "512", height: "512", fill: "#0f5c4c" }), _jsxs("g", { fill: "#ffffff", opacity: "0.85", children: [_jsx("rect", { x: "196", y: "116", width: "24", height: "280", rx: "12" }), _jsx("rect", { x: "292", y: "116", width: "24", height: "280", rx: "12" }), _jsx("rect", { x: "116", y: "196", width: "280", height: "24", rx: "12" }), _jsx("rect", { x: "116", y: "292", width: "280", height: "24", rx: "12" })] }), _jsxs("g", { stroke: "#ffb703", strokeWidth: "26", strokeLinecap: "round", children: [_jsx("path", { d: "M134 134l42 42M176 134l-42 42" }), _jsx("path", { d: "M336 336l42 42M378 336l-42 42" })] }), _jsx("circle", { cx: "256", cy: "256", r: "26", fill: "none", stroke: "#ffffff", strokeWidth: "24" })] }));
}
