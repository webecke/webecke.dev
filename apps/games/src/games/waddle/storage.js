/**
 * What Waddles keeps on this phone: how far you've got, best times, settings and solves
 * waiting for the leaderboard (localStorage), and the round you're partway through
 * (sessionStorage, so it's gone once the browser closes).
 */
import { EMPTY, LIVES, MARK, PENGUIN, QUESTION } from '../../../shared/waddle';
import { isView } from './view';
const PREFIX = 'games:waddle:v1:';
/** The game was called Floes, and kept its things under this. */
const OLD_PREFIX = 'games:floes:v1:';
/** Lives mode unless you've picked Relaxed. */
export function loadMode() {
    return read('mode') === 'relaxed' ? 'relaxed' : 'lives';
}
export function saveMode(mode) {
    write('mode', mode);
}
/** Super penguin: each penguin you place marks × on every square it rules out. Off unless you turn it on. */
export function loadSuperPenguin() {
    return read('super') === true;
}
export function saveSuperPenguin(on) {
    write('super', on);
}
export function loadRuns() {
    return read('runs') === 'without-super' ? 'without-super' : 'all';
}
export function saveRuns(runs) {
    write('runs', runs);
}
/** Vibration (a little buzz as you play, on phones that can): on unless you've turned it off. */
export function loadHaptics() {
    return read('haptics') !== false;
}
export function saveHaptics(on) {
    write('haptics', on);
}
function read(name) {
    moveFromFloes();
    try {
        const raw = localStorage.getItem(PREFIX + name);
        return raw ? JSON.parse(raw) : null;
    }
    catch {
        return null;
    }
}
function write(name, value) {
    moveFromFloes();
    try {
        localStorage.setItem(PREFIX + name, JSON.stringify(value));
    }
    catch {
        // Private browsing or a full disk: the game still plays, it just won't remember.
    }
}
export function loadProgress() {
    const p = read('progress');
    return {
        level: Number.isInteger(p?.level) && p.level >= 1 ? p.level : 1,
        best: p?.best && typeof p.best === 'object' ? p.best : {},
    };
}
/** Records a solve: unlocks the next level and keeps the best time. */
export function recordSolve(key, seconds, level) {
    const p = loadProgress();
    if (level !== undefined && level >= p.level)
        p.level = level + 1;
    if (!(p.best[key] <= seconds))
        p.best[key] = seconds;
    write('progress', p);
    return p;
}
/**
 * Takes in how far your account has got (from another phone, say): opens every level
 * up to the one after it. Returns the progress as it now stands.
 */
export function mergeSolved(solved) {
    const p = loadProgress();
    if (solved + 1 > p.level) {
        p.level = solved + 1;
        write('progress', p);
    }
    return p;
}
/**
 * The round you're partway through lives only as long as the browser does: it's kept in
 * sessionStorage, which the browser clears when the tab or the browser is closed, and
 * it's forgotten after AWAY_MS without a move (phones sometimes bring an old tab back).
 * Either way the level starts fresh, with a new turn and new colors.
 */
export const AWAY_MS = 60 * 60 * 1000;
const ROUND = `${PREFIX}round:`;
export function loadGame(key, size, now = Date.now()) {
    moveFromFloes();
    tidyOldGames();
    let g = null;
    try {
        const raw = sessionStorage.getItem(ROUND + key);
        g = raw ? JSON.parse(raw) : null;
    }
    catch {
        return null;
    }
    if (!g || !Array.isArray(g.board) || g.board.length !== size * size || !g.board.every(isSquare))
        return null;
    if (!isView(g.view, size) || !(typeof g.savedAt === 'number' && now - g.savedAt < AWAY_MS && g.savedAt <= now + 60_000))
        return null;
    const lives = Number.isInteger(g.lives) && g.lives >= 0 && g.lives <= LIVES ? g.lives : LIVES;
    return {
        board: g.board,
        seconds: Math.max(0, Math.floor(Number(g.seconds) || 0)),
        done: g.done === true,
        mode: g.mode === 'relaxed' ? 'relaxed' : 'lives',
        lives,
        hinted: g.hinted === true,
        // Solved, and sent already or not waiting to be sent (sync.ts may have sent it from
        // another page). An unfinished round hasn't been sent, whatever it says.
        posted: g.done === true && (g.posted === true || !isWaiting(key, cleanFacts(g))),
        superPenguin: g.superPenguin === true,
        view: g.view,
        ...(isTime(g.playedAt) && { playedAt: g.playedAt }),
    };
}
export function saveGame(key, game, now = Date.now()) {
    moveFromFloes();
    try {
        sessionStorage.setItem(ROUND + key, JSON.stringify({ ...game, savedAt: now }));
    }
    catch {
        // Private browsing or a full disk: the round still plays, it just won't come back.
    }
}
const isSquare = (s) => s === EMPTY || s === MARK || s === PENGUIN || s === QUESTION;
/**
 * Each round waits as a short list, so playing it again before the first solve has gone
 * can't lose the one that counts. Only a person's first solve of a round counts on the
 * leaderboard, one with super penguin and one organic (Relaxed and hinted ones too: they
 * use up that turn), so the list keeps the first of each, in the order they were played.
 */
