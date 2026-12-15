// What the win dialog says about where a Waddles solve landed (src/games/waddle/ranking.ts).
import { describe, expect, it } from 'vitest';
import { ordinal, rankingText } from '../src/games/waddle/ranking';

describe('the words after a solve', () => {
  it('counts tries', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
  });

  it('says a first try’s place, and its place among first tries when that differs', () => {
    expect(rankingText({ counted: true, solved: 1, attempt: 1, best: 30, bestAttempt: 1, rank: 1, firstRank: 1 })).toBe('First try. You’re #1 on the leader bird!');
    expect(rankingText({ counted: true, solved: 1, attempt: 1, best: 30, bestAttempt: 1, rank: 3, firstRank: 2 })).toBe('First try. You’re #3 on the leader bird. #2 on first tries.');
  });

  it('says when a later try is your best, and when it isn’t', () => {
    expect(rankingText({ counted: true, solved: 1, attempt: 4, best: 20, bestAttempt: 4, rank: 2 })).toBe('4th try. Your best yet! You’re #2 on the leader bird.');
    expect(rankingText({ counted: true, solved: 1, attempt: 3, best: 20, bestAttempt: 1, rank: 2 })).toBe('3rd try. Your best is still 0:20, from your first try. You’re #2 on the leader bird.');
  });

  it('says why a try got no time', () => {
    expect(rankingText({ counted: false, reason: 'relaxed', solved: 1, attempt: 2 })).toBe('2nd try. Relaxed rounds don’t get a time on the leader bird.');
    expect(rankingText({ counted: false, reason: 'closed', solved: 0 })).toBe('That day’s puzzle is closed, so this time isn’t on the leader bird.');
  });
});
