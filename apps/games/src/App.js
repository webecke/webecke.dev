import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Games: little games for phones, with no ads. Each game runs in the browser and
 * keeps its progress on the phone; Waddles' leaderboards live in the app's database.
 *
 * Pages:  /  the list of games
 *         /waddles  Waddles' levels;  /waddles/<n>  level n;  /waddles/today  today's puzzle
 *         /waddles/leaderbird…   Waddles' leader birds, its leaderboards (see LeaderboardPage.tsx)
 *         /birdle  Birdle's page;  /birdle/today  today's word;  /birdle/practice  practice words;
 *         /birdle/leaderbird(/wins)  Birdle's leaderboards
 *         /tack  Tack (tic-tac-toe, classic and ultimate);  /tack/new…  starting a game, step by step;
 *         /tack/play/<board>/<who>  a game on this phone;  /tack/g/<id>  an online game;  /tack/records  your Tack records
 *         /chess  Chess's lobby;  /chess/g/<id>  a chess game
 *         /mafia  Mafia: host or join a game;  /mafia/<CODE>  a game;  /mafia/<CODE>/tv  it on a TV, nobody's secrets
 *         /mafia/practice(/<role>)  practise a role against the computer
 *         /runes  Rune Duel;  /runes/<CODE>  a table online;  /runes/play/computer/<foes>/<level>  against the computer;
 *         /runes/play/friends/<n>  friends passing one phone
 *         /sumo  Goat Sumo;  /sumo/play/<friend|easy|medium|hard>  a match on this phone
 *         /dash, /parry, /slinger, /tiles, /weave  the arcade games: Dungeon Dash, Parry, Spell Slinger, Tiles, Spellweave;
 *         /<game>/leaderbird(/best)  their leaderboards, today and all time
 *
 * Old links still work: the game was Floes (/floes…), then Waddle (/waddle…), and leader
 * birds were leaderboards.
 */
import { ButtonLink, Container } from '@webecke/ui';
import { Suspense, lazy, useEffect, useLayoutEffect, useMemo } from 'react';
import appJson from '../app.json';
import { Header } from './components/Header';
import { themeFor } from './games';
import { BirdleHome } from './games/birdle/BirdleHome';
import { BirdleLeaderboardPage } from './games/birdle/Leaderboard';
import { WaddleHome } from './games/waddle/WaddleHome';
import { WaddlePlay } from './games/waddle/WaddlePlay';
import { LeaderboardPage } from './games/waddle/LeaderboardPage';
import { today } from '../shared/boards';
import { dailyRound, levelRound } from './games/waddle/levels';
import { loadProgress } from './games/waddle/storage';
import { ArcadeLeaderboardPage } from './games/arcade/Leaderboard';
import { Hub } from './Hub';
import { Link, navigate, usePath } from './router';
import { useFreshSignIn } from './session';
// Birdle's word lists and Chess's rules (chess.js) are big, so they load only when
// someone opens them.
const BirdlePlay = lazy(() => import('./games/birdle/BirdlePlay').then((m) => ({ default: m.BirdlePlay })));
const ChessLobby = lazy(() => import('./games/chess/ChessPages').then((m) => ({ default: m.ChessLobby })));
const ChessGame = lazy(() => import('./games/chess/ChessPages').then((m) => ({ default: m.ChessGame })));
const TackHome = lazy(() => import('./games/tack/TackPages').then((m) => ({ default: m.TackHome })));
const TackLocal = lazy(() => import('./games/tack/TackPages').then((m) => ({ default: m.LocalPlay })));
const TackOnline = lazy(() => import('./games/tack/TackPages').then((m) => ({ default: m.OnlinePlay })));
const TackNew = lazy(() => import('./games/tack/TackPages').then((m) => ({ default: m.NewGame })));
const TackRecords = lazy(() => import('./games/tack/TackPages').then((m) => ({ default: m.TackRecords })));
const MafiaHome = lazy(() => import('./games/mafia/MafiaPages').then((m) => ({ default: m.MafiaHome })));
const MafiaGame = lazy(() => import('./games/mafia/MafiaPages').then((m) => ({ default: m.MafiaGame })));
const MafiaPractice = lazy(() => import('./games/mafia/MafiaPages').then((m) => ({ default: m.MafiaPractice })));
const PracticePicker = lazy(() => import('./games/mafia/MafiaPages').then((m) => ({ default: m.PracticePicker })));
const MafiaTv = lazy(() => import('./games/mafia/MafiaPages').then((m) => ({ default: m.TvGame })));
const RunesHome = lazy(() => import('./games/runes/RunesPages').then((m) => ({ default: m.RunesHome })));
const RunesTable = lazy(() => import('./games/runes/RunesPages').then((m) => ({ default: m.RunesTable })));
const RunesComputer = lazy(() => import('./games/runes/RunesPages').then((m) => ({ default: m.RunesComputer })));
const RunesFriends = lazy(() => import('./games/runes/RunesPages').then((m) => ({ default: m.RunesFriends })));
const SumoHome = lazy(() => import('./games/sumo/SumoPages').then((m) => ({ default: m.SumoHome })));
const SumoPlay = lazy(() => import('./games/sumo/SumoPages').then((m) => ({ default: m.SumoPlay })));
const DashPlay = lazy(() => import('./games/dash/DashPlay').then((m) => ({ default: m.DashPlay })));
const ParryPlay = lazy(() => import('./games/parry/ParryPlay').then((m) => ({ default: m.ParryPlay })));
const SlingerPlay = lazy(() => import('./games/slinger/SlingerPlay').then((m) => ({ default: m.SlingerPlay })));
const TilesPlay = lazy(() => import('./games/tiles/TilesPlay').then((m) => ({ default: m.TilesPlay })));
const WeavePlay = lazy(() => import('./games/weave/WeavePlay').then((m) => ({ default: m.WeavePlay })));
export function App() {
    const path = usePath().replace(/\/+$/, '') || '/';
    useFreshSignIn();
    useTheme(path);
    // Mafia's TV mode fills the screen, with no header (and nobody's picture in it).
    const tv = /^\/mafia\/[a-zA-Z]{4}\/tv$/.test(path);
    return (_jsxs("div", { className: "flex min-h-svh flex-col", children: [!tv && (_jsx(Header, { appName: appJson.name, wide: path === '/' || path === '/tack' || path.startsWith('/tack/') || path.startsWith('/mafia') || path === '/runes' || path.startsWith('/runes/') || path === '/sumo' })), _jsx(Page, { path: path })] }));
}
/**
 * Dresses the page for where you are: the games list in the app's carnival look, each
 * game in its own (`theme` in src/games/index.ts). Set before the browser paints, so a
 * game's page never flashes the carnival first.
 */
