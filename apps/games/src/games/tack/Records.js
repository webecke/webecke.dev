import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Your Tack records (/tack/records): against each computer by game, online by game, and
 * against each person you've played. Names and goats are looked up by id.
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Alert, Avatar, Button } from '@webecke/ui';
import { LoaderCircle, LogIn } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LEVELS } from '../../../shared/tack/ai';
import { VARIANTS } from '../../../shared/tack/rules';
import { getRecords, sendResults } from './api';
import { COMPUTERS, ComputerFace } from './computers';
import { ChalkHeading, TackPage, VARIANT_NAMES, tallyText } from './parts';
export function TackRecords() {
    const { user, loading, login } = useUser();
    const [records, setRecords] = useState(null);
    const [error, setError] = useState(null);
    const { people } = usePeople(records?.opponents.map((o) => o.id) ?? []);
    useEffect(() => {
        if (!user)
            return;
        void sendResults()
            .then(getRecords)
            .then(setRecords)
            .catch((e) => setError(e.message));
    }, [user]);
    return (_jsx(TackPage, { wide: true, title: "Your Tack records", children: !loading && !user ? (_jsxs("div", { className: "chalk-card flex flex-col items-start gap-3 p-4", children: [_jsx("p", { children: "Sign in to keep a record of your games, online and against each computer." }), _jsxs(Button, { size: "lg", onClick: () => login(), children: [_jsx(LogIn, {}), " Sign in"] })] })) : error ? (_jsx(Alert, { variant: "destructive", children: error })) : !records ? (_jsxs("p", { className: "text-muted-foreground flex items-center justify-center gap-2 py-10", children: [_jsx(LoaderCircle, { className: "size-5 animate-spin" }), " Loading your records\u2026"] })) : (_jsxs("div", { className: "grid w-full grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-10", children: [_jsxs("section", { className: "flex flex-col gap-3", children: [_jsx(ChalkHeading, { children: "Against the computer" }), LEVELS.map((l) => (_jsxs("div", { className: "chalk-card flex flex-col gap-2 p-4", children: [_jsxs("div", { className: "flex items-center gap-3", children: [_jsx(ComputerFace, { level: l, className: "size-11" }), _jsxs("div", { children: [_jsx("p", { className: "chalk-text font-heading text-lg leading-tight font-bold", children: COMPUTERS[l].name }), _jsx("p", { className: "text-muted-foreground text-sm", children: COMPUTERS[l].levelName })] })] }), _jsx(Tallies, { children: VARIANTS.map((v) => (_jsx(TallyRow, { label: VARIANT_NAMES[v], tally: records.computer[v][l] }, v))) })] }, l)))] }), _jsxs("div", { className: "flex flex-col gap-6", children: [_jsxs("section", { className: "flex flex-col gap-3", children: [_jsx(ChalkHeading, { children: "Online" }), _jsx("div", { className: "chalk-card p-4", children: _jsx(Tallies, { children: VARIANTS.map((v) => (_jsx(TallyRow, { label: VARIANT_NAMES[v], tally: records.online[v] }, v))) }) })] }), _jsxs("section", { className: "flex flex-col gap-3", children: [_jsx(ChalkHeading, { children: "Against each person" }), _jsx("div", { className: "chalk-card p-4", children: records.opponents.length === 0 ? (_jsx("p", { className: "text-muted-foreground", children: "No online games yet. Start one from New game on Tack\u2019s page." })) : (_jsx(Tallies, { children: records.opponents.map((o) => {
                                            const p = people[o.id];
                                            const name = p?.name ?? 'Someone';
                                            return (_jsx(TallyRow, { label: _jsxs("span", { className: "flex min-w-0 items-center gap-2", children: [_jsx(Avatar, { name: name, src: p?.picture, className: "size-7 shrink-0" }), " ", _jsx("span", { className: "truncate", children: name })] }), tally: o }, o.id));
                                        }) })) })] })] })] })) }));
}
/** Rows of tallies under a Won / Lost / Draw heading. */
function Tallies({ children }) {
    return (_jsxs("div", { className: "flex flex-col", role: "table", children: [_jsxs("div", { role: "row", className: "text-muted-foreground flex items-center gap-2 pb-1 text-xs font-semibold tracking-wide uppercase", children: [_jsx("span", { role: "columnheader", className: "flex-1", children: _jsx("span", { className: "sr-only", children: "Game" }) }), _jsx("span", { role: "columnheader", className: "w-12 text-right", children: "Won" }), _jsx("span", { role: "columnheader", className: "w-12 text-right", children: "Lost" }), _jsx("span", { role: "columnheader", className: "w-12 text-right", children: "Draw" })] }), children] }));
}
function TallyRow({ label, tally }) {
    return (_jsxs("div", { role: "row", className: "border-foreground/15 flex min-h-11 items-center gap-2 border-t border-dashed", "aria-label": typeof label === 'string' ? `${label}: ${tallyText(tally)}` : undefined, children: [_jsx("span", { role: "cell", className: "min-w-0 flex-1", children: label }), _jsx("span", { role: "cell", className: "text-tack-x w-12 text-right font-bold tabular-nums", children: tally.wins }), _jsx("span", { role: "cell", className: "text-tack-o w-12 text-right font-bold tabular-nums", children: tally.losses }), _jsx("span", { role: "cell", className: "w-12 text-right font-bold tabular-nums", children: tally.draws })] }));
}
