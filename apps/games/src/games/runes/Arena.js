import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Rune Duel's arena: every wizard's card (health, mana, chills, whether they've picked),
 * the round going off (each wizard's rune flares over their card and the hits land), your
 * hand of runes and Cast, and what happened each round. Works for 2 to 4 wizards: a duel
 * puts your foe across from you; a melee lays everyone out in a grid.
 */
import { Button, cn } from '@webecke/ui';
import { Check, Droplet, Heart, Hourglass, Skull, Snowflake, Sparkles, Timer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MAX_HP, MAX_MANA, RUNES, RUNE_IDS, canCast } from '../../../shared/runes';
import { SeatFace } from '../../table/parts';
import { RUNE_COLORS, RuneGlyph, Sigil } from './art';
/** How long a round's reveal stays on the cards. */
const REVEAL_MS = 2600;
/** `fresh`: play the last round's reveal as soon as it shows (after passing the phone round). */
export function Arena({ t, onCast, stamp, fresh }) {
    const v = t.state;
    const you = t.you;
    const me = you !== null ? v.wizards[you] : null;
    const [rune, setRune] = useState(null);
    const [target, setTarget] = useState(null);
    const reveal = useReveal(v.log, !!fresh);
    const foes = useMemo(() => v.wizards.flatMap((w, i) => (i !== you && w.fell === null ? [i] : [])), [v.wizards, you]);
    // A new round: start the pick afresh.
    useEffect(() => {
        setRune(null);
        setTarget(null);
    }, [v.round]);
    // One foe left: every attack is at them.
    const aim = rune && RUNES[rune].attack ? (foes.length === 1 ? foes[0] : target) : null;
    const picking = !!onCast && !!me && me.fell === null && !v.yourPick && !v.places;
    const ready = !!rune && (!RUNES[rune].attack || aim !== null);
    const order = useMemo(() => {
        // You at the bottom in a duel; in a melee, you first.
        const all = v.wizards.map((_, i) => i);
        if (you === null)
            return all;
        return v.wizards.length === 2 ? [1 - you, you] : [you, ...all.filter((i) => i !== you)];
    }, [v.wizards, you]);
    const choosingTarget = picking && rune !== null && RUNES[rune].attack && foes.length > 1;
    return (_jsxs("div", { className: "grid gap-4 lg:grid-cols-[1fr_20rem]", children: [_jsxs("div", { className: "flex flex-col gap-4", children: [_jsxs("div", { className: "relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_center,var(--arena-glow),transparent_70%)] p-3 sm:p-5", children: [_jsx(Sigil, { className: "text-primary/15 absolute top-1/2 left-1/2 size-[130%] max-w-[46rem] -translate-x-1/2 -translate-y-1/2 sm:size-[90%]" }), _jsxs("div", { className: "relative flex items-center justify-between gap-2 pb-3", children: [_jsx("span", { className: "font-heading text-lg font-bold", children: v.places ? 'The duel is over' : `Round ${v.round}` }), _jsx(RoundClock, { timeLeft: v.timeLeft, stamp: stamp })] }), _jsx("div", { className: cn('relative grid gap-3', v.wizards.length === 2 ? 'grid-cols-1' : 'grid-cols-2'), children: order.map((i) => (_jsx(WizardCard, { w: v.wizards[i], seat: t.seats[i], you: i === you, reveal: reveal, index: i, seats: t.seats, targetable: choosingTarget && foes.includes(i), targeted: choosingTarget && target === i, onTarget: () => setTarget(i), duel: v.wizards.length === 2 }, i))) })] }), picking && (_jsxs("section", { className: "bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-3 sm:p-4", "aria-label": "Your runes", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("h3", { className: "flex-1 text-lg font-bold", children: "Pick your rune" }), _jsxs("span", { className: "text-muted-foreground flex items-center gap-1 text-sm", children: [_jsx(Droplet, { className: "size-4 text-(--mana)" }), " ", me.mana, " mana"] })] }), _jsx("div", { className: "grid grid-cols-2 gap-2 sm:grid-cols-4", children: RUNE_IDS.map((r) => (_jsx(RuneCard, { rune: r, picked: rune === r, disabled: !canCast(me, r), onPick: () => (setRune(r), setTarget(null)) }, r))) }), choosingTarget && _jsx("p", { className: "text-primary font-semibold", children: target === null ? 'Now tap a wizard to aim at.' : `Aimed at ${t.seats[target].name}.` }), _jsxs(Button, { size: "lg", disabled: !ready, onClick: () => rune && onCast({ rune, target: RUNES[rune].attack ? aim : null }), children: [_jsx(Sparkles, {}), rune ? `Cast ${RUNES[rune].name}${aim !== null ? ` at ${t.seats[aim].name}` : ''}` : 'Pick a rune'] })] })), !picking && me && me.fell === null && v.yourPick && !v.places && (_jsxs("section", { className: "bg-card shadow-card flex items-center gap-3 rounded-2xl border p-4", children: [_jsx(RuneGlyph, { rune: v.yourPick.rune, className: "size-12 shrink-0" }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsxs("p", { className: "font-bold", children: [RUNES[v.yourPick.rune].name, v.yourPick.target !== null && ` at ${t.seats[v.yourPick.target].name}`, ", ready."] }), _jsxs("p", { className: "text-muted-foreground flex items-center gap-1 text-sm", children: [_jsx(Hourglass, { className: "size-4" }), " Waiting for ", waitingFor(t), "\u2026"] })] })] })), me && me.fell !== null && !v.places && _jsx("p", { className: "text-muted-foreground text-center", children: "You\u2019re out. Watch the rest fight it out." })] }), _jsx(History, { log: v.log, seats: t.seats })] }));
}
function waitingFor(t) {
    const names = t.seats.filter((s, i) => i !== t.you && s.toAct).map((s) => s.name);
    return names.length ? names.join(', ') : 'the round to go off';
}
/** The last round, shown on the cards for a moment after it goes off. */
function useReveal(log, fresh) {
    const last = log.at(-1) ?? null;
    const seen = useRef(fresh ? log.length - 1 : log.length);
    const [shown, setShown] = useState(null);
    useEffect(() => {
        // Only a round that goes off while the page is open plays; one already played on load doesn't.
        if (log.length > seen.current && last) {
            setShown(last);
            const t = setTimeout(() => setShown(null), REVEAL_MS);
            seen.current = log.length;
            return () => clearTimeout(t);
        }
        seen.current = log.length;
    }, [log.length, last]);
    return shown;
}
function WizardCard({ w, seat, you, reveal, index, seats, targetable, targeted, onTarget, duel, }) {
    const cast = reveal?.cast[index] ?? null;
    const taken = reveal ? reveal.hits.filter((h) => (h.how === 'reflected' ? h.from : h.to) === index) : [];
    const damage = taken.reduce((a, h) => a + h.damage, 0) + (reveal && cast ? reveal.decay : 0);
    const healed = reveal?.healed[index] ?? 0;
    const blocked = reveal?.hits.some((h) => h.to === index && (h.how === 'blocked' || h.how === 'reflected'));
    const out = w.fell !== null;
    const Tag = targetable ? 'button' : 'div';
    return (_jsxs(Tag, { ...(targetable ? { type: 'button', onClick: onTarget, 'aria-pressed': targeted, 'aria-label': `Aim at ${seat.name}` } : {}), className: cn('bg-card/90 relative flex flex-col gap-2 rounded-2xl border p-3 text-left backdrop-blur transition', you && 'border-primary/60', out && 'opacity-55 grayscale', targetable && 'focus-visible:ring-ring hover:border-primary cursor-pointer focus-visible:ring-2 focus-visible:outline-none active:scale-[0.99]', targeted && 'border-primary ring-primary ring-2', damage > 0 && 'jolt', duel && 'sm:p-4'), children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx(SeatFace, { seat: seat, className: cn(duel ? 'size-12 sm:size-14' : 'size-10') }), _jsxs("div", { className: "flex min-w-0 flex-1 flex-col", children: [_jsxs("span", { className: "flex items-center gap-1.5 font-bold", children: [_jsx("span", { className: "truncate", children: seat.name }), you && _jsx("span", { className: "text-muted-foreground text-xs font-normal", children: "(you)" })] }), _jsxs("span", { className: "text-muted-foreground flex items-center gap-2 text-sm", children: [out ? (_jsxs("span", { className: "flex items-center gap-1", children: [_jsx(Skull, { className: "size-4" }), " Out in round ", w.fell] })) : seat.place ? null : w.picked ? (_jsxs("span", { className: "text-primary flex items-center gap-1 font-semibold", children: [_jsx(Check, { className: "size-4" }), " Ready"] })) : (_jsxs("span", { className: "flex items-center gap-1", children: [_jsx(Hourglass, { className: "size-4" }), " Choosing\u2026"] })), w.chill > 0 && !out && (_jsxs("span", { className: "flex items-center gap-1 text-(--frost)", title: "Chilled: 2 less mana next round", children: [_jsx(Snowflake, { className: "size-4" }), " Chilled"] }))] })] }), cast && (_jsxs("span", { className: "flare relative flex shrink-0 flex-col items-center", "aria-label": `Cast ${RUNES[cast].name}`, children: [_jsx(RuneGlyph, { rune: cast, className: duel ? 'size-14' : 'size-11' }), _jsx("span", { className: "text-xs font-bold", style: { color: RUNE_COLORS[cast] }, children: RUNES[cast].name })] }, reveal.round))] }), _jsx(Bar, { value: w.hp, max: MAX_HP, label: "Health", icon: _jsx(Heart, { className: "size-4 text-(--hp)" }), className: "bg-(--hp)" }), _jsx(Pips, { value: w.mana }), reveal && (damage > 0 || healed > 0 || blocked) && (_jsxs("span", { className: "float-up pointer-events-none absolute top-2 right-3 flex flex-col items-end text-xl font-black drop-shadow", children: [damage > 0 && _jsxs("span", { className: "text-(--hp)", children: ["\u2212", damage] }), healed > 0 && _jsxs("span", { className: "text-(--mend)", children: ["+", healed] }), blocked && damage === 0 && _jsx("span", { className: "text-(--ward)", children: "Blocked!" })] }, `n${reveal.round}`)), reveal && taken.length > 0 && (_jsx("ul", { className: "text-muted-foreground text-xs", children: taken.map((h, k) => (_jsxs("li", { children: [h.how === 'reflected' ? 'Own Storm thrown back' : `${RUNES[h.rune].name} from ${seats[h.from].name}`, h.how === 'broke' ? ', ward broken' : '', ": ", h.damage] }, k))) }))] }));
}
function Bar({ value, max, label, icon, className }) {
    return (_jsxs("div", { className: "flex items-center gap-2", role: "meter", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": max, "aria-valuenow": value, children: [icon, _jsx("span", { className: "bg-muted relative h-3 flex-1 overflow-hidden rounded-full", children: _jsx("span", { className: cn('absolute inset-y-0 left-0 rounded-full transition-[width] duration-700', className), style: { width: `${(value / max) * 100}%` } }) }), _jsxs("span", { className: "w-12 text-right text-sm font-bold tabular-nums", children: [value, "/", max] })] }));
}
function Pips({ value }) {
    return (_jsxs("div", { className: "flex items-center gap-2", role: "meter", "aria-label": "Mana", "aria-valuemin": 0, "aria-valuemax": MAX_MANA, "aria-valuenow": value, children: [_jsx(Droplet, { className: "size-4 text-(--mana)" }), _jsx("span", { className: "flex flex-1 gap-1", children: Array.from({ length: MAX_MANA }, (_, i) => (_jsx("span", { className: cn('h-2.5 flex-1 rounded-full transition-colors duration-500', i < value ? 'bg-(--mana)' : 'bg-muted') }, i))) }), _jsx("span", { className: "w-12 text-right text-sm font-bold tabular-nums", children: value })] }));
}
function RuneCard({ rune, picked, disabled, onPick }) {
    const r = RUNES[rune];
    return (_jsxs("button", { type: "button", onClick: onPick, disabled: disabled, "aria-pressed": picked, className: cn('bg-muted/40 focus-visible:ring-ring relative flex min-h-24 flex-col items-start gap-1 rounded-xl border p-2 text-left transition focus-visible:ring-2 focus-visible:outline-none active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35', picked && 'ring-2'), style: picked ? { borderColor: RUNE_COLORS[rune], boxShadow: `0 0 18px -4px ${RUNE_COLORS[rune]}`, ['--tw-ring-color']: RUNE_COLORS[rune] } : undefined, children: [_jsxs("span", { className: "flex w-full items-center gap-2", children: [_jsx(RuneGlyph, { rune: rune, className: "size-8 shrink-0" }), _jsx("span", { className: "flex-1 font-bold", children: r.name }), _jsxs("span", { className: "flex items-center gap-0.5 text-sm font-bold text-(--mana)", "aria-label": `${r.cost} mana`, children: [r.cost, _jsx(Droplet, { className: "size-3.5" })] })] }), _jsx("span", { className: "text-muted-foreground text-xs leading-snug", children: r.text })] }));
}
/** The round's clock, counting down on the phone from what the table said was left. */
function RoundClock({ timeLeft, stamp }) {
    const [now, setNow] = useState(() => Date.now());
    const got = useRef({ stamp, at: Date.now() });
    if (got.current.stamp !== stamp)
        got.current = { stamp, at: Date.now() };
    useEffect(() => {
        if (timeLeft === null)
            return;
        const id = setInterval(() => setNow(Date.now()), 250);
        return () => clearInterval(id);
    }, [timeLeft, stamp]);
    if (timeLeft === null)
        return null;
    const secs = Math.max(0, Math.ceil((got.current.at + timeLeft - now) / 1000));
    return (_jsxs("span", { className: cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', secs <= 5 && 'text-(--hp)'), role: "timer", "aria-label": `${secs} seconds left`, children: [_jsx(Timer, { className: "size-4" }), " ", secs, "s"] }));
}
/** Every round so far, newest first, in words. */
function History({ log, seats }) {
    const name = (i) => seats[i]?.name ?? '?';
    return (_jsxs("section", { className: "bg-card shadow-card flex max-h-[32rem] flex-col gap-2 overflow-y-auto rounded-2xl border p-4", "aria-label": "What happened", children: [_jsx("h3", { className: "text-lg font-bold", children: seats.length > 2 ? 'The fight so far' : 'The duel so far' }), log.length === 0 && _jsx("p", { className: "text-muted-foreground text-sm", children: "Nothing yet. Every wizard picks a rune in secret; they all go off at once." }), _jsx("ol", { className: "flex flex-col gap-3", children: [...log].reverse().map((l) => (_jsxs("li", { className: "flex flex-col gap-1 text-sm", children: [_jsxs("span", { className: "text-muted-foreground font-semibold", children: ["Round ", l.round] }), _jsx("span", { className: "flex flex-wrap gap-1.5", children: l.cast.map((r, i) => r ? (_jsxs("span", { className: "bg-muted inline-flex items-center gap-1 rounded-full py-0.5 pr-2 pl-1", children: [_jsx(RuneGlyph, { rune: r, className: "size-5" }), name(i), RUNES[r].attack && l.picks[i].target !== null && _jsxs("span", { className: "text-muted-foreground", children: ["\u2192 ", name(l.picks[i].target)] })] }, i)) : null) }), _jsxs("ul", { className: "text-muted-foreground", children: [l.hits.map((h, k) => (_jsx("li", { children: hitLine(h, name) }, k))), l.healed.map((x, i) => (x > 0 ? _jsxs("li", { children: [name(i), " healed ", x, "."] }, `h${i}`) : null)), l.decay > 0 && _jsxs("li", { children: ["The arena bit everyone for ", l.decay, "."] }), l.fell.map((i) => (_jsxs("li", { className: "text-foreground font-semibold", children: [name(i), " fell."] }, `f${i}`)))] })] }, l.round))) })] }));
}
/** “Ann’s”, or “Your” for the person playing on this phone. */
const whose = (n) => (n === 'You' ? 'Your' : `${n}’s`);
function hitLine(h, name) {
    const what = RUNES[h.rune].name;
    switch (h.how) {
        case 'blocked':
            return `${whose(name(h.to))} Ward blocked ${whose(name(h.from)).replace(/^Your$/, 'your')} ${what}.`;
        case 'broke':
            return `${whose(name(h.from))} Storm broke ${whose(name(h.to)).replace(/^Your$/, 'your')} Ward: ${h.damage}.`;
        case 'reflected':
            return `${whose(name(h.to))} Mirror threw ${whose(name(h.from)).replace(/^Your$/, 'your')} Storm back: ${h.damage} to ${name(h.from)}.`;
        default:
            return `${whose(name(h.from))} ${what} hit ${name(h.to)}: ${h.damage}.`;
    }
}
