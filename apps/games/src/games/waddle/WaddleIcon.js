import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Waddles on the games list: a little board in the sea with a penguin on it. */
import { cn } from '@webecke/ui';
import { Penguin } from './Penguin';
import { slab } from './slab';
// Four floes on a 3×3 board: pink, green, yellow and blue.
const REGIONS = [0, 0, 3, 5, 2, 3, 5, 5, 3];
export function WaddleIcon({ className }) {
    return (_jsxs("div", { className: cn('ice-board ice-small relative rounded-2xl p-1', className), "aria-hidden": true, children: [_jsx("div", { className: "relative grid size-full grid-cols-3 grid-rows-3", children: REGIONS.map((_, i) => {
                    const ice = slab(REGIONS, 3, i);
                    return (_jsx("span", { className: "relative", children: _jsx("span", { className: ice.className, style: ice.style }) }, i));
                }) }), _jsx(Penguin, { className: "absolute inset-[18%]" })] }));
}
