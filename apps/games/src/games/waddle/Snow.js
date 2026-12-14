import { jsx as _jsx } from "react/jsx-runtime";
/** A flurry of snow over the page that falls once, for a solved puzzle. */
import { useMemo } from 'react';
export function Snow({ count = 40 }) {
    const flakes = useMemo(() => Array.from({ length: count }, () => ({
        left: `${Math.random() * 100}%`,
        size: 4 + Math.random() * 7,
        duration: 2.4 + Math.random() * 2.4,
        delay: Math.random() * 1.2,
        drift: `${(Math.random() - 0.5) * 80}px`,
    })), [count]);
    return (_jsx("div", { className: "pointer-events-none fixed inset-0 z-50 overflow-hidden", "aria-hidden": true, children: flakes.map((f, i) => (_jsx("span", { className: "snowflake", style: { left: f.left, width: f.size, height: f.size, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s`, '--drift': f.drift } }, i))) }));
}
