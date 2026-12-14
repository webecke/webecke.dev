import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Practice (/mafia/practice): pick any role and play a whole game with it on this phone,
 * against computer townsfolk. It's the real game, with its rules (shared/mafia/room.ts)
 * running here instead of on the server, so it plays exactly like the online one. Nobody
 * else sees it, nothing is recorded, and you don't need to sign in.
 */
import { Button, ButtonLink, cn } from '@webecke/ui';
import { Dices, Play as PlayIcon, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PRACTICE_SIZE, PRACTICE_YOU, botMove, startPractice } from '../../../shared/mafia/practice';
import { applyMessage, timeout, view } from '../../../shared/mafia/room';
import { ROLES, ROLE_IDS } from '../../../shared/mafia/roles';
import { Link, navigate } from '../../router';
import { RoleIcon, Scene, TEAM_NAMES } from './art';
import { GameScreen } from './MafiaGame';
import { MafiaPage, Panel } from './parts';
const ctxNow = () => ({ now: new Date(), rand: Math.random });
const TEAMS = ['town', 'mafia', 'neutral'];
const isRole = (s) => ROLE_IDS.includes(s);
/** The role picker. */
export function PracticePicker() {
    return (_jsxs(MafiaPage, { title: "Practice a role", children: [_jsx(Scene, { time: "dusk", seed: 5, className: "min-h-40 sm:min-h-52", children: _jsxs("div", { className: "flex min-h-40 flex-col justify-end gap-1 bg-linear-to-t from-black/85 via-black/40 to-transparent p-5 sm:min-h-52 sm:p-6", children: [_jsx("p", { className: "text-(--gold) text-sm font-semibold tracking-[0.3em] uppercase", children: "Practice" }), _jsx("h3", { className: "font-heading text-4xl font-bold text-white italic sm:text-5xl", children: "Try on a role" }), _jsxs("p", { className: "max-w-lg text-white/85", children: ["Pick one and play a whole game as it, against ", PRACTICE_SIZE - 1, " computer players. Only you see it, and nothing is recorded."] })] }) }), _jsx("div", { children: _jsxs(Button, { size: "lg", variant: "outline", onClick: () => navigate(`/mafia/practice/${ROLE_IDS[Math.floor(Math.random() * ROLE_IDS.length)]}`), children: [_jsx(Dices, {}), " Surprise me"] }) }), TEAMS.map((team) => (_jsxs("section", { className: "flex flex-col gap-3", children: [_jsx("h3", { className: `team-${team} text-sm font-bold tracking-[0.2em] text-(--team) uppercase`, children: TEAM_NAMES[team] }), _jsx("ul", { className: "grid gap-3 sm:grid-cols-2 lg:grid-cols-3", children: ROLE_IDS.filter((id) => ROLES[id].team === team).map((id) => (_jsx("li", { children: _jsx(RoleChoice, { role: id }) }, id))) })] }, team)))] }));
}
function RoleChoice({ role }) {
    const r = ROLES[role];
    return (_jsxs(Link, { href: `/mafia/practice/${role}`, className: cn(`team-${r.team} bg-card shadow-card group flex h-full gap-3 rounded-2xl border border-l-4 border-l-(--team) p-3 transition-colors`, 'hover:border-(--team)/60 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none'), children: [_jsx("span", { className: "flex size-12 shrink-0 items-center justify-center rounded-full bg-(--team)/12 transition-transform group-hover:scale-110", children: _jsx(RoleIcon, { role: role, className: "size-6" }) }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col gap-0.5", children: [_jsx("span", { className: "font-bold", children: r.name }), _jsx("span", { className: "text-muted-foreground text-sm", children: r.card }), _jsxs("span", { className: "mt-1 flex items-center gap-1 text-sm font-semibold text-(--team)", children: [_jsx(PlayIcon, { className: "size-3.5" }), " Play as the ", r.name] })] })] }));
}
/** How long a computer player takes to move, so the town seems to think. */
function thinking(d) {
    if (d.phase === 'roles')
        return 250 + Math.random() * 400;
    if (d.phase === 'hunter')
        return 1500;
    if (d.phase === 'day')
        return 900 + Math.random() * 1400;
    return 600 + Math.random() * 900;
}
/** /mafia/practice/<role>: a practice game, or the picker for a role that doesn't exist. */
export function MafiaPractice({ role }) {
    return isRole(role) ? _jsx(PracticeGame, { role: role }) : _jsx(PracticePicker, {});
}
/** A practice game as one role. */
function PracticeGame({ role }) {
    const [d, setD] = useState(() => startPractice(role, ctxNow()));
    const [error, setError] = useState(null);
    const current = useRef(d);
    current.current = d;
    const step = useCallback((next) => {
        const change = next(current.current);
        if (change && 'data' in change)
            setD(change.data);
    }, []);
    // The computer players' moves, one at a time; then the clock, if one is running.
    useEffect(() => {
        if (d.phase === 'over' || d.phase === 'cancelled')
            return;
        if (botMove(d, ctxNow())) {
            const t = setTimeout(() => step((cur) => botMove(cur, ctxNow())), thinking(d));
            return () => clearTimeout(t);
        }
        if (d.deadline !== null) {
            const t = setTimeout(() => step((cur) => timeout(cur, ctxNow())), Math.max(0, d.deadline - Date.now()) + 50);
            return () => clearTimeout(t);
        }
    }, [d, step]);
    const restart = useCallback(() => {
        setError(null);
        setD(startPractice(role, ctxNow()));
    }, [role]);
    const send = useCallback((m) => {
        if (m.t === 'again')
            return restart();
        if (m.t === 'cancel' || m.t === 'leave')
            return navigate('/mafia/practice');
        const change = applyMessage(current.current, PRACTICE_YOU, m, ctxNow());
        if ('error' in change)
            return setError(change.error);
        setError(null);
        setD(change.data);
    }, [restart]);
    const everyone = useMemo(() => new Set(d.players.map((p) => p.id)), [d.players]);
    const g = useMemo(() => view(d, PRACTICE_YOU.id, everyone, 0, Date.now()), [d, everyone]);
    const stamp = useMemo(() => (g ? Date.now() : 0), [g]);
    const byKey = useMemo(() => new Map(g.players.map((p) => [p.key, p])), [g]);
    const who = useCallback((key) => byKey.get(key), [byKey]);
    const r = ROLES[role];
    return (_jsx(GameScreen, { g: g, send: send, connected: true, who: who, back: "/mafia/practice", backLabel: "Pick another role", stamp: stamp, title: _jsxs("span", { className: "flex items-baseline gap-2", children: ["Practice ", _jsx("span", { className: `team-${r.team} font-heading text-(--team)`, children: r.name })] }), notice: error && _jsx("p", { className: "text-destructive text-sm", children: error }), aside: _jsxs(Panel, { title: "Practice", children: [_jsx("p", { className: "text-muted-foreground text-sm", children: "Everyone else here is the computer. Only you see this game, and nothing is recorded." }), _jsxs("div", { className: "flex flex-col gap-2 sm:flex-row lg:flex-col", children: [_jsxs(Button, { variant: "secondary", className: "sm:flex-1 lg:flex-none", onClick: restart, children: [_jsx(RotateCcw, {}), " Start over as the ", r.name] }), _jsxs(ButtonLink, { href: "/mafia/practice", variant: "outline", className: "sm:flex-1 lg:flex-none", children: [_jsx(Dices, {}), " Try another role"] })] })] }) }));
}
