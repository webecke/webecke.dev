import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * One chess game: the board, who's playing, and what happens next. Players see their own side
 * at the bottom; everyone else watches from white's side. The page asks for the latest
 * every 2 seconds while the game is on, so the other player's moves show up by themselves.
 * With a clock, the side to move counts down here between answers; the server's time
 * is what counts, and it ends the game when a clock reaches zero.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Avatar, Button, ButtonLink, cn } from '@webecke/ui';
import { Chess } from 'chess.js';
import { ArrowLeft, Check, Flag, LoaderCircle, LogIn, Share2, Timer, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { timeControlLabel } from '../../../shared/chess';
import { api, postJson } from './api';
import { Board } from './Board';
import { formatClock, linkTo, useNow, usePoll } from './hooks';
export function GamePage({ id }) {
    const { user, loading: userLoading, login } = useUser();
    const [game, setGame] = useState(null);
    const [error, setError] = useState(null);
    const [missing, setMissing] = useState(false);
    const [busy, setBusy] = useState(null);
    const [copied, setCopied] = useState(false);
    // When the clock last came from the server (or from a move made here), to count down from.
    const [clockBase, setClockBase] = useState({ clock: null, at: 0 });
    const clockNow = useNow(!!game?.clock?.running);
    if (clockBase.clock !== (game?.clock ?? null))
        setClockBase({ clock: game?.clock ?? null, at: performance.now() });
    const clock = shownClock(clockBase.clock, clockNow - clockBase.at);
    const live = !game || game.status === 'waiting' || game.status === 'active';
    const refresh = usePoll(() => {
        // Don't let a poll overwrite a move that's on its way.
        if (busy === 'move')
            return;
        return api(`/api/chess/games/${id}`)
            .then(({ game: g }) => setGame((old) => (old && old.ply > g.ply && old.status === g.status ? old : g)))
            .catch((e) => (e.status === 404 ? setMissing(true) : setError(e.message)));
    }, 2000, live && !missing && !userLoading);
    /** Run an action; a 409 that carries the latest game puts that on the board. */
    async function act(name, fn, before) {
        setBusy(name);
        setError(null);
        try {
            setGame((await fn()).game);
        }
        catch (e) {
            const err = e;
            if (before)
                setGame(before);
            if (err.body?.game)
                setGame(err.body.game);
            setError(err.message);
        }
        finally {
            setBusy(null);
        }
    }
    // When the running clock reaches zero, ask straight away so the server can end the game.
    const flagged = !!clock?.running && clock[clock.running === 'w' ? 'white' : 'black'] <= 0;
    useEffect(() => {
        if (flagged)
            refresh();
    }, [flagged, refresh]);
    function move(uci) {
        if (!game)
            return;
        // Show the move straight away; put it back if the server says no.
        const chess = new Chess(game.fen);
        try {
            chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
        }
        catch {
            return;
        }
        const before = game;
        setGame({ ...game, fen: chess.fen(), moves: [...game.moves, uci], ply: game.ply + 1, turn: chess.turn(), clock: afterMove(clock, game.turn) });
        void act('move', () => postJson(`/api/chess/games/${id}/move`, { move: uci, ply: before.ply }), before);
    }
    async function share() {
        const url = window.location.href;
        if (navigator.share) {
            await navigator.share({ title: 'Play chess with me', url }).catch(() => { });
            return;
        }
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    }
    const san = useMemo(() => sanList(game?.moves ?? []), [game?.moves]);
    if (missing) {
        return (_jsxs("div", { className: "flex flex-col items-center gap-4 py-10 text-center", children: [_jsx("p", { className: "text-xl font-bold", children: "That game doesn\u2019t exist." }), _jsxs(ButtonLink, { ...linkTo('/chess'), children: [_jsx(ArrowLeft, {}), " All chess games"] })] }));
    }
    if (!game) {
        return (_jsxs("p", { className: "text-muted-foreground flex items-center justify-center gap-2 py-10", children: [_jsx(LoaderCircle, { className: "size-5 animate-spin" }), " Loading the game\u2026"] }));
    }
    const bottom = game.you ?? 'w';
    const top = bottom === 'w' ? 'b' : 'w';
    const playing = game.status === 'active' && game.you !== null;
    const timeLeft = (c) => (clock ? clock[c === 'w' ? 'white' : 'black'] : null);
    return (_jsxs("div", { className: "flex flex-col gap-3", children: [_jsxs("a", { ...linkTo('/chess'), className: "text-muted-foreground flex min-h-11 w-fit items-center gap-1 font-semibold", children: [_jsx(ArrowLeft, { className: "size-5" }), " All chess games"] }), game.clock && (_jsxs("p", { className: "text-muted-foreground flex items-center gap-1.5 text-sm", children: [_jsx(Timer, { className: "size-4" }), " ", timeControlLabel(game.clock), " each", game.status === 'active' && !game.clock.running && ' · the clocks start after white’s first move'] })), _jsx(PlayerBar, { player: top === 'w' ? game.white : game.black, color: top, game: game, timeLeft: timeLeft(top), running: clock?.running === top }), _jsx("div", { className: "-mx-2 sm:mx-0", children: _jsx(Board, { fen: game.fen, orientation: bottom, canMove: playing && busy !== 'move' && !flagged ? game.you : null, lastMove: game.moves.at(-1), onMove: move }) }), _jsx(PlayerBar, { player: bottom === 'w' ? game.white : game.black, color: bottom, game: game, timeLeft: timeLeft(bottom), running: clock?.running === bottom }), _jsx("p", { className: "text-center text-xl font-bold", "aria-live": "polite", children: statusText(game) }), error && _jsx(Alert, { variant: "destructive", children: error }), game.status === 'waiting' && game.yours && (_jsxs("div", { className: "flex flex-col gap-2 sm:flex-row", children: [_jsxs(Button, { size: "lg", className: "sm:flex-1", onClick: share, children: [copied ? _jsx(Check, {}) : _jsx(Share2, {}), " ", copied ? 'Link copied' : 'Share the link'] }), _jsxs(Button, { size: "lg", variant: "outline", className: "sm:flex-1", disabled: busy !== null, onClick: () => act('cancel', () => postJson(`/api/chess/games/${id}/cancel`)), children: [busy === 'cancel' ? _jsx(LoaderCircle, { className: "animate-spin" }) : _jsx(X, {}), " Cancel game"] })] })), game.status === 'waiting' && !game.yours && (_jsxs(Button, { size: "lg", disabled: busy !== null, onClick: () => (user ? act('join', () => postJson(`/api/chess/games/${id}/join`)) : login()), children: [busy === 'join' ? _jsx(LoaderCircle, { className: "animate-spin" }) : user ? null : _jsx(LogIn, {}), user ? `Join and play ${game.white ? 'black' : 'white'}` : 'Sign in to join'] })), san.length > 0 && (_jsx("ol", { className: "bg-card grid max-h-40 grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-1 overflow-y-auto rounded-lg border p-3 font-mono text-sm tabular-nums", "aria-label": "Moves", children: pairs(san).map(([w, b], i) => (_jsxs("li", { className: "contents", children: [_jsxs("span", { className: "text-muted-foreground", children: [i + 1, "."] }), _jsx("span", { children: w }), _jsx("span", { children: b ?? '' })] }, i))) })), playing && (_jsxs(Button, { variant: "outline", disabled: busy !== null, onClick: () => {
                    if (window.confirm('Resign this game? Your opponent wins.'))
                        void act('resign', () => postJson(`/api/chess/games/${id}/resign`));
                }, children: [busy === 'resign' ? _jsx(LoaderCircle, { className: "animate-spin" }) : _jsx(Flag, {}), " Resign"] })), (game.status === 'finished' || game.status === 'cancelled') && (_jsx(ButtonLink, { size: "lg", ...linkTo('/chess'), children: "New game" }))] }));
}
function PlayerBar({ player, color, game, timeLeft, running }) {
    const toMove = game.status === 'active' && game.turn === color;
    const isYou = game.you === color;
    return (_jsxs("div", { className: cn('flex min-h-12 items-center gap-3 rounded-lg border px-3 py-1.5', toMove ? 'border-primary bg-primary/10' : 'bg-card'), children: [player ? _jsx(Avatar, { name: player.name, src: player.picture, className: "size-9" }) : _jsx("span", { className: "bg-muted size-9 rounded-full" }), _jsxs("div", { className: "min-w-0 flex-1", children: [_jsxs("p", { className: "truncate font-semibold", children: [player ? player.name : 'Waiting for someone…', isYou && _jsx("span", { className: "text-muted-foreground font-normal", children: " (you)" })] }), _jsx("p", { className: "text-muted-foreground text-sm", children: color === 'w' ? 'White' : 'Black' })] }), toMove && timeLeft === null && _jsx("span", { className: "text-primary text-sm font-semibold", children: isYou ? 'Your move' : 'To move' }), timeLeft !== null && (_jsx("span", { className: cn('rounded-md px-2.5 py-1 font-mono text-xl font-bold tabular-nums', running ? (timeLeft < 20_000 ? 'bg-destructive text-white' : 'bg-primary text-primary-foreground') : 'bg-muted text-muted-foreground'), "aria-label": `${color === 'w' ? 'White' : 'Black'}’s time: ${formatClock(timeLeft)}`, children: formatClock(timeLeft) }))] }));
}
function statusText(g) {
    const name = (c) => (g.you === c ? 'You' : ((c === 'w' ? g.white : g.black)?.name ?? (c === 'w' ? 'White' : 'Black')));
    if (g.status === 'cancelled')
        return 'This game was cancelled.';
    if (g.status === 'waiting')
        return g.yours ? 'Waiting for someone to join…' : 'This game needs a second player.';
    if (g.status === 'finished') {
        if (g.result === '1/2-1/2')
            return `Draw: ${g.reason}.`;
        const winner = g.result === '1-0' ? 'w' : 'b';
        const loser = winner === 'w' ? 'b' : 'w';
        if (g.reason === 'time')
            return `${name(loser)} ran out of time. ${name(winner)} ${g.you === winner ? 'win' : 'wins'}!`;
        if (g.reason === 'resignation')
            return `${name(loser)} resigned. ${name(winner)} ${g.you === winner ? 'win' : 'wins'}!`;
        return `Checkmate! ${name(winner)} ${g.you === winner ? 'win' : 'wins'}.`;
    }
    const check = new Chess(g.fen).inCheck() ? 'Check! ' : '';
    if (g.you === g.turn)
        return `${check}Your move`;
    if (g.you)
        return `${check}${name(g.turn)} is thinking…`;
    return `${check}${g.turn === 'w' ? 'White' : 'Black'} to move`;
}
/** The clock `spent` milliseconds after it was read: the running side's time goes down. */
function shownClock(clock, spent) {
    if (!clock?.running)
        return clock;
    const side = clock.running === 'w' ? 'white' : 'black';
    return { ...clock, [side]: Math.max(0, clock[side] - spent) };
}
/** The clock right after `mover` moves, until the server answers: theirs stops (plus the increment), the other starts. */
function afterMove(clock, mover) {
    if (!clock)
        return null;
    const side = mover === 'w' ? 'white' : 'black';
    const bonus = clock.running ? clock.increment * 1000 : 0;
    return { ...clock, [side]: clock[side] + bonus, running: mover === 'w' ? 'b' : 'w' };
}
/** The moves in normal chess notation ("Nf3"), replayed from UCI. */
function sanList(moves) {
    const chess = new Chess();
    const out = [];
    for (const m of moves) {
        try {
            out.push(chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san);
        }
        catch {
            break;
        }
    }
    return out;
}
function pairs(list) {
    const out = [];
    for (let i = 0; i < list.length; i += 2)
        out.push([list[i], list[i + 1]]);
    return out;
}
