import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Pieces Mafia's pages share: the page frame, players, picking someone, the clock, and switches. */
import { Avatar, Button, Container, cn } from '@webecke/ui';
import { ArrowLeft, Check, Crown, Ghost, Mic, MicOff, Timer, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from '../../router';
import { RoleBadge, TeamBadge } from './art';
import { cue, usePref } from './sound';
/** A Mafia page: a back link, a title, and the page, wide on a desktop. */
export function MafiaPage({ title, action, children, back = '/mafia', backLabel = 'Back to Mafia' }) {
    return (_jsxs(Container, { wide: true, className: "flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx(Link, { href: back, "aria-label": backLabel, className: "hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none", children: _jsx(ArrowLeft, { className: "size-5" }) }), _jsx("h2", { className: "min-w-0 flex-1 truncate text-xl font-bold", children: title }), action] }), children] }));
}
/** A row of buttons where one is picked. */
export function Segmented({ label, value, options, onChange, disabled }) {
    return (_jsx("div", { className: "bg-muted flex gap-1 rounded-lg p-1", role: "group", "aria-label": label, children: options.map((o) => (_jsx(Button, { className: "min-w-0 flex-1 px-2", disabled: disabled, variant: value === o.value ? 'default' : 'ghost', "aria-pressed": value === o.value, onClick: () => onChange(o.value), children: o.label }, o.value))) }));
}
/** A player's picture, grey with a ghost once they're dead. */
export function Face({ p, className }) {
    return (_jsxs("span", { className: cn('relative inline-flex shrink-0', className), children: [_jsx(Avatar, { name: p.name, src: p.picture, className: cn('size-full', !p.alive && 'opacity-40 grayscale') }), !p.alive && (_jsx("span", { className: "bg-background absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border", children: _jsx(Ghost, { className: "size-3", "aria-label": "Dead" }) }))] }));
}
/** One player in the town list: picture, name, what's known about them, and an extra on the right. */
export function PlayerRow({ p, you, extra, sub }) {
    return (_jsxs("li", { className: cn('flex min-h-14 items-center gap-3 px-3 py-2', !p.alive && 'text-muted-foreground'), children: [_jsxs("span", { className: "relative", children: [_jsx(Face, { p: p, className: "size-10" }), _jsx("span", { className: cn('border-card absolute -top-0.5 -left-0.5 size-3 rounded-full border-2', p.online ? 'bg-(--town)' : 'bg-muted-foreground/40'), "aria-label": p.online ? 'Online' : 'Offline' })] }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col", children: [_jsxs("span", { className: "flex items-center gap-1.5 font-semibold", children: [_jsx("span", { className: cn('truncate', !p.alive && 'line-through decoration-1'), children: p.name }), you && _jsx("span", { className: "text-muted-foreground text-xs font-normal", children: "(you)" }), p.host && _jsx(Crown, { className: "text-(--gold) size-3.5 shrink-0", "aria-label": "Host" })] }), (p.role || p.team || sub) && (_jsxs("span", { className: "flex flex-wrap items-center gap-1.5 text-sm", children: [p.role ? _jsx(RoleBadge, { role: p.role }) : p.team ? _jsx(TeamBadge, { team: p.team }) : null, sub] }))] }), extra] }));
}
/**
 * Pick someone: a grid of the people you may choose, with your pick lit up. `marks` puts
 * little faces on a tile (the Mafia's picks). Tapping your pick again does nothing;
 * tapping another changes it, until the phase ends.
 */
export function TargetGrid({ players, targets, choice, onPick, disabled, marks, tone = 'gold', }) {
    const allowed = new Set(targets);
    const shown = players.filter((p) => allowed.has(p.key));
    return (_jsx("ul", { className: "grid grid-cols-2 gap-2 sm:grid-cols-3", children: shown.map((p) => {
            const picked = choice === p.key;
            return (_jsx("li", { children: _jsxs("button", { type: "button", disabled: disabled, onClick: () => onPick(p.key), "aria-pressed": picked, className: cn('bg-card focus-visible:ring-ring relative flex min-h-16 w-full items-center gap-2 rounded-xl border p-2 text-left transition focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60', 'active:scale-[0.98]', picked && (tone === 'blood' ? 'border-(--mafia) bg-(--mafia)/15 ring-2 ring-(--mafia)' : 'border-(--gold) bg-(--gold)/12 ring-2 ring-(--gold)')), children: [_jsx(Face, { p: p, className: "size-10" }), _jsxs("span", { className: "min-w-0 flex-1", children: [_jsx("span", { className: "block truncate font-semibold", children: p.name }), marks?.[p.key]?.length ? (_jsx("span", { className: "mt-0.5 flex -space-x-1.5", children: marks[p.key].map((m) => (_jsx(Avatar, { name: m.name, src: m.picture, className: "ring-card size-5 ring-2" }, m.key))) })) : null] }), picked && _jsx(Check, { className: cn('size-5 shrink-0', tone === 'blood' ? 'text-(--mafia)' : 'text-(--gold)'), "aria-hidden": true })] }) }, p.key));
        }) }));
}
/**
 * The phase's clock, counting down on the phone from what the game said was left.
 * Ticks (if sound is on) in the last five seconds.
 */
export function Countdown({ timeLeft, stamp, urgentAt = 10, className }) {
    const [now, setNow] = useState(() => Date.now());
    // When the game's answer arrived: the clock counts from there.
    const got = useRef({ stamp, at: Date.now() });
    if (got.current.stamp !== stamp)
        got.current = { stamp, at: Date.now() };
    useEffect(() => {
        if (timeLeft === null)
            return;
        const t = setInterval(() => setNow(Date.now()), 250);
        return () => clearInterval(t);
    }, [timeLeft, stamp]);
    const secs = timeLeft === null ? null : Math.max(0, Math.ceil((got.current.at + timeLeft - now) / 1000));
    const lastTick = useRef(null);
    useEffect(() => {
        if (secs !== null && secs > 0 && secs <= 5 && lastTick.current !== secs)
            cue('tick');
        lastTick.current = secs;
    }, [secs]);
    if (secs === null)
        return null;
    const urgent = secs <= urgentAt;
    return (_jsxs("span", { className: cn('inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums', urgent && 'urgent text-(--mafia)', className), role: "timer", "aria-label": `${secs} seconds left`, children: [_jsx(Timer, { className: "size-4", "aria-hidden": true }), Math.floor(secs / 60), ":", String(secs % 60).padStart(2, '0')] }));
}
/** Sound and narrator switches. */
export function SoundSwitches() {
    const [sound, setSound] = usePref('sound');
    const [voice, setVoice] = usePref('voice');
    return (_jsxs("div", { className: "flex items-center", children: [_jsx(Button, { variant: "ghost", size: "icon", onClick: () => setSound(!sound), "aria-pressed": sound, "aria-label": sound ? 'Turn sound off' : 'Turn sound on', title: sound ? 'Sound on' : 'Sound off', children: sound ? _jsx(Volume2, {}) : _jsx(VolumeX, { className: "text-muted-foreground" }) }), _jsx(Button, { variant: "ghost", size: "icon", onClick: () => setVoice(!voice), "aria-pressed": voice, "aria-label": voice ? 'Stop reading the news aloud' : 'Read the news aloud', title: voice ? 'Narrator on' : 'Narrator off', children: voice ? _jsx(Mic, {}) : _jsx(MicOff, { className: "text-muted-foreground" }) })] }));
}
/** A card with a small heading, in the page's style. */
export function Panel({ title, icon, children, className, action }) {
    return (_jsxs("section", { className: cn('bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4', className), children: [title && (_jsxs("div", { className: "flex items-center gap-2", children: [icon, _jsx("h3", { className: "flex-1 text-lg font-bold", children: title }), action] })), children] }));
}
