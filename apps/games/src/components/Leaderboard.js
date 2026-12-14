import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The parts every game's leaderboards ("leader birds" on the page) are made of: the page's header and
 * tabs, the sign-in prompt, the short board beside or under a game, and the list itself.
 * Names and pictures come from usePeople(), as boards hold account ids only.
 *
 * Each game says what its board shows (`show`), what to say when it's empty, and how to
 * load it (sending anything waiting on the phone first): Waddles in
 * games/waddle/LeaderboardPage.tsx, Birdle in games/birdle/Leaderboard.tsx and the arcade
 * games in games/arcade/Leaderboard.tsx.
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Avatar, Button, cn } from '@webecke/ui';
import { ArrowLeft, LoaderCircle, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { boardRows } from '../../shared/boards';
import { Link, navigate } from '../router';
/** A leaderboard page's top line: back to the game, the title, and a trophy. */
export function LeaderboardHeader({ title, back, backLabel }) {
    return (_jsxs("div", { className: "flex items-center gap-2", children: [_jsx(Button, { variant: "ghost", size: "icon", "aria-label": backLabel, onClick: () => navigate(back), children: _jsx(ArrowLeft, {}) }), _jsx("h2", { className: "flex-1 text-2xl font-bold", children: title }), _jsx(Trophy, { className: "size-6 shrink-0 text-[#f59e0b]", "aria-hidden": true })] }));
}
/** The boards a game has, as tabs; each is its own page. */
export function BoardTabs({ tabs, current }) {
    return (_jsx("nav", { className: "bg-muted grid auto-cols-fr grid-flow-col gap-1 rounded-lg p-1", "aria-label": "Leader birds", children: tabs.map((t) => (_jsx(Link, { href: t.href, "aria-current": current === t.id ? 'page' : undefined, className: cn('focus-visible:ring-ring flex h-11 items-center justify-center rounded-md font-semibold focus-visible:ring-2 focus-visible:outline-none', current === t.id ? 'bg-primary text-primary-foreground shadow-card' : 'text-foreground'), children: t.label }, t.id))) }));
}
/** Shows `children` to someone signed in, `prompt` to anyone else, and a spinner until it's known. */
export function SignedIn({ prompt, children }) {
    const { user, loading } = useUser();
    if (loading)
        return _jsx(Loading, {});
    return user ? children : prompt;
}
/**
 * Asks to sign in. On a leaderboard page it's big, with the game's art if it has some;
 * `small` is for a board beside or under a game.
 */
export function SignInPrompt({ children, art, small }) {
    const { login } = useUser();
    const button = (_jsxs(Button, { variant: small ? 'outline' : 'default', size: small ? 'sm' : 'default', onClick: () => login(), children: [_jsx(Trophy, {}), " Sign in"] }));
    if (art && !small) {
        return (_jsxs("div", { className: "flex flex-col items-center gap-4 py-4 text-center", children: [art, _jsx("p", { children: children }), button] }));
    }
    return (_jsxs("div", { className: cn('bg-card shadow-card flex flex-col items-center gap-3 rounded-xl border text-center', small ? 'p-4' : 'p-6'), children: [_jsx("p", { className: cn(small && 'text-muted-foreground text-sm'), children: children }), button] }));
}
/** A leaderboard beside or under a game: a heading, a link to the whole page, and the board for anyone signed in. */
export function LeaderboardSection({ title, href, linkLabel = 'All leader birds', signIn, children }) {
    return (_jsxs("section", { className: "flex w-full flex-col gap-3", "aria-label": title, children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx(Trophy, { className: "size-5 shrink-0 text-[#f59e0b]", "aria-hidden": true }), _jsx("h3", { className: "min-w-0 flex-1 text-lg font-bold", children: title }), _jsx(Link, { href: href, className: "text-primary -my-2 flex min-h-11 shrink-0 items-center text-sm font-semibold underline-offset-4 hover:underline", children: linkLabel })] }), _jsx(SignedIn, { prompt: _jsx(SignInPrompt, { small: true, children: signIn }), children: children })] }));
}
/**
 * A board: the top, then you below a dashed line if you're further down. It loads with
 * `load` whenever `board` (the board's name) changes, and again when `refresh` goes up;
 * while it reloads the same board, the old one stays up. `limit` shows fewer than the
 * server sent, for a short board beside a game; `compact` hides pictures there on wide
 * screens, where the column is narrow.
 */
