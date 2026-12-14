import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Waddles' front page: carry on, today's puzzle, how to play, and every level you've reached. */
import { Button, Card, CardContent, CardHeader, CardTitle, Container, cn } from '@webecke/ui';
import { CalendarDays, Check, Play } from 'lucide-react';
import { useUser } from '@webecke/sdk/react';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import { Link, navigate } from '../../router';
import { FurthestLeaderboard } from './LeaderboardPage';
import { sendUnsent } from './sync';
import { dailyRound, levelRound } from './levels';
import { Mark, Penguin } from './Penguin';
import { Scene } from './Scene';
import { Lives } from './Lives';
import { asSwitch, haptic, hapticsAvailable } from './haptics';
import { clock } from '../../../shared/boards';
import { loadGame, loadHaptics, loadMode, loadProgress, loadSuperPenguin, mergeSolved, saveHaptics, saveMode, saveSuperPenguin } from './storage';
export function WaddleHome() {
    const [progress, setProgress] = useState(loadProgress);
    const { user } = useUser();
    // Set once this phone's progress has reached the account, so the furthest leaderboard
    // shows it.
    const [synced, setSynced] = useState(false);
    // Signed in: share this phone's progress with the account, pick up any made on another
    // phone, and send any solves that didn't reach the leaderboard when they were made.
    useEffect(() => {
        if (!user)
            return;
        api('/api/waddle/progress', { method: 'POST', body: JSON.stringify({ solved: loadProgress().level - 1 }) })
            .then(({ solved }) => setProgress(mergeSolved(solved)))
            .then(() => sendUnsent())
            .catch(() => { }) // Offline: this phone's progress is enough for now.
            .finally(() => setSynced(true));
    }, [user]);
    const daily = dailyRound();
    const dailyBest = progress.best[daily.key];
    const current = levelRound(progress.level);
    const started = loadGame(current.key, current.size)?.board.some(Boolean);
    const [mode, setMode] = useState(loadMode);
    const [haptics, setHaptics] = useState(loadHaptics);
    const [superPenguin, setSuperPenguin] = useState(loadSuperPenguin);
    function pick(m) {
        setMode(m);
        saveMode(m);
    }
    function pickSuper(on) {
        setSuperPenguin(on);
        saveSuperPenguin(on);
    }
    function pickHaptics(on) {
        setHaptics(on);
        saveHaptics(on);
        if (on)
            haptic('tick'); // A sample, so you know what it feels like.
    }
    return (_jsxs(Container, { className: "flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10", children: [_jsx(Scene, { className: "h-56 sm:h-64", children: _jsxs("div", { className: "relative max-w-[75%] px-5 pt-4", children: [_jsx("h2", { className: "text-4xl font-bold text-[#0d3b52] dark:text-white", children: "Waddles" }), _jsx("p", { className: "font-medium text-[#24536b] dark:text-sky-100", children: "Every penguin needs its own ice." })] }) }), _jsxs("div", { className: "flex flex-col gap-2 sm:flex-row", children: [_jsxs(Button, { size: "lg", className: "w-full sm:flex-1", onClick: () => navigate(`/waddles/${progress.level}`), children: [_jsx(Play, {}), " ", started ? 'Keep going' : 'Play', ": level ", progress.level] }), _jsxs(Button, { size: "lg", variant: "outline", className: "w-full sm:flex-1", onClick: () => navigate('/waddles/today'), children: [dailyBest !== undefined ? _jsx(Check, {}) : _jsx(CalendarDays, {}), "Today\u2019s puzzle", dailyBest !== undefined && ` · ${clock(dailyBest)}`] })] }), _jsx(FurthestLeaderboard, {}, String(synced)), _jsxs("div", { className: "flex flex-col gap-2", children: [_jsxs("div", { className: "bg-muted grid grid-cols-2 gap-1 rounded-lg p-1", role: "group", "aria-label": "Mode", children: [_jsxs(Button, { variant: mode === 'lives' ? 'default' : 'ghost', "aria-pressed": mode === 'lives', onClick: () => pick('lives'), children: [_jsx(Lives, { left: 3, decorative: true }), " 3 lives"] }), _jsx(Button, { variant: mode === 'relaxed' ? 'default' : 'ghost', "aria-pressed": mode === 'relaxed', onClick: () => pick('relaxed'), children: "Relaxed" })] }), _jsx("p", { className: "text-muted-foreground text-center text-sm", children: mode === 'lives'
                            ? 'Every penguin is checked as you place it. A wrong one costs a life; lose all three and the level starts over.'
                            : 'No lives: place penguins anywhere, and rule breaks show in red. Good for learning, but a Relaxed solve gets no time, and only your first solve of a level counts on the leader bird.' }), _jsxs("label", { className: "bg-muted flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2", children: [_jsxs("span", { className: "flex min-w-0 flex-col", children: [_jsx("span", { className: "font-medium", children: "Super penguin" }), _jsx("span", { className: "text-muted-foreground text-sm", children: "Each penguin marks \u00D7 on every square it rules out. Stays on for every level until you turn it off. Times go on the leader birds marked \u201Csuper penguin\u201D." })] }), _jsx("input", { ref: asSwitch, type: "checkbox", checked: superPenguin, onChange: (e) => pickSuper(e.target.checked), className: "accent-primary size-6 shrink-0 cursor-pointer" })] }), hapticsAvailable() && (
                    // A native switch: Safari draws it as one (and it ticks on iPhones); others show a checkbox.
                    _jsxs("label", { className: "bg-muted flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2", children: [_jsx("span", { className: "font-medium", children: "Vibrate as you play" }), _jsx("input", { ref: asSwitch, type: "checkbox", checked: haptics, onChange: (e) => pickHaptics(e.target.checked), className: "accent-primary size-6 shrink-0 cursor-pointer" })] }))] }), _jsxs(Card, { children: [_jsx(CardHeader, { children: _jsx(CardTitle, { children: "How to play" }) }), _jsxs(CardContent, { className: "flex flex-col gap-3", children: [_jsxs(Rule, { children: ["Put ", _jsx("strong", { children: "one penguin" }), " in every row, every column and every color of ice."] }), _jsx(Rule, { children: "Penguins need their space: two can\u2019t touch, not even at the corners." }), _jsxs(Rule, { children: ["Tap a square to mark it ", _jsx(Mark, { className: "inline size-5 align-middle" }), " (no penguin here), and tap it again to clear it. Double-tap a square for a penguin. Drag across squares to mark lots at once."] }), _jsx(Rule, { children: "Hold a square for a second to put a ? on it: a note that means nothing to the rules, so you can point at it. Tap it to clear it." }), _jsx(Rule, { children: "Each time a level starts, its board is turned and recolored: the same puzzle, a new look. Close the browser and an unfinished level starts over." }), _jsx(Rule, { children: "Stuck? Hint points at a mistake, or at where a penguin goes." })] })] }), _jsxs("section", { className: "flex flex-col gap-3", children: [_jsx("h3", { className: "text-xl font-bold", children: "Levels" }), _jsx("ol", { className: "grid grid-cols-5 gap-2 sm:grid-cols-8", children: Array.from({ length: progress.level }, (_, i) => i + 1).map((level) => {
                            const best = progress.best[`level:${level}`];
                            return (_jsx("li", { children: _jsx(Link, { href: `/waddles/${level}`, "aria-label": `Level ${level}${best !== undefined ? `, solved in ${clock(best)}` : ''}`, className: cn('ice relative flex h-16 flex-col items-center justify-center overflow-hidden rounded-xl text-lg font-bold tabular-nums', 'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none', best !== undefined ? `${TILE[(level - 1) % TILE.length]} text-[#0d3b52]` : 'sea-frame text-white'), children: best !== undefined ? (_jsxs(_Fragment, { children: [_jsx(Penguin, { className: "relative size-9", mood: "happy" }), _jsx("span", { className: "relative -mt-0.5 text-xs font-bold", children: level })] })) : (_jsx("span", { className: "relative", children: level })) }) }, level));
                        }) }), _jsx("p", { className: "text-muted-foreground text-sm", children: "Boards grow as you go: 5\u00D75 to start, up to 9\u00D79." })] })] }));
}
const TILE = ['floe-5', 'floe-4', 'floe-3', 'floe-2', 'floe-1', 'floe-0', 'floe-6'];
function Rule({ children }) {
    return (_jsxs("p", { className: "flex gap-3", children: [_jsx("span", { className: "floe-5 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full", children: _jsx(Penguin, { className: "size-5" }) }), _jsx("span", { children: children })] }));
}
