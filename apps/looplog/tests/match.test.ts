import { describe, expect, it } from 'vitest';
import {
  DEFAULT_YARN_BANDS,
  matchYarn,
  normalizeHex,
  projectStats,
  rangeLabel,
  type DayEntry,
  nextUnmarkedEntry,
} from '../shared/looplog';

const bands = DEFAULT_YARN_BANDS.map((band, sortOrder) => ({ ...band, sortOrder }));

describe('yarn matching', () => {
  it('labels open and closed bands the way the yarn key shows them', () => {
    expect(rangeLabel(null, 29)).toBe('Under 30°F');
    expect(rangeLabel(60, 69)).toBe('60°–69°F');
    expect(rangeLabel(110, null)).toBe('110°F+');
    expect(rangeLabel(72, 72)).toBe('72°F');
  });

  it('matches a high to the default Fahrenheit bands', () => {
    expect(matchYarn(12, bands)?.yarnName).toBe('Deep Navy');
    expect(matchYarn(29, bands)?.yarnName).toBe('Deep Navy');
    expect(matchYarn(30, bands)?.yarnName).toBe('Slate Blue');
    expect(matchYarn(72, bands)?.yarnName).toBe('Peach');
    expect(matchYarn(99, bands)?.yarnName).toBe('Berry');
    expect(matchYarn(100, bands)?.yarnName).toBe('Burgundy');
    expect(matchYarn(118, bands)?.yarnName).toBe('Crimson');
  });

  it('uses the first overlapping band in sort order', () => {
    const overlap = [
      { minTemp: 60, maxTemp: 80, yarnName: 'First', colorHex: '#111111', sortOrder: 0 },
      { minTemp: 70, maxTemp: 90, yarnName: 'Second', colorHex: '#222222', sortOrder: 1 },
    ];
    expect(matchYarn(75, overlap)?.yarnName).toBe('First');
    expect(matchYarn(85, overlap)?.yarnName).toBe('Second');
    expect(matchYarn(10, overlap)).toBeNull();
  });

  it('normalizes short and long hex colors', () => {
    expect(normalizeHex('#c46')).toBe('#CC4466');
    expect(normalizeHex('#C46B4A')).toBe('#C46B4A');
    expect(normalizeHex('terracotta')).toBeNull();
  });

  it('counts crocheted rows, queued rows, and stitches', () => {
    const entries: DayEntry[] = [
      { id: '1', entryDate: '2026-01-01', highTemp: 40, rowsCount: 1, crocheted: true, notes: null, updatedBy: 'usr_sam', updatedAt: '' },
      { id: '2', entryDate: '2026-01-02', highTemp: 41, rowsCount: 2, crocheted: false, notes: null, updatedBy: 'usr_sam', updatedAt: '' },
      { id: '3', entryDate: '2026-01-03', highTemp: 42, rowsCount: 1, crocheted: true, notes: null, updatedBy: 'usr_sam', updatedAt: '' },
    ];
    expect(projectStats(entries, 150)).toEqual({
      daysLogged: 3,
      daysCrocheted: 2,
      daysQueued: 1,
      rowsCrocheted: 2,
      rowsQueued: 2,
      stitchesCrocheted: 300,
    });
  });
  it('suggests the oldest unmarked entry or null when caught up', () => {
    expect(nextUnmarkedEntry([])).toBeNull();
    const entries: DayEntry[] = [
      { id: '1', entryDate: '2026-01-01', highTemp: 40, rowsCount: 1, crocheted: true, notes: null, updatedBy: 'usr_sam', updatedAt: '' },
      { id: '4', entryDate: '2026-01-04', highTemp: 46, rowsCount: 1, crocheted: false, notes: null, updatedBy: 'usr_sam', updatedAt: '' },
      { id: '2', entryDate: '2026-01-02', highTemp: 41, rowsCount: 1, crocheted: false, notes: null, updatedBy: 'usr_sam', updatedAt: '' },
      { id: '3', entryDate: '2026-01-03', highTemp: 43, rowsCount: 1, crocheted: false, notes: null, updatedBy: 'usr_sam', updatedAt: '' },
    ];
    expect(nextUnmarkedEntry(entries)?.entryDate).toBe('2026-01-02');
    expect(nextUnmarkedEntry(entries.map((e) => ({ ...e, crocheted: true })))).toBeNull();
  });
});
