import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Rune Duel's pages (they load lazily):
 *
 * - /runes: the front page: play the computer, friends on this phone, or online.
 * - /runes/<CODE>: a table online, live over a WebSocket.
 * - /runes/play/computer/<foes>/<level>: against 1 to 3 computer wizards, on this phone.
 * - /runes/play/friends/<n>: 2 to 4 people passing one phone; picks are hidden by a curtain.
 *
 * The rules are shared/runes.ts; the table around them (seats, lobby, records) is shared/table/.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, ButtonLink, Input, Label } from '@webecke/ui';
import { Bot, BookOpen, Droplet, Play, Swords, Users } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { CLOCKS, RUNES, RUNE_IDS } from '../../../shared/runes';
import { navigate } from '../../router';
import { Curtain, GameOver, Lobby, OnlinePanel, Panel, RecordCard, Segmented, TableBar, TableMissing, TablePage, YourTables, LEVEL_NAMES } from '../../table/parts';
import { startLocal, useLocalTable, useOnlineTable } from '../../table/useTable';
import { Arena } from './Arena';
import { RuneGlyph, RunesIcon, Sigil } from './art';
const NAME = 'Rune Duel';
const HOME = '/runes';
export function RunesHome() {
    const [foes, setFoes] = useState(1);
    const [level, setLevel] = useState('medium');
    const [friends, setFriends] = useState(2);
    return (_jsxs(TablePage, { title: NAME, back: "/", backLabel: "All games", children: [_jsxs("section", { className: "relative overflow-hidden rounded-3xl border bg-[radial-gradient(ellipse_at_30%_20%,rgb(168_67_27/0.45),transparent_60%),radial-gradient(ellipse_at_80%_80%,rgb(106_168_255/0.25),transparent_60%)] p-5 sm:p-8", children: [_jsx(Sigil, { className: "text-primary/20 absolute -top-10 -right-16 size-80 sm:size-[26rem]" }), _jsxs("div", { className: "relative flex flex-col gap-3 sm:max-w-lg", children: [_jsx(RunesIcon, { className: "size-16" }), _jsx("p", { className: "text-primary text-sm font-semibold tracking-[0.3em] uppercase", children: "A duel of wizards" }), _jsx("h1", { className: "font-heading text-5xl leading-none font-bold sm:text-6xl", children: "Rune Duel" }), _jsx("p", { className: "text-muted-foreground sm:text-lg", children: "Every wizard picks a rune in secret. Then they all go off at once. Bluff, block, throw a Storm back in their face. Two wizards duel; three or four fight a melee." })] })] }), _jsxs("div", { className: "grid gap-4 md:grid-cols-3", children: [_jsxs(Panel, { title: "Play the computer", icon: _jsx(Bot, { className: "text-primary size-5" }), children: [_jsx(Label, { children: "Computer wizards" }), _jsx(Segmented, { label: "How many computer wizards", value: foes, onChange: setFoes, options: [1, 2, 3].map((n) => ({ value: n, label: n === 1 ? 'Duel' : `${n}` })) }), _jsx(Label, { children: "Level" }), _jsx(Segmented, { label: "Level", value: level, onChange: setLevel, options: ['easy', 'medium', 'hard'].map((l) => ({ value: l, label: LEVEL_NAMES[l] })) }), _jsxs(Button, { size: "lg", onClick: () => navigate(`/runes/play/computer/${foes}/${level}`), children: [_jsx(Play, {}), " ", foes === 1 ? 'Start a duel' : 'Start a melee'] })] }), _jsxs(Panel, { title: "Friends on this phone", icon: _jsx(Users, { className: "text-primary size-5" }), children: [_jsx("p", { className: "text-muted-foreground", children: "Pass the phone round. Each pick is hidden until everyone\u2019s in." }), _jsx(Segmented, { label: "How many wizards", value: friends, onChange: setFriends, options: [2, 3, 4].map((n) => ({ value: n, label: `${n} players` })) }), _jsxs(Button, { size: "lg", onClick: () => navigate(`/runes/play/friends/${friends}`), children: [_jsx(Play, {}), " Start"] })] }), _jsx(OnlinePanel, { game: "runes", blurb: "Open a table, send the code, and duel anyone signed in. 2 to 4 wizards; fill empty seats with computer players." })] }), _jsx(YourTables, { game: "runes" }), _jsx(RecordCard, { game: "runes" }), _jsx(HowToPlay, {})] }));
}
function HowToPlay({ narrow }) {
    return (_jsxs(Panel, { title: "How to play", icon: _jsx(BookOpen, { className: "text-primary size-5" }), children: [_jsx("p", { className: "text-muted-foreground", children: "Everyone starts with 20 health and 3 mana, and gains 2 mana a round (up to 10). Each round, pick one rune; aim attacks at a wizard. When every pick is in, they all go off together. Last wizard standing wins. From round 12 the arena bites everyone, harder each round, so nobody can hide forever." }), _jsx("ul", { className: narrow ? 'grid gap-2' : 'grid gap-2 sm:grid-cols-2 lg:grid-cols-4', children: RUNE_IDS.map((r) => (_jsxs("li", { className: "bg-muted/40 flex gap-2 rounded-xl border p-2", children: [_jsx(RuneGlyph, { rune: r, className: "size-9 shrink-0" }), _jsxs("span", { className: "flex min-w-0 flex-col", children: [_jsxs("span", { className: "flex items-center gap-1 font-bold", children: [RUNES[r].name, _jsxs("span", { className: "flex items-center text-sm text-(--mana)", children: [RUNES[r].cost, _jsx(Droplet, { className: "size-3.5" })] })] }), _jsx("span", { className: "text-muted-foreground text-sm", children: RUNES[r].text })] })] }, r))) }), _jsx("p", { className: "text-muted-foreground text-sm", children: "The trick: Ward beats Sparks and Frost, a Storm breaks a Ward, and a Mirror throws a Storm back. Focus to build mana when you think they\u2019ll defend." })] }));
}
/** A table online. */
export function RunesTable({ code }) {
    const { user, loading } = useUser();
    const h = useOnlineTable('runes', code, loading ? undefined : (user?.id ?? ''));
    const t = h.table;
    const stamp = useMemo(() => (t ? Date.now() : 0), [t]);
    if (!t)
        return _jsx(TableMissing, { gone: h.gone, code: code, home: HOME, name: NAME });
    return (_jsxs(TablePage, { title: `${NAME} · ${code}`, back: HOME, backLabel: `Back to ${NAME}`, children: [h.error && _jsx(Alert, { variant: "destructive", children: h.error }), t.phase === 'cancelled' && (_jsxs("div", { className: "flex flex-col items-center gap-4 py-8 text-center", children: [_jsxs("p", { className: "text-lg", children: [t.hostName, " closed this table."] }), _jsxs(ButtonLink, { href: HOME, children: ["Back to ", NAME] })] })), t.phase === 'lobby' && (_jsx(Lobby, { t: t, send: h.send, game: "runes", settings: _jsx(ClockSetting, { value: t.options.clock, onChange: t.host ? (clock) => h.send({ t: 'options', options: { clock } }) : undefined }), rules: _jsx(HowToPlay, { narrow: true }) })), (t.phase === 'playing' || t.phase === 'over') && t.state && (_jsxs(_Fragment, { children: [_jsx(TableBar, { t: t, connected: h.connected, send: h.send, children: t.round > 1 && _jsxs("span", { className: "text-muted-foreground text-sm", children: ["Game ", t.round] }) }), t.phase === 'over' && _jsx(GameOver, { t: t, send: h.send }), _jsx(Arena, { t: t, stamp: stamp, onCast: t.phase === 'playing' ? (p) => h.send({ t: 'move', move: p }) : undefined })] }))] }));
}
function ClockSetting({ value, onChange }) {
    return (_jsxs("div", { className: "flex flex-col gap-1.5", children: [_jsx(Label, { children: "Round clock" }), onChange ? (_jsx(Segmented, { label: "Round clock", value: value, onChange: onChange, options: CLOCKS.map((c) => ({ value: c, label: c ? `${c}s` : 'None' })) })) : (_jsx("p", { children: value ? `${value} seconds to pick each round` : 'No clock' })), _jsx("p", { className: "text-muted-foreground text-sm", children: "When the clock runs out, anyone who hasn\u2019t picked Focuses." })] }));
}
/** Against computer wizards, on this phone. */
export function RunesComputer({ foes, level }) {
    const make = useCallback(() => startLocal('runes', [{ person: 'You' }, ...Array.from({ length: foes }, () => ({ bot: level }))]), [foes, level]);
    const local = useLocalTable(make);
    const t = local.viewAs(0);
    const [error, setError] = useState(null);
    const stamp = useMemo(() => Date.now(), [local.data]);
    const send = (p) => setError(local.sendAs(0, { t: 'move', move: p }));
    return (_jsxs(TablePage, { title: foes === 1 ? `${NAME} · a duel` : `${NAME} · a melee`, back: HOME, backLabel: `Back to ${NAME}`, children: [error && _jsx(Alert, { variant: "destructive", children: error }), _jsx(TableBar, { t: t, connected: true, send: (m) => setError(local.sendAs(0, m)), children: _jsxs("span", { className: "text-muted-foreground text-sm", children: ["Against the computer \u00B7 ", LEVEL_NAMES[level]] }) }), t.phase === 'over' && _jsx(GameOver, { t: t, onAgain: local.restart }), _jsx(Arena, { t: t, stamp: stamp, onCast: t.phase === 'playing' ? send : undefined })] }));
}
/** Friends passing one phone: name the wizards, then take turns picking behind a curtain. */
export function RunesFriends({ players }) {
    const [names, setNames] = useState(null);
    if (!names)
        return _jsx(NameWizards, { players: players, onStart: setNames });
    return _jsx(FriendsGame, { names: names, onNew: () => setNames(null) }, names.join('|'));
}
function NameWizards({ players, onStart }) {
    const [names, setNames] = useState(() => Array.from({ length: players }, (_, i) => `Wizard ${i + 1}`));
    return (_jsx(TablePage, { title: `${NAME} · on this phone`, back: HOME, backLabel: `Back to ${NAME}`, children: _jsx(Panel, { title: "Who\u2019s playing?", className: "mx-auto w-full max-w-md", children: _jsxs("form", { className: "flex flex-col gap-3", onSubmit: (e) => {
                    e.preventDefault();
                    onStart(names.map((n, i) => n.trim().slice(0, 20) || `Wizard ${i + 1}`));
                }, children: [names.map((n, i) => (_jsxs("div", { className: "flex flex-col gap-1", children: [_jsxs(Label, { htmlFor: `wiz${i}`, children: ["Player ", i + 1] }), _jsx(Input, { id: `wiz${i}`, value: n, maxLength: 20, onChange: (e) => setNames(names.map((x, k) => (k === i ? e.target.value : x))) })] }, i))), _jsxs(Button, { size: "lg", type: "submit", children: [_jsx(Swords, {}), " Begin the duel"] })] }) }) }));
}
function FriendsGame({ names, onNew }) {
    const make = useCallback(() => startLocal('runes', names.map((person) => ({ person }))), [names]);
    const local = useLocalTable(make);
    const everyone = { ...local.viewAs(0), you: null };
    const next = everyone.seats.findIndex((s) => s.toAct);
    // Who has said they're holding the phone, and how many rounds everyone has watched go off.
    const [holding, setHolding] = useState(null);
    const [watched, setWatched] = useState(0);
    const [error, setError] = useState(null);
    const stamp = useMemo(() => Date.now(), [local.data]);
    const log = everyone.state.log;
    const page = (body) => (_jsxs(TablePage, { title: `${NAME} · on this phone`, back: HOME, backLabel: `Back to ${NAME}`, children: [error && _jsx(Alert, { variant: "destructive", children: error }), body] }));
    if (everyone.phase === 'over')
        return page(_jsxs(_Fragment, { children: [_jsx(GameOver, { t: everyone, onAgain: () => (local.restart(), setWatched(0), setHolding(null)) }), _jsx(Button, { variant: "ghost", onClick: onNew, children: "Change who\u2019s playing" }), _jsx(Arena, { t: everyone, stamp: stamp, fresh: log.length > watched })] }));
    // A round just went off: everyone watches it together before the phone goes round again.
    if (log.length > watched)
        return page(_jsxs(_Fragment, { children: [_jsxs(Button, { size: "lg", onClick: () => (setWatched(log.length), setHolding(null)), children: [_jsx(Play, {}), " Next round: pass to ", names[next]] }), _jsx(Arena, { t: everyone, stamp: stamp, fresh: true })] }));
    if (holding !== next)
        return page(_jsx(Curtain, { name: names[next], onReady: () => setHolding(next), children: _jsxs("p", { className: "text-muted-foreground text-sm", children: ["Round ", everyone.state.round] }) }));
    return page(_jsx(Arena, { t: local.viewAs(next), stamp: stamp, onCast: (p) => (setError(local.sendAs(next, { t: 'move', move: p })), setHolding(null)) }));
}
