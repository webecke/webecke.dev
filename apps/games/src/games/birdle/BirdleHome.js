import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Birdle's front page: today's word, practice, the leaderboards, how to play, and your stats. */
import { Button, Card, CardContent, CardHeader, CardTitle, Container } from '@webecke/ui';
import { CalendarDays, Check, Dumbbell, Trophy } from 'lucide-react';
import { TRIES } from '../../../shared/birdle';
import { navigate } from '../../router';
import { today } from '../../../shared/boards';
import { Bird } from './Bird';
import { StatsCard } from './StatsCard';
import { loadDay, loadStats } from './storage';
export function BirdleHome() {
    const day = today();
    const { guesses, result } = loadDay(day);
    const label = result === 'won' ? `Today’s word · got it in ${guesses.length}` : result === 'lost' ? 'Today’s word · see how it went' : guesses.length ? `Today’s word · ${guesses.length}/${TRIES} so far` : 'Today’s word';
    return (_jsxs(Container, { className: "flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10", children: [_jsxs("div", { className: "scene-sky relative flex h-44 items-center gap-4 overflow-hidden rounded-2xl px-5 sm:h-52", children: [_jsx("div", { className: "scene-sun absolute -top-2 right-1 size-20", "aria-hidden": true }), _jsxs("div", { className: "relative flex flex-1 flex-col", children: [_jsx("h2", { className: "text-4xl font-bold text-[#0d3b52] dark:text-white", children: "Birdle" }), _jsx("p", { className: "font-medium text-[#24536b] dark:text-sky-100", children: "Hatch the hidden word in six tries." })] }), _jsx(Bird, { className: "waddle relative size-24 shrink-0 sm:size-28" })] }), _jsxs("div", { className: "flex flex-col gap-2 sm:flex-row", children: [_jsxs(Button, { size: "lg", className: "w-full sm:flex-1", onClick: () => navigate('/birdle/today'), children: [result === 'playing' ? _jsx(CalendarDays, {}) : _jsx(Check, {}), " ", label] }), _jsxs(Button, { size: "lg", variant: "outline", className: "w-full sm:flex-1", onClick: () => navigate('/birdle/practice'), children: [_jsx(Dumbbell, {}), " Practice"] })] }), _jsxs(Button, { size: "lg", variant: "outline", className: "w-full", onClick: () => navigate('/birdle/leaderbird'), children: [_jsx(Trophy, { className: "text-[#f59e0b]" }), " Leader birds"] }), _jsxs(Card, { children: [_jsx(CardHeader, { children: _jsx(CardTitle, { children: "How to play" }) }), _jsxs(CardContent, { className: "flex flex-col gap-3", children: [_jsx("p", { children: "Guess the five-letter word. After each guess, every letter\u2019s egg tells you something:" }), _jsxs(Clue, { egg: "hit", letter: "B", children: [_jsx("strong", { children: "Hatched:" }), " the right letter in the right spot."] }), _jsxs(Clue, { egg: "near", letter: "I", children: [_jsx("strong", { children: "Speckled egg:" }), " it\u2019s in the word, somewhere else."] }), _jsxs(Clue, { egg: "miss", letter: "R", children: [_jsx("strong", { children: "Pale:" }), " it\u2019s not in the word (or not that many times)."] }), _jsx("p", { children: "Everyone gets the same word each day. Practice gives you as many extra words as you like; they don\u2019t count in your stats." })] })] }), _jsx(StatsCard, { stats: loadStats(), today: day })] }));
}
function Clue({ egg, letter, children }) {
    return (_jsxs("p", { className: "flex items-center gap-3", children: [_jsxs("span", { className: `egg egg-${egg} relative flex aspect-[5/6] w-10 shrink-0 items-center justify-center text-lg font-bold`, "aria-hidden": true, children: [egg === 'hit' && _jsx("span", { className: "egg-beak" }), _jsx("span", { className: "relative", children: letter })] }), _jsx("span", { children: children })] }));
}
