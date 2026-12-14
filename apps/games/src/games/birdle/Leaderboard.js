import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Birdle's leaderboards: who got each day's word in the fewest tries (then fastest), and
 * who's won the most days. Signed-in people only. The parts are the shared ones in
 * components/Leaderboard.tsx.
 *
 *   /birdle/leaderbird        today's word
 *   /birdle/leaderbird/wins   every day: most wins
 */
import { Container } from '@webecke/ui';
import { TRIES } from '../../../shared/birdle';
import { clock, today } from '../../../shared/boards';
import { api } from '../../api';
import { BoardList, BoardTabs, EmptyBoard, LeaderboardHeader, LeaderboardSection, SignInPrompt, SignedIn } from '../../components/Leaderboard';
import { Bird } from './Bird';
import { sendResults } from './sync';
export function BirdleLeaderboardPage({ board }) {
    const tabs = [
        { id: 'today', label: 'Today', href: '/birdle/leaderbird' },
        { id: 'wins', label: 'All time', href: '/birdle/leaderbird/wins' },
    ];
    return (_jsxs(Container, { className: "flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8", children: [_jsx(LeaderboardHeader, { title: "Leader birds", back: "/birdle", backLabel: "Back to Birdle" }), _jsx(BoardTabs, { tabs: tabs, current: board }), _jsxs("div", { className: "flex flex-col gap-1", children: [_jsx("h3", { className: "text-lg font-bold", children: board === 'wins' ? 'Most days won' : 'Today’s word' }), _jsx("p", { className: "text-muted-foreground text-sm", children: board === 'wins'
                            ? 'Every day’s word, counted once each. A tie goes to fewer tries on average.'
                            : 'Fewest tries wins; a tie goes to whoever was quicker, from their first letter to their last guess. Your first go at the day’s word is the one that counts.' })] }), _jsx(SignedIn, { prompt: _jsx(SignInPrompt, { art: _jsx(Bird, { className: "size-24" }), children: "Sign in to see who\u2019s hatched it fastest, and to get on the leader birds yourself." }), children: _jsx(BirdleBoardList, { board: board === 'wins' ? 'wins' : `daily:${today()}` }) })] }));
}
/** Under a finished daily word: who did best on it, and where you are. */
export function DayLeaderboard({ day }) {
    return (_jsx(LeaderboardSection, { title: "Today\u2019s leader bird", href: "/birdle/leaderbird", signIn: "Sign in to see the leader bird, and to get on it yourself. Today\u2019s word still counts if you sign in later today.", children: _jsx(BirdleBoardList, { board: `daily:${day}` }) }));
}
/** Sends anything waiting on the phone first, so your own result is on the board it shows. */
function BirdleBoardList({ board }) {
    return (_jsx(BoardList, { board: board, load: () => sendResults().then(() => api(`/api/birdle/boards/${encodeURIComponent(board)}`)), empty: _jsx(EmptyBoard, { art: _jsx(Bird, { className: "size-16" }), children: board === 'wins' ? 'Nobody’s finished a daily word yet.' : 'Nobody’s finished today’s word yet. Be the first!' }), show: show }));
}
function show(row) {
    if (row.wins !== undefined) {
        return { value: `${row.wins} ${row.wins === 1 ? 'win' : 'wins'}`, detail: `${row.played} played${row.average !== undefined ? ` · ${row.average} tries avg` : ''}` };
    }
    return {
        value: row.won ? `${row.tries}/${TRIES}` : `X/${TRIES}`,
        detail: row.seconds !== undefined ? clock(row.seconds) : row.won ? 'untimed' : 'didn’t get it',
    };
}
