import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * A game in play, phase by phase: reading your role card, the night (your move, the
 * Mafia's whispers), the day (the news and the vote), the Hunter's last shot, and the
 * end, with every role turned over and the whole story of what really happened.
 */
import { Avatar, Button, ButtonLink, Dialog, Input, cn } from '@webecke/ui';
import { Check, Eye, EyeOff, Ghost, Landmark, LoaderCircle, Lock, MessagesSquare, Moon, RotateCcw, Send, Skull, Sun, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CHAT_MAX } from '../../../shared/mafia/online';
import { ROLES } from '../../../shared/mafia/roles';
import { RoleBadge, RoleIcon, TEAM_NAMES } from './art';
import { Countdown, Face, Panel, TargetGrid } from './parts';
import { ACTION_WORDS, FINDING_WORDS, WINNER_WORDS, newsLine, noteLine, whoTheyWere } from './words';
import { buzz, cue } from './sound';
const nameOf = (who) => (key) => who(key)?.name ?? 'Someone';
// ---------- Roles ----------
export function RolesPanel({ g, send, connected, who }) {
    const you = g.you;
    const [shown, setShown] = useState(false);
    if (!you?.role)
        return _jsx(SleepingTown, { g: g });
    const role = ROLES[you.role];
    const mates = role.team === 'mafia' ? g.players.filter((p) => p.key !== you.key && p.role && ROLES[p.role].team === 'mafia') : [];
    const me = who(you.key);
    return (_jsxs("div", { className: "flex flex-col items-center gap-4", children: [_jsx("p", { className: "text-muted-foreground text-center", children: "Keep your phone close. Nobody else may see this." }), _jsx("button", { type: "button", onClick: () => {
                    if (!shown) {
                        cue('reveal');
                        buzz(40);
                    }
                    setShown(!shown);
                }, className: cn('flip-card focus-visible:ring-ring aspect-[5/7] w-full max-w-72 rounded-2xl focus-visible:ring-2 focus-visible:outline-none', shown && 'flipped'), "aria-label": shown ? 'Hide your role' : 'Show your role', children: _jsxs("span", { className: "flip-inner block size-full", children: [_jsxs("span", { className: "flip-face card-back flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-(--gold)/50 shadow-xl", children: [_jsx(Eye, { className: "size-10 text-(--gold)" }), _jsx("span", { className: "font-heading text-xl font-bold text-(--gold)", children: "Tap to see your role" })] }), _jsxs("span", { className: `flip-face flip-back team-${role.team} bg-card flex flex-col items-center gap-3 rounded-2xl border-2 border-(--team) p-5 text-center shadow-xl`, children: [_jsx("span", { className: "text-xs font-bold tracking-[0.3em] text-(--team) uppercase", children: TEAM_NAMES[role.team] }), _jsx("span", { className: "flex size-20 items-center justify-center rounded-full bg-(--team)/15", children: _jsx(RoleIcon, { role: role.id, className: "size-11" }) }), _jsx("span", { className: "font-heading text-3xl font-bold", children: role.name }), _jsx("span", { className: "text-muted-foreground text-sm", children: role.card }), me?.alive === false && _jsx("span", { className: "text-(--mafia) font-semibold", children: "You\u2019re dead." })] })] }) }), shown && mates.length > 0 && (_jsxs(Panel, { className: "team-mafia w-full max-w-md border-(--mafia)/40", children: [_jsx("p", { className: "font-semibold text-(--mafia)", children: "Your family" }), _jsx("ul", { className: "flex flex-col gap-2", children: mates.map((m) => (_jsxs("li", { className: "flex items-center gap-2", children: [_jsx(Face, { p: m, className: "size-8" }), " ", m.name, " ", m.role && _jsx(RoleBadge, { role: m.role })] }, m.key))) })] })), _jsxs(Button, { variant: "ghost", onClick: () => setShown(!shown), children: [shown ? _jsx(EyeOff, {}) : _jsx(Eye, {}), " ", shown ? 'Hide it' : 'Show it'] }), me?.ready ? (_jsxs("p", { className: "text-muted-foreground flex items-center gap-2", children: [_jsx(LoaderCircle, { className: "size-4 animate-spin" }), " Waiting for ", g.waiting, " more\u2026"] })) : (_jsxs(Button, { size: "lg", className: "w-full max-w-md", onClick: () => send({ t: 'ready' }), disabled: !connected, children: [_jsx(Moon, {}), " I\u2019m ready for the night"] }))] }));
}
// ---------- The news ----------
/** What the town heard, a line at a time; deaths land with a jolt. Replays for each new batch. */
export function NewsReel({ g, who, className }) {
    const name = nameOf(who);
    const items = g.news.filter((n) => n.k !== 'dusk' || g.phase === 'night');
    if (!items.length)
        return null;
    return (_jsx("ul", { className: cn('flex flex-col gap-2', className), "aria-live": "polite", children: items.map((item, i) => (_jsx(NewsCard, { item: item, g: g, name: name, who: who, delay: i * 0.45 }, i))) }, g.newsId));
}
function NewsCard({ item, g, name, who, delay }) {
    const line = newsLine(item, g, name);
    if (item.k === 'died') {
        const p = who(item.who);
        return (_jsxs("li", { className: "team-mafia jolt bg-card flex items-center gap-3 rounded-2xl border border-(--mafia)/50 p-3 shadow-lg", style: { animationDelay: `${delay}s` }, children: [p && _jsx(Face, { p: p, className: "size-12" }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col", children: [_jsx("span", { className: "font-heading text-lg leading-snug font-bold", children: line }), _jsx("span", { className: "text-muted-foreground text-sm", children: whoTheyWere(item, name(item.who)) })] }), _jsx(Skull, { className: "size-6 shrink-0 text-(--mafia)", "aria-hidden": true })] }));
    }
    const Icon = item.k === 'dawn' ? Sun : item.k === 'dusk' ? Moon : item.k === 'mayor' ? Landmark : null;
    return (_jsxs("li", { className: "reveal font-heading flex items-center gap-2 text-lg", style: { animationDelay: `${delay}s` }, children: [Icon && _jsx(Icon, { className: "size-5 shrink-0 text-(--gold)", "aria-hidden": true }), _jsx("span", { children: line })] }));
}
/** Your private messages: what you found, who you saved. */
function Notes({ g, who }) {
    const notes = g.you?.notes ?? [];
    if (!notes.length)
        return null;
    const name = nameOf(who);
    const latest = notes.filter((n) => n.day === Math.max(...notes.map((x) => x.day)));
    const older = notes.filter((n) => !latest.includes(n));
    return (_jsxs(Panel, { title: "Only you can see this", icon: _jsx(Lock, { className: "size-5 text-(--gold)" }), className: "border-(--gold)/40", children: [_jsx("ul", { className: "flex flex-col gap-2", children: latest.map((n, i) => (_jsx("li", { className: "reveal font-heading text-lg", children: noteLine(n, name) }, i))) }), older.length > 0 && (_jsxs("details", { className: "text-sm", children: [_jsx("summary", { className: "text-muted-foreground cursor-pointer py-2", children: "Earlier nights" }), _jsx("ul", { className: "flex flex-col gap-1", children: older.map((n, i) => (_jsxs("li", { children: [_jsxs("span", { className: "text-muted-foreground", children: ["Night ", n.day, ":"] }), " ", noteLine(n, name)] }, i))) })] }))] }));
}
// ---------- Night ----------
export function NightPanel(props) {
    const { g, send, connected, who } = props;
    const you = g.you;
    const move = you?.night;
    const isMafia = !!you?.chat;
    return (_jsxs("div", { className: "flex flex-col gap-4", children: [_jsx(NewsReel, { g: g, who: who }), move ? (_jsx(ActionCard, { g: g, send: send, connected: connected })) : you && !you.alive ? (_jsxs(Panel, { children: [_jsxs("p", { className: "flex items-center gap-2 text-lg font-semibold", children: [_jsx(Ghost, { className: "text-muted-foreground" }), " You\u2019re dead."] }), _jsx("p", { className: "text-muted-foreground", children: "Watch the rest in silence: no hints, no faces, no ghostly moaning." })] })) : (_jsx(SleepingTown, { g: g })), g.narrator && _jsx(NarratorMoves, { g: g, who: who }), isMafia && _jsx(MafiaChat, { g: g, send: send, connected: connected, who: who }), _jsx(Notes, { g: g, who: who })] }));
}
function SleepingTown({ g }) {
    return (_jsxs(Panel, { children: [_jsxs("p", { className: "font-heading flex items-center gap-2 text-xl", children: [_jsx(Moon, { className: "text-(--gold)" }), " ", g.phase === 'roles' ? 'Everyone is reading their role…' : 'The town sleeps…'] }), _jsxs("p", { className: "text-muted-foreground", children: [g.waiting === 1 ? '1 player is' : `${g.waiting} players are`, " still deciding."] })] }));
}
function ActionCard({ g, send, connected }) {
    const you = g.you;
    const move = you.night;
    const words = ACTION_WORDS[move.action];
    const mafia = move.action === 'mafia';
    // The rest of the family's picks, as faces on the tiles.
    const marks = {};
    if (mafia)
        for (const v of you.mafiaVotes ?? []) {
            const voter = g.players.find((p) => p.key === v.voter);
            if (v.target && voter && v.voter !== you.key)
                (marks[v.target] ??= []).push(voter);
        }
    const chosenName = move.choice ? g.players.find((p) => p.key === move.choice)?.name : null;
    return (_jsxs(Panel, { title: words.ask, icon: you.role ? _jsx(RoleIcon, { role: you.role, className: "size-6" }) : undefined, className: mafia || move.action === 'kill' ? 'border-(--mafia)/40' : undefined, children: [_jsxs("p", { className: "text-muted-foreground -mt-1 text-sm", children: [words.hint, you.bullets !== null && move.action === 'shoot' && ` ${you.bullets === 1 ? '1 bullet' : `${you.bullets} bullets`} left.`] }), _jsx(TargetGrid, { players: g.players, targets: move.targets, choice: move.chosen ? move.choice : undefined, onPick: (key) => {
                    buzz(15);
                    send({ t: 'act', target: key });
                }, disabled: !connected, marks: marks, tone: mafia || move.action === 'kill' || move.action === 'shoot' ? 'blood' : 'gold' }), _jsxs(Button, { variant: move.chosen && move.choice === null ? 'secondary' : 'outline', onClick: () => send({ t: 'act', target: null }), disabled: !connected, "aria-pressed": move.chosen && move.choice === null, children: [move.chosen && move.choice === null && _jsx(Check, {}), " ", words.pass] }), _jsx("p", { className: cn('text-sm', move.chosen ? 'text-(--town)' : 'text-muted-foreground'), "aria-live": "polite", children: move.chosen
                    ? `${chosenName ? `Locked in: ${chosenName}.` : `Locked in: ${words.pass.toLowerCase()}.`} You can change it until the night ends.`
                    : 'Make your move. The night ends once everyone has.' }), mafia && (you.mafiaVotes?.length ?? 0) > 1 && (_jsxs("p", { className: "text-muted-foreground text-sm", children: [(you.mafiaVotes ?? []).filter((v) => v.chosen).length, " of ", you.mafiaVotes.length, " in the family have picked.", g.players.some((p) => p.role === 'godfather' && p.alive) && ' The Godfather’s pick is final.'] }))] }));
}
/** The Mafia's whispers: only the Mafia (and a narrating host) see them. */
function MafiaChat({ g, send, connected, who }) {
    const lines = (g.narrator ? g.secrets?.chat : g.you?.chat) ?? [];
    const [text, setText] = useState('');
    const end = useRef(null);
    useEffect(() => {
        end.current?.scrollTo({ top: end.current.scrollHeight });
    }, [lines.length]);
    const canWrite = !g.narrator && !!g.you?.alive;
    function submit(e) {
        e.preventDefault();
        const t = text.trim();
        if (!t)
            return;
        send({ t: 'chat', text: t });
        setText('');
    }
    return (_jsxs(Panel, { title: "The family whispers", icon: _jsx(MessagesSquare, { className: "size-5 text-(--mafia)" }), className: "team-mafia border-(--mafia)/30", children: [_jsxs("ul", { ref: end, className: "flex max-h-60 flex-col gap-1.5 overflow-y-auto", children: [lines.length === 0 && _jsx("li", { className: "text-muted-foreground text-sm", children: "Only the Mafia can read this. Plan your next move." }), lines.map((l, i) => {
                        const p = who(l.from);
                        const mine = l.from === g.you?.key;
                        return (_jsxs("li", { className: cn('flex items-end gap-2', mine && 'flex-row-reverse'), children: [p && _jsx(Avatar, { name: p.name, src: p.picture, className: "size-6" }), _jsxs("span", { className: cn('max-w-[80%] rounded-2xl px-3 py-1.5', mine ? 'bg-(--mafia)/25' : 'bg-muted'), children: [!mine && _jsx("span", { className: "block text-xs font-semibold text-(--mafia)", children: p?.name ?? 'Someone' }), l.text] })] }, i));
                    })] }), canWrite && (_jsxs("form", { onSubmit: submit, className: "flex gap-2", children: [_jsx(Input, { value: text, onChange: (e) => setText(e.target.value.slice(0, CHAT_MAX)), placeholder: "Whisper to the family\u2026", "aria-label": "Whisper to the family", className: "flex-1" }), _jsx(Button, { type: "submit", size: "icon", disabled: !connected || !text.trim(), "aria-label": "Send", children: _jsx(Send, {}) })] }))] }));
}
/** Every move tonight, for a narrating host. */
function NarratorMoves({ g, who }) {
    const moves = g.secrets?.moves ?? [];
    if (!moves.length)
        return null;
    return (_jsxs(Panel, { title: "Tonight\u2019s moves", icon: _jsx(Eye, { className: "size-5 text-(--gold)" }), children: [_jsx("p", { className: "text-muted-foreground -mt-1 text-sm", children: "Only you see this. Keep a straight face." }), _jsx("ul", { className: "flex flex-col divide-y", children: moves.map((m) => {
                    const p = who(m.actor);
                    const t = m.target ? who(m.target) : null;
                    return (_jsxs("li", { className: "flex min-h-11 flex-wrap items-center gap-2 py-1.5", children: [_jsx("span", { className: "font-semibold", children: p?.name }), p?.role && _jsx(RoleBadge, { role: p.role }), _jsx("span", { className: "text-muted-foreground", children: !m.chosen ? 'is deciding…' : t ? `${ACTION_WORDS[m.action].verb} ${t.name}` : ACTION_WORDS[m.action].pass.toLowerCase() })] }, m.actor));
                }) })] }));
}
// ---------- Day ----------
export function DayPanel(props) {
    const { g, send, connected, who, stamp } = props;
    const [revealing, setRevealing] = useState(false);
    return (_jsxs("div", { className: "flex flex-col gap-4", children: [_jsx(NewsReel, { g: g, who: who }), _jsx(Notes, { g: g, who: who }), g.closing && (_jsxs("div", { className: "bg-highlight text-highlight-foreground flex items-center justify-between gap-3 rounded-2xl p-3", role: "status", children: [_jsx("span", { className: "font-semibold", children: "All the votes are in. Last chance to change yours\u2026" }), _jsx(Countdown, { timeLeft: g.timeLeft, stamp: stamp, urgentAt: 10 })] })), _jsx(VoteBoard, { ...props }), g.you?.canReveal && (_jsxs(Button, { variant: "secondary", size: "lg", onClick: () => setRevealing(true), children: [_jsx(Landmark, {}), " Reveal that you\u2019re the Mayor"] })), g.you?.chat && _jsx(MafiaChat, { g: g, send: send, connected: connected, who: who }), _jsx(Dialog, { open: revealing, onClose: () => setRevealing(false), title: "Reveal yourself as the Mayor?", description: "Your vote will count twice from now on, but everyone, the Mafia included, will know who you are.", footer: _jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: () => setRevealing(false), children: "Stay hidden" }), _jsxs(Button, { onClick: () => {
                                send({ t: 'reveal' });
                                setRevealing(false);
                            }, children: [_jsx(Landmark, {}), " Reveal"] })] }) })] }));
}
/** The town meeting: who's voting for whom, out in the open. */
function VoteBoard({ g, send, connected }) {
    const living = g.players.filter((p) => p.alive);
    const weight = (p) => (p.key === g.mayor ? 2 : 1);
    const tally = new Map();
    for (const p of living) {
        if (!p.vote)
            continue;
        const t = tally.get(p.vote) ?? { n: 0, voters: [] };
        t.n += weight(p);
        t.voters.push(p);
        tally.set(p.vote, t);
    }
    const total = living.reduce((s, p) => s + weight(p), 0);
    const need = Math.floor(total / 2) + 1;
    const canVote = !!g.you?.alive && connected;
    const mine = g.you?.vote ?? null;
    const castVote = (target) => {
        if (target === mine)
            return;
        cue('vote');
        buzz(15);
        send({ t: 'vote', target });
    };
    const row = (key, label, face, disabled) => {
        const t = tally.get(key);
        const share = t ? Math.min(1, t.n / (g.settings.vote === 'majority' ? need : Math.max(1, total))) : 0;
        const picked = mine === key;
        return (_jsx("li", { children: _jsxs("button", { type: "button", onClick: () => castVote(key), disabled: disabled, "aria-pressed": picked, className: cn('bg-card focus-visible:ring-ring relative flex min-h-14 w-full items-center gap-3 overflow-hidden rounded-xl border p-2 text-left focus-visible:ring-2 focus-visible:outline-none', picked && 'border-(--gold) ring-2 ring-(--gold)', disabled && 'cursor-default'), children: [_jsx("span", { className: "absolute inset-y-0 left-0 bg-(--mafia)/18 transition-[width] duration-500", style: { width: `${share * 100}%` }, "aria-hidden": true }), _jsxs("span", { className: "relative flex min-w-0 flex-1 items-center gap-3", children: [face, _jsxs("span", { className: "min-w-0 flex-1", children: [_jsx("span", { className: "block truncate font-semibold", children: label }), t && (_jsx("span", { className: "mt-0.5 flex flex-wrap -space-x-1.5", children: t.voters.map((v) => (_jsx(Avatar, { name: v.name, src: v.picture, className: "ring-card size-5 ring-2" }, v.key))) }))] }), _jsx("span", { className: "font-heading text-2xl font-bold tabular-nums", children: t?.n ?? 0 }), picked && _jsx(Check, { className: "size-5 text-(--gold)", "aria-label": "Your vote" })] })] }) }, key));
    };
    return (_jsxs(Panel, { title: "Who leaves town?", action: _jsx("span", { className: "text-muted-foreground text-sm", children: g.settings.vote === 'majority' ? `${need} to go` : 'Most votes goes' }), children: [!g.you && _jsx("p", { className: "text-muted-foreground -mt-1 text-sm", children: "The town is voting." }), g.you && !g.you.alive && _jsx("p", { className: "text-muted-foreground -mt-1 text-sm", children: "The dead don\u2019t vote." }), _jsx("ul", { className: "grid gap-2 sm:grid-cols-2", children: living.map((p) => row(p.key, p.name, _jsx(Face, { p: p, className: "size-10" }), !canVote || p.key === g.you?.key)) }), _jsx("ul", { children: row('skip', 'Nobody today', _jsx("span", { className: "bg-muted flex size-10 items-center justify-center rounded-full", children: "\u2013" }), !canVote) })] }));
}
// ---------- The Hunter ----------
export function HunterPanel({ g, send, connected, who, stamp }) {
    const aim = g.you?.aim;
    const hunter = g.news.find((n) => n.k === 'aim');
    return (_jsxs("div", { className: "flex flex-col gap-4", children: [_jsx(NewsReel, { g: g, who: who }), aim ? (_jsxs(Panel, { title: "Your last shot", icon: _jsx(RoleIcon, { role: "hunter", className: "size-6" }), className: "border-(--mafia)/40", action: _jsx(Countdown, { timeLeft: g.timeLeft, stamp: stamp }), children: [_jsx("p", { className: "text-muted-foreground -mt-1 text-sm", children: "You\u2019re going down. Who are you taking with you?" }), _jsx(TargetGrid, { players: g.players, targets: aim, choice: undefined, onPick: (key) => send({ t: 'shoot', target: key }), disabled: !connected, tone: "blood" }), _jsx(Button, { variant: "outline", onClick: () => send({ t: 'shoot', target: null }), disabled: !connected, children: "Hold your fire" })] })) : (_jsxs(Panel, { children: [_jsx("p", { className: "font-heading text-xl", children: hunter ? `${who(hunter.who)?.name ?? 'The Hunter'} takes aim…` : 'The Hunter takes aim…' }), _jsx("p", { className: "text-muted-foreground", children: "Everyone hold very still." })] }))] }));
}
// ---------- The end ----------
export function OverPanel({ g, send, connected, who }) {
    const w = g.winner;
    const words = WINNER_WORDS[w.side];
    const won = new Set(w.keys);
    const youWon = g.you ? won.has(g.you.key) : null;
    const played = useRef(false);
    useEffect(() => {
        if (played.current)
            return;
        played.current = true;
        cue('win');
        if (youWon)
            buzz([30, 60, 30, 60, 140]);
    }, [youWon]);
    return (_jsxs("div", { className: "flex flex-col gap-4", children: [_jsx(NewsReel, { g: g, who: who }), _jsxs("section", { className: `team-${words.team} glow bg-card flex flex-col items-center gap-2 rounded-2xl border-2 border-(--team) p-6 text-center`, children: [_jsx(Trophy, { className: "size-10 text-(--team)", "aria-hidden": true }), _jsx("h3", { className: "font-heading text-3xl font-bold sm:text-4xl", children: words.title }), _jsx("p", { className: "text-muted-foreground max-w-md", children: words.line }), youWon !== null && _jsx("p", { className: cn('text-xl font-bold', youWon ? 'text-(--town)' : 'text-(--mafia)'), children: youWon ? 'You won!' : 'You lost.' })] }), _jsx(Panel, { title: "Who everyone really was", children: _jsx("ul", { className: "grid gap-2 sm:grid-cols-2 lg:grid-cols-3", children: g.players.map((p) => (_jsxs("li", { className: cn('flex items-center gap-3 rounded-xl border p-2', won.has(p.key) && 'border-(--gold) bg-(--gold)/8'), children: [_jsx(Face, { p: p, className: "size-10" }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col", children: [_jsx("span", { className: "truncate font-semibold", children: p.name }), p.role && _jsx(RoleBadge, { role: p.role, className: "w-fit" })] }), won.has(p.key) && _jsx(Trophy, { className: "size-4 shrink-0 text-(--gold)", "aria-label": "Won" })] }, p.key))) }) }), g.story && _jsx(Story, { story: g.story, who: who }), _jsxs("div", { className: "flex flex-col gap-2 sm:flex-row", children: [g.host && (_jsxs(Button, { size: "lg", className: "sm:flex-1", onClick: () => send({ t: 'again' }), disabled: !connected, children: [_jsx(RotateCcw, {}), " Play again with this crew"] })), _jsx(ButtonLink, { href: "/mafia", variant: "outline", size: "lg", className: "sm:flex-1", children: "Back to Mafia" })] }), !g.host && _jsxs("p", { className: "text-muted-foreground text-center text-sm", children: ["Stay on this page: if ", g.hostName, " starts another game, you\u2019ll be back in the lobby."] })] }));
}
/** The whole story, night by night, with every secret out. */
export function Story({ story, who }) {
    const name = nameOf(who);
    const chapters = [];
    for (const l of story) {
        const last = chapters.at(-1);
        if (last && last.day === l.day && last.time === l.time)
            last.lines.push(l);
        else
            chapters.push({ day: l.day, time: l.time, lines: [l] });
    }
    const text = (l) => {
        const a = l.actor ? name(l.actor) : '';
        const t = l.target ? name(l.target) : '';
        switch (l.k) {
            case 'mafia':
                return `The Mafia went after ${t}.`;
            case 'protect':
                return `${a} protected ${t}.`;
            case 'investigate':
                return `${a} investigated ${t}: ${l.result ? FINDING_WORDS[l.result].replace(/!$/, '.') : ''}`;
            case 'block':
                return `${a} poured ${t} a drink.`;
            case 'shoot':
                return `${a} fired at ${t}.`;
            case 'kill':
                return `${a} stalked ${t}.`;
            case 'saved':
                return `${t} was saved.`;
            case 'died':
                // A vote or the Hunter's shot has its own line already.
                return l.how === 'left' ? `${t} left the game.` : l.how === 'night' ? `${t} died.` : null;
            case 'voted':
                return `The town voted ${t} out (${l.votes} ${l.votes === 1 ? 'vote' : 'votes'}).`;
            case 'spared':
                return 'Nobody was voted out.';
            case 'hunter':
                return `${a} took ${t} with them.`;
            case 'mayor':
                return `${a} revealed they were the Mayor.`;
        }
    };
    return (_jsx(Panel, { title: "What really happened", children: _jsx("ol", { className: "flex flex-col gap-4", children: chapters.map((c, i) => (_jsxs("li", { className: "flex gap-3", children: [_jsx("span", { className: cn('flex size-9 shrink-0 items-center justify-center rounded-full', c.time === 'night' ? 'bg-[#1b1840] text-(--gold)' : 'bg-(--gold)/20 text-(--gold)'), children: c.time === 'night' ? _jsx(Moon, { className: "size-5" }) : _jsx(Sun, { className: "size-5" }) }), _jsxs("div", { className: "flex min-w-0 flex-col gap-1", children: [_jsx("span", { className: "font-bold", children: c.time === 'night' ? `Night ${c.day}` : `Day ${c.day}` }), _jsx("ul", { className: "text-muted-foreground flex flex-col gap-0.5", children: c.lines.map((l, j) => {
                                    const t = text(l);
                                    return t === null ? null : (_jsx("li", { className: cn(l.k === 'died' || l.k === 'voted' || l.k === 'hunter' ? 'text-foreground font-semibold' : ''), children: t }, j));
                                }) })] })] }, i))) }) }));
}