const UNSENT = 'unsent:';
/** A solved round, waiting to go to the leaderboard. */
export function queueSolve(key, facts) {
    writeWaiting(key, keepFirst([...readWaiting(key), cleanFacts(facts)]));
}
/** Solved rounds the leaderboard hasn't heard about yet: a round may have two. */
export function unsentSolves() {
    tidyOldGames();
    const out = [];
    for (const name of keysStartingWith(PREFIX + UNSENT)) {
        const key = name.slice((PREFIX + UNSENT).length);
        for (const facts of readWaiting(key))
            out.push({ key, facts });
    }
    return out;
}
/** The leaderboard has this solve (or refused it for good): don't send it again. */
export function markSent(key, facts) {
    writeWaiting(key, readWaiting(key).filter((f) => !sameSolve(f, facts)));
}
function isWaiting(key, facts) {
    return readWaiting(key).some((f) => sameSolve(f, facts));
}
function keepFirst(solves) {
    return solves.filter((f, i) => solves.findIndex((g) => g.superPenguin === f.superPenguin) === i);
}
/** The same solve, as the leaderboard would see it (it counts at least a second). */
function sameSolve(a, b) {
    return (Math.max(1, a.seconds) === Math.max(1, b.seconds) &&
        a.mode === b.mode &&
        a.lives === b.lives &&
        a.hinted === b.hinted &&
        a.superPenguin === b.superPenguin &&
        a.playedAt === b.playedAt);
}
function readWaiting(key) {
    const raw = read(UNSENT + key);
    // One solve on its own is how a round waited before it could hold more.
    const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
    return list.filter((f) => !!f && typeof f === 'object').map(cleanFacts);
}
function writeWaiting(key, solves) {
    if (solves.length)
        write(UNSENT + key, solves);
    else {
        moveFromFloes();
        try {
            localStorage.removeItem(PREFIX + UNSENT + key);
        }
        catch {
            // As above.
        }
    }
}
function cleanFacts(f) {
    return {
        seconds: Math.max(0, Math.floor(Number(f.seconds) || 0)),
        mode: f.mode === 'relaxed' ? 'relaxed' : 'lives',
        lives: Number.isInteger(f.lives) ? f.lives : LIVES,
        hinted: f.hinted === true,
        superPenguin: f.superPenguin === true,
        ...(isTime(f.playedAt) && { playedAt: f.playedAt }),
    };
}
const isTime = (t) => typeof t === 'number' && Number.isSafeInteger(t) && t > 0;
function keysStartingWith(prefix) {
    moveFromFloes();
    return namesIn(localStorage, prefix);
}
function namesIn(store, prefix) {
    const out = [];
    try {
        for (let i = 0; i < store.length; i++) {
            const name = store.key(i);
            if (name?.startsWith(prefix))
                out.push(name);
        }
    }
    catch {
        // As above: nothing there.
    }
    return out;
}
let moved = false;
/**
 * Once per page: moves what the game kept as Floes over to its new names, so nobody
 * loses their levels, times, settings, a solve waiting to be sent or the round they're
 * in. It looks again on every page load, so a tab still running the old page can't
 * strand anything: progress is merged, and anything else already moved is kept.
 */
function moveFromFloes() {
    if (moved)
        return;
    moved = true;
    for (const storage of [() => localStorage, () => sessionStorage]) {
        try {
            const store = storage();
            for (const old of namesIn(store, OLD_PREFIX)) {
                const name = PREFIX + old.slice(OLD_PREFIX.length);
                const value = store.getItem(old);
                if (value !== null) {
                    if (name === `${PREFIX}progress`)
                        store.setItem(name, mergedProgress(store.getItem(name), value));
                    else if (store.getItem(name) === null)
                        store.setItem(name, value);
                }
                store.removeItem(old);
            }
        }
        catch {
            // Private browsing or a full disk: nothing to move, or nowhere to put it.
        }
    }
}
/** Two saved progresses as one: the further level, and the faster time for each round. */
function mergedProgress(a, b) {
    const parse = (raw) => {
        try {
            const p = raw ? JSON.parse(raw) : null;
            return p && typeof p === 'object' ? p : {};
        }
        catch {
            return {};
        }
    };
    const x = parse(a);
    const y = parse(b);
    const level = Math.max(Number.isInteger(x.level) ? x.level : 1, Number.isInteger(y.level) ? y.level : 1);
    const best = { ...(y.best && typeof y.best === 'object' ? y.best : {}) };
    for (const [key, seconds] of Object.entries(x.best && typeof x.best === 'object' ? x.best : {})) {
        if (!(best[key] <= seconds))
            best[key] = seconds;
    }
    return JSON.stringify({ level, best });
}
let tidied = false;
/**
 * Rounds used to be kept in localStorage ("game:<key>"). Once per page: a solve there
 * the leaderboard never got goes in the queue, and the rest are forgotten, as rounds
 * now are when the browser closes.
 */
function tidyOldGames() {
    if (tidied)
        return;
    tidied = true;
    for (const name of keysStartingWith(`${PREFIX}game:`)) {
        const key = name.slice(`${PREFIX}game:`.length);
        const g = read(`game:${key}`);
        if (g?.done === true && g.posted === false)
            queueSolve(key, cleanFacts(g));
        try {
            localStorage.removeItem(name);
        }
        catch {
            // As above.
        }
    }
}
/** For tests: move and tidy again on the next call. */
export function resetStorageForTests() {
    moved = false;
    tidied = false;
}
