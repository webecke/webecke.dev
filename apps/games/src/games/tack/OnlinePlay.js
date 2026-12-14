import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * One online game (/tack/g/<id>), live over a WebSocket: the other player's moves show up
 * as they're made.
 *
 * While it waits for a second player, the person who started it sees the invite: the
 * link, with Share and Copy. Anyone signed in who opens the link can take the empty
 * seat; once both seats are taken, everyone else who opens it watches. When a round
 * ends, both players can ask for a rematch, which swaps who goes first. Forfeiting
 * gives the round to the other player.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, ButtonLink, Dialog, Input } from '@webecke/ui';
import { Check, Copy, Eye, Flag, LoaderCircle, LogIn, Plus, RotateCcw, Share2, Swords, WifiOff, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { other, replay } from '../../../shared/tack/rules';
import { BOARD_NAMES, TackBoard } from './Board';
import { ChalkMark } from './chalk';
import { ChalkHeading, GameLayout, HowToPlay, PlayersBar, ResultPanel, Status, TackPage, VARIANT_NAMES } from './parts';
import { useGameSocket } from './useGameSocket';
export function OnlinePlay({ id }) {
    const { user, loading, login } = useUser();
    const sock = useGameSocket(id, loading ? undefined : (user?.id ?? ''));
    const view = sock.game;
    // A move shows at once; the game's answer replaces it a moment later.
    const [pending, setPending] = useState(null);
    useEffect(() => setPending(null), [view, sock.error]);
    const game = useMemo(() => {
        if (!view)
            return null;
        const moves = pending && pending.ply === view.moves.length ? [...view.moves, pending.cell] : view.moves;
        return replay(view.variant, moves) ?? replay(view.variant, view.moves);
    }, [view, pending]);
    const [forfeiting, setForfeiting] = useState(false);
    if (sock.gone)
        return (_jsxs(TackPage, { title: "Tack", children: [_jsx("p", { className: "py-8 text-center text-lg", children: "This game doesn\u2019t exist. Games nobody opens for a month are cleared away." }), _jsxs(ButtonLink, { href: "/tack/new", className: "self-center", children: [_jsx(Plus, {}), " Start a new game"] })] }));
    if (!view || !game)
        return (_jsx(TackPage, { title: "Tack", children: _jsxs("p", { className: "text-muted-foreground flex items-center justify-center gap-2 py-10", children: [_jsx(LoaderCircle, { className: "size-5 animate-spin" }), " Loading the game\u2026"] }) }));
    const playing = view.you !== null;
    const canPlay = view.status === 'active' && view.you === game.turn && sock.connected && !pending;
    function move(cell) {
        if (!view || !canPlay)
            return;
        setPending({ cell, ply: view.moves.length });
        sock.send({ t: 'move', cell, ply: view.moves.length });
    }
    const name = (m) => view.players[m]?.name ?? m;
    const side = (m) => {
        const p = view.players[m];
        return p ? { name: p.name, picture: p.picture, person: true, note: view.you === m ? 'You' : undefined, score: view.series[m] } : { name: 'Empty seat', note: 'Waiting…', score: view.series[m] };
    };
    const title = `${VARIANT_NAMES[view.variant]} online`;
    const connection = (_jsxs(_Fragment, { children: [!sock.connected && (_jsxs("p", { className: "text-muted-foreground flex items-center gap-2 text-sm", children: [_jsx(WifiOff, { className: "size-4" }), " Reconnecting\u2026"] })), sock.error && _jsx(Alert, { variant: "destructive", children: sock.error })] }));
    // Waiting for a second player: the invite (for whoever started it), or a seat to take.
    if (view.status === 'waiting' || view.status === 'cancelled') {
        const host = view.players.X ?? view.players.O;
        const hostMark = view.players.X ? 'X' : 'O';
        return (_jsx(TackPage, { title: title, action: _jsx(WatchCount, { n: view.watching }), children: _jsxs("div", { className: "step-in flex w-full flex-col gap-4", children: [view.status === 'cancelled' ? (_jsxs(_Fragment, { children: [_jsx(Status, { title: "This game was cancelled" }), _jsxs(ButtonLink, { href: "/tack/new", size: "lg", className: "sm:self-start", children: [_jsx(Plus, {}), " Start a new game"] })] })) : view.host ? (_jsxs(_Fragment, { children: [_jsx(Status, { title: "Invite someone", detail: `You play ${hostMark === 'X' ? 'first, as X' : 'second, as O'}. The game starts when they open the link.` }), _jsx(Invite, {}), _jsx("p", { className: "text-muted-foreground text-sm", children: "Anyone signed in who opens the link first takes the other seat. After that, anyone with the link can watch. The game also shows under \u201CJoin a game\u201D on Tack\u2019s page." }), _jsxs("p", { className: "text-muted-foreground flex items-center gap-2", "aria-live": "polite", children: [_jsx(LoaderCircle, { className: "size-4 animate-spin" }), " Waiting for someone to join\u2026"] }), connection, _jsxs(Button, { variant: "ghost", className: "sm:self-start", onClick: () => sock.send({ t: 'cancel' }), disabled: !sock.connected, children: [_jsx(X, {}), " Cancel this game"] })] })) : (_jsxs(_Fragment, { children: [_jsx(Status, { title: `${host?.name ?? 'Someone'} wants a game`, detail: `${VARIANT_NAMES[view.variant]}. You’d play ${hostMark === 'X' ? 'second, as O' : 'first, as X'}.` }), _jsxs("div", { className: "chalk-card flex items-center gap-3 p-4", children: [_jsx(ChalkMark, { mark: other(hostMark), className: "size-12" }), _jsx("p", { className: "flex-1", children: "Take the empty seat to play. Or stay on this page to watch once someone else joins." })] }), connection, user ? (_jsxs(Button, { size: "lg", className: "sm:self-start sm:px-10", onClick: () => sock.send({ t: 'join' }), disabled: !sock.connected, children: [_jsx(Swords, {}), " Join and play"] })) : (_jsxs(Button, { size: "lg", className: "sm:self-start sm:px-10", onClick: () => login(), disabled: loading, children: [_jsx(LogIn, {}), " Sign in to join"] }))] })), _jsx(HowToPlay, { variant: view.variant })] }) }));
    }
    const e = view.ending;
    let status;
    let detail = '';
    if (view.status === 'finished' && e) {
        if (e.winner === 'draw')
            status = 'It’s a draw!';
        else if (view.you)
            status = e.winner === view.you ? 'You win!' : `${name(e.winner)} wins`;
        else
            status = `${name(e.winner)} wins!`;
        if (e.winner !== 'draw' && e.reason === 'resigned')
            detail = view.you === other(e.winner) ? 'You forfeited.' : `${name(other(e.winner))} forfeited.`;
        else if (view.round > 1)
            detail = `Round ${view.round}`;
    }
    else {
        status = view.you === game.turn ? 'Your turn' : view.you ? `${name(game.turn)}’s turn` : `${name(game.turn)}’s turn (${game.turn})`;
        if (view.variant === 'ultimate') {
            const who = view.you === game.turn ? 'Play' : view.you ? 'They play' : 'Playing';
            detail = game.active === null ? `${who} in any open board` : `${who} in the ${BOARD_NAMES[game.active]} board`;
        }
        else if (view.round > 1)
            detail = `Round ${view.round}`;
    }
    const won = view.status === 'finished' && !!e && e.winner !== 'draw' && e.winner === view.you;
    return (_jsxs(TackPage, { wide: true, title: title, action: _jsx(WatchCount, { n: view.watching }), children: [_jsxs(GameLayout, { players: _jsx(PlayersBar, { x: side('X'), o: side('O'), draws: view.series.draws, turn: view.status === 'active' ? game.turn : null }), status: _jsx(Status, { title: status, detail: detail }), board: _jsx(TackBoard, { game: game, canPlay: canPlay, onPlay: move, ended: view.status !== 'active' }), children: [connection, view.status === 'finished' && playing && (_jsxs(ResultPanel, { title: "Another round?", celebrate: won, burst: `${view.id}:${view.round}`, children: [_jsx(RematchButton, { view: view, name: name, onClick: () => sock.send({ t: 'rematch' }), disabled: !sock.connected }), _jsxs(ButtonLink, { href: "/tack/new", variant: "ghost", children: [_jsx(Plus, {}), " New game"] })] })), view.status === 'active' && playing && (_jsxs(Button, { variant: "ghost", className: "lg:self-start", onClick: () => setForfeiting(true), children: [_jsx(Flag, {}), " Forfeit"] })), !playing && (_jsxs("p", { className: "text-muted-foreground flex items-center gap-2 text-sm", children: [_jsx(Eye, { className: "size-4" }), " You\u2019re watching. Moves show up as they\u2019re made."] })), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsx(ChalkHeading, { className: "text-base", children: "Invite people to watch" }), _jsx(Invite, { compact: true })] }), _jsx(HowToPlay, { variant: view.variant })] }), _jsx(Dialog, { open: forfeiting, onClose: () => setForfeiting(false), title: "Forfeit this round?", description: `${view.you ? name(other(view.you)) : 'They'} win${view.you ? 's' : ''} this round, and it counts as a loss in your records. You can still ask for a rematch.`, footer: _jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: () => setForfeiting(false), children: "Keep playing" }), _jsxs(Button, { variant: "destructive", onClick: () => {
                                sock.send({ t: 'resign' });
                                setForfeiting(false);
                            }, children: [_jsx(Flag, {}), " Forfeit"] })] }) })] }));
}
/** This game's link, with Share (where the phone has it) and Copy. */
function Invite({ compact = false }) {
    const url = location.href;
    const [copied, setCopied] = useState(false);
    const canShare = typeof navigator.share === 'function';
    async function copy() {
        await navigator.clipboard.writeText(url).catch(() => { });
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    }
    async function share() {
        await navigator.share({ title: 'Play Tack with me', url }).catch(() => { });
    }
    return (_jsxs("div", { className: compact ? 'flex flex-col gap-2' : 'chalk-card flex flex-col gap-3 p-4', children: [_jsx(Input, { readOnly: true, value: url, "aria-label": "Link to this game", onFocus: (e) => e.currentTarget.select(), className: "bg-white/5 font-mono text-sm" }), _jsxs("div", { className: "flex gap-2", children: [canShare && (_jsxs(Button, { size: compact ? 'default' : 'lg', className: "flex-1", onClick: share, children: [_jsx(Share2, {}), " Share"] })), _jsxs(Button, { size: compact ? 'default' : 'lg', variant: canShare ? 'outline' : 'default', className: canShare ? 'flex-1 bg-transparent' : 'flex-1', onClick: copy, children: [copied ? _jsx(Check, {}) : _jsx(Copy, {}), " ", copied ? 'Copied' : 'Copy link'] })] })] }));
}
function WatchCount({ n }) {
    if (n === 0)
        return null;
    return (_jsxs("span", { className: "text-muted-foreground flex items-center gap-1 text-sm", "aria-label": `${n} watching`, children: [_jsx(Eye, { className: "size-4" }), " ", n] }));
}
function RematchButton({ view, name, onClick, disabled }) {
    const me = view.you;
    const them = other(me);
    if (view.rematch.includes(me))
        return (_jsxs(Button, { size: "lg", disabled: true, children: [_jsx(LoaderCircle, { className: "animate-spin" }), " Waiting for ", name(them), "\u2026"] }));
    return (_jsxs(Button, { size: "lg", onClick: onClick, disabled: disabled, children: [_jsx(RotateCcw, {}), " ", view.rematch.includes(them) ? `${name(them)} wants a rematch: play` : 'Rematch'] }));
}
