import { jsxs as _jsxs, jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * One Mafia game (/mafia/<CODE>), live over a WebSocket. Everyone sees the same town (who's
 * alive, the news, the votes) and their own secrets: their role, their night move, what
 * they found out. On a phone: the stage, then your part, then the town. On a desktop the
 * town sits beside your part. For a TV, open TV mode (`/mafia/<CODE>/tv`, TvGame.tsx): it
 * shows only what the whole room may see, even on a laptop signed in as a player.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, ButtonLink, Dialog, Label, NativeSelect } from '@webecke/ui';
import { Check, Eye, FastForward, LoaderCircle, LogOut, Square, Tv, UserX, WifiOff, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLiveSocket } from '../../useLiveSocket';
import { Scene } from './art';
import { LobbyPanel } from './Lobby';
import { MafiaPage, Panel, PlayerRow, Countdown, SoundSwitches } from './parts';
import { DayPanel, HunterPanel, NightPanel, OverPanel, RolesPanel } from './Play';
import { buzz, cue, speak } from './sound';
import { forgetLastGame, saveLastGame } from './storage';
import { WINNER_WORDS, narration } from './words';
export function MafiaGame({ code }) {
    const { user, loading } = useUser();
    const sock = useLiveSocket(`/api/mafia/games/${code}/socket`, loading ? undefined : (user?.id ?? ''));
    const g = sock.game;
    // When each state arrived, so the clock counts from then.
    const stamp = useMemo(() => (g ? Date.now() : 0), [g]);
    const byKey = useMemo(() => new Map((g?.players ?? []).map((p) => [p.key, p])), [g]);
    const who = useCallback((key) => byKey.get(key), [byKey]);
    useEffect(() => {
        if (g?.you && g.phase !== 'over' && g.phase !== 'cancelled')
            saveLastGame(code);
        if (g?.phase === 'cancelled')
            forgetLastGame(code);
    }, [g?.you, g?.phase, code]);
    if (sock.gone)
        return (_jsxs(MafiaPage, { title: "Mafia", children: [_jsxs("p", { className: "py-8 text-center text-lg", children: ["There\u2019s no game with the code ", code, ". Games nobody opens for a month are cleared away."] }), _jsx(ButtonLink, { href: "/mafia", children: "Back to Mafia" })] }));
    if (!g)
        return (_jsx(MafiaPage, { title: `Mafia · ${code}`, children: _jsxs("p", { className: "text-muted-foreground flex items-center gap-2 py-10", children: [_jsx(LoaderCircle, { className: "size-5 animate-spin" }), " Finding the town\u2026"] }) }));
    return (_jsx(GameScreen, { g: g, send: sock.send, connected: sock.connected, who: who, stamp: stamp, title: _jsxs("span", { className: "flex items-baseline gap-2", children: ["Mafia ", _jsx("span", { className: "font-heading text-(--gold) tracking-[0.2em]", children: g.code })] }), action: _jsxs(_Fragment, { children: [g.watching > 0 && (_jsxs("span", { className: "text-muted-foreground mr-1 flex items-center gap-1 text-sm", "aria-label": `${g.watching} watching`, children: [_jsx(Eye, { className: "size-4" }), " ", g.watching] })), _jsx(ButtonLink, { href: `/mafia/${g.code}/tv`, variant: "ghost", size: "icon", "aria-label": "TV mode: show the game on a TV", title: "TV mode", children: _jsx(Tv, {}) })] }), notice: _jsxs(_Fragment, { children: [!sock.connected && (_jsxs("p", { className: "text-muted-foreground flex items-center gap-2 text-sm", children: [_jsx(WifiOff, { className: "size-4" }), " Reconnecting\u2026"] })), sock.error && _jsx(Alert, { variant: "destructive", children: sock.error })] }), aside: _jsxs(_Fragment, { children: [g.host && _jsx(HostTools, { g: g, send: sock.send, connected: sock.connected }), g.you?.alive && g.phase !== 'lobby' && g.phase !== 'over' && g.phase !== 'cancelled' && _jsx(LeaveButton, { send: sock.send, connected: sock.connected })] }) }));
}
/**
 * A game on screen, online or practice (Practice.tsx): the stage, your part, and the town
 * beside it on a desktop. `aside` goes under the town.
 */
