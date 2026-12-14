import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * Starting a game, one step at a time, each step its own address (so Back works):
 *
 *   /tack/new                       1. which game: classic or ultimate
 *   /tack/new/<board>               2. who against: the computer, a friend on this phone, or online
 *   /tack/new/<board>/computer      3. which computer (Scribbles, Professor Chalk, Deep Slate) and who goes first
 *   /tack/new/<board>/online        3. start a game and invite someone, or join one (signed in)
 *
 * A friend goes straight to the game (carrying on one that isn't finished). Starting
 * over against a computer you have a game going with counts that game as a loss, after
 * asking.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, Dialog, cn } from '@webecke/ui';
import { Globe, LoaderCircle, LogIn, Play, Smartphone, Swords } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LEVELS } from '../../../shared/tack/ai';
import { VARIANTS, replay } from '../../../shared/tack/rules';
import { navigate } from '../../router';
import { usePoll } from '../chess/hooks';
import { getLobby, getRecords, sendResults, startGame } from './api';
import { ChalkMark } from './chalk';
import { COMPUTERS, ComputerFace } from './computers';
import { GameList, OnlineRow } from './lists';
import { ChalkHeading, ChoiceTile, Steps, TackPage, TallyLine, VARIANT_BLURBS, VARIANT_NAMES, VariantPicture } from './parts';
import { forfeitLocal, freshLocal, loadLocal, loadPrefs, saveLocal, savePrefs, youHaveMoved } from './storage';
/** A started game on this phone that isn't over. */
function unfinished(variant, opponent) {
    const saved = loadLocal(variant, opponent);
    if (!saved || saved.forfeited || saved.moves.length === 0)
        return null;
    const game = replay(variant, saved.moves);
    return game && !game.result ? saved : null;
}
export function NewGame({ variant, step }) {
    if (!variant)
        return _jsx(PickVariant, {});
    if (step === 'computer')
        return _jsx(PickComputer, { variant: variant });
    if (step === 'online')
        return _jsx(PickOnline, { variant: variant });
    return _jsx(PickOpponent, { variant: variant });
}
function Step({ at, back, title, children }) {
    return (_jsx(TackPage, { title: "New game", back: back, backLabel: "Back", children: _jsxs("div", { className: "step-in flex w-full flex-col gap-4", children: [_jsxs("div", { className: "flex flex-col gap-2", children: [_jsx(Steps, { at: at, of: 3 }), _jsx(ChalkHeading, { className: "text-2xl", children: title })] }), children] }, at) }));
}
function PickVariant() {
    const last = loadPrefs().variant;
    return (_jsx(Step, { at: 1, back: "/tack", title: "Which game?", children: VARIANTS.map((v) => (_jsx(ChoiceTile, { href: `/tack/new/${v}`, picture: _jsx(VariantPicture, { variant: v }), title: VARIANT_NAMES[v], detail: VARIANT_BLURBS[v], picked: v === last }, v))) }));
}
function PickOpponent({ variant }) {
    const { user } = useUser();
    useEffect(() => savePrefs({ ...loadPrefs(), variant }), [variant]);
    function friend() {
        // Carry on a game that isn't over; otherwise a fresh one, keeping the score.
        if (!unfinished(variant, 'friend'))
            saveLocal(variant, 'friend', { ...freshLocal(null, loadLocal(variant, 'friend')?.score), playedAt: Date.now() });
        navigate(`/tack/play/${variant}/friend`);
    }
    return (_jsxs(Step, { at: 2, back: "/tack/new", title: `${VARIANT_NAMES[variant]}: who are you playing?`, children: [_jsx(ChoiceTile, { href: `/tack/new/${variant}/computer`, picture: _jsx("span", { className: "flex size-16 shrink-0 items-center justify-center -space-x-6", children: LEVELS.map((l) => (_jsx(ComputerFace, { level: l, className: "size-9" }, l))) }), title: "The computer", detail: "Scribbles, Professor Chalk or Deep Slate. No sign-in needed." }), _jsx(ChoiceTile, { onClick: friend, picture: _jsx("span", { className: "flex size-16 shrink-0 items-center justify-center", children: _jsx(Smartphone, { className: "size-9" }) }), title: "A friend, here", detail: unfinished(variant, 'friend') ? 'Pass the phone back and forth. You have a game going.' : 'Pass the phone back and forth.' }), _jsx(ChoiceTile, { href: `/tack/new/${variant}/online`, picture: _jsx("span", { className: "flex size-16 shrink-0 items-center justify-center", children: _jsx(Globe, { className: "size-9" }) }), title: "Someone online", detail: user ? 'Send them a link, or join a game someone started.' : 'Send them a link, or join a game. You’ll need to sign in.' })] }));
}
/** A row of two or three choices, one picked. */
function Segmented({ label, value, options, onChange }) {
    return (_jsx("div", { className: cn('grid gap-2', options.length === 2 ? 'grid-cols-1 min-[400px]:grid-cols-2' : 'grid-cols-3'), role: "group", "aria-label": label, children: options.map((o) => (_jsx("button", { type: "button", "aria-pressed": value === o.value, onClick: () => onChange(o.value), className: cn('chalk-card flex min-h-12 items-center justify-center gap-2 px-2 py-2 font-semibold whitespace-nowrap transition-colors', 'hover:bg-white/6 focus-visible:ring-ring cursor-pointer focus-visible:ring-2 focus-visible:outline-none', value === o.value && 'chalk-card-active'), children: o.label }, o.value))) }));
}
function PickComputer({ variant }) {
    const { user } = useUser();
    const [level, setLevel] = useState(() => loadPrefs().level);
    const [first, setFirst] = useState('you');
    const [records, setRecords] = useState(null);
    const [confirming, setConfirming] = useState(false);
    const going = unfinished(variant, level);
    const who = COMPUTERS[level];
    useEffect(() => {
        if (!user)
            return;
        let live = true;
        void sendResults()
            .then(getRecords)
            .then((r) => live && setRecords(r))
            .catch(() => { });
        return () => {
            live = false;
        };
    }, [user]);
    function pick(l) {
        setLevel(l);
        savePrefs({ ...loadPrefs(), variant, level: l });
    }
    function start() {
        const old = loadLocal(variant, level);
        let score = old?.score;
        if (going)
            score = forfeitLocal(variant, level, going).score;
        const computer = first === 'you' ? 'O' : 'X';
        saveLocal(variant, level, { ...freshLocal(computer, score), playedAt: Date.now() });
        void sendResults().catch(() => { });
        navigate(`/tack/play/${variant}/${level}`);
    }
    return (_jsxs(Step, { at: 3, back: `/tack/new/${variant}`, title: "Pick your opponent", children: [_jsx("div", { className: "flex flex-col gap-3", role: "group", "aria-label": "Which computer", children: LEVELS.map((l) => {
                    const c = COMPUTERS[l];
                    const record = records?.computer[variant][l];
                    return (_jsx(ChoiceTile, { onClick: () => pick(l), picked: l === level, picture: _jsx(ComputerFace, { level: l, className: "size-14" }), title: _jsxs("span", { className: "flex flex-wrap items-baseline gap-x-2", children: [c.name, _jsx("span", { className: "text-muted-foreground font-sans text-sm font-semibold", children: c.levelName })] }), detail: _jsxs("span", { className: "flex flex-col gap-1", children: [_jsx("span", { children: c.blurb[variant] }), record && _jsx(TallyLine, { tally: record }), unfinished(variant, l) && _jsx("span", { className: "text-chalk-yellow font-semibold", children: "You have a game going." })] }), aside: _jsx("span", {}) }, l));
                }) }), _jsx(ChalkHeading, { children: "Who goes first?" }), _jsx(Segmented, { label: "Who goes first", value: first, onChange: setFirst, options: [
                    { value: 'you', label: _jsxs(_Fragment, { children: [_jsx(ChalkMark, { mark: "X", className: "size-6" }), " You first"] }) },
                    { value: 'computer', label: _jsxs(_Fragment, { children: [_jsx(ChalkMark, { mark: "X", className: "size-6" }), " ", who.short, " first"] }) },
                ] }), _jsx("p", { className: "text-muted-foreground -mt-2 text-sm", children: "Whoever goes first plays X." }), going ? (_jsxs("div", { className: "chalk-card flex flex-col gap-3 p-4", children: [_jsxs("p", { children: ["You have a ", VARIANT_NAMES[variant].toLowerCase(), " game going against ", who.name, " (", going.moves.length, " moves in)."] }), _jsxs("div", { className: "flex flex-col gap-2 sm:flex-row", children: [_jsxs(Button, { size: "lg", className: "sm:flex-1", onClick: () => navigate(`/tack/play/${variant}/${level}`), children: [_jsx(Play, {}), " Carry on"] }), _jsx(Button, { size: "lg", variant: "outline", className: "bg-transparent sm:flex-1", onClick: () => (youHaveMoved(going) ? setConfirming(true) : start()), children: "Start a new game" })] })] })) : (_jsxs(Button, { size: "lg", className: "sm:self-start sm:px-10", onClick: start, children: [_jsx(Play, {}), " Play ", who.name] })), !user && _jsx("p", { className: "text-muted-foreground text-sm", children: "Sign in to keep your record against each computer. Games you play now count when you do." }), _jsx(Dialog, { open: confirming, onClose: () => setConfirming(false), title: "Start over?", description: `The game you have going against ${who.name} counts as a loss.`, footer: _jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: () => setConfirming(false), children: "Keep it" }), _jsx(Button, { variant: "destructive", onClick: start, children: "Forfeit and start over" })] }) })] }));
}
function PickOnline({ variant }) {
    const { user, loading, login } = useUser();
    const [side, setSide] = useState(() => loadPrefs().side);
    const [starting, setStarting] = useState(false);
    const [error, setError] = useState(null);
    const [lobby, setLobby] = useState(null);
    usePoll(() => getLobby().then(setLobby, () => { }), 5000, !loading);
    async function start() {
        setStarting(true);
        setError(null);
        savePrefs({ ...loadPrefs(), variant, side });
        try {
            navigate(`/tack/g/${await startGame(variant, side)}`);
        }
        catch (e) {
            setError(e.message);
            setStarting(false);
        }
    }
    const open = lobby?.waiting.filter((g) => g.variant === variant) ?? [];
    return (_jsxs(Step, { at: 3, back: `/tack/new/${variant}`, title: "Play someone online", children: [!loading && !user ? (_jsxs("div", { className: "chalk-card flex flex-col items-start gap-3 p-4", children: [_jsx("p", { children: "Sign in to play online. Anyone can watch a game from its link without signing in." }), _jsxs(Button, { size: "lg", onClick: () => login(), children: [_jsx(LogIn, {}), " Sign in"] })] })) : (_jsxs("div", { className: "chalk-card flex flex-col gap-3 p-4", children: [_jsx(ChalkHeading, { children: "Start a game and invite someone" }), _jsx(Segmented, { label: "Who goes first", value: side, onChange: setSide, options: [
                            { value: 'X', label: 'Me first' },
                            { value: 'random', label: 'Random' },
                            { value: 'O', label: 'Them first' },
                        ] }), _jsx("p", { className: "text-muted-foreground text-sm", children: "You\u2019ll get a link to send. Whoever opens it first, signed in, plays you; anyone else watches." }), _jsxs(Button, { size: "lg", onClick: start, disabled: starting || loading, className: "sm:self-start sm:px-10", children: [starting ? _jsx(LoaderCircle, { className: "animate-spin" }) : _jsx(Swords, {}), " Start ", variant === 'ultimate' ? 'an ultimate' : 'a classic', " game"] }), error && _jsx(Alert, { variant: "destructive", children: error })] })), _jsx(ChalkHeading, { children: "Or join someone" }), !lobby ? (_jsxs("p", { className: "text-muted-foreground flex items-center gap-2", children: [_jsx(LoaderCircle, { className: "size-4 animate-spin" }), " Looking for games\u2026"] })) : (_jsx(GameList, { empty: `Nobody’s waiting for a ${VARIANT_NAMES[variant].toLowerCase()} game right now.`, children: open.map((g) => (_jsx(OnlineRow, { game: g, kind: "join" }, g.id))) }))] }));
}
