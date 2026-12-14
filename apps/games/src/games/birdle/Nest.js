import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Birdle's board and keyboard. Every letter sits in an egg: a guessed letter hatches
 * blue in the right spot (`hit`), stays a speckled orange egg if it's in the word
 * elsewhere (`near`), and goes pale if it isn't in the word (`miss`). Speckles and a
 * beak mark the clues too, so they don't rest on color alone.
 */
import { cn } from '@webecke/ui';
import { Delete } from 'lucide-react';
import { LENGTH, TRIES, score } from '../../../shared/birdle';
const SAYS = { hit: 'in the right spot', near: 'in the word, somewhere else', miss: 'not in the word' };
export function Nest({ guesses, answer, typing, shake, reveal }) {
    const rows = Array.from({ length: TRIES }, (_, r) => r);
    return (_jsx("div", { className: "flex flex-col gap-1.5", role: "grid", "aria-label": "Your guesses", children: rows.map((r) => {
            const word = r < guesses.length ? guesses[r] : r === guesses.length ? typing : '';
            const clues = r < guesses.length ? score(word, answer) : null;
            return (_jsx("div", { role: "row", className: cn('flex justify-center gap-1.5', shake && r === guesses.length && 'nudge'), children: Array.from({ length: LENGTH }, (_, i) => {
                    const letter = word[i]?.toUpperCase() ?? '';
                    const clue = clues?.[i];
                    return (_jsxs("span", { role: "gridcell", "aria-label": letter ? `${letter}${clue ? `, ${SAYS[clue]}` : ''}` : 'empty', className: cn('egg relative flex aspect-[5/6] w-[min(3.75rem,16vw,6svh)] items-center justify-center text-2xl font-bold uppercase sm:text-3xl', clue ? `egg-${clue}` : letter ? 'egg-typed' : 'egg-empty', clue && r === reveal && 'hatch', letter && !clue && 'pop'), style: clue && r === reveal ? { animationDelay: `${i * 0.18}s` } : undefined, children: [clue === 'hit' && _jsx("span", { className: "egg-beak", "aria-hidden": true }), _jsx("span", { className: "relative", children: letter })] }, i));
                }) }, r));
        }) }));
}
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
export function Keys({ clues, onKey, disabled }) {
    return (_jsx("div", { className: "flex flex-col gap-1.5 select-none", "aria-label": "Keyboard", children: ROWS.map((row, r) => (_jsxs("div", { className: "flex justify-center gap-1", children: [r === 2 && (_jsx("button", { type: "button", disabled: disabled, onClick: () => onKey('enter'), className: "key key-wide", children: "Enter" })), [...row].map((k) => (_jsx("button", { type: "button", disabled: disabled, onClick: () => onKey(k), "aria-label": `${k.toUpperCase()}${clues[k] ? `, ${SAYS[clues[k]]}` : ''}`, className: cn('key', clues[k] && `key-${clues[k]}`), children: k }, k))), r === 2 && (_jsx("button", { type: "button", disabled: disabled, onClick: () => onKey('back'), className: "key key-wide", "aria-label": "Delete a letter", children: _jsx(Delete, { className: "size-5" }) }))] }, row))) }));
}
