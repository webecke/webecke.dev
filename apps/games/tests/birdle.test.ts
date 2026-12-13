// Birdle's rules (shared/birdle.ts), its words, and what it keeps on the phone (storage.ts).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LENGTH, TRIES, answerFor, dayNumber, letterClues, outcome, practiceAnswer, problemWith, score, shareText } from '../shared/birdle';
import { ANSWERS, GUESSES } from '../shared/birdle-words';
import { currentStreak, dayBefore, finishDay, loadDay, loadPractice, loadStats, saveDay, savePractice } from '../src/games/birdle/storage';

describe('clues', () => {
  it('marks letters in the right spot, elsewhere, and not in the word', () => {
    expect(score('crane', 'cater')).toEqual(['hit', 'near', 'near', 'miss', 'near']);
    expect(score('birds', 'birds')).toEqual(Array(LENGTH).fill('hit'));
    expect(score('fluff', 'quick')).toEqual(['miss', 'miss', 'near', 'miss', 'miss']);
  });

  it('gives a doubled letter only as many clues as the word has', () => {
    // Two E's in "these", both hit: the third E guessed is a miss.
    expect(score('geese', 'these')).toEqual(['miss', 'miss', 'hit', 'hit', 'hit']);
    expect(score('eerie', 'crane')).toEqual(['miss', 'miss', 'near', 'miss', 'hit']);
    // Two L's guessed, one in the word: the first gets "elsewhere", the second a miss.
    expect(score('llama', 'world')).toEqual(['near', 'miss', 'miss', 'miss', 'miss']);
  });

  it('shows each letter’s best clue on the keyboard', () => {
    const keys = letterClues(['crane', 'cater'], 'cater');
    expect(keys).toMatchObject({ c: 'hit', a: 'hit', r: 'hit', n: 'miss', t: 'hit', e: 'hit' });
  });

  it('knows when a round is over', () => {
    expect(outcome([], 'birds')).toBe('playing');
    expect(outcome(['crane', 'birds'], 'birds')).toBe('won');
    expect(outcome(Array(TRIES).fill('crane'), 'birds')).toBe('lost');
  });

  it('refuses short guesses and words it doesn’t know', () => {
    expect(problemWith('bird', GUESSES)).toMatch(/Five letters/);
    expect(problemWith('zzzzz', GUESSES)).toMatch(/word list/);
    expect(problemWith('crane', GUESSES)).toBeNull();
  });
});

describe('words', () => {
  it('has only five-letter lowercase words, no answer twice, and every answer is a good guess', () => {
    expect(ANSWERS.length).toBeGreaterThan(1500);
    expect(new Set(ANSWERS).size).toBe(ANSWERS.length);
    for (const w of ANSWERS) {
      expect(w).toMatch(/^[a-z]{5}$/);
      expect(GUESSES.has(w)).toBe(true);
    }
    for (const w of GUESSES) expect(w).toMatch(/^[a-z]{5}$/);
  });

  it('gives everyone the same word each day, a new one the next day, and starts over at the end', () => {
    expect(dayNumber('2026-12-13')).toBe(0);
    expect(dayNumber('2027-01-01')).toBe(19);
    expect(answerFor('2026-12-13', ANSWERS)).toBe(ANSWERS[0]);
    expect(answerFor('2026-12-14', ANSWERS)).toBe(ANSWERS[1]);
    expect(answerFor('2026-12-12', ANSWERS)).toBe(ANSWERS.at(-1));
    // Clocks change in spring: days still count whole.
    expect(dayNumber('2027-03-15') - dayNumber('2027-03-14')).toBe(1);
  });

  it('never gives today’s word as a practice word', () => {
    let i = 0;
    const rand = () => [0, 0, 0.5][i++ % 3]!;
    expect(practiceAnswer(ANSWERS, ANSWERS[0]!, rand)).not.toBe(ANSWERS[0]);
  });

  it('shares the clues without the letters', () => {
    const text = shareText('2026-12-14', ['crane', 'cater'], 'cater');
    expect(text).toBe('Birdle 2 · 2/6\n🐣🥚🥚▫️🥚\n🐣🐣🐣🐣🐣');
    expect(shareText('2026-12-14', Array(6).fill('crane'), 'cater')).toMatch(/^Birdle 2 · X\/6/);
  });
});

/** The browser's localStorage, in memory. */
class MemoryStorage {
  private items = new Map<string, string>();
  getItem(k: string) {
    return this.items.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.items.set(k, String(v));
  }
  removeItem(k: string) {
    this.items.delete(k);
  }
}

describe('on the phone', () => {
  beforeEach(() => vi.stubGlobal('localStorage', new MemoryStorage()));

  it('keeps a day’s guesses and result, and the practice round', () => {
    expect(loadDay('2026-12-13')).toEqual({ guesses: [], result: 'playing' });
    saveDay('2026-12-13', { guesses: ['crane'], result: 'playing' });
    expect(loadDay('2026-12-13').guesses).toEqual(['crane']);
    savePractice({ answer: 'birds', guesses: ['crane'] });
    expect(loadPractice()).toEqual({ answer: 'birds', guesses: ['crane'] });
  });

  it('shrugs off saved things it can’t read', () => {
    localStorage.setItem('games:birdle:v1:stats', '{not json');
    localStorage.setItem('games:birdle:v1:day:2026-12-13', '["old"]');
    expect(loadStats().played).toBe(0);
    expect(loadDay('2026-12-13')).toEqual({ guesses: [], result: 'playing' });
  });

  it('counts each finished day once, with streaks', () => {
    let s = finishDay('2026-12-13', ['crane', 'cater'], 'cater');
    expect(s).toMatchObject({ played: 1, won: 1, streak: 1, bestStreak: 1, lastDay: '2026-12-13' });
    expect(s.tries).toEqual([0, 1, 0, 0, 0, 0]);
    // Finishing the same day again (a reload) changes nothing.
    expect(finishDay('2026-12-13', ['crane', 'cater'], 'cater')).toEqual(s);
    // Not finished: not counted.
    expect(finishDay('2026-12-14', ['crane'], 'cater')).toEqual(s);
    s = finishDay('2026-12-14', ['cater'], 'cater');
    expect(s).toMatchObject({ played: 2, won: 2, streak: 2, bestStreak: 2 });
    // A day skipped: the streak starts again at 1.
    s = finishDay('2026-12-16', ['cater'], 'cater');
    expect(s).toMatchObject({ streak: 1, bestStreak: 2 });
    // A loss ends it.
    s = finishDay('2026-12-17', Array(6).fill('crane'), 'cater');
    expect(s).toMatchObject({ played: 4, won: 3, streak: 0, bestStreak: 2 });
    expect(loadStats()).toEqual(s);
  });

  it('shows a streak only while it’s still going', () => {
    const s = finishDay('2026-12-13', ['cater'], 'cater');
    expect(currentStreak(s, '2026-12-13')).toBe(1);
    expect(currentStreak(s, '2026-12-14')).toBe(1);
    expect(currentStreak(s, '2026-12-15')).toBe(0);
    expect(dayBefore('2027-01-01')).toBe('2026-12-31');
  });
});
