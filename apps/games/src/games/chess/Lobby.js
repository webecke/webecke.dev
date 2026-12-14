import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Chess's front page (/chess): start a game, join one that's waiting, carry on with your own, or
 * watch one being played. Anyone can look; starting and joining need a sign-in.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Label, NativeSelect, cn } from '@webecke/ui';
import { Eye, LoaderCircle, LogIn, Swords } from 'lucide-react';
import { useState } from 'react';
import { TIME_CONTROLS, timeControlLabel } from '../../../shared/chess';
import { api, postJson } from './api';
import { ago, linkTo, navigate, usePoll } from './hooks';
const PICKS = [
    { value: 'w', label: 'White' },
    { value: 'random', label: 'Random' },
    { value: 'b', label: 'Black' },
];
/** The time picker's value: an index into TIME_CONTROLS, or 'none'. */
const NO_CLOCK = 'none';
const DEFAULT_TIME = String(TIME_CONTROLS.findIndex((t) => t.minutes === 10 && !t.increment));
export function Lobby() {
    const { user, loading: userLoading, login } = useUser();
    const [lobby, setLobby] = useState(null);
    const [error, setError] = useState(null);
    const [pick, setPick] = useState('random');
    const [time, setTime] = useState(DEFAULT_TIME);
    const [busy, setBusy] = useState(null);
    usePoll(() => api('/api/chess/games')
        .then((l) => {
        setLobby(l);
        setError(null);
    })
        .catch((e) => setError(e.message)), 5000, !userLoading);
    async function start() {
        setBusy('start');
        setError(null);
        try {
            const control = time === NO_CLOCK ? null : TIME_CONTROLS[Number(time)];
            const { game } = await postJson('/api/chess/games', { color: pick, minutes: control?.minutes, increment: control?.increment });
            navigate(`/chess/g/${game.id}`);
        }
        catch (e) {
            setError(e.message);
            setBusy(null);
        }
    }
    async function join(id) {
        setBusy(id);
        setError(null);
        try {
            await postJson(`/api/chess/games/${id}/join`);
            navigate(`/chess/g/${id}`);
        }
        catch (e) {
            setError(e.message);
            setBusy(null);
        }
    }
    const loading = !lobby && !error;
    return (_jsxs(_Fragment, { children: [_jsxs(Card, { children: [_jsxs(CardHeader, { children: [_jsx(CardTitle, { children: "Start a game" }), _jsx(CardDescription, { children: "Anyone signed in can join it. Share the link to invite someone." })] }), _jsx(CardContent, { className: "flex flex-col gap-3", children: user ? (_jsxs(_Fragment, { children: [_jsx("div", { className: "bg-muted grid grid-cols-3 gap-1 rounded-lg p-1", role: "group", "aria-label": "Play as", children: PICKS.map((p) => (_jsx(Button, { variant: pick === p.value ? 'default' : 'ghost', "aria-pressed": pick === p.value, onClick: () => setPick(p.value), children: p.label }, p.value))) }), _jsxs("div", { className: "flex flex-col gap-1.5", children: [_jsx(Label, { htmlFor: "time", children: "Time for each player" }), _jsxs(NativeSelect, { id: "time", className: "w-full", value: time, onChange: (e) => setTime(e.target.value), children: [TIME_CONTROLS.map((t, i) => (_jsx("option", { value: String(i), children: t.label }, t.label))), _jsx("option", { value: NO_CLOCK, children: "No clock" })] })] }), _jsxs(Button, { size: "lg", onClick: start, disabled: busy !== null, children: [busy === 'start' ? _jsx(LoaderCircle, { className: "animate-spin" }) : _jsx(Swords, {}), " Start game"] })] })) : (_jsxs(Button, { size: "lg", onClick: () => login(), disabled: userLoading, children: [_jsx(LogIn, {}), " Sign in to play"] })) })] }), error && _jsx(Alert, { variant: "destructive", children: error }), loading ? (_jsxs("p", { className: "text-muted-foreground flex items-center justify-center gap-2 py-10", children: [_jsx(LoaderCircle, { className: "size-5 animate-spin" }), " Loading games\u2026"] })) : (lobby && (_jsxs(_Fragment, { children: [lobby.mine.length > 0 && (_jsx(Section, { title: "Your games", children: lobby.mine.map((g) => (_jsx(GameRow, { game: g, children: _jsx(Badge, { variant: g.status === 'active' && g.turn === g.you ? 'highlight' : 'secondary', children: mineLabel(g) }) }, g.id))) })), _jsx(Section, { title: "Waiting for an opponent", children: lobby.waiting.length === 0 ? (_jsx("p", { className: "text-muted-foreground py-2", children: "No open games right now. Start one above!" })) : (lobby.waiting.map((g) => (_jsxs("li", { className: "bg-card shadow-card flex items-center gap-3 rounded-lg border p-3", children: [_jsxs("div", { className: "min-w-0 flex-1", children: [_jsxs("p", { className: "truncate font-semibold", children: [(g.white ?? g.black)?.name, " wants a game"] }), _jsxs("p", { className: "text-muted-foreground text-sm", children: ["You\u2019d play ", g.white ? 'black' : 'white', " \u00B7 ", timeControlLabel(g.clock), " \u00B7 ", ago(g.createdAt)] })] }), _jsxs(Button, { onClick: () => (user ? join(g.id) : login()), disabled: busy !== null, children: [busy === g.id && _jsx(LoaderCircle, { className: "animate-spin" }), "Join"] })] }, g.id)))) }), lobby.live.length > 0 && (_jsx(Section, { title: "Being played now", children: lobby.live.map((g) => (_jsx(GameRow, { game: g, children: _jsx(Eye, { className: "text-muted-foreground size-5", "aria-label": "Watch" }) }, g.id))) }))] })))] }));
}
function mineLabel(g) {
    if (g.status === 'waiting')
        return 'Waiting for someone';
    return g.turn === g.you ? 'Your move' : 'Their move';
}
function Section({ title, children }) {
    return (_jsxs("section", { className: "flex flex-col gap-2", children: [_jsx("h2", { className: "text-lg font-bold", children: title }), _jsx("ul", { className: "flex flex-col gap-2", children: children })] }));
}
/** A game as a whole-row link: "Sam vs Alex", how far along, and something on the right. */
function GameRow({ game, children }) {
    const names = `${game.white?.name ?? '?'} vs ${game.black?.name ?? '?'}`;
    return (_jsx("li", { children: _jsxs("a", { ...linkTo(`/chess/g/${game.id}`), className: cn('bg-card shadow-card flex min-h-14 items-center gap-3 rounded-lg border p-3', 'active:bg-muted focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none'), children: [_jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("p", { className: "truncate font-semibold", children: game.status === 'waiting' ? 'Your open game' : names }), _jsxs("p", { className: "text-muted-foreground text-sm", children: [game.status === 'waiting' ? `Started ${ago(game.createdAt)}` : `Move ${Math.floor(game.ply / 2) + 1} · ${ago(game.updatedAt)}`, " \u00B7 ", timeControlLabel(game.clock)] })] }), children] }) }));
}
