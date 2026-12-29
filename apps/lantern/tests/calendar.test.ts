import { describe, expect, it } from 'vitest';
import { inPlay, isDate, nextPeriod, periodLabel, periodOf, periodRange, themesOfWeek, toWrapUp, weekLabel, weekStart, weeksTouched } from '../shared/calendar';
import type { Focus, Level, Theme } from '../shared/types';

const theme = (level: Level, period: string, startedOn: string, more: Partial<Theme> = {}): Theme => ({
  id: `${period}:${startedOn}`, level, period, name: period, why: '', signs: [], startedOn, endsOn: periodRange(period).end, closedOn: null, learned: '', createdAt: startedOn, ...more,
});
const focus = (weekStart: string, more: Partial<Focus> = {}): Focus => ({
  id: weekStart, weekStart, position: 0, body: 'Run', plan: '', offTheme: false, touched: false, steps: [], passes: 0, outcome: null, decision: null, ...more,
});
const names = (list: Theme[]) => list.map((t) => t.period);

describe('dates and periods', () => {
  it('starts weeks on Monday, across a new year', () => {
    expect(weekStart('2026-12-28')).toBe('2026-12-28');
    expect(weekStart('2027-01-03')).toBe('2026-12-28');
    expect(weekStart('2027-01-04')).toBe('2027-01-04');
    expect(weekLabel('2026-12-28')).toBe('Dec 28 – Jan 3');
  });

  it('knows each period, its range and the next', () => {
    expect(periodOf('quarter', '2027-03-31')).toBe('2027-Q1');
    expect(periodOf('quarter', '2027-04-01')).toBe('2027-Q2');
    expect(periodRange('2027')).toEqual({ start: '2027-01-01', end: '2027-12-31' });
    expect(periodRange('2027-Q4')).toEqual({ start: '2027-10-01', end: '2027-12-31' });
    expect(periodRange('2028-02')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(nextPeriod('quarter', '2026-12-28')).toBe('2027-Q1');
    expect(nextPeriod('month', '2026-12-28')).toBe('2027-01');
    expect(['2027', '2027-Q1', '2027-01'].map(periodLabel)).toEqual(['2027', 'Q1 2027', 'January 2027']);
  });

  it('refuses dates that don’t exist', () => {
    expect(isDate('2027-02-28')).toBe(true);
    for (const d of ['2027-02-30', '2027-13-01', '27-01-01', '', null, 5]) expect(isDate(d), String(d)).toBe(false);
  });
});

describe('which themes count', () => {
  it('has at most one per level, longest first, and skips empty levels', () => {
    const themes = [theme('month', '2027-01', '2027-01-01'), theme('year', '2027', '2027-01-01')];
    expect(names(inPlay(themes, '2027-01-10'))).toEqual(['2027', '2027-01']);
  });

  it('lets one set up early point the way now', () => {
    expect(names(inPlay([theme('year', '2027', '2026-12-28')], '2026-12-28'))).toEqual(['2027']);
    expect(names(inPlay([theme('year', '2027', '2027-01-01')], '2026-12-28'))).toEqual([]);
  });

  it('keeps one whose period ran out midweek until the week is over', () => {
    const old = [theme('month', '2026-12', '2026-12-01')]; // ends on a Thursday
    expect(names(inPlay(old, '2027-01-03'))).toEqual(['2026-12']);
    expect(names(inPlay(old, '2027-01-04'))).toEqual([]);
    // Unless the new period has its own.
    expect(names(inPlay([...old, theme('month', '2027-01', '2027-01-01')], '2027-01-01'))).toEqual(['2027-01']);
  });

  it('asks to wrap up what ends by Sunday, and what was left open long ago', () => {
    const themes = [theme('year', '2027', '2027-01-01'), theme('month', '2027-01', '2027-01-01'), theme('month', '2026-06', '2026-06-01')];
    expect(names(toWrapUp(themes, '2027-01-18'))).toEqual(['2026-06']);
    expect(names(toWrapUp(themes, '2027-01-25')).sort()).toEqual(['2026-06', '2027-01']);
  });

  it('gives a week that straddles two periods to the one with most of it', () => {
    // The week of Dec 28 has four days in December.
    const dec = theme('month', '2026-12', '2026-12-01');
    const jan = theme('month', '2027-01', '2027-01-01');
    expect(names(themesOfWeek([dec, jan], '2026-12-28'))).toEqual(['2026-12']);
    expect(names(themesOfWeek([jan], '2026-12-28'))).toEqual(['2027-01']);
    expect(names(themesOfWeek([dec, jan], '2027-02-08'))).toEqual([]);
  });

  it('leaves a week with its old theme when the new one only starts on the Sunday', () => {
    const q1 = theme('quarter', '2027-Q1', '2027-01-01', { closedOn: '2027-03-31' });
    expect(names(themesOfWeek([q1, theme('quarter', '2027-Q2', '2027-04-04')], '2027-03-29'))).toEqual(['2027-Q1']);
  });

  it('doesn’t count weeks after a theme was finished early', () => {
    const t = theme('quarter', '2027-Q1', '2027-01-01', { closedOn: '2027-01-20' });
    expect(themesOfWeek([t], '2027-01-18')).toHaveLength(1);
    expect(themesOfWeek([t], '2027-01-25')).toHaveLength(0);
  });

  it('counts a week for the month, quarter and year at once, and only if something moved', () => {
    const themes = [theme('year', '2027', '2027-01-01'), theme('quarter', '2027-Q1', '2027-01-01'), theme('month', '2027-01', '2027-01-01')];
    const focuses = [
      focus('2027-01-04', { outcome: 'some' }),
      focus('2027-01-11', { outcome: 'no' }),
      focus('2027-01-18', { touched: true }),
      focus('2027-02-15', { steps: [{ id: 's', body: 'Run', times: 3, done: ['2027-02-16'] }] }),
      focus('2027-01-25', { outcome: 'yes', offTheme: true }),
      focus('2027-02-08', { outcome: 'yes' }),
    ];
    expect(themes.map((t) => weeksTouched(t, themes, focuses))).toEqual([4, 4, 2]);
  });
});
