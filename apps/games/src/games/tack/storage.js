import { isVariant } from '../../../shared/tack/rules';
const PREFIX = 'games:tack:v1:';
function read(key) {
    try {
        const raw = localStorage.getItem(PREFIX + key);
        return raw ? JSON.parse(raw) : null;
    }
    catch {
        return null;
    }
}
function write(key, value) {
    try {
        if (value === null)
            localStorage.removeItem(PREFIX + key);
        else
            localStorage.setItem(PREFIX + key, JSON.stringify(value));
    }
    catch {
        // Private mode or a full phone: the game still plays, it just isn't kept.
    }
}
const DEFAULT_PREFS = { variant: 'classic', level: 'medium', side: 'random' };
export function loadPrefs() {
    const p = read('prefs') ?? {};
    return {
        variant: isVariant(p.variant) ? p.variant : DEFAULT_PREFS.variant,
        level: p.level === 'easy' || p.level === 'medium' || p.level === 'hard' ? p.level : DEFAULT_PREFS.level,
        side: p.side === 'X' || p.side === 'O' || p.side === 'random' ? p.side : DEFAULT_PREFS.side,
    };
}
export function savePrefs(p) {
    write('prefs', p);
}
export const isOpponent = (v) => v === 'friend' || v === 'easy' || v === 'medium' || v === 'hard';
export function loadLocal(variant, opponent) {
    const g = read(`local:${variant}:${opponent}`);
    if (!g || typeof g.id !== 'string' || !Array.isArray(g.moves) || !Array.isArray(g.score))
        return null;
    return g;
}
export function saveLocal(variant, opponent, game) {
    write(`local:${variant}:${opponent}`, game);
}
/** A fresh game against a friend (computer null) or the computer playing `computer`, keeping the score. */
export const freshLocal = (computer, score = [0, 0, 0]) => ({ id: crypto.randomUUID(), moves: [], computer, score });
/**
 * Games on this phone that have started and aren't over (the moves are replayed by the
 * caller to tell), newest first. `isOver` says whether a saved game has finished.
 */
export function listLocal(isOver) {
    const found = [];
    for (const variant of ['classic', 'ultimate'])
        for (const opponent of ['easy', 'medium', 'hard', 'friend']) {
            const game = loadLocal(variant, opponent);
            if (game && game.moves.length > 0 && !game.forfeited && !isOver(variant, game.moves))
                found.push({ variant, opponent, game });
        }
    return found.sort((a, b) => (b.game.playedAt ?? 0) - (a.game.playedAt ?? 0));
}
export function unsentResults() {
    return read('unsent') ?? [];
}
export function queueResult(result) {
    const all = unsentResults().filter((r) => r.id !== result.id);
    // A long-signed-out phone keeps its most recent 200.
    write('unsent', [...all, result].slice(-200));
}
export function markResultSent(id) {
    const left = unsentResults().filter((r) => r.id !== id);
    write('unsent', left.length ? left : null);
}
/** Against the computer: you've made at least one move this game (X moves first). */
export function youHaveMoved(game) {
    if (!game.computer)
        return game.moves.length > 0;
    return game.moves.length >= (game.computer === 'O' ? 1 : 2);
}
/**
 * Gives up an unfinished game against the computer: it goes to your records as a loss
 * (if you'd moved at all; otherwise it's just dropped) and counts for the computer in
 * the score. Returns the game as it's now saved.
 */
export function forfeitLocal(variant, level, game) {
    if (!game.computer || game.forfeited)
        return game;
    const counts = youHaveMoved(game);
    const you = game.computer === 'X' ? 'O' : 'X';
    if (counts)
        queueResult({ id: game.id, variant, level, mark: you, moves: game.moves, forfeit: true });
    const next = { ...game, forfeited: true, score: counts ? [game.score[0], game.score[1] + 1, game.score[2]] : game.score };
    saveLocal(variant, level, next);
    return next;
}
