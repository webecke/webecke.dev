import { describe, expect, it } from 'vitest';
import type { CouchMovie, EpisodeWatch } from '../shared/types';
import { addDays, buildDiary, computeStats, episodeRanges, formatMinutes, weekStart } from '../src/lib/insights';

/** Days are the part of the time before the T, so the tests don't depend on the machine's time zone. */
const dayOf = (iso: string) => iso.slice(0, 10);
const ep = (showId: string, season: number, episode: number, at: string, by = 'usr_sam'): EpisodeWatch => ({ showId, season, episode, by, at });
const show = (...counts: number[]) => ({ seasons: counts.map((n) => ({ episodes: Array<string>(n).fill('') })) });
const movie = (id: string, runtime: number | null, ...on: string[]): CouchMovie => ({
  movie: { id, title: id, year: null, runtime, poster: null },
  addedAt: '2026-01-01T00:00:00.000Z',
  watches: on.map((d, i) => ({ id: `${id}-${i}`, on: d })),
});

describe('days and weeks', () => {
  it('counts days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('starts weeks on Sunday', () => {
    expect(weekStart('2026-12-13')).toBe('2026-12-13'); // a Sunday
    expect(weekStart('2026-12-19')).toBe('2026-12-13'); // the Saturday after
    expect(weekStart('2027-01-01')).toBe('2026-12-27');
  });
});

describe('the diary', () => {
  it('writes episodes as short ranges', () => {
    const eps = [10, 8, 9, 12].map((e) => ({ season: 1, episode: e })).concat([{ season: 2, episode: 1 }]);
    expect(episodeRanges(show(22, 22), eps)).toBe('S1 E8–E10, S1 E12, S2 E1');
    const special = { seasons: [{ episodes: [''] }, { label: 'A Year in the Life', episodes: ['', '', '', ''] }] };
    expect(
      episodeRanges(
        special,
        [1, 2, 3, 4].map((e) => ({ season: 2, episode: e })),
      ),
    ).toBe('A Year in the Life 1–4');
  });

  it('gives one line per show per day, movies first, newest day first, with who marked them', () => {
    const days = buildDiary(
      [ep('gg', 1, 3, '2026-12-12T21:00:00Z', 'usr_alex'), ep('gg', 1, 2, '2026-12-12T20:30:00Z'), ep('gf', 1, 1, '2026-12-12T19:00:00Z'), ep('gg', 1, 1, '2026-12-10T20:00:00Z')],
      [movie('heat', 170, '2026-12-12', '2026-11-01')],
      { gg: show(21), gf: show(20) },
      dayOf,
    );
    expect(days.map((d) => d.day)).toEqual(['2026-12-12', '2026-12-10', '2026-11-01']);
    expect(days[0]!.lines).toEqual([
      { kind: 'movie', movieId: 'heat', watchId: 'heat-0', rewatch: true },
      {
        kind: 'show',
        showId: 'gg',
        episodes: 'S1 E2–E3',
        eps: [
          { season: 1, episode: 2 },
          { season: 1, episode: 3 },
        ],
        count: 2,
        by: ['usr_sam', 'usr_alex'],
      },
      { kind: 'show', showId: 'gf', episodes: 'S1 E1', eps: [{ season: 1, episode: 1 }], count: 1, by: ['usr_sam'] },
    ]);
    expect(days[2]!.lines).toEqual([{ kind: 'movie', movieId: 'heat', watchId: 'heat-1', rewatch: false }]);
  });
});

describe('the stats', () => {
  const today = '2026-12-16'; // a Wednesday; the week started Sunday the 13th

  it('counts episodes, movies and time this week, month, year and all time', () => {
    const s = computeStats(
      [ep('gg', 1, 1, '2026-12-14T20:00:00Z'), ep('gg', 1, 2, '2026-12-02T20:00:00Z'), ep('gf', 1, 1, '2026-03-01T20:00:00Z'), ep('gf', 1, 2, '2025-12-31T20:00:00Z')],
      { gg: 44, gf: null },
      [movie('heat', 170, '2026-12-15')],
      today,
      dayOf,
    );
    expect(s.week).toEqual({ episodes: 1, movies: 1, minutes: 44 + 170, estimated: false });
    expect(s.month).toEqual({ episodes: 2, movies: 1, minutes: 44 * 2 + 170, estimated: false });
    expect(s.year).toEqual({ episodes: 3, movies: 1, minutes: 44 * 2 + 30 + 170, estimated: true });
    expect(s.all).toEqual({ episodes: 4, movies: 1, minutes: 44 * 2 + 30 * 2 + 170, estimated: true });
  });

  it('charts the last 12 weeks, oldest first', () => {
    const s = computeStats(
      [ep('gg', 1, 1, '2026-12-14T20:00:00Z'), ep('gg', 1, 2, '2026-09-22T20:00:00Z'), ep('gg', 1, 3, '2026-09-01T20:00:00Z')],
      {},
      [movie('m', null, '2026-12-13')],
      today,
      dayOf,
    );
    expect(s.weeks).toHaveLength(12);
    expect(s.weeks[11]).toEqual({ start: '2026-12-13', episodes: 1, movies: 1 });
    expect(s.weeks[0]).toEqual({ start: '2026-09-27', episodes: 0, movies: 0 });
    expect(s.weeks.reduce((n, w) => n + w.episodes, 0)).toBe(1); // September's are older than 12 weeks
  });

  it('keeps a streak alive until a day is missed, and remembers the best', () => {
    const eps = ['2026-12-15', '2026-12-14', '2026-12-13', '2026-12-01', '2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04'].map((d, i) => ep('gg', 1, i + 1, `${d}T20:00:00Z`));
    expect(computeStats(eps, {}, [], today, dayOf).streak).toEqual({ current: 3, best: 4 }); // nothing yet today: still alive
    expect(computeStats(eps, {}, [], '2026-12-17', dayOf).streak.current).toBe(0);
    expect(computeStats([], {}, [], today, dayOf).streak).toEqual({ current: 0, best: 0 });
  });

  it('writes time short', () => {
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(120)).toBe('2h');
    expect(formatMinutes(554)).toBe('9h 14m');
    expect(formatMinutes(754)).toBe('13h');
    expect(formatMinutes(60 * 1204)).toBe('1,204h');
  });
});
