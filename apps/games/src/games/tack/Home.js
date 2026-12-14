import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Tack's front page (/tack): a big New game button (it opens the step-by-step flow,
 * NewGame.tsx), then
 *
 * - Continue: your unfinished games, on this phone and online, your move first;
 * - Join a game: online games waiting for a second player;
 * - Watch: other people's games from the last two weeks;
 * - your records, in short.
 *
 * Online games refresh every few seconds. On a desktop the lists sit in two columns.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, ButtonLink, buttonVariants } from '@webecke/ui';
import { ChevronRight, LoaderCircle, LogIn, Plus, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { LEVELS } from '../../../shared/tack/ai';
import { emptyTally } from '../../../shared/tack/online';
import { VARIANTS, replay } from '../../../shared/tack/rules';
import { Link } from '../../router';
import { usePoll } from '../chess/hooks';
import { getLobby, getRecords, sendResults } from './api';
import { ChalkMark } from './chalk';
import { COMPUTERS, ComputerFace } from './computers';
import { GameList, LocalRow, OnlineRow } from './lists';
import { ChalkHeading, HowToPlay, TackPage, TallyLine } from './parts';
import { listLocal } from './storage';
const add = (a, b) => ({ wins: a.wins + b.wins, losses: a.losses + b.losses, draws: a.draws + b.draws });
export function TackHome() {
    const { user, loading } = useUser();
    const [lobby, setLobby] = useState(null);
    const [lobbyError, setLobbyError] = useState(null);
    const [records, setRecords] = useState(null);
    const local = useMemo(() => listLocal((v, moves) => !!replay(v, moves)?.result), []);
    usePoll(() => getLobby()
        .then((l) => {
        setLobby(l);
        setLobbyError(null);
    })
        .catch((e) => setLobbyError(e.message)), 5000, !loading);
    // Signed in: send any games against the computer played signed out, then show the records.
    useEffect(() => {
        if (!user)
            return;
        let live = true;
        void sendResults()
            .then(getRecords)
            .then((r) => live && setRecords(r))
            .catch(() => { });
        return () => {
            live = false;
        };
    }, [user]);
    // Your unfinished online games: your move first, then waiting for someone to join, then their move.
    const mine = (lobby?.mine ?? []).filter((g) => g.status === 'active' || g.status === 'waiting').sort((a, b) => rank(a) - rank(b));
    function rank(g) {
        if (g.status === 'active')
            return g.turn === g.you ? 0 : 2;
        return 1;
    }
    const yourMove = mine.filter((g) => g.status === 'active' && g.turn === g.you);
    const otherMine = mine.filter((g) => !yourMove.includes(g));
    return (_jsx(TackPage, { wide: true, title: "Tack", back: "/", backLabel: "All games", children: _jsxs("div", { className: "grid w-full grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-12", children: [_jsxs("div", { className: "flex flex-col gap-6", children: [_jsx(Hero, {}), _jsxs("section", { className: "flex flex-col gap-2", children: [_jsx(ChalkHeading, { children: "Continue" }), _jsx(GameList, { empty: "No games going. Start one above.", children: [
                                        ...yourMove.map((g) => _jsx(OnlineRow, { game: g, kind: "mine" }, g.id)),
                                        ...local.map((s) => _jsx(LocalRow, { saved: s }, `${s.variant}:${s.opponent}`)),
                                        ...otherMine.map((g) => _jsx(OnlineRow, { game: g, kind: "mine" }, g.id)),
                                    ] }), !lobby && !lobbyError && user && _jsx(Loading, { text: "Loading your online games\u2026" })] })] }), _jsxs("div", { className: "flex flex-col gap-6", children: [_jsxs("section", { className: "flex flex-col gap-2", children: [_jsx(ChalkHeading, { children: "Join a game" }), lobbyError && !lobby ? (_jsx(Alert, { variant: "destructive", children: lobbyError })) : !lobby ? (_jsx(Loading, { text: "Looking for games\u2026" })) : (_jsx(GameList, { empty: "Nobody\u2019s waiting for a game right now. Start one and send someone the link.", children: lobby.waiting.map((g) => (_jsx(OnlineRow, { game: g, kind: "join" }, g.id))) }))] }), lobby && lobby.live.length > 0 && (_jsxs("section", { className: "flex flex-col gap-2", children: [_jsx(ChalkHeading, { children: "Watch" }), _jsx(GameList, { children: lobby.live.map((g) => (_jsx(OnlineRow, { game: g, kind: "watch" }, g.id))) })] })), _jsx(RecordsCard, { signedIn: !!user, loading: loading, records: records }), _jsx(HowToPlay, { variant: "ultimate" })] })] }) }));
}
function Loading({ text }) {
    return (_jsxs("p", { className: "text-muted-foreground flex items-center gap-2 py-1", children: [_jsx(LoaderCircle, { className: "size-4 animate-spin" }), " ", text] }));
}
/** The big start: a doodle of the game, and New game. */
function Hero() {
    return (_jsxs("div", { className: "chalk-card flex flex-col gap-4 p-5", children: [_jsxs("div", { className: "flex items-center gap-4", children: [_jsx("div", { className: "relative grid size-20 shrink-0 grid-cols-3 grid-rows-3 gap-1", "aria-hidden": true, children: ['X', null, 'O', null, 'X', null, 'O', null, 'X'].map((m, i) => (_jsx("span", { className: "border-foreground/25 flex items-center justify-center rounded-sm border", children: m && _jsx(ChalkMark, { mark: m, className: "size-full" }) }, i))) }), _jsxs("div", { className: "min-w-0", children: [_jsx("p", { className: "chalk-text font-heading text-2xl leading-tight font-bold", children: "Tic-tac-toe, and then some" }), _jsx("p", { className: "text-muted-foreground", children: "Classic or ultimate. Play the computer, a friend here, or anyone online." })] })] }), _jsxs(ButtonLink, { href: "/tack/new", size: "lg", className: "text-lg", children: [_jsx(Plus, {}), " New game"] })] }));
}
function RecordsCard({ signedIn, loading, records }) {
    const { login } = useUser();
    if (loading)
        return null;
    if (!signedIn)
        return (_jsxs("section", { className: "chalk-card flex flex-col items-start gap-3 p-4", children: [_jsx(ChalkHeading, { children: "Your records" }), _jsx("p", { className: "text-muted-foreground", children: "Sign in to keep your wins and losses, online and against each computer. Games you play now count when you do." }), _jsxs(Button, { variant: "outline", className: "bg-transparent", onClick: () => login(), children: [_jsx(LogIn, {}), " Sign in"] })] }));
    const online = records ? VARIANTS.reduce((t, v) => add(t, records.online[v]), emptyTally()) : null;
    return (_jsxs("section", { className: "chalk-card flex flex-col gap-3 p-4", children: [_jsxs("div", { className: "flex items-center justify-between gap-2", children: [_jsx(ChalkHeading, { children: "Your records" }), _jsxs(Link, { href: "/tack/records", className: buttonVariants({ variant: 'ghost', size: 'sm' }), children: [_jsx(Trophy, {}), " All records ", _jsx(ChevronRight, { className: "size-4" })] })] }), !records ? (_jsx(Loading, { text: "Loading\u2026" })) : (_jsxs("ul", { className: "flex flex-col gap-2", children: [LEVELS.map((l) => (_jsxs("li", { className: "flex items-center gap-3", children: [_jsx(ComputerFace, { level: l, className: "size-8" }), _jsx("span", { className: "min-w-0 flex-1 truncate", children: COMPUTERS[l].name }), _jsx(TallyLine, { tally: VARIANTS.reduce((t, v) => add(t, records.computer[v][l]), emptyTally()) })] }, l))), _jsxs("li", { className: "flex items-center gap-3", children: [_jsx("span", { className: "flex size-8 items-center justify-center", children: _jsx(ChalkMark, { mark: "X", className: "size-6" }) }), _jsx("span", { className: "min-w-0 flex-1 truncate", children: "Online" }), _jsx(TallyLine, { tally: online })] })] }))] }));
}
