import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Rows for Tack's lists of games: online games (yours, ones to join, ones to watch) and
 * games on this phone, each a whole-row link.
 */
import { Avatar, Badge, cn } from '@webecke/ui';
import { Eye, Smartphone } from 'lucide-react';
import { replay } from '../../../shared/tack/rules';
import { Link } from '../../router';
import { ago } from '../chess/hooks';
import { Thumbnail } from './Board';
import { ChalkMark } from './chalk';
import { COMPUTERS, ComputerFace } from './computers';
import { VARIANT_NAMES } from './parts';
function Row({ href, picture, title, detail, aside }) {
    return (_jsx("li", { children: _jsxs(Link, { href: href, className: cn('chalk-card flex min-h-16 items-center gap-3 p-3 transition-colors', 'hover:bg-white/6 active:bg-white/10 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none'), children: [picture, _jsxs("div", { className: "min-w-0 flex-1", children: [_jsx("p", { className: "truncate font-semibold", children: title }), _jsx("p", { className: "text-muted-foreground truncate text-sm", children: detail })] }), aside] }) }));
}
/** A list of rows, or `empty` when there are none. */
export function GameList({ children, empty }) {
    if (children.length === 0)
        return empty ? _jsx("p", { className: "text-muted-foreground py-1", children: empty }) : null;
    return _jsx("ul", { className: "flex flex-col gap-2", children: children });
}
/** Two goats, overlapping (or one, with an empty seat). */
function Faces({ game }) {
    const seat = (p, mark) => p ? (_jsx(Avatar, { name: p.name, src: p.picture, className: "border-background size-9 border-2" })) : (_jsx("span", { className: "border-foreground/30 flex size-9 items-center justify-center rounded-full border-2 border-dashed", children: _jsx(ChalkMark, { mark: mark, className: "size-5 opacity-60" }) }));
    return (_jsxs("span", { className: "flex shrink-0 -space-x-3", children: [seat(game.players.X, 'X'), seat(game.players.O, 'O')] }));
}
/** An online game: `mine` (yours), `join` (waiting for someone) or `watch` (other people's). */
export function OnlineRow({ game, kind }) {
    const x = game.players.X?.name;
    const o = game.players.O?.name;
    const title = game.status === 'waiting' ? (kind === 'mine' ? 'Waiting for someone to join' : `${x ?? o} wants a game`) : `${x ?? '?'} vs ${o ?? '?'}`;
    const detail = game.status === 'waiting'
        ? `${VARIANT_NAMES[game.variant]} · ${kind === 'mine' ? `you go ${x ? 'first' : 'second'}` : `you’d go ${x ? 'second' : 'first'}`} · ${ago(game.createdAt)}`
        : `${VARIANT_NAMES[game.variant]} · ${game.round > 1 ? `round ${game.round} · ` : ''}${game.moves} ${game.moves === 1 ? 'move' : 'moves'} · ${ago(game.updatedAt)}`;
    let aside;
    if (kind === 'join')
        aside = _jsx(Badge, { children: "Join" });
    else if (kind === 'watch')
        aside = (_jsxs("span", { className: "text-muted-foreground flex items-center gap-1 text-sm", children: [_jsx(Eye, { className: "size-4" }), " Watch"] }));
    else if (game.status === 'waiting')
        aside = _jsx(Badge, { variant: "secondary", children: "Invite" });
    else if (game.status === 'finished')
        aside = _jsx(Badge, { variant: "secondary", children: "Round over" });
    else
        aside = game.turn === game.you ? _jsx(Badge, { variant: "highlight", children: "Your move" }) : _jsx(Badge, { variant: "secondary", children: "Their move" });
    return _jsx(Row, { href: `/tack/g/${game.id}`, picture: _jsx(Faces, { game: game }), title: title, detail: detail, aside: aside });
}
/** A game on this phone, against the computer or a friend. */
export function LocalRow({ saved }) {
    const { variant, opponent, game } = saved;
    const position = replay(variant, game.moves);
    const n = game.moves.length;
    const title = opponent === 'friend' ? (_jsxs("span", { className: "flex items-center gap-1.5", children: [_jsx(Smartphone, { className: "size-4" }), " Two players, this phone"] })) : (_jsxs("span", { className: "flex items-center gap-1.5", children: [_jsx(ComputerFace, { level: opponent, className: "size-5" }), " vs ", COMPUTERS[opponent].name] }));
    return (_jsx(Row, { href: `/tack/play/${variant}/${opponent}`, picture: position && _jsx(Thumbnail, { game: position }), title: title, detail: `${VARIANT_NAMES[variant]} · ${n} ${n === 1 ? 'move' : 'moves'}`, aside: _jsx(Badge, { variant: opponent === 'friend' ? 'secondary' : 'highlight', children: opponent === 'friend' ? 'Continue' : 'Your move' }) }));
}
