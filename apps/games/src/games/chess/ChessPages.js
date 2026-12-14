import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Chess, for anyone: start a game, someone joins it, and you play. Two pages: /chess is
 * the lobby, /chess/g/<id> is a game.
 */
import { Container } from '@webecke/ui';
import { ArrowLeft } from 'lucide-react';
import { Link } from '../../router';
import { GamePage } from './GamePage';
import { Lobby } from './Lobby';
export function ChessLobby() {
    return (_jsxs(Container, { className: "flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6 sm:py-8", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx(Link, { href: "/", "aria-label": "All games", className: "hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none", children: _jsx(ArrowLeft, { className: "size-5" }) }), _jsx("h2", { className: "text-xl font-bold", children: "Chess" })] }), _jsx(Lobby, {})] }));
}
export function ChessGame({ id }) {
    return (_jsx(Container, { className: "flex flex-1 flex-col gap-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8", children: _jsx(GamePage, { id: id }, id) }));
}
