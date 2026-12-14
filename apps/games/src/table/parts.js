import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * What every table game's pages share (shared/table/): the page frame, the lobby (who's
 * sitting, the code and link to invite people, computer players, the host's settings and
 * Start), the end of a game, passing the phone, and on a game's front page: opening a
 * table, joining one by its code, your unfinished tables, and your record.
 *
 * Each game brings its own board and look; these use only the color tokens, so they wear
 * the game's theme.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Avatar, Button, Container, Input, NativeSelect, cn } from '@webecke/ui';
import { ArrowLeft, ArrowRight, Bot, Check, ChevronRight, Copy, Crown, Eye, Flag, LoaderCircle, LogIn, LogOut, Play, RotateCcw, Share2, Trophy, UserX, Users, WifiOff, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CODE_LENGTH, isCode, normalizeCode } from '../../shared/table/online';
import { ApiError, api } from '../api';
import { Link, navigate } from '../router';
export const LEVEL_NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
/** A table game's page: a back link, a title, and the page, wide on a desktop. */
export function TablePage({ title, back, backLabel, action, children }) {
    return (_jsxs(Container, { wide: true, className: "flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx(Link, { href: back, "aria-label": backLabel, className: "hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none", children: _jsx(ArrowLeft, { className: "size-5" }) }), _jsx("h2", { className: "min-w-0 flex-1 truncate text-xl font-bold", children: title }), action] }), children] }));
}
/** A card with a small heading. */
export function Panel({ title, icon, children, className, action }) {
    return (_jsxs("section", { className: cn('bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4', className), children: [title && (_jsxs("div", { className: "flex items-center gap-2", children: [icon, _jsx("h3", { className: "flex-1 text-lg font-bold", children: title }), action] })), children] }));
}
/** A seat's face: their goat, or a computer player's badge. */
export function SeatFace({ seat, className }) {
    if (seat.bot)
        return (_jsx("span", { className: cn('bg-muted text-muted-foreground inline-flex shrink-0 items-center justify-center rounded-full border', className), "aria-hidden": true, children: _jsx(Bot, { className: "size-[55%]" }) }));
    return _jsx(Avatar, { name: seat.name, src: seat.picture, className: cn('shrink-0', className) });
}
/** A row of buttons where one is picked. */
export function Segmented({ label, value, options, onChange, disabled }) {
    return (_jsx("div", { className: "bg-muted flex gap-1 rounded-lg p-1", role: "group", "aria-label": label, children: options.map((o) => (_jsx(Button, { className: "min-w-0 flex-1 px-2", disabled: disabled, variant: value === o.value ? 'default' : 'ghost', "aria-pressed": value === o.value, onClick: () => onChange(o.value), children: o.label }, o.value))) }));
}
/** The link to a table, and the buttons to share or copy it. */
function Invite({ game, code }) {
    const url = `${location.origin}/${game}/${code}`;
    const [copied, setCopied] = useState(false);
    const canShare = typeof navigator.share === 'function';
    async function share() {
        if (canShare) {
            await navigator.share({ url, title: 'Join my table' }).catch(() => { });
            return;
        }
        await navigator.clipboard.writeText(url).catch(() => { });
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    }
    return (_jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("p", { className: "text-muted-foreground text-sm", children: "Send the link, or have people type the code on the game\u2019s page." }), _jsxs("div", { className: "flex items-center gap-3", children: [_jsx("span", { className: "font-heading text-primary text-4xl font-bold tracking-[0.3em]", "aria-label": `Code ${code.split('').join(' ')}`, children: code }), _jsxs(Button, { variant: "outline", onClick: share, className: "ml-auto", children: [copied ? _jsx(Check, {}) : canShare ? _jsx(Share2, {}) : _jsx(Copy, {}), copied ? 'Copied' : canShare ? 'Share link' : 'Copy link'] })] })] }));
}
/** Who sits at the table. */
export function SeatList({ t, onRemove }) {
    return (_jsxs("ul", { className: "divide-y rounded-xl border", children: [t.seats.map((s, i) => (_jsxs("li", { className: "flex min-h-14 items-center gap-3 px-3 py-2", children: [_jsxs("span", { className: "relative", children: [_jsx(SeatFace, { seat: s, className: "size-10" }), !s.bot && _jsx("span", { className: cn('border-card absolute -top-0.5 -left-0.5 size-3 rounded-full border-2', s.online ? 'bg-emerald-500' : 'bg-muted-foreground/40'), "aria-label": s.online ? 'Online' : 'Offline' })] }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col", children: [_jsxs("span", { className: "flex items-center gap-1.5 font-semibold", children: [_jsx("span", { className: "truncate", children: s.name }), t.you === i && _jsx("span", { className: "text-muted-foreground text-xs font-normal", children: "(you)" }), s.host && _jsx(Crown, { className: "text-primary size-3.5 shrink-0", "aria-label": "Host" })] }), _jsx("span", { className: "text-muted-foreground text-sm", children: s.bot ? `Computer · ${LEVEL_NAMES[s.bot]}` : s.online ? 'Here' : 'Away' })] }), onRemove && i > 0 && (_jsx(Button, { variant: "ghost", size: "icon", onClick: () => onRemove(i), "aria-label": `Remove ${s.name}`, children: _jsx(UserX, {}) }))] }, i))), Array.from({ length: t.maxSeats - t.seats.length }, (_, i) => (_jsxs("li", { className: "text-muted-foreground flex min-h-14 items-center gap-3 px-3 py-2", children: [_jsx("span", { className: "size-10 rounded-full border-2 border-dashed", "aria-hidden": true }), _jsx("span", { children: t.seats.length + i < t.minSeats ? 'Waiting for a player…' : 'Open seat' })] }, `empty${i}`)))] }));
}
/**
 * The table before a game: invite people, add computer players, the host's settings
 * (`settings`, the game's own), and Start. Everyone else sees who's there and waits.
 */
export function Lobby({ t, send, game, settings, rules }) {
    const { user, login } = useUser();
    const [level, setLevel] = useState('medium');
    const full = t.seats.length >= t.maxSeats;
    return (_jsxs("div", { className: "grid gap-4 lg:grid-cols-[1fr_22rem]", children: [_jsxs("div", { className: "flex flex-col gap-4", children: [_jsx(Panel, { title: "Invite people", icon: _jsx(Users, { className: "text-primary size-5" }), children: _jsx(Invite, { game: game, code: t.code }) }), _jsxs(Panel, { title: `At the table (${t.seats.length} of ${t.maxSeats})`, children: [_jsx(SeatList, { t: t, onRemove: t.host ? (seat) => send({ t: 'remove', seat }) : undefined }), t.host && !full && (_jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx(NativeSelect, { value: level, onChange: (e) => setLevel(e.target.value), "aria-label": "Computer player\u2019s level", className: "w-auto", children: ['easy', 'medium', 'hard'].map((l) => (_jsx("option", { value: l, children: LEVEL_NAMES[l] }, l))) }), _jsxs(Button, { variant: "outline", onClick: () => send({ t: 'bot', level }), children: [_jsx(Bot, {}), " Add a computer player"] })] })), t.canJoin && (user ? (_jsxs(Button, { size: "lg", onClick: () => send({ t: 'join' }), children: [_jsx(Check, {}), " Take a seat"] })) : (_jsxs(Button, { size: "lg", onClick: () => login(), children: [_jsx(LogIn, {}), " Sign in to play"] })))] })] }), _jsxs("div", { className: "flex flex-col gap-4", children: [(settings || t.host) && (_jsxs(Panel, { title: "Settings", children: [settings, t.host ? (_jsxs(Button, { size: "lg", onClick: () => send({ t: 'start' }), disabled: t.seats.length < t.minSeats, children: [_jsx(Play, {}), " Start the game"] })) : (_jsxs("p", { className: "text-muted-foreground", children: [t.hostName, " starts the game when everyone\u2019s here."] })), t.seats.length < t.minSeats && t.host && _jsx("p", { className: "text-muted-foreground text-sm", children: "Waiting for a player. Or add a computer player." })] })), rules, _jsxs("div", { className: "flex flex-wrap gap-2", children: [t.you !== null && !t.host && (_jsxs(Button, { variant: "ghost", onClick: () => send({ t: 'leave' }), children: [_jsx(LogOut, {}), " Leave the table"] })), t.host && (_jsxs(Button, { variant: "ghost", onClick: () => send({ t: 'cancel' }), children: [_jsx(X, {}), " Close the table"] }))] })] })] }));
}
const PLACE = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
export const placeName = (p) => PLACE[p - 1] ?? `${p}th`;
/** The end of a game: who won, and another game (everyone at the table has to ask). */
export function GameOver({ t, send, onAgain, headline }) {
    const order = t.seats.map((s, i) => ({ s, i })).sort((a, b) => (a.s.place ?? 9) - (b.s.place ?? 9));
    const winners = order.filter((x) => x.s.place === 1);
    const youWon = t.you !== null && t.seats[t.you]?.place === 1;
    const asked = t.you !== null && t.seats[t.you]?.again;
    return (_jsxs(Panel, { className: "pop", children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx(Trophy, { className: "text-primary size-8 shrink-0" }), _jsx("div", { className: "min-w-0", children: _jsx("p", { className: "font-heading text-2xl font-bold", children: headline ?? (youWon ? (winners.length > 1 ? 'A shared win!' : 'You win!') : winners.length > 1 ? `${winners.map((w) => w.s.name).join(' and ')} share the win` : `${winners[0]?.s.name ?? 'Nobody'} wins`) }) })] }), _jsx("ol", { className: "divide-y rounded-xl border", children: order.map(({ s, i }) => (_jsxs("li", { className: "flex min-h-12 items-center gap-3 px-3 py-1.5", children: [_jsx("span", { className: cn('w-10 font-bold tabular-nums', s.place === 1 && 'text-primary'), children: s.place ? placeName(s.place) : '' }), _jsx(SeatFace, { seat: s, className: "size-8" }), _jsxs("span", { className: "min-w-0 flex-1 truncate font-semibold", children: [s.name, t.you === i && _jsx("span", { className: "text-muted-foreground text-xs font-normal", children: " (you)" })] }), s.resigned && _jsx("span", { className: "text-muted-foreground text-sm", children: "gave up" }), s.again && _jsx("span", { className: "text-primary text-sm font-semibold", children: "wants another" })] }, i))) }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [onAgain ? (_jsxs(Button, { size: "lg", onClick: onAgain, children: [_jsx(RotateCcw, {}), " Play again"] })) : (send &&
                        t.you !== null && (_jsxs(Button, { size: "lg", onClick: () => send({ t: 'again' }), disabled: asked, children: [_jsx(RotateCcw, {}), " ", asked ? 'Waiting for the others…' : 'Play again'] }))), send && t.host && (_jsxs(Button, { variant: "outline", size: "lg", onClick: () => send({ t: 'lobby' }), children: [_jsx(Users, {}), " Change who\u2019s playing"] }))] })] }));
}
/** Between turns on one phone: hide the last player's secrets until the next one is holding it. */
export function Curtain({ name, onReady, children }) {
    return (_jsxs("div", { className: "bg-card shadow-card flex min-h-80 flex-col items-center justify-center gap-4 rounded-2xl border p-6 text-center", children: [_jsx(Eye, { className: "text-primary size-10" }), _jsxs("p", { className: "font-heading text-3xl font-bold", children: ["Pass to ", name] }), _jsxs("p", { className: "text-muted-foreground max-w-sm", children: ["No peeking: what\u2019s on the next screen is for ", name, " only."] }), children, _jsxs(Button, { size: "lg", onClick: onReady, autoFocus: true, children: ["I\u2019m ", name, ". Show me"] })] }));
}
/** The bar over a game: whose move it is, the connection, and Give up. */
export function TableBar({ t, connected, send, children }) {
    const [confirm, setConfirm] = useState(false);
    return (_jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [!connected && (_jsxs("span", { className: "text-destructive inline-flex items-center gap-1 text-sm", children: [_jsx(WifiOff, { className: "size-4" }), " Reconnecting\u2026"] })), t.you === null && (_jsxs("span", { className: "text-muted-foreground inline-flex items-center gap-1 text-sm", children: [_jsx(Eye, { className: "size-4" }), " Watching"] })), t.watching > 0 && _jsxs("span", { className: "text-muted-foreground text-sm", children: [t.watching, " watching"] }), _jsx("span", { className: "flex-1", children: children }), t.phase === 'playing' &&
                t.you !== null &&
                !t.seats[t.you]?.resigned &&
                (confirm ? (_jsxs("span", { className: "flex items-center gap-1", children: [_jsx(Button, { variant: "destructive", size: "sm", onClick: () => (send({ t: 'resign' }), setConfirm(false)), children: "Give up" }), _jsx(Button, { variant: "ghost", size: "sm", onClick: () => setConfirm(false), children: "Keep playing" })] })) : (_jsxs(Button, { variant: "ghost", size: "sm", onClick: () => setConfirm(true), children: [_jsx(Flag, {}), " Give up"] })))] }));
}
// ---------------------------------------------------------------------------------------
// A game's front page.
/** Open a table online and go to it. */
export function HostButton({ game, label = 'Open a table' }) {
    const { user, loading, login } = useUser();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    async function host() {
        if (!user)
            return login();
        setBusy(true);
        setError(null);
        try {
            const { code } = await api(`/api/${game}/tables`, { method: 'POST' });
            navigate(`/${game}/${code}`);
        }
        catch (e) {
            if (e instanceof ApiError && e.status === 401)
                return login();
            setError(e instanceof ApiError && e.status !== 0 ? e.message : 'Couldn’t open a table. Check your connection and try again.');
            setBusy(false);
        }
    }
    return (_jsxs(_Fragment, { children: [error && _jsx(Alert, { variant: "destructive", children: error }), _jsxs(Button, { size: "lg", onClick: host, disabled: busy || loading, children: [busy ? _jsx(LoaderCircle, { className: "animate-spin" }) : user || loading ? _jsx(Users, {}) : _jsx(LogIn, {}), user || loading ? label : 'Sign in to play online'] })] }));
}
/** Type a table's code to join it. */
export function JoinBox({ game }) {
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
            await api(`/api/${game}/tables/${c}`);
            navigate(`/${game}/${c}`);
        }
        catch (err) {
            setError(err instanceof ApiError && err.status === 404 ? 'There’s no table with that code. Check it with whoever sent it.' : 'Couldn’t check that code. Try again.');
            setBusy(false);
        }
    }
    return (_jsxs("form", { onSubmit: join, className: "flex flex-col gap-2", children: [_jsxs("div", { className: "flex gap-2", children: [_jsx(Input, { value: code, onChange: (e) => setCode(normalizeCode(e.target.value).slice(0, CODE_LENGTH)), placeholder: "CODE", "aria-label": "Table code", autoCapitalize: "characters", autoComplete: "off", spellCheck: false, className: "font-heading h-13 min-w-0 flex-1 text-center text-2xl font-bold tracking-[0.4em] uppercase" }), _jsx(Button, { type: "submit", size: "lg", disabled: busy || code.length < CODE_LENGTH, children: busy ? _jsx(LoaderCircle, { className: "animate-spin" }) : 'Join' })] }), error && _jsx(Alert, { variant: "destructive", children: error })] }));
}
/** Your unfinished tables, your move first; nothing for someone not signed in. */
export function YourTables({ game }) {
    const { user } = useUser();
    const [tables, setTables] = useState(null);
    useEffect(() => {
        if (!user)
            return;
        api(`/api/${game}/mine`).then(setTables, () => { });
    }, [user, game]);
    if (!tables?.length)
        return null;
    return (_jsx(Panel, { title: "Your tables", icon: _jsx(ArrowRight, { className: "text-primary size-5" }), children: _jsx("ul", { className: "grid gap-2 sm:grid-cols-2", children: tables.map((t) => (_jsx("li", { children: _jsxs(Link, { href: `/${game}/${t.code}`, className: "bg-muted/50 hover:bg-muted focus-visible:ring-ring flex min-h-14 items-center gap-3 rounded-xl border px-3 py-2 focus-visible:ring-2 focus-visible:outline-none", children: [_jsx("span", { className: "font-heading text-lg font-bold tracking-widest", children: t.code }), _jsx("span", { className: "text-muted-foreground flex-1 text-sm", children: t.phase === 'lobby' ? `In the lobby · ${t.players} seated` : `${t.players} players` }), t.yourMove && _jsx("span", { className: "bg-primary text-primary-foreground rounded-full px-2 py-0.5 text-xs font-bold", children: "Your move" }), _jsx(ChevronRight, { className: "text-muted-foreground size-5" })] }) }, t.code))) }) }));
}
/** Your record at this game, online; nothing until you've finished one. */
export function RecordCard({ game }) {
    const { user } = useUser();
    const [record, setRecord] = useState(null);
    useEffect(() => {
        if (!user)
            return;
        api(`/api/${game}/records`).then(setRecord, () => { });
    }, [user, game]);
    if (!record?.played)
        return null;
    const pct = (won, played) => (played ? `${Math.round((won / played) * 100)}%` : '–');
    return (_jsxs(Panel, { title: "Your record online", icon: _jsx(Trophy, { className: "text-primary size-5" }), children: [_jsxs("div", { className: "grid grid-cols-3 gap-2 text-center", children: [_jsx(Stat, { label: "Games", value: record.played }), _jsx(Stat, { label: "Won", value: record.won }), _jsx(Stat, { label: "Against people", value: pct(record.people.won, record.people.played) })] }), record.bySeats.length > 1 && (_jsx("ul", { className: "flex flex-wrap gap-2 text-sm", children: record.bySeats.map((r) => (_jsxs("li", { className: "bg-muted rounded-full px-3 py-1", children: [r.seats, " players: ", r.won, " of ", r.played, " won"] }, r.seats))) }))] }));
}
function Stat({ label, value }) {
    return (_jsxs("div", { className: "bg-muted rounded-lg p-2", children: [_jsx("div", { className: "font-heading text-2xl font-bold tabular-nums", children: value }), _jsx("div", { className: "text-muted-foreground text-sm", children: label })] }));
}
/** Online: open a table, or join one with its code. */
export function OnlinePanel({ game, blurb }) {
    return (_jsxs(Panel, { title: "Play online", icon: _jsx(Users, { className: "text-primary size-5" }), children: [_jsx("p", { className: "text-muted-foreground", children: blurb }), _jsx(HostButton, { game: game }), _jsxs("div", { className: "text-muted-foreground flex items-center gap-2 text-sm", children: [_jsx("span", { className: "h-px flex-1 bg-current opacity-30" }), " or join with a code ", _jsx("span", { className: "h-px flex-1 bg-current opacity-30" })] }), _jsx(JoinBox, { game: game })] }));
}
/** A table's online page when it can't be shown: there's no such table, or it's loading. */
export function TableMissing({ gone, code, home, name }) {
    return (_jsx(TablePage, { title: `${name} · ${code}`, back: home, backLabel: `Back to ${name}`, children: gone ? (_jsxs("div", { className: "flex flex-col items-center gap-4 py-8 text-center", children: [_jsxs("p", { className: "text-lg", children: ["There\u2019s no table with the code ", code, ". Tables nobody opens for a month are cleared away."] }), _jsxs(Button, { onClick: () => navigate(home), children: ["Back to ", name] })] })) : (_jsxs("p", { className: "text-muted-foreground flex items-center gap-2 py-10", children: [_jsx(LoaderCircle, { className: "size-5 animate-spin" }), " Finding the table\u2026"] })) }));
}
