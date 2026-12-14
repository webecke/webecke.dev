import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Waddles' leaderboards ("leader birds" on the page): fastest on today's puzzle and on each level,
 * and the highest level each person has beaten. Signed-in people only.
 *
 * Time boards show every run (each person's fastest, with or without super penguin)
 * or only runs without super penguin; the choice is kept on the phone. The parts are the
 * shared ones in components/Leaderboard.tsx.
 *
 *   /waddles/leaderbird                 today's puzzle
 *   /waddles/leaderbird/daily/<day>     another day's puzzle
 *   /waddles/leaderbird/level/<n>       level n
 *   /waddles/leaderbird/furthest        furthest level
 */
import { useUser } from '@webecke/sdk/react';
import { Button, Container, NativeSelect } from '@webecke/ui';
import { useEffect, useMemo, useState } from 'react';
import { clock, today } from '../../../shared/boards';
import { api } from '../../api';
import { BoardList, BoardTabs, EmptyBoard, LeaderboardHeader, LeaderboardSection, SignInPrompt, SignedIn } from '../../components/Leaderboard';
import { navigate } from '../../router';
import { Lives } from './Lives';
import { Penguin } from './Penguin';
import { Scene } from './Scene';
import { loadProgress, loadRuns, saveRuns } from './storage';
import { sendUnsent } from './sync';
/** The page for a board: "furthest", "level:12" or "daily:2026-12-13". */
export function boardPath(board) {
    if (board === 'furthest')
        return '/waddles/leaderbird/furthest';
    if (board.startsWith('level:'))
        return `/waddles/leaderbird/level/${board.slice(6)}`;
    const day = board.slice(6);
    return day === today() ? '/waddles/leaderbird' : `/waddles/leaderbird/daily/${day}`;
}
/** Every run, or only runs without super penguin: kept on the phone, for every time board. */
function useRuns() {
    const [runs, setRuns] = useState(loadRuns);
    return [
        runs,
        (next) => {
            setRuns(next);
            saveRuns(next);
        },
    ];
}
export function LeaderboardPage({ board }) {
    const [runs, setRuns] = useRuns();
    const sent = useSendUnsent();
    const tab = board === 'furthest' ? 'furthest' : board.startsWith('level:') ? 'level' : 'today';
    const reached = useMemo(() => loadProgress().level, []);
    const level = board.startsWith('level:') ? Number(board.slice(6)) : null;
    // Levels you can pick: every one you've opened, and whichever is showing.
    const levels = Array.from({ length: Math.max(reached, level ?? 1) }, (_, i) => i + 1);
    const lastSolved = Math.max(1, reached - 1);
    const tabs = [
        { id: 'today', label: 'Today', href: '/waddles/leaderbird' },
        { id: 'level', label: 'Levels', href: `/waddles/leaderbird/level/${lastSolved}` },
        { id: 'furthest', label: 'Furthest', href: '/waddles/leaderbird/furthest' },
    ];
    return (_jsxs(Container, { className: "flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8", children: [_jsx(LeaderboardHeader, { title: "Leader birds", back: "/waddles", backLabel: "Back to Waddles" }), _jsx(BoardTabs, { tabs: tabs, current: tab }), tab === 'level' && (_jsxs("label", { className: "flex items-center gap-3", children: [_jsx("span", { className: "font-medium", children: "Level" }), _jsx(NativeSelect, { className: "flex-1", value: level ?? 1, onChange: (e) => navigate(`/waddles/leaderbird/level/${e.target.value}`, true), children: levels.map((n) => (_jsxs("option", { value: n, children: ["Level ", n] }, n))) })] })), _jsxs("div", { className: "flex flex-col gap-1", children: [_jsx("h3", { className: "text-lg font-bold", children: heading(board) }), _jsx("p", { className: "text-muted-foreground text-sm", children: tab === 'furthest'
                            ? 'The highest level each person has beaten, and the lives they had left when they did. A tie goes to whoever got there first.'
                            : 'Each person’s first solve, timed if it was in 3-lives mode without a hint (however many lives were lost). Replays don’t count. A tie goes to whoever set it first.' })] }), tab !== 'furthest' && _jsx(RunsSwitch, { runs: runs, onChange: setRuns }), _jsx(SignedIn, { prompt: _jsx(SignInPrompt, { art: _jsx(Scene, { className: "h-40 w-full" }), children: "Sign in to see who\u2019s fastest and furthest, and to get on the leader birds yourself." }), children: _jsx(WaddleBoardList, { board: board, withoutSuper: tab !== 'furthest' && runs === 'without-super', refresh: sent }) })] }));
}
/**
 * Sends any solves this phone still holds (see sync.ts) once you're signed in. Returns a
 * number that goes up when some went, so the board on show can load again.
 */
function useSendUnsent() {
    const { user } = useUser();
    const signedIn = !!user;
    const [sent, setSent] = useState(0);
    useEffect(() => {
        if (!signedIn)
            return;
        let live = true;
        void sendUnsent().then((r) => live && r.sent > 0 && setSent((n) => n + 1));
        return () => {
            live = false;
        };
    }, [signedIn]);
    return sent;
}
function heading(board) {
    if (board === 'furthest')
        return 'Who’s got the furthest';
    if (board.startsWith('level:'))
        return `Fastest on level ${board.slice(6)}`;
    return board === `daily:${today()}` ? 'Fastest on today’s puzzle' : `Fastest on ${board.slice(6)}`;
}
function RunsSwitch({ runs, onChange }) {
    return (_jsxs("div", { className: "flex flex-col gap-1.5", children: [_jsxs("div", { className: "bg-muted grid grid-cols-2 gap-1 rounded-lg p-1", role: "group", "aria-label": "Which runs", children: [_jsx(Button, { variant: runs === 'all' ? 'default' : 'ghost', "aria-pressed": runs === 'all', onClick: () => onChange('all'), children: "All runs" }), _jsx(Button, { variant: runs === 'without-super' ? 'default' : 'ghost', "aria-pressed": runs === 'without-super', onClick: () => onChange('without-super'), children: "Organic" })] }), _jsx("p", { className: "text-muted-foreground text-center text-sm", children: "Organic: solved without super penguin. Each person gets one go at each: their first solve with super penguin, and their first organic one." })] }));
}
/** A leaderboard inside another page: under a round's board, or on Waddles' page. */
function Section({ board, children }) {
    return (_jsx(LeaderboardSection, { title: heading(board), href: boardPath(board), signIn: "Sign in to see the leader bird, and to get on it yourself.", children: children }));
}
/** Under a round's board: who's fastest on it, and where you are. */
export function RoundLeaderboard({ board }) {
    const [runs, setRuns] = useRuns();
    return (_jsxs(Section, { board: board, children: [_jsx(RunsSwitch, { runs: runs, onChange: setRuns }), _jsx(WaddleBoardList, { board: board, withoutSuper: runs === 'without-super' })] }));
}
/** On Waddles' page: who's beaten the highest level. */
export function FurthestLeaderboard() {
    return (_jsx(Section, { board: "furthest", children: _jsx(WaddleBoardList, { board: "furthest", withoutSuper: false }) }));
}
function WaddleBoardList({ board, withoutSuper, refresh }) {
    const furthest = board === 'furthest';
    const query = withoutSuper ? '?without=super' : '';
    return (_jsx(BoardList, { board: board + query, load: () => api(`/api/waddle/boards/${encodeURIComponent(board)}${query}`), refresh: refresh, empty: _jsx(EmptyBoard, { art: _jsx(Penguin, { className: "size-16" }), children: furthest
                ? 'Nobody’s beaten a level yet.'
                : withoutSuper
                    ? 'Nobody’s on this one yet. Solve it organic, in 3-lives mode without a hint, to be first.'
                    : 'Nobody’s on this one yet. Solve it in 3-lives mode without a hint to be first.' }), show: (row) => ({
            value: furthest ? `Level ${row.value}` : clock(row.value),
            detail: row.lives !== undefined && _jsx(Lives, { left: row.lives, small: true }),
            note: row.superPenguin && 'super penguin',
        }) }));
}