export function BoardList({ board, load, refresh = 0, limit, compact, empty, show, }) {
    const { data, error } = useBoard(board, load, refresh);
    const { rows, top } = data ? boardRows(data, limit) : { rows: [], top: 0 };
    const { people } = usePeople(rows.map((r) => r.userId));
    if (error)
        return _jsx("p", { className: "text-destructive text-center", children: error });
    if (!data)
        return _jsx(Loading, {});
    if (rows.length === 0)
        return empty;
    return (_jsx("ol", { className: "flex flex-col gap-2", children: rows.map((row, i) => (_jsx(LeaderRow, { rank: row.rank, name: people[row.userId]?.name ?? 'Someone', picture: people[row.userId]?.picture, me: row.userId === data.me?.userId, gap: i === top && i > 0, compact: compact, ...show(row) }, row.userId))) }));
}
/** Loads a board, keeping which board it is, so a new board never shows the last one's rows. */
function useBoard(board, load, refresh) {
    const [got, setGot] = useState(null);
    const loader = useRef(load);
    loader.current = load;
    useEffect(() => {
        let live = true;
        loader.current().then((data) => live && setGot({ board, data }), (e) => live && setGot({ board, error: e.message }));
        return () => {
            live = false;
        };
    }, [board, refresh]);
    const mine = got?.board === board ? got : null;
    return { data: mine?.data ?? null, error: mine?.error ?? null };
}
/** Gold, silver and bronze for the top three. */
const MEDAL = ['bg-[#f5c542] text-[#3d2e00]', 'bg-[#cfd8e3] text-[#1f2a37]', 'bg-[#e3a272] text-[#3b1d06]'];
function LeaderRow({ rank, name, picture, me, gap, compact, value, detail, note }) {
    return (_jsx("li", { className: cn(gap && 'mt-3 border-t border-dashed pt-3'), children: _jsxs("div", { className: cn('shadow-card flex items-center gap-3 rounded-xl border px-3 py-2', me ? 'bg-highlight text-highlight-foreground border-transparent' : 'bg-card'), children: [_jsx("span", { className: cn('flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums', MEDAL[rank - 1] ?? 'bg-muted'), children: rank }), _jsx(Avatar, { name: name, src: picture, className: cn('size-9', compact && 'md:hidden') }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col leading-tight", children: [_jsxs("span", { className: "truncate font-medium", children: [name, me && _jsx("span", { className: "font-normal opacity-70", children: " (you)" })] }), note && _jsx("span", { className: "text-xs font-medium opacity-70", children: note })] }), _jsxs("span", { className: "flex shrink-0 flex-col items-end gap-0.5 leading-tight", children: [_jsx("span", { className: "font-semibold tabular-nums", children: value }), typeof detail === 'string' ? _jsx("span", { className: "text-xs tabular-nums opacity-70", children: detail }) : detail] })] }) }));
}
/** What an empty board says, under the game's art if it has some. */
export function EmptyBoard({ art, children }) {
    return (_jsxs("div", { className: "text-muted-foreground flex flex-col items-center gap-2 py-6 text-center", children: [art, _jsx("p", { children: children })] }));
}
export function Loading() {
    return (_jsxs("p", { className: "text-muted-foreground flex items-center justify-center gap-2 py-6", children: [_jsx(LoaderCircle, { className: "size-5 animate-spin" }), " Loading\u2026"] }));
}
