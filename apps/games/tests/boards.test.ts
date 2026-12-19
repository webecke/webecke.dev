// What every game's leaderboards share (shared/boards.ts). Sending what waits on the phone is tests/waiting.test.ts.
import { describe, expect, it } from 'vitest';
import { boardRows, clock, dailyBoardDay, dailyIsOpen, isDay, playedAtFrom, today, type Leaderboard, type RankedEntry } from '../shared/boards';

describe('days', () => {
  it('knows a real date', () => {
    expect(isDay('2026-12-13')).toBe(true);
    expect(isDay('2028-02-29')).toBe(true);
    for (const bad of ['2026-02-30', '2026-13-01', '2026-1-13', '26-12-13', '2026-12-13T00:00', '', 20261213, null]) expect(isDay(bad)).toBe(false);
  });

  it('reads the day out of a daily board’s name, and nothing else', () => {
    expect(dailyBoardDay('daily:2026-12-13')).toBe('2026-12-13');
    for (const bad of ['daily:2026-02-30', 'daily:', 'level:12', 'best', 'wins', 'xdaily:2026-12-13', undefined]) expect(dailyBoardDay(bad)).toBeNull();
  });

  it('names today by the phone’s own clock', () => {
    expect(today(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('keeps a day open from the day before to the day after, in UTC', () => {
    const now = new Date('2026-12-13T18:00:00Z');
    expect(['2026-12-12', '2026-12-13', '2026-12-14'].map((d) => dailyIsOpen(d, now))).toEqual([true, true, true]);
    expect(['2026-12-11', '2026-12-15'].map((d) => dailyIsOpen(d, now))).toEqual([false, false]);
  });
});

describe('when a run was played', () => {
  const now = new Date('2026-12-13T18:00:00Z');
  const t = now.getTime();

  it('believes the phone within reason', () => {
    expect(playedAtFrom(t - 60_000, now)).toBe('2026-12-13T17:59:00.000Z');
    expect(playedAtFrom(t - 89 * 24 * 3600_000, now)).toBe(new Date(t - 89 * 24 * 3600_000).toISOString());
  });

  it('takes a phone a few minutes ahead as now', () => {
    expect(playedAtFrom(t + 4 * 60_000, now)).toBe(now.toISOString());
  });

  it('dates it now when the phone is far off, or didn’t say', () => {
    expect(playedAtFrom(t + 6 * 60_000, now)).toBe(now.toISOString());
    expect(playedAtFrom(t - 91 * 24 * 3600_000, now)).toBe(now.toISOString());
    expect(playedAtFrom(undefined, now)).toBe(now.toISOString());
  });
});

describe('the rows a board shows', () => {
  const entry = (n: number): RankedEntry => ({ userId: `p${n}`, rank: n });
  const board = (count: number, me: RankedEntry | null): Leaderboard<RankedEntry> => ({ board: 'best', entries: Array.from({ length: count }, (_, i) => entry(i + 1)), me });

  it('shows the top, with you in it', () => {
    expect(boardRows(board(3, entry(2)))).toEqual({ rows: [entry(1), entry(2), entry(3)], top: 3 });
  });

  it('adds you after the top when you’re further down', () => {
    expect(boardRows(board(10, entry(13)))).toEqual({ rows: [...board(10, null).entries, entry(13)], top: 10 });
  });

  it('shows fewer than the server sent, adding you if that cuts you off', () => {
    expect(boardRows(board(10, entry(7)), 5)).toEqual({ rows: [entry(1), entry(2), entry(3), entry(4), entry(5), entry(7)], top: 5 });
  });

  it('is empty when nobody’s on it', () => {
    expect(boardRows(board(0, null))).toEqual({ rows: [], top: 0 });
  });
});

describe('clock', () => {
  it('shows minutes and seconds, and hours once there are some', () => {
    expect([5, 75, 600, 3599, 3600, 3723].map(clock)).toEqual(['0:05', '1:15', '10:00', '59:59', '1:00:00', '1:02:03']);
  });
});
