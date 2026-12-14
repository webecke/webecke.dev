/**
 * Birdle's rules (no React): guess the hidden five-letter word in six tries. After each
 * guess, every letter gets a clue:
 *
 * - `hit`: the right letter in the right spot (it hatched).
 * - `near`: the letter is in the word, but somewhere else (still an egg).
 * - `miss`: the letter isn't in the word, or not as many times as you used it.
 *
 * Everyone gets the same word each day: the day's number picks it from the answers.
 * The word lists are in `birdle-words.ts`, passed in here, so pages that only need the
 * rules (Birdle's front page) don't load them.
 */
export const LENGTH = 5;
export const TRIES = 6;
/** Day 0: Birdle's first day. Day numbers count from here. */
export const FIRST_DAY = '2026-12-13';
/**
 * The clue for each letter of a guess. A letter that's in the word fewer times than you
 * used it gets `near` only as many times as it's left over after the hits, left to right.
 */
export function score(guess, answer) {
    const clues = Array(LENGTH).fill('miss');
    const left = new Map();
    for (let i = 0; i < LENGTH; i++) {
        if (guess[i] === answer[i])
            clues[i] = 'hit';
        else
            left.set(answer[i], (left.get(answer[i]) ?? 0) + 1);
    }
    for (let i = 0; i < LENGTH; i++) {
        const n = left.get(guess[i]) ?? 0;
        if (clues[i] === 'hit' || n === 0)
            continue;
        clues[i] = 'near';
        left.set(guess[i], n - 1);
    }
    return clues;
}
const RANK = { miss: 0, near: 1, hit: 2 };
/** What the guesses so far say about each letter, for the keyboard: the best clue it got. */
export function letterClues(guesses, answer) {
    const out = {};
    for (const guess of guesses) {
        score(guess, answer).forEach((clue, i) => {
            const letter = guess[i];
            if (out[letter] === undefined || RANK[clue] > RANK[out[letter]])
                out[letter] = clue;
        });
    }
    return out;
}
/** What's wrong with a guess, or null if it can go. `words` is every word Birdle accepts. */
export function problemWith(guess, words) {
    if (guess.length < LENGTH)
        return 'Five letters, please.';
    if (!words.has(guess))
        return 'That’s not in Birdle’s word list.';
    return null;
}
/** Days since Birdle's first day, for a day like 2026-12-13. */
export function dayNumber(day) {
    const [y, m, d] = day.split('-').map(Number);
    const [y0, m0, d0] = FIRST_DAY.split('-').map(Number);
    return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y0, m0 - 1, d0)) / 86_400_000);
}
/** The word for a day. After the last answer it starts over from the first. */
export function answerFor(day, answers) {
    const n = answers.length;
    return answers[((dayNumber(day) % n) + n) % n];
}
/** A word for a practice round, never the same as `not` (today's word). */
export function practiceAnswer(answers, not, rand = Math.random) {
    for (;;) {
        const word = answers[Math.floor(rand() * answers.length)];
        if (word !== not)
            return word;
    }
}
export function outcome(guesses, answer) {
    if (guesses.includes(answer))
        return 'won';
    return guesses.length >= TRIES ? 'lost' : 'playing';
}
const EMOJI = { hit: '🐣', near: '🥚', miss: '▫️' };
/** A spoiler-free result to share: the day, how many tries, and the clues as emoji. */
export function shareText(day, guesses, answer) {
    const tries = outcome(guesses, answer) === 'won' ? String(guesses.length) : 'X';
    const rows = guesses.map((g) => score(g, answer).map((c) => EMOJI[c]).join(''));
    return [`Birdle ${dayNumber(day) + 1} · ${tries}/${TRIES}`, ...rows].join('\n');
}
