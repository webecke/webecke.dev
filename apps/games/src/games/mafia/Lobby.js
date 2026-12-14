import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * A game's lobby: the code to join with, and the setup. The host picks how many of each
 * role (Villagers fill the rest), or takes the suggested setup for the players there, and
 * the rules; everyone else sees what's in play.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, Button, Checkbox, Label, NativeSelect, cn } from '@webecke/ui';
import { Check, LogIn, LogOut, Minus, Play, Plus, Share2, Shuffle, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { DAY_TIMERS, NIGHT_TIMERS, ROLES, SPECIAL_ROLES, setupProblem, specialCount, suggestRoles, } from '../../../shared/mafia/roles';
import { RoleIcon, TEAM_NAMES } from './art';
import { Panel, Segmented } from './parts';
export function LobbyPanel({ g, send, connected }) {
    const { user, login } = useUser();
    const problem = setupProblem(g.settings, g.players.length);
    return (_jsxs("div", { className: "flex flex-col gap-4", children: [_jsx(CodeCard, { code: g.code }), !g.you && !g.narrator && (_jsxs(Panel, { children: [user ? (_jsxs(Button, { size: "lg", onClick: () => send({ t: 'join' }), disabled: !connected, children: [_jsx(UserPlus, {}), " Take a seat in town"] })) : (_jsxs(Button, { size: "lg", onClick: () => login(), children: [_jsx(LogIn, {}), " Sign in to play"] })), _jsx("p", { className: "text-muted-foreground text-center text-sm", children: "Or stay to watch: this screen shows the town without anyone\u2019s secrets." })] })), g.you && !g.host && (_jsxs(Panel, { children: [_jsxs("p", { className: "flex items-center gap-2 text-lg font-semibold", children: [_jsx(Check, { className: "text-(--town)" }), " You\u2019re in. Waiting for ", g.hostName, " to start."] }), _jsxs(Button, { variant: "ghost", onClick: () => send({ t: 'leave' }), disabled: !connected, children: [_jsx(LogOut, {}), " Leave"] })] })), g.host ? _jsx(SetupEditor, { g: g, send: send, disabled: !connected }) : _jsx(SetupSummary, { g: g }), g.host && (_jsxs("div", { className: "flex flex-col gap-2", children: [problem && _jsx(Alert, { children: problem }), _jsxs(Button, { size: "lg", onClick: () => send({ t: 'start' }), disabled: !connected || !!problem, children: [_jsx(Play, {}), " Deal the roles"] })] }))] }));
}
/** The code, big enough to read across the room, and a link to share. */
function CodeCard({ code }) {
    const [copied, setCopied] = useState(false);
    async function share() {
        const url = location.href;
        if (navigator.share) {
            await navigator.share({ title: 'Play Mafia with us', text: `Join with code ${code}`, url }).catch(() => { });
            return;
        }
        await navigator.clipboard.writeText(url).catch(() => { });
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    }
    return (_jsxs("section", { className: "bg-card shadow-card glow flex flex-col items-center gap-3 rounded-2xl border border-(--gold)/40 p-5 text-center", children: [_jsxs("p", { className: "text-muted-foreground", children: ["Join at ", _jsxs("span", { className: "text-foreground font-semibold", children: [location.host, "/mafia"] }), " with the code"] }), _jsx("p", { className: "flex gap-2", "aria-label": `Code ${code.split('').join(' ')}`, children: code.split('').map((c, i) => (_jsx("span", { className: "font-heading flex size-16 items-center justify-center rounded-xl border-2 border-(--gold)/60 bg-(--gold)/10 text-4xl font-bold text-(--gold) sm:size-20 sm:text-5xl", children: c }, i))) }), _jsxs(Button, { variant: "outline", onClick: share, children: [copied ? _jsx(Check, {}) : _jsx(Share2, {}), " ", copied ? 'Link copied' : 'Share the link'] })] }));
}
const TEAMS = ['town', 'mafia', 'neutral'];
const minutes = (s) => (s === 0 ? 'No timer' : s < 120 ? `${s} seconds` : `${s / 60} minutes`);
// Without a timer a day lasts until everyone has voted, a night until everyone has moved
// (or the host hurries it on).
function SetupEditor({ g, send, disabled }) {
    const s = g.settings;
    const n = g.players.length;
    const set = (patch) => send({ t: 'settings', settings: { ...s, ...patch } });
    const setRole = (r, count) => set({ roles: { ...s.roles, [r]: Math.max(0, Math.min(ROLES[r].max, count)) } });
    const villagers = Math.max(0, n - specialCount(s.roles));
    return (_jsxs(Panel, { title: "The setup", action: _jsx("span", { className: "text-muted-foreground text-sm", children: n === 1 ? '1 player' : `${n} players` }), children: [_jsxs(Button, { variant: "secondary", onClick: () => set({ roles: suggestRoles(n) }), disabled: disabled, children: [_jsx(Shuffle, {}), " Use the suggested roles for ", Math.max(n, 4)] }), _jsx("div", { className: "flex flex-col gap-4", children: TEAMS.map((team) => (_jsxs("div", { className: `team-${team} flex flex-col gap-1`, children: [_jsx("h4", { className: "text-sm font-bold tracking-wide text-(--team) uppercase", children: TEAM_NAMES[team] }), _jsxs("ul", { className: "grid gap-x-6 sm:grid-cols-2", children: [team === 'town' && (_jsxs("li", { className: "flex min-h-14 items-center gap-3", children: [_jsx(RoleIcon, { role: "villager", className: "size-5 shrink-0" }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col", children: [_jsx("span", { className: "font-semibold", children: "Villagers" }), _jsx("span", { className: "text-muted-foreground text-xs", children: "Everyone without a role" })] }), _jsx("span", { className: "w-[8.25rem] text-center text-lg font-bold tabular-nums", children: villagers })] })), SPECIAL_ROLES.filter((r) => ROLES[r].team === team).map((r) => (_jsxs("li", { className: "flex min-h-14 items-center gap-3", children: [_jsx(RoleIcon, { role: r, className: "size-5 shrink-0" }), _jsxs("span", { className: "flex min-w-0 flex-1 flex-col", children: [_jsx("span", { className: "font-semibold", children: ROLES[r].name }), _jsx("span", { className: "text-muted-foreground line-clamp-2 text-xs", children: ROLES[r].short })] }), _jsxs("span", { className: "flex shrink-0 items-center", children: [_jsx(Button, { variant: "ghost", size: "icon", onClick: () => setRole(r, s.roles[r] - 1), disabled: disabled || s.roles[r] === 0, "aria-label": `One fewer ${ROLES[r].name}`, children: _jsx(Minus, {}) }), _jsx("span", { className: cn('w-6 text-center text-lg font-bold tabular-nums', s.roles[r] === 0 && 'text-muted-foreground'), children: s.roles[r] }), _jsx(Button, { variant: "ghost", size: "icon", onClick: () => setRole(r, s.roles[r] + 1), disabled: disabled || s.roles[r] >= ROLES[r].max, "aria-label": `One more ${ROLES[r].name}`, children: _jsx(Plus, {}) })] })] }, r)))] })] }, team))) }), _jsxs("div", { className: "grid gap-4 border-t pt-4 md:grid-cols-2", children: [_jsxs(Field, { label: "You", children: [_jsx(Segmented, { label: "You", value: s.hostPlays ? 'play' : 'narrate', disabled: disabled, onChange: (v) => set({ hostPlays: v === 'play' }), options: [
                                    { value: 'play', label: 'Play' },
                                    { value: 'narrate', label: 'Narrate' },
                                ] }), _jsx(Hint, { children: s.hostPlays ? 'You get a role like everyone else.' : 'You see every role and every move, and run the game. Great on a TV.' })] }), _jsx(Field, { label: "When someone dies, reveal", children: _jsx(Segmented, { label: "When someone dies, reveal", value: s.reveal, disabled: disabled, onChange: (reveal) => set({ reveal }), options: [
                                { value: 'role', label: 'Role' },
                                { value: 'team', label: 'Side' },
                                { value: 'none', label: 'Nothing' },
                            ] }) }), _jsxs(Field, { label: "Voting someone out takes", children: [_jsx(Segmented, { label: "Voting someone out takes", value: s.vote, disabled: disabled, onChange: (vote) => set({ vote }), options: [
                                    { value: 'majority', label: 'A majority' },
                                    { value: 'plurality', label: 'Most votes' },
                                ] }), _jsx(Hint, { children: s.vote === 'majority' ? 'More than half the living must agree.' : 'Whoever has the most votes goes; a tie saves everyone.' })] }), _jsx(Field, { label: "Vigilante\u2019s bullets", children: _jsx(Segmented, { label: "Vigilante\u2019s bullets", value: s.bullets, disabled: disabled, onChange: (bullets) => set({ bullets }), options: [
                                { value: 1, label: '1' },
                                { value: 2, label: '2' },
                                { value: 3, label: '3' },
                            ] }) }), _jsx(Field, { label: "Each day lasts", htmlFor: "day-timer", children: _jsx(NativeSelect, { id: "day-timer", value: s.dayTimer, disabled: disabled, onChange: (e) => set({ dayTimer: Number(e.target.value) }), children: DAY_TIMERS.map((t) => (_jsx("option", { value: t, children: minutes(t) }, t))) }) }), _jsx(Field, { label: "Each night lasts", htmlFor: "night-timer", children: _jsx(NativeSelect, { id: "night-timer", value: s.nightTimer, disabled: disabled, onChange: (e) => set({ nightTimer: Number(e.target.value) }), children: NIGHT_TIMERS.map((t) => (_jsx("option", { value: t, children: minutes(t) }, t))) }) }), _jsxs("label", { className: "flex min-h-11 items-center gap-3", children: [_jsx(Checkbox, { checked: s.firstNightKill, disabled: disabled, onChange: (e) => set({ firstNightKill: e.target.checked }) }), _jsx("span", { children: "Killing starts on the first night" })] }), _jsxs("label", { className: "flex min-h-11 items-center gap-3", children: [_jsx(Checkbox, { checked: s.doctorSelf, disabled: disabled, onChange: (e) => set({ doctorSelf: e.target.checked }) }), _jsx("span", { children: "The Doctor may protect themself" })] })] })] }));
}
function Field({ label, htmlFor, children }) {
    return (_jsxs("div", { className: "flex flex-col gap-1.5", children: [_jsx(Label, { htmlFor: htmlFor, children: label }), children] }));
}
const Hint = ({ children }) => _jsx("p", { className: "text-muted-foreground text-sm", children: children });
/** What everyone but the host sees: the roles in play and the rules. */
export function SetupSummary({ g }) {
    const s = g.settings;
    const villagers = Math.max(0, g.players.length - specialCount(s.roles));
    const inPlay = SPECIAL_ROLES.filter((r) => s.roles[r] > 0);
    return (_jsxs(Panel, { title: "In this game", children: [_jsxs("ul", { className: "flex flex-wrap gap-2", children: [inPlay.map((r) => (_jsxs("li", { className: `team-${ROLES[r].team} flex items-center gap-1.5 rounded-full border border-(--team)/40 bg-(--team)/10 px-3 py-1`, children: [_jsx(RoleIcon, { role: r, className: "size-4" }), s.roles[r] > 1 && _jsxs("span", { className: "font-bold tabular-nums", children: [s.roles[r], "\u00D7"] }), ROLES[r].name] }, r))), villagers > 0 && (_jsxs("li", { className: "team-town flex items-center gap-1.5 rounded-full border border-(--team)/40 bg-(--team)/10 px-3 py-1", children: [_jsx(RoleIcon, { role: "villager", className: "size-4" }), _jsxs("span", { className: "font-bold tabular-nums", children: [villagers, "\u00D7"] }), " Villager"] }))] }), _jsxs("ul", { className: "text-muted-foreground grid gap-1 text-sm sm:grid-cols-2", children: [_jsx("li", { children: s.hostPlays ? `${g.hostName} plays too.` : `${g.hostName} narrates.` }), _jsx("li", { children: { role: 'The dead’s roles are revealed.', team: 'Only the dead’s side is revealed.', none: 'The dead take their secrets with them.' }[s.reveal] }), _jsx("li", { children: s.vote === 'majority' ? 'Voting someone out takes a majority.' : 'The most votes sends someone out.' }), _jsxs("li", { children: ["Days: ", minutes(s.dayTimer).toLowerCase(), ". Nights: ", minutes(s.nightTimer).toLowerCase(), "."] }), !s.firstNightKill && _jsx("li", { children: "Nobody dies on the first night." })] })] }));
}
