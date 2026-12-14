import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Birdle's daily stats: played, won, streaks, and how many tries the wins took. */
import { Card, CardContent, CardHeader, CardTitle, cn } from '@webecke/ui';
import { TRIES } from '../../../shared/birdle';
import { currentStreak } from './storage';
export function StatsCard({ stats, today, highlight = null }) {
    const most = Math.max(1, ...stats.tries);
    const figures = [
        ['Played', stats.played],
        ['Won', stats.played ? `${Math.round((stats.won / stats.played) * 100)}%` : '–'],
        ['Streak', currentStreak(stats, today)],
        ['Best', stats.bestStreak],
    ];
    return (_jsxs(Card, { children: [_jsx(CardHeader, { children: _jsx(CardTitle, { children: "Your daily Birdles" }) }), _jsxs(CardContent, { className: "flex flex-col gap-4", children: [_jsx("dl", { className: "grid grid-cols-4 gap-2 text-center", children: figures.map(([label, value]) => (_jsxs("div", { className: "flex flex-col", children: [_jsx("dd", { className: "text-2xl font-bold tabular-nums", children: value }), _jsx("dt", { className: "text-muted-foreground text-xs", children: label })] }, label))) }), _jsx("ol", { className: "flex flex-col gap-1", "aria-label": "Wins by number of tries", children: Array.from({ length: TRIES }, (_, i) => (_jsxs("li", { className: "flex items-center gap-2 text-sm tabular-nums", children: [_jsx("span", { className: "w-3 text-right font-medium", children: i + 1 }), _jsx("span", { className: "bg-muted flex h-6 flex-1 overflow-hidden rounded", children: _jsx("span", { className: cn('flex min-w-7 items-center justify-end rounded px-2 font-bold', highlight === i + 1 ? 'bg-primary text-primary-foreground' : 'bg-input'), style: { width: `${(stats.tries[i] / most) * 100}%` }, children: stats.tries[i] }) })] }, i))) })] })] }));
}
