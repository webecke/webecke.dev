import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The arcade games' leaderboards: each person's best run today, and their best ever.
 * Signed-in people only. The parts are the shared ones in components/Leaderboard.tsx.
 *
 *   /<game>/leaderbird        today
 *   /<game>/leaderbird/best   all time
 */
import { Container } from '@webecke/ui';
import { ARCADE_NAMES, reachedLabel } from '../../../shared/arcade';
import { clock, today } from '../../../shared/boards';
import { api } from '../../api';
import { BoardList, BoardTabs, EmptyBoard, LeaderboardHeader, LeaderboardSection, SignInPrompt, SignedIn } from '../../components/Leaderboard';
import { sendRuns } from './sync';
const SIGN_IN = 'Sign in to see the leader birds, and to get on them yourself. Today’s runs still count if you sign in later today.';
export function ArcadeLeaderboardPage({ game, board }) {
    const tabs = [
        { id: 'today', label: 'Today', href: `/${game}/leaderbird` },
        { id: 'best', label: 'All time', href: `/${game}/leaderbird/best` },
    ];
    return (_jsxs(Container, { className: "flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8", children: [_jsx(LeaderboardHeader, { title: `${ARCADE_NAMES[game]} leader birds`, back: `/${game}`, backLabel: `Back to ${ARCADE_NAMES[game]}` }), _jsx(BoardTabs, { tabs: tabs, current: board }), _jsxs("p", { className: "text-muted-foreground text-sm", children: [board === 'best' ? 'Everyone’s best run ever.' : 'Everyone’s best run today. Play as many as you like: only your best counts.', " A tie goes to whoever got further, then whoever got there first."] }), _jsx(SignedIn, { prompt: _jsx(SignInPrompt, { children: SIGN_IN }), children: _jsx(ArcadeBoardList, { game: game, board: board === 'best' ? 'best' : `daily:${today()}` }) })] }));
}
/** Beside or under a game: today's leaderboard, after sending anything waiting. */
export function TodayLeaderboard({ game, refresh }) {
    return (_jsx(LeaderboardSection, { title: "Today\u2019s leader bird", href: `/${game}/leaderbird`, linkLabel: "See all", signIn: SIGN_IN, children: _jsx(ArcadeBoardList, { game: game, board: `daily:${today()}`, refresh: refresh, limit: 5 }) }));
}
function ArcadeBoardList({ game, board, refresh, limit }) {
    return (_jsx(BoardList, { board: `${game}:${board}`, load: () => sendRuns(game).then(() => api(`/api/${game}/boards/${encodeURIComponent(board)}`)), refresh: refresh, limit: limit, compact: limit !== undefined, empty: _jsx(EmptyBoard, { children: board === 'best' ? 'Nobody’s played yet.' : 'Nobody’s played today yet. Be the first!' }), show: (row) => ({ value: row.score.toLocaleString(), detail: `${reachedLabel(game, row.reached)} · ${clock(row.seconds)}` }) }));
}