export function GameScreen({ title, action, notice, aside, back, backLabel, ...props }) {
    const { g } = props;
    useAtmosphere(g.phase);
    useAnnouncer(g, props.who);
    return (_jsxs(MafiaPage, { title: title, back: back, backLabel: backLabel, action: _jsxs("span", { className: "flex items-center", children: [action, _jsx(SoundSwitches, {})] }), children: [_jsx(Stage, { g: g, stamp: props.stamp }), notice, _jsxs("div", { className: "grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]", children: [_jsx("div", { className: "flex min-w-0 flex-col gap-4", children: _jsx(Main, { ...props }) }), _jsxs("aside", { className: "flex flex-col gap-4", children: [_jsx(Town, { g: g, send: props.send, connected: props.connected }), aside] })] })] }));
}
function Main(props) {
    const { g } = props;
    switch (g.phase) {
        case 'lobby':
            return _jsx(LobbyPanel, { g: g, send: props.send, connected: props.connected });
        case 'roles':
            return _jsx(RolesPanel, { ...props });
        case 'night':
            return _jsx(NightPanel, { ...props });
        case 'day':
            return _jsx(DayPanel, { ...props });
        case 'hunter':
            return _jsx(HunterPanel, { ...props });
        case 'over':
            return _jsx(OverPanel, { ...props });
        case 'cancelled':
            return (_jsxs(Panel, { children: [_jsxs("p", { className: "text-lg", children: [g.hostName, " ended this game."] }), g.host ? (_jsx(Button, { onClick: () => props.send({ t: 'again' }), disabled: !props.connected, children: "Back to the lobby for another" })) : (_jsx(ButtonLink, { href: "/mafia", children: "Back to Mafia" }))] }));
    }
}
/** The town under the sky: the phase's name, its clock, and how many are still to go. */
function Stage({ g, stamp }) {
    const time = g.phase === 'night' ? 'night' : g.phase === 'day' ? 'day' : g.phase === 'over' ? (g.winner?.side === 'town' ? 'day' : 'night') : 'dusk';
    const title = g.phase === 'lobby'
        ? 'The town gathers'
        : g.phase === 'roles'
            ? 'Read your role'
            : g.phase === 'night'
                ? `Night ${g.day}`
                : g.phase === 'day'
                    ? `Day ${g.day}`
                    : g.phase === 'hunter'
                        ? 'The Hunter’s last shot'
                        : g.phase === 'over'
                            ? WINNER_WORDS[g.winner.side].title
                            : 'The game was ended';
    const alive = g.players.filter((p) => p.alive).length;
    const sub = g.phase === 'lobby'
        ? `${g.players.length} in town${g.narrator || !g.settings.hostPlays ? `, ${g.hostName} narrating` : ''}`
        : g.phase === 'roles'
            ? `${g.waiting} still reading`
            : g.phase === 'night'
                ? `${alive} alive · ${g.waiting === 0 ? 'everyone has moved' : `${g.waiting} still deciding`}`
                : g.phase === 'day'
                    ? `${alive} alive · ${g.closing ? 'all votes in' : `${g.waiting} still to vote`}`
                    : g.phase === 'over'
                        ? `${g.day > 0 ? `After ${g.day} ${g.day === 1 ? 'night' : 'nights'}` : ''}`
                        : '';
    return (_jsx(Scene, { time: time, seed: g.code.charCodeAt(0) * 31 + g.code.charCodeAt(3), className: "min-h-36 sm:min-h-48 lg:min-h-56", children: _jsx("div", { className: "flex min-h-36 flex-col justify-end bg-linear-to-t from-black/80 to-transparent p-4 sm:min-h-48 sm:p-6 lg:min-h-56", children: _jsxs("div", { className: "flex items-end justify-between gap-3", children: [_jsxs("div", { className: "min-w-0", children: [_jsx("h2", { className: "reveal font-heading text-3xl font-bold text-white italic sm:text-5xl", children: title }, title), sub && _jsx("p", { className: "text-white/80", children: sub })] }), !g.closing && g.phase !== 'hunter' && _jsx(Countdown, { timeLeft: g.timeLeft, stamp: stamp, className: "rounded-lg bg-black/50 px-2 py-1 text-white" })] }) }) }));
}
/** Everyone in town: alive first, then the dead. */
function Town({ g, send, connected }) {
    const players = [...g.players.filter((p) => p.alive), ...g.players.filter((p) => !p.alive)];
    const name = (key) => g.players.find((p) => p.key === key)?.name ?? 'Someone';
    const sub = (p) => {
        if (g.phase === 'roles' && p.ready)
            return _jsxs("span", { className: "text-(--town) flex items-center gap-1", children: [_jsx(Check, { className: "size-3.5" }), " Ready"] });
        if (g.phase === 'day' && p.vote)
            return _jsxs("span", { className: "text-muted-foreground", children: ["votes ", p.vote === 'skip' ? 'nobody' : name(p.vote)] });
        if (p.key === g.mayor)
            return _jsx("span", { className: "text-(--gold)", children: "Mayor (\u00D72 vote)" });
        return null;
    };
    return (_jsx(Panel, { title: "The town", action: _jsxs("span", { className: "text-muted-foreground text-sm", children: [g.players.filter((p) => p.alive).length, " alive"] }), className: "p-0 pt-4 [&>div:first-child]:px-4", children: players.length === 0 ? (_jsx("p", { className: "text-muted-foreground px-4 pb-4", children: "Nobody yet. Share the code!" })) : (_jsx("ul", { className: "divide-y", children: players.map((p) => (_jsx(PlayerRow, { p: p, you: p.key === g.you?.key, sub: sub(p), extra: g.host && g.phase === 'lobby' && !p.host ? (_jsx(Button, { variant: "ghost", size: "icon", onClick: () => send({ t: 'kick', key: p.key }), disabled: !connected, "aria-label": `Remove ${p.name}`, children: _jsx(X, {}) })) : undefined }, p.key))) })) }));
}
/** The host's buttons: hurry the game on, remove someone whose phone died, end the game. */
function HostTools({ g, send, connected }) {
    const [ending, setEnding] = useState(false);
    const [removing, setRemoving] = useState('');
    const [confirmRemove, setConfirmRemove] = useState(false);
    if (g.phase === 'lobby' || g.phase === 'over' || g.phase === 'cancelled')
        return null;
    const hurry = { roles: 'Start the night now', night: 'End the night now', day: 'Close the vote now', hunter: 'Skip the Hunter’s shot' }[g.phase];
    const living = g.players.filter((p) => p.alive);
    const target = g.players.find((p) => p.key === removing);
    return (_jsxs(Panel, { title: "Host", children: [_jsxs(Button, { variant: "secondary", onClick: () => send({ t: 'advance' }), disabled: !connected, children: [_jsx(FastForward, {}), " ", hurry] }), _jsx("p", { className: "text-muted-foreground -mt-1 text-sm", children: "Anyone who hasn\u2019t moved or voted yet passes." }), _jsxs("div", { className: "flex flex-col gap-1.5", children: [_jsx(Label, { htmlFor: "remove-player", children: "Someone had to go?" }), _jsxs("div", { className: "flex gap-2", children: [_jsxs(NativeSelect, { id: "remove-player", value: removing, onChange: (e) => setRemoving(e.target.value), className: "min-w-0 flex-1", children: [_jsx("option", { value: "", children: "Pick a player\u2026" }), living.map((p) => (_jsx("option", { value: p.key, children: p.name }, p.key)))] }), _jsxs(Button, { variant: "outline", onClick: () => setConfirmRemove(true), disabled: !connected || !target, children: [_jsx(UserX, {}), " Remove"] })] })] }), _jsxs(Button, { variant: "ghost", onClick: () => setEnding(true), disabled: !connected, children: [_jsx(Square, {}), " End the game"] }), _jsx(Dialog, { open: confirmRemove && !!target, onClose: () => setConfirmRemove(false), title: `Remove ${target?.name ?? 'them'} from the game?`, description: "They leave town for good, as if they\u2019d died, and the game goes on without them.", footer: _jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: () => setConfirmRemove(false), children: "Keep them" }), _jsxs(Button, { variant: "destructive", onClick: () => {
                                send({ t: 'remove', key: removing });
                                setRemoving('');
                                setConfirmRemove(false);
                            }, children: [_jsx(UserX, {}), " Remove"] })] }) }), _jsx(Dialog, { open: ending, onClose: () => setEnding(false), title: "End this game?", description: "Nobody wins and nothing is recorded. You can start another from the lobby.", footer: _jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: () => setEnding(false), children: "Keep playing" }), _jsxs(Button, { variant: "destructive", onClick: () => {
                                send({ t: 'cancel' });
                                setEnding(false);
                            }, children: [_jsx(Square, {}), " End it"] })] }) })] }));
}
function LeaveButton({ send, connected }) {
    const [open, setOpen] = useState(false);
    return (_jsxs(_Fragment, { children: [_jsxs(Button, { variant: "ghost", onClick: () => setOpen(true), disabled: !connected, children: [_jsx(LogOut, {}), " Leave the game"] }), _jsx(Dialog, { open: open, onClose: () => setOpen(false), title: "Leave the game?", description: "You leave town for good, as if you\u2019d died, and the game goes on without you.", footer: _jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: () => setOpen(false), children: "Stay" }), _jsxs(Button, { variant: "destructive", onClick: () => {
                                send({ t: 'leave' });
                                setOpen(false);
                            }, children: [_jsx(LogOut, {}), " Leave"] })] }) })] }));
}
/** Day breaks over the whole page during the day (styles.css, `data-phase`). */
export function useAtmosphere(phase) {
    useLayoutEffect(() => {
        const root = document.documentElement;
        if (phase === 'day')
            root.dataset.phase = 'day';
        else
            delete root.dataset.phase;
        return () => {
            delete root.dataset.phase;
        };
    }, [phase]);
}
/**
 * Each new batch of news gets its sound (a gong at nightfall, a bell at dawn, a thud for a
 * death) and, if the narrator is on, is read aloud. Not on the first load, so reopening
 * the page doesn't replay the night.
 */
export function useAnnouncer(g, who) {
    const seen = useRef(null);
    useEffect(() => {
        if (!g)
            return;
        if (seen.current === null || g.newsId === seen.current) {
            seen.current = g.newsId;
            return;
        }
        seen.current = g.newsId;
        const died = g.news.some((n) => n.k === 'died');
        if (g.phase === 'night')
            cue('night');
        else if (g.phase === 'day' && !died)
            cue('dawn');
        if (died) {
            cue('death');
            if (g.news.some((n) => n.k === 'died' && n.who === g.you?.key))
                buzz([200, 100, 200]);
        }
        if (g.phase === 'roles' || g.phase === 'lobby')
            return;
        speak(narration(g, (key) => who(key)?.name ?? 'Someone'));
    }, [g, who]);
}