function useTheme(path) {
    // Old Waddles links (/floes…, /waddle…) are Waddles too, before they forward.
    const { name, color } = themeFor(path.replace(/^\/(floes|waddle)(?=\/|$)/, '/waddles'));
    useLayoutEffect(() => {
        document.documentElement.dataset.theme = name;
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    }, [name, color]);
}
function Page({ path: asked }) {
    // The game was Floes, then Waddles, and the leaderboards' pages were /waddles/leaderboard at first;
    // old links (and home-screen shortcuts) still land in the right place.
    const path = asked.replace(/^\/(floes|waddle)(?=\/|$)/, '/waddles').replace(/^\/waddles\/leaderboard(?=\/|$)/, '/waddles/leaderbird')
        // Mafia's codes are capitals; one typed in lowercase still finds its game.
        .replace(/^\/mafia\/([a-zA-Z]{4})(\/tv)?$/, (_, code, tv) => `/mafia/${code.toUpperCase()}${tv ?? ''}`)
        // So are table games' codes.
        .replace(/^\/(runes)\/([b-df-hj-np-tv-xzB-DF-HJ-NP-TV-XZ]{4})$/, (_, game, code) => `/${game}/${code.toUpperCase()}`);
    useEffect(() => {
        if (path !== asked)
            navigate(path, true);
    }, [path, asked]);
    if (path === '/')
        return _jsx(Hub, {});
    if (path === '/waddles')
        return _jsx(WaddleHome, {});
    if (path === '/birdle')
        return _jsx(BirdleHome, {});
    if (path === '/birdle/leaderbird')
        return _jsx(BirdleLeaderboardPage, { board: "today" });
    if (path === '/birdle/leaderbird/wins')
        return _jsx(BirdleLeaderboardPage, { board: "wins" });
    if (path === '/birdle/today' || path === '/birdle/practice') {
        const kind = path === '/birdle/today' ? 'daily' : 'practice';
        return (_jsx(Loading, { children: _jsx(BirdlePlay, { kind: kind }, kind) }));
    }
    if (path === '/tack')
        return (_jsx(Loading, { children: _jsx(TackHome, {}) }));
    if (path === '/tack/records')
        return (_jsx(Loading, { children: _jsx(TackRecords, {}) }));
    const tackNew = path.match(/^\/tack\/new(?:\/(classic|ultimate)(?:\/(computer|online))?)?$/);
    if (tackNew)
        return (_jsx(Loading, { children: _jsx(TackNew, { variant: tackNew[1], step: tackNew[2] }, path) }));
    const tackLocal = path.match(/^\/tack\/play\/(classic|ultimate)\/(friend|easy|medium|hard)$/);
    if (tackLocal)
        return (_jsx(Loading, { children: _jsx(TackLocal, { variant: tackLocal[1], opponent: tackLocal[2] }, path) }));
    const tackOnline = path.match(/^\/tack\/g\/([a-z2-9]{10})$/);
    if (tackOnline)
        return (_jsx(Loading, { children: _jsx(TackOnline, { id: tackOnline[1] }, tackOnline[1]) }));
    if (path === '/mafia')
        return (_jsx(Loading, { children: _jsx(MafiaHome, {}) }));
    if (path === '/mafia/practice')
        return (_jsx(Loading, { children: _jsx(PracticePicker, {}) }));
    const practice = path.match(/^\/mafia\/practice\/([a-z]+)$/);
    if (practice)
        return (_jsx(Loading, { children: _jsx(MafiaPractice, { role: practice[1] }, practice[1]) }));
    const mafia = path.match(/^\/mafia\/([A-Z]{4})$/);
    if (mafia)
        return (_jsx(Loading, { children: _jsx(MafiaGame, { code: mafia[1] }, mafia[1]) }));
    const mafiaTv = path.match(/^\/mafia\/([A-Z]{4})\/tv$/);
    if (mafiaTv)
        return (_jsx(Loading, { children: _jsx(MafiaTv, { code: mafiaTv[1] }, mafiaTv[1]) }));
    if (path === '/runes')
        return (_jsx(Loading, { children: _jsx(RunesHome, {}) }));
    const runesTable = path.match(/^\/runes\/([B-DF-HJ-NP-TV-XZ]{4})$/);
    if (runesTable)
        return (_jsx(Loading, { children: _jsx(RunesTable, { code: runesTable[1] }, runesTable[1]) }));
    const runesComputer = path.match(/^\/runes\/play\/computer\/([1-3])\/(easy|medium|hard)$/);
    if (runesComputer)
        return (_jsx(Loading, { children: _jsx(RunesComputer, { foes: Number(runesComputer[1]), level: runesComputer[2] }, path) }));
    const runesFriends = path.match(/^\/runes\/play\/friends\/([2-4])$/);
    if (runesFriends)
        return (_jsx(Loading, { children: _jsx(RunesFriends, { players: Number(runesFriends[1]) }, path) }));
    if (path === '/sumo')
        return (_jsx(Loading, { children: _jsx(SumoHome, {}) }));
    const sumo = path.match(/^\/sumo\/play\/(friend|easy|medium|hard)$/);
    if (sumo)
        return (_jsx(Loading, { children: _jsx(SumoPlay, { opponent: sumo[1] }, path) }));
    const arcade = path.match(/^\/(dash|parry|slinger|tiles|weave)(\/leaderbird(\/best)?)?$/);
    if (arcade) {
        const game = arcade[1];
        if (arcade[2])
            return _jsx(ArcadeLeaderboardPage, { game: game, board: arcade[3] ? 'best' : 'today' }, game);
        const Play = { dash: DashPlay, parry: ParryPlay, slinger: SlingerPlay, tiles: TilesPlay, weave: WeavePlay }[game];
        return (_jsx(Loading, { children: _jsx(Play, {}, game) }));
    }
    if (path === '/chess')
        return (_jsx(Loading, { children: _jsx(ChessLobby, {}) }));
    const chess = path.match(/^\/chess\/g\/([0-9a-f-]{36})$/);
    if (chess)
        return (_jsx(Loading, { children: _jsx(ChessGame, { id: chess[1] }) }));
    if (path === '/waddles/today')
        return _jsx(DailyWaddle, {});
    if (path === '/waddles/leaderbird')
        return _jsx(LeaderboardPage, { board: `daily:${today()}` });
    if (path === '/waddles/leaderbird/furthest')
        return _jsx(LeaderboardPage, { board: "furthest" });
    const board = path.match(/^\/waddles\/leaderbird\/(level\/[1-9]\d{0,4}|daily\/\d{4}-\d{2}-\d{2})$/);
    if (board)
        return _jsx(LeaderboardPage, { board: board[1].replace('/', ':') });
    const level = path.match(/^\/waddles\/([1-9]\d{0,4})$/);
    if (level)
        return _jsx(LevelWaddle, { level: Number(level[1]) });
    return _jsx(NotFound, {});
}
function DailyWaddle() {
    const round = useMemo(() => dailyRound(), []);
    return _jsx(WaddlePlay, { round: round }, round.key);
}
function LevelWaddle({ level }) {
    const round = useMemo(() => levelRound(level), [level]);
    // Levels open one at a time, by solving the one before.
    if (level > loadProgress().level)
        return _jsx(NotFound, { text: `Level ${level} isn’t open yet. Solve the levels before it first.`, back: "/waddles" });
    return _jsx(WaddlePlay, { round: round }, round.key);
}
/** A game that's still loading its code. */
function Loading({ children }) {
    return _jsx(Suspense, { fallback: _jsx("p", { className: "text-muted-foreground flex-1 py-10 text-center", children: "Loading\u2026" }), children: children });
}
function NotFound({ text = 'There’s no page here.', back = '/' }) {
    return (_jsxs(Container, { className: "flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center", children: [_jsx("p", { className: "text-lg", children: text }), _jsx(ButtonLink, { href: back, children: "Back" }), _jsx(Link, { href: "/", className: "text-muted-foreground text-sm underline", children: "All games" })] }));
}
