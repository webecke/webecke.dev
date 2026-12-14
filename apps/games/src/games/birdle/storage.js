/**
 * What Birdle keeps on this phone (localStorage, keys start `games:birdle:v1:`): each
 * day's guesses, the practice round in progress, the daily stats, and finished days
 * waiting to go to the leaderboards (`unsent:<day>`).
 */
import { TRIES, outcome } from '../../../shared/birdle';
const PREFIX = 'games:birdle:v1:';
const NO_STATS = { played: 0, won: 0, streak: 0, bestStreak: 0, lastDay: null, tries: Array(TRIES).fill(0) };
/** The guesses made on a day's word so far, and how it's going. */
export function loadDay(day) {
    const d = read(`day:${day}`);
    const guesses = Array.isArray(d?.guesses) ? d.guesses.filter((w) => typeof w === 'string').slice(0, TRIES) : [];
    const result = d?.result === 'won' || d?.result === 'lost' ? d.result : 'playing';
    return {
        guesses,
        result,
        ...(typeof d?.started === 'number' && { started: d.started }),
        ...(d?.queued === true && { queued: true }),
    };
}
export function saveDay(day, d) {
    write(`day:${day}`, d);
}
export function loadStats() {
    const s = read('stats');
    if (!s || typeof s !== 'object')
        return { ...NO_STATS, tries: [...NO_STATS.tries] };
    const tries = Array.isArray(s.tries) && s.tries.length === TRIES ? s.tries.map((n) => Number(n) || 0) : [...NO_STATS.tries];
    return {
        played: Number(s.played) || 0,
        won: Number(s.won) || 0,
        streak: Number(s.streak) || 0,
        bestStreak: Number(s.bestStreak) || 0,
        lastDay: typeof s.lastDay === 'string' ? s.lastDay : null,
        tries,
    };
}
/** The day before, as 2026-12-12 for 2026-12-13. */
export function dayBefore(day) {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}
/**
 * Count a finished daily in the stats, once. A win the day after the last one keeps the
 * streak going; a win after a gap starts it at 1; a loss ends it.
 */
export function finishDay(day, guesses, answer, stats = loadStats()) {
    const result = outcome(guesses, answer);
    if (result === 'playing' || stats.lastDay === day)
        return stats;
    const next = { ...stats, tries: [...stats.tries], played: stats.played + 1, lastDay: day };
    if (result === 'won') {
        next.won += 1;
        next.tries[guesses.length - 1] += 1;
        next.streak = stats.lastDay === dayBefore(day) ? stats.streak + 1 : 1;
        next.bestStreak = Math.max(next.bestStreak, next.streak);
    }
    else
        next.streak = 0;
    write('stats', next);
    return next;
}
/** The streak as it stands today: it's broken once a day goes by without a win. */
export function currentStreak(stats, today) {
    return stats.lastDay === today || stats.lastDay === dayBefore(today) ? stats.streak : 0;
}
export function loadPractice() {
    const p = read('practice');
    if (!p || typeof p.answer !== 'string' || !Array.isArray(p.guesses))
        return null;
    return { answer: p.answer, guesses: p.guesses.filter((w) => typeof w === 'string').slice(0, TRIES) };
}
export function savePractice(p) {
    write('practice', p);
}
/** Puts a finished day in the queue for the leaderboards; the first one for a day stays. */
export function queueResult(report) {
    if (read(`unsent:${report.day}`) === null)
        write(`unsent:${report.day}`, report);
}
/** Finished days still waiting to go to the leaderboards, oldest first. */
export function unsentResults() {
    const out = [];
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key?.startsWith(`${PREFIX}unsent:`))
                continue;
            const r = read(key.slice(PREFIX.length));
            if (r && typeof r.day === 'string' && Array.isArray(r.guesses))
                out.push(r);
        }
    }
    catch {
        // No storage: nothing waiting.
    }
    return out.sort((a, b) => a.day.localeCompare(b.day));
}
export function markResultSent(day) {
    try {
        localStorage.removeItem(`${PREFIX}unsent:${day}`);
    }
    catch {
        // Nothing to do.
    }
}
function read(key) {
    try {
        const raw = localStorage.getItem(PREFIX + key);
        return raw === null ? null : JSON.parse(raw);
    }
    catch {
        return null;
    }
}
function write(key, value) {
    try {
        localStorage.setItem(PREFIX + key, JSON.stringify(value));
    }
    catch {
        // Private mode or full: the game still plays, it just won't remember.
    }
}
