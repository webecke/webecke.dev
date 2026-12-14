import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * TV mode (/mafia/<CODE>/tv): the game for a big landscape screen the whole room can see.
 * It connects with `?tv=1`, so the Worker connects it as a watcher whoever is signed in
 * (worker/mafia/api.ts), and the game only ever sends it what everyone may know: who's
 * alive, the news, the open votes, revealed roles, the graveyard, and everything at the
 * end. Someone playing on their phone can put their laptop on the TV without giving their
 * role away.
 *
 * On a wide screen it fills the screen without scrolling: the town's skyline across the
 * top with the phase and its clock (the join code in the lobby), everyone as a card in
 * their own seat (the dead stay where they fell, votes pile up on the accused), and a
 * side column with what's happening now, the news, the graveyard and the roles in play.
 * Everything grows with the screen (`data-tv` on <html>, styles.css), the screen stays
 * awake, and it can go full screen. Sound and the narrator voice work here too.
 */
import { Avatar, Button, ButtonLink, cn } from '@webecke/ui';
import { Check, Crosshair, Crown, DoorOpen, Eye, Gavel, Ghost, Landmark, LoaderCircle, Maximize, Minimize, Moon, Skull, Trophy, Vote, WifiOff, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { setupProblem } from '../../../shared/mafia/roles';
import { useLiveSocket } from '../../useLiveSocket';
import { RoleBadge, Scene, TeamBadge } from './art';
import { SetupSummary } from './Lobby';
import { useAnnouncer, useAtmosphere } from './MafiaGame';
import { Countdown, Face, Panel, SoundSwitches } from './parts';
import { NewsReel, Story } from './Play';
import { WINNER_WORDS } from './words';
export function TvGame({ code }) {
    // Always a watcher: the socket never says who's signed in, so it needn't wait to find out.
    const sock = useLiveSocket(`/api/mafia/games/${code}/socket?tv=1`, 'tv');
    const g = sock.game;
    const stamp = useMemo(() => (g ? Date.now() : 0), [g]);
    const byKey = useMemo(() => new Map((g?.players ?? []).map((p) => [p.key, p])), [g]);
    const who = useCallback((key) => byKey.get(key), [byKey]);
    useTvScreen();
    useAtmosphere(g?.phase);
    useAnnouncer(g, who);
    return (_jsxs("main", { className: "flex flex-1 flex-col gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 lg:h-svh lg:flex-none lg:gap-5 lg:overflow-hidden", children: [_jsx(TopBar, { code: code, g: g, connected: sock.connected }), sock.gone ? (_jsxs("p", { className: "py-10 text-center text-2xl", children: ["There\u2019s no game with the code ", code, "."] })) : !g ? (_jsxs("p", { className: "text-muted-foreground flex items-center justify-center gap-2 py-10 text-xl", children: [_jsx(LoaderCircle, { className: "size-6 animate-spin" }), " Finding the town\u2026"] })) : (_jsxs(_Fragment, { children: [_jsx(Hero, { g: g, stamp: stamp }), _jsxs("div", { className: "grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,28%)] lg:grid-rows-[minmax(0,1fr)] lg:gap-5", children: [_jsx(TownBoard, { g: g }), _jsxs("aside", { className: "flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1", children: [_jsx(NowCard, { g: g, who: who, stamp: stamp }), g.phase !== 'lobby' && g.news.length > 0 && _jsx(NewsReel, { g: g, who: who }), g.phase === 'over' && g.story && _jsx(Story, { story: g.story, who: who }), g.phase !== 'over' && _jsx(Graveyard, { g: g }), g.phase !== 'over' && _jsx(SetupSummary, { g: g })] })] })] }))] }));
}
/** The code, the round, the room's switches, full screen, and the way back to the game's page. */
function TopBar({ code, g, connected }) {
    const full = useFullscreen();
    return (_jsxs("div", { className: "flex shrink-0 items-center gap-2", children: [_jsxs("h1", { className: "flex min-w-0 flex-1 items-baseline gap-2 text-xl font-bold", children: ["Mafia ", _jsx("span", { className: "font-heading text-(--gold) tracking-[0.2em]", children: code }), _jsxs("span", { className: "text-muted-foreground hidden text-sm font-normal sm:inline", children: ["TV mode", g && g.round > 1 ? ` · game ${g.round}` : ''] })] }), g && !connected && (_jsxs("span", { className: "text-muted-foreground flex items-center gap-1 text-sm", children: [_jsx(WifiOff, { className: "size-4" }), " Reconnecting\u2026"] })), g && g.watching > 0 && (_jsxs("span", { className: "text-muted-foreground mr-1 hidden items-center gap-1 text-sm sm:flex", "aria-label": `${g.watching} watching`, children: [_jsx(Eye, { className: "size-4" }), " ", g.watching] })), _jsx(SoundSwitches, {}), full.can && (_jsx(Button, { variant: "ghost", size: "icon", onClick: full.toggle, "aria-label": full.on ? 'Leave full screen' : 'Full screen', title: full.on ? 'Leave full screen' : 'Full screen', children: full.on ? _jsx(Minimize, {}) : _jsx(Maximize, {}) })), _jsx(ButtonLink, { href: `/mafia/${code}`, variant: "ghost", size: "icon", "aria-label": "Leave TV mode", title: "Leave TV mode", children: _jsx(X, {}) })] }));
}
// ---------- The sky: the phase, its clock, and in the lobby the code ----------
function Hero({ g, stamp }) {
    const time = g.phase === 'night' ? 'night' : g.phase === 'day' ? 'day' : g.phase === 'over' ? (g.winner?.side === 'town' ? 'day' : 'night') : 'dusk';
    const alive = g.players.filter((p) => p.alive).length;
    const dead = g.players.length - alive;
    const title = g.phase === 'lobby'
        ? 'The town gathers'
        : g.phase === 'roles'
            ? 'Read your role'
            : g.phase === 'night'
                ? `Night ${g.day}`
                : g.phase === 'day'
                    ? `Day ${g.day}`
                    : g.phase === 'hunter'
                        ? 'The Hunter’s last shot'
                        : g.phase === 'over'
                            ? WINNER_WORDS[g.winner.side].title
                            : 'The game was ended';
    const sub = g.phase === 'lobby'
        ? `${g.players.length} in town · ${g.settings.hostPlays ? `${g.hostName} hosts` : `${g.hostName} narrates`}`
        : g.phase === 'over'
            ? `${g.day > 0 ? `After ${g.day} ${g.day === 1 ? 'night' : 'nights'} · ` : ''}${alive} survived`
            : g.phase === 'cancelled'
                ? `${g.hostName} ended it`
                : `${alive} alive${dead ? ` · ${dead} dead` : ''}`;
    return (_jsx(Scene, { time: time, seed: g.code.charCodeAt(0) * 31 + g.code.charCodeAt(3), className: "min-h-40 shrink-0 lg:h-[24%] lg:min-h-40", children: _jsxs("div", { className: "flex size-full min-h-40 items-end justify-between gap-4 bg-linear-to-t from-black/85 via-black/30 to-transparent p-5 lg:px-8 lg:py-6", children: [_jsxs("div", { className: "min-w-0", children: [_jsx("h2", { className: "reveal font-heading text-4xl font-bold text-white italic drop-shadow-lg sm:text-6xl xl:text-7xl", children: title }, title), _jsx("p", { className: "mt-1 text-lg text-white/85 lg:text-2xl", children: sub })] }), g.phase === 'lobby' ? (_jsx(JoinCode, { code: g.code })) : (!g.closing && (_jsx(Countdown, { timeLeft: g.timeLeft, stamp: stamp, className: "shrink-0 rounded-2xl bg-black/55 px-4 py-2 text-4xl text-white lg:text-6xl [&>svg]:size-8 lg:[&>svg]:size-12" })))] }) }));
}
/** The code in the sky, big enough to read from the back of the room. */
function JoinCode({ code }) {
    return (_jsxs("div", { className: "flex shrink-0 flex-col items-end gap-2 rounded-2xl bg-black/55 p-3 lg:p-4", children: [_jsxs("p", { className: "text-white/80 lg:text-lg", children: ["Join at ", _jsxs("span", { className: "font-semibold text-white", children: [location.host, "/mafia"] })] }), _jsx("p", { className: "flex gap-2", "aria-label": `Code ${code.split('').join(' ')}`, children: code.split('').map((c, i) => (_jsx("span", { className: "font-heading flex size-14 items-center justify-center rounded-xl border-2 border-(--gold)/70 bg-(--gold)/15 text-4xl font-bold text-(--gold) lg:size-20 lg:text-6xl", children: c }, i))) })] }));
}
// ---------- The town: everyone in their own seat ----------
/** How many columns the cards need so everyone fits on the screen. */
function columnsFor(n) {
    if (n <= 4)
        return Math.max(Math.min(n, 2), 1);
    if (n <= 9)
        return 3;
    return 4;
}
function TownBoard({ g }) {
    const players = g.players;
    const cols = columnsFor(players.length);
    const rows = Math.max(1, Math.ceil(players.length / cols));
    const tally = voteTally(g);
    const top = Math.max(0, ...[...tally.entries()].filter(([k]) => k !== 'skip').map(([, t]) => t.n));
    const won = new Set(g.winner?.keys ?? []);
    if (players.length === 0)
        return (_jsx("section", { className: "bg-card/60 flex min-h-40 items-center justify-center rounded-2xl border border-dashed p-6 text-center", children: _jsx("p", { className: "text-muted-foreground text-2xl", children: "Nobody yet. Grab your phone and join with the code!" }) }));
    return (_jsx("ul", { className: "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:h-full lg:min-h-0 lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))] lg:grid-rows-[repeat(var(--rows),minmax(0,1fr))] lg:gap-4", style: { '--cols': cols, '--rows': rows }, "aria-label": "The town", children: players.map((p) => (_jsx(PlayerCard, { p: p, g: g, votes: tally.get(p.key), leading: top > 0 && tally.get(p.key)?.n === top, won: won.has(p.key), dense: rows >= 5 }, p.key))) }));
}
const DEATH_WORDS = { night: 'Killed on night', vote: 'Voted out on day', hunter: 'Shot on day', left: 'Left on day' };
/** The same on a player's card: a picture for how, and when. */
const DEATH_ICONS = { night: Moon, vote: Gavel, hunter: Crosshair, left: DoorOpen };
function PlayerCard({ p, g, votes, leading, won, dense, }) {
    const day = g.phase === 'day';
    const votedFor = day && p.vote ? (p.vote === 'skip' ? 'nobody' : (g.players.find((x) => x.key === p.vote)?.name ?? '…')) : null;
    const DeathIcon = p.died ? DEATH_ICONS[p.died.how] : Skull;
    const status = !p.alive && p.died ? (_jsxs(_Fragment, { children: [_jsx(DeathIcon, { className: "size-3.5 shrink-0", "aria-label": DEATH_WORDS[p.died.how] }), _jsxs("span", { className: "truncate", children: [p.died.how === 'night' ? 'Night' : 'Day', " ", p.died.day] })] })) : g.phase === 'roles' && p.ready ? (_jsxs("span", { className: "flex items-center gap-1 text-(--town)", children: [_jsx(Check, { className: "size-4" }), " Ready"] })) : votedFor ? (_jsxs(_Fragment, { children: [_jsx(Vote, { className: "size-3.5 shrink-0" }), " ", _jsxs("span", { className: "truncate", children: ["votes ", votedFor] })] })) : null;
    return (_jsxs("li", { className: cn('bg-card/85 relative flex min-h-20 min-w-0 items-center gap-3 overflow-hidden rounded-2xl border px-3 py-2 shadow-lg transition-colors duration-500 lg:min-h-0', !p.alive && 'bg-card/40 text-muted-foreground border-dashed', day && leading && 'border-(--mafia) ring-2 ring-(--mafia)/70', won && 'border-(--gold) ring-2 ring-(--gold)/60'), children: [day && votes && (_jsx("span", { className: "absolute inset-y-0 left-0 bg-(--mafia)/20 transition-[width] duration-500", style: { width: `${Math.min(100, (votes.n / Math.max(1, needed(g))) * 100)}%` }, "aria-hidden": true })), _jsxs("span", { className: "relative shrink-0", children: [_jsx(Face, { p: p, className: dense ? 'size-11' : 'size-12 min-[1600px]:size-16' }), _jsx("span", { className: cn('border-card absolute -top-0.5 -left-0.5 size-3 rounded-full border-2', p.online ? 'bg-(--town)' : 'bg-muted-foreground/40'), "aria-label": p.online ? 'Online' : 'Offline' })] }), _jsxs("span", { className: cn('relative flex min-w-0 flex-1 flex-col gap-0.5', won && 'pr-5'), children: [_jsxs("span", { className: "flex min-w-0 items-center gap-1.5", children: [_jsx("span", { className: cn('truncate text-xl leading-tight font-semibold lg:text-2xl', !p.alive && 'line-through decoration-2'), children: p.name }), p.host && _jsx(Crown, { className: "size-4 shrink-0 text-(--gold)", "aria-label": "Host" })] }), (p.role || p.team || (p.key === g.mayor && p.alive)) && (_jsxs("span", { className: "flex flex-wrap items-center gap-1", children: [p.role ? _jsx(RoleBadge, { role: p.role }) : p.team ? _jsx(TeamBadge, { team: p.team }) : null, p.key === g.mayor && p.alive && (_jsxs("span", { className: "flex items-center gap-1 rounded-full bg-(--gold)/15 px-2 py-0.5 text-sm text-(--gold)", children: [_jsx(Landmark, { className: "size-3.5" }), " \u00D72"] }))] })), status && _jsx("span", { className: "text-muted-foreground flex min-w-0 items-center gap-1 text-sm", children: status })] }), day && votes && (_jsx("span", { className: "font-heading relative shrink-0 text-4xl font-bold text-(--mafia) tabular-nums lg:text-5xl", "aria-label": `${votes.n} ${votes.n === 1 ? 'vote' : 'votes'}`, children: votes.n })), won && _jsx(Trophy, { className: "absolute top-2 right-2 size-5 text-(--gold)", "aria-label": "Won" })] }));
}
/** Votes for each player (and 'skip'), with a revealed Mayor's counting twice. */
function voteTally(g) {
    const tally = new Map();
    if (g.phase !== 'day')
        return tally;
    for (const p of g.players) {
        if (!p.alive || !p.vote)
            continue;
        const t = tally.get(p.vote) ?? { n: 0, voters: [] };
        t.n += p.key === g.mayor ? 2 : 1;
        t.voters.push(p);
        tally.set(p.vote, t);
    }
    return tally;
}
/** Votes that send someone out: a majority, or (for "most votes") what a full bar means. */
function needed(g) {
    const total = g.players.filter((p) => p.alive).reduce((s, p) => s + (p.key === g.mayor ? 2 : 1), 0);
    return g.settings.vote === 'majority' ? Math.floor(total / 2) + 1 : total;
}
// ---------- The side column ----------
/** What's happening right now. */
function NowCard({ g, who, stamp }) {
    const alive = g.players.filter((p) => p.alive);
    switch (g.phase) {
        case 'lobby': {
            const problem = setupProblem(g.settings, g.players.length);
            return (_jsxs(Panel, { title: _jsxs("span", { className: "text-xl", children: ["Waiting for ", g.hostName, " to deal the roles"] }), children: [_jsx("p", { className: "text-muted-foreground text-lg", children: problem ?? 'Everyone here? The host can start whenever they’re ready.' }), _jsx("p", { className: "text-muted-foreground", children: "This screen shows only what the whole room may see. Turn on sound and the narrator above to hear the news read aloud." })] }));
        }
        case 'roles':
            return (_jsx(Progress, { icon: _jsx(Eye, { className: "size-6 text-(--gold)" }), title: "Everyone reads their role", done: alive.length - g.waiting, of: alive.length, label: "ready", children: "Look at your own phone, not anyone else\u2019s." }));
        case 'night':
            return (_jsx(Progress, { icon: _jsx(Moon, { className: "size-6 text-(--gold)" }), title: "The town sleeps\u2026", done: alive.length - g.waiting, of: alive.length, label: "have moved", children: "Make your move on your phone." }));
        case 'day':
            return _jsx(VoteTally, { g: g, stamp: stamp });
        case 'hunter': {
            const hunter = g.news.find((n) => n.k === 'aim');
            return (_jsx(Panel, { className: "border-(--mafia)/40", title: _jsxs("span", { className: "text-xl", children: [(hunter && who(hunter.who)?.name) ?? 'The Hunter', " takes aim\u2026"] }), icon: _jsx(Ghost, { className: "size-6 text-(--mafia)" }), action: _jsx(Countdown, { timeLeft: g.timeLeft, stamp: stamp }), children: _jsx("p", { className: "text-muted-foreground text-lg", children: "Everyone hold very still." }) }));
        }
        case 'over': {
            const words = WINNER_WORDS[g.winner.side];
            return (_jsxs("section", { className: `team-${words.team} glow bg-card flex flex-col items-center gap-2 rounded-2xl border-2 border-(--team) p-5 text-center`, children: [_jsx(Trophy, { className: "size-10 text-(--team)", "aria-hidden": true }), _jsx("h3", { className: "font-heading text-3xl font-bold", children: words.title }), _jsx("p", { className: "text-muted-foreground text-lg", children: words.line }), _jsxs("p", { className: "text-muted-foreground text-sm", children: ["Stay on this screen: if ", g.hostName, " starts another game, the lobby shows here."] })] }));
        }
        case 'cancelled':
            return (_jsx(Panel, { title: _jsxs("span", { className: "text-xl", children: [g.hostName, " ended this game"] }), children: _jsx("p", { className: "text-muted-foreground text-lg", children: "Stay on this screen: if they start another, it shows here." }) }));
    }
}
function Progress({ icon, title, done, of, label, children }) {
    return (_jsxs(Panel, { title: _jsx("span", { className: "text-xl", children: title }), icon: icon, children: [_jsxs("div", { className: "flex items-baseline justify-between gap-2", children: [_jsxs("span", { className: "font-heading text-4xl font-bold tabular-nums", children: [done, _jsxs("span", { className: "text-muted-foreground text-2xl", children: [" / ", of] })] }), _jsx("span", { className: "text-muted-foreground", children: label })] }), _jsx("div", { className: "bg-muted h-3 overflow-hidden rounded-full", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": of, "aria-valuenow": done, children: _jsx("div", { className: "h-full rounded-full bg-(--gold) transition-[width] duration-500", style: { width: `${of ? (done / of) * 100 : 0}%` } }) }), _jsx("p", { className: "text-muted-foreground text-lg", children: children })] }));
}
/** The town meeting: who has votes, most first, and who still has to vote. */
function VoteTally({ g, stamp }) {
    const tally = voteTally(g);
    const rows = [...tally.entries()].sort((a, b) => b[1].n - a[1].n);
    const yet = g.players.filter((p) => p.alive && !p.vote);
    const name = (key) => (key === 'skip' ? 'Nobody today' : (g.players.find((p) => p.key === key)?.name ?? 'Someone'));
    return (_jsxs(Panel, { title: _jsx("span", { className: "text-xl", children: "Who leaves town?" }), icon: _jsx(Vote, { className: "size-6 text-(--mafia)" }), action: _jsx("span", { className: "text-muted-foreground", children: g.settings.vote === 'majority' ? `${needed(g)} to go` : 'Most votes goes' }), children: [g.closing && (_jsxs("div", { className: "bg-highlight text-highlight-foreground flex items-center justify-between gap-3 rounded-xl p-3", role: "status", children: [_jsx("span", { className: "font-semibold", children: "All votes are in. Last chance to switch\u2026" }), _jsx(Countdown, { timeLeft: g.timeLeft, stamp: stamp, urgentAt: 10 })] })), rows.length === 0 ? (_jsx("p", { className: "text-muted-foreground text-lg", children: "No votes yet. Talk it over, then vote on your phone." })) : (_jsx("ul", { className: "flex flex-col gap-1.5", children: rows.map(([key, t]) => (_jsxs("li", { className: "flex items-center gap-3 text-lg", children: [_jsx("span", { className: "min-w-0 flex-1 truncate font-semibold", children: name(key) }), _jsx("span", { className: "flex -space-x-1.5", children: t.voters.map((v) => (_jsx(Avatar, { name: v.name, src: v.picture, className: "ring-card size-6 ring-2" }, v.key))) }), _jsx("span", { className: "font-heading w-8 text-right text-2xl font-bold tabular-nums", children: t.n })] }, key))) })), yet.length > 0 && _jsxs("p", { className: "text-muted-foreground", children: ["Still to vote: ", yet.map((p) => p.name).join(', ')] })] }));
}
/** Everyone who's gone, in the order they went, with what the town learned about them. */
function Graveyard({ g }) {
    const dead = g.players.filter((p) => !p.alive && p.died).sort((a, b) => a.died.day - b.died.day);
    if (!dead.length)
        return null;
    return (_jsx(Panel, { title: _jsx("span", { className: "text-xl", children: "The graveyard" }), icon: _jsx(Skull, { className: "text-muted-foreground size-5" }), children: _jsx("ul", { className: "flex flex-col gap-2", children: dead.map((p) => (_jsxs("li", { className: "flex items-center gap-3", children: [_jsx(Face, { p: p, className: "size-9" }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col", children: [_jsx("span", { className: "truncate font-semibold", children: p.name }), _jsxs("span", { className: "text-muted-foreground text-sm", children: [DEATH_WORDS[p.died.how], " ", p.died.day] })] }), p.role ? _jsx(RoleBadge, { role: p.role }) : p.team ? _jsx(TeamBadge, { team: p.team }) : _jsx("span", { className: "text-muted-foreground text-sm", children: "Secret" })] }, p.key))) }) }));
}
// ---------- The screen ----------
/** Grows the page with the screen (styles.css, `data-tv`) and keeps the screen awake. */
function useTvScreen() {
    useLayoutEffect(() => {
        const root = document.documentElement;
        root.dataset.tv = '';
        return () => {
            delete root.dataset.tv;
        };
    }, []);
    useEffect(() => {
        if (!('wakeLock' in navigator))
            return;
        let lock = null;
        let stopped = false;
        const grab = () => {
            if (stopped || document.visibilityState !== 'visible')
                return;
            navigator.wakeLock.request('screen').then((l) => {
                if (stopped)
                    void l.release();
                else
                    lock = l;
            }, () => { });
        };
        // The browser lets go when the page is hidden; take it again when it's back.
        grab();
        document.addEventListener('visibilitychange', grab);
        return () => {
            stopped = true;
            document.removeEventListener('visibilitychange', grab);
            void lock?.release();
        };
    }, []);
}
function useFullscreen() {
    const [on, setOn] = useState(() => !!document.fullscreenElement);
    useEffect(() => {
        const update = () => setOn(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', update);
        return () => document.removeEventListener('fullscreenchange', update);
    }, []);
    const toggle = () => {
        if (document.fullscreenElement)
            void document.exitFullscreen().catch(() => { });
        else
            void document.documentElement.requestFullscreen().catch(() => { });
    };
    return { can: !!document.fullscreenEnabled, on, toggle };
}
