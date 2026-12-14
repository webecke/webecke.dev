import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Mafia's front page (/mafia): host a game, join one with its code, your record, and the
 * roles (each opens a practice game as it). A game is played with everyone in the same room (or on a call), each on their
 * own phone; the host can play too, or narrate from a laptop on the TV.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, ButtonLink, Input } from '@webecke/ui';
import { ArrowRight, BookOpen, ChevronRight, Drama, GraduationCap, LoaderCircle, LogIn, Moon, Sun, Trophy, Users, Vote } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CODE_LENGTH, isCode, normalizeCode } from '../../../shared/mafia/online';
import { MAX_PLAYERS, MIN_PLAYERS, ROLES, ROLE_IDS } from '../../../shared/mafia/roles';
import { ApiError, api } from '../../api';
import { Link, navigate } from '../../router';
import { RoleIcon, Scene, TEAM_NAMES } from './art';
import { MafiaPage, Panel } from './parts';
import { lastGame } from './storage';
export function MafiaHome() {
    const { user, loading, login } = useUser();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const recent = lastGame();
    async function host() {
        if (!user)
            return login();
        setBusy(true);
        setError(null);
        try {
            const { code } = await api('/api/mafia/games', { method: 'POST' });
            navigate(`/mafia/${code}`);
        }
        catch (e) {
            if (e instanceof ApiError && e.status === 401)
                return login();
            setError(e instanceof ApiError && e.status !== 0 ? e.message : 'Couldn’t start a game. Check your connection and try again.');
            setBusy(false);
        }
    }
    return (_jsxs(MafiaPage, { title: "Mafia", back: "/", backLabel: "All games", children: [_jsx(Scene, { time: "night", seed: 11, className: "min-h-64 sm:min-h-80", children: _jsxs("div", { className: "flex h-full min-h-64 flex-col justify-end gap-2 bg-linear-to-t from-black/85 via-black/40 to-transparent p-5 sm:min-h-80 sm:p-8", children: [_jsx("p", { className: "text-(--gold) text-sm font-semibold tracking-[0.3em] uppercase", children: "A party game of lies" }), _jsx("h1", { className: "font-heading text-5xl leading-none font-bold text-white italic sm:text-7xl", children: "Mafia" }), _jsxs("p", { className: "max-w-md text-white/85 sm:text-lg", children: ["The town sleeps. Someone in this room is a killer. ", MIN_PLAYERS, " to ", MAX_PLAYERS, " players, each on their own phone."] })] }) }), _jsxs("div", { className: "grid gap-4 md:grid-cols-2", children: [_jsxs(Panel, { title: "Host a game", icon: _jsx(Users, { className: "text-(--gold) size-5" }), children: [_jsx("p", { className: "text-muted-foreground", children: "Start a game and get a code. Everyone joins on their phone; you pick the roles." }), error && _jsx(Alert, { variant: "destructive", children: error }), _jsxs(Button, { size: "lg", onClick: host, disabled: busy || loading, children: [busy ? _jsx(LoaderCircle, { className: "animate-spin" }) : user || loading ? _jsx(Moon, {}) : _jsx(LogIn, {}), user || loading ? 'Host a game' : 'Sign in to host'] }), recent && (_jsxs(Button, { variant: "outline", onClick: () => navigate(`/mafia/${recent}`), children: ["Back to game ", recent, " ", _jsx(ArrowRight, {})] }))] }), _jsx(JoinBox, {})] }), _jsx(Panel, { title: "Practice a role", icon: _jsx(GraduationCap, { className: "text-(--gold) size-5" }), children: _jsxs("div", { className: "flex flex-col gap-3 sm:flex-row sm:items-center", children: [_jsx("p", { className: "text-muted-foreground flex-1", children: "New to a role? Pick any one and play a whole game as it against the computer, on your own. No code, no sign-in, nothing recorded." }), _jsxs(ButtonLink, { href: "/mafia/practice", variant: "outline", size: "lg", children: [_jsx(Drama, {}), " Pick a role"] })] }) }), user && _jsx(RecordCard, {}), _jsxs(Panel, { title: "How it works", icon: _jsx(BookOpen, { className: "text-(--gold) size-5" }), children: [_jsxs("ol", { className: "grid gap-4 sm:grid-cols-2 lg:grid-cols-4", children: [_jsx(Step, { n: 1, icon: _jsx(Users, { className: "size-5" }), title: "Gather the town", children: "One person hosts and shares the code. Everyone joins on their own phone. The host picks the roles, or takes the suggested ones." }), _jsx(Step, { n: 2, icon: _jsx(Moon, { className: "size-5" }), title: "Night falls", children: "Everyone taps something on their phone. The Mafia picks a victim, the Doctor protects, the Detective snoops. Nobody can tell who\u2019s doing what." }), _jsx(Step, { n: 3, icon: _jsx(Sun, { className: "size-5" }), title: "Morning comes", children: "The town finds out who didn\u2019t make it. Then talk: accuse, defend, bluff." }), _jsx(Step, { n: 4, icon: _jsx(Vote, { className: "size-5" }), title: "The town votes", children: "Vote someone out of town. Get it right and the town is safer. Get it wrong\u2026 and night falls again." })] }), _jsx("p", { className: "text-muted-foreground text-sm", children: "The town wins when every killer is gone. The Mafia wins when it\u2019s as big as everyone else. Put a laptop on the TV, open the game there, and turn on the narrator: it reads the news aloud to the room." })] }), _jsxs("section", { className: "flex flex-col gap-3", children: [_jsxs("div", { children: [_jsx("h3", { className: "text-lg font-bold", children: "The roles" }), _jsx("p", { className: "text-muted-foreground text-sm", children: "Tap one to practise it against the computer." })] }), _jsx("ul", { className: "grid gap-3 sm:grid-cols-2 lg:grid-cols-3", children: ROLE_IDS.map((id) => {
                            const r = ROLES[id];
                            return (_jsx("li", { children: _jsxs(Link, { href: `/mafia/practice/${id}`, "aria-label": `${r.name}: ${r.short} Practise it`, className: `team-${r.team} bg-card shadow-card hover:border-(--team)/60 focus-visible:ring-ring flex h-full gap-3 rounded-2xl border border-l-4 border-l-(--team) p-3 transition-colors focus-visible:ring-2 focus-visible:outline-none`, children: [_jsx("span", { className: "flex size-11 shrink-0 items-center justify-center rounded-full bg-(--team)/12", children: _jsx(RoleIcon, { role: id, className: "size-6" }) }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col", children: [_jsxs("span", { className: "flex items-baseline gap-2", children: [_jsx("span", { className: "font-bold", children: r.name }), _jsx("span", { className: "text-xs font-semibold tracking-wide text-(--team) uppercase", children: TEAM_NAMES[r.team] })] }), _jsx("span", { className: "text-muted-foreground text-sm", children: r.short })] }), _jsx(ChevronRight, { className: "text-muted-foreground size-5 shrink-0 self-center", "aria-hidden": true })] }) }, id));
                        }) })] })] }));
}
function Step({ n, icon, title, children }) {
    return (_jsxs("li", { className: "flex flex-col gap-1", children: [_jsxs("span", { className: "text-(--gold) flex items-center gap-2 font-semibold", children: [_jsx("span", { className: "bg-(--gold)/15 flex size-8 items-center justify-center rounded-full text-sm", children: n }), icon] }), _jsx("span", { className: "font-bold", children: title }), _jsx("span", { className: "text-muted-foreground text-sm", children: children })] }));
}
function JoinBox() {
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    async function join(e) {
        e.preventDefault();
        const c = normalizeCode(code);
        if (!isCode(c))
            return setError(`A code is ${CODE_LENGTH} letters, like BRKT.`);
        setBusy(true);
        setError(null);
        try {
            await api(`/api/mafia/games/${c}`);
            navigate(`/mafia/${c}`);
        }
        catch (err) {
            setError(err instanceof ApiError && err.status === 404 ? 'There’s no game with that code. Check it with the host.' : 'Couldn’t check that code. Try again.');
            setBusy(false);
        }
    }
    return (_jsxs(Panel, { title: "Join a game", icon: _jsx(ArrowRight, { className: "text-(--gold) size-5" }), children: [_jsx("p", { className: "text-muted-foreground", children: "Got a code from the host? Type it here." }), _jsxs("form", { onSubmit: join, className: "flex gap-2", children: [_jsx(Input, { value: code, onChange: (e) => setCode(normalizeCode(e.target.value).slice(0, CODE_LENGTH)), placeholder: "CODE", "aria-label": "Game code", autoCapitalize: "characters", autoComplete: "off", spellCheck: false, className: "font-heading h-13 flex-1 text-center text-2xl font-bold tracking-[0.4em] uppercase" }), _jsx(Button, { type: "submit", size: "lg", disabled: busy || code.length < CODE_LENGTH, children: busy ? _jsx(LoaderCircle, { className: "animate-spin" }) : 'Join' })] }), error && _jsx(Alert, { variant: "destructive", children: error })] }));
}
function RecordCard() {
    const [record, setRecord] = useState(null);
    useEffect(() => {
        api('/api/mafia/records').then(setRecord, () => { });
    }, []);
    if (!record || record.played === 0)
        return null;
    const pct = (won, played) => (played ? `${Math.round((won / played) * 100)}%` : '–');
    return (_jsxs(Panel, { title: "Your record", icon: _jsx(Trophy, { className: "text-(--gold) size-5" }), children: [_jsxs("div", { className: "grid grid-cols-3 gap-2 text-center", children: [_jsx(Stat, { label: "Games", value: record.played }), _jsx(Stat, { label: "Won", value: pct(record.won, record.played) }), _jsx(Stat, { label: "Survived", value: pct(record.survived, record.played) })] }), _jsx("div", { className: "grid gap-2 sm:grid-cols-3", children: ['town', 'mafia', 'neutral'].map((t) => (_jsxs("div", { className: `team-${t} flex items-center justify-between rounded-lg border border-(--team)/30 bg-(--team)/8 px-3 py-2`, children: [_jsxs("span", { className: "font-semibold text-(--team)", children: ["As ", TEAM_NAMES[t]] }), _jsxs("span", { className: "tabular-nums", children: [record.bySide[t].won, " of ", record.bySide[t].played, " won"] })] }, t))) }), record.byRole.length > 0 && (_jsx("ul", { className: "flex flex-wrap gap-2", children: record.byRole.map((r) => (_jsxs("li", { className: "bg-muted flex items-center gap-1.5 rounded-full px-3 py-1 text-sm", children: [_jsx(RoleIcon, { role: r.role, className: "size-4" }), ROLES[r.role].name, _jsxs("span", { className: "text-muted-foreground tabular-nums", children: [r.won, "/", r.played] })] }, r.role))) }))] }));
}
function Stat({ label, value }) {
    return (_jsxs("div", { className: "bg-muted rounded-lg p-2", children: [_jsx("div", { className: "font-heading text-2xl font-bold tabular-nums", children: value }), _jsx("div", { className: "text-muted-foreground text-sm", children: label })] }));
}
