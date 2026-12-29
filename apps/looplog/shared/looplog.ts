/** Types, limits and yarn-matching used by both the page (src/) and the Worker (worker/). */

export const MAX_PROJECT_NAME = 80;
export const MAX_YARN_NAME = 60;
export const MAX_YARN_WEIGHT = 40;
export const MAX_HOOK_SIZE = 40;
export const MAX_NOTES = 500;
export const MAX_ENTRY_NOTES = 280;
export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;
export const MIN_STITCHES = 1;
export const MAX_STITCHES = 2000;
export const MIN_ROWS_PER_DAY = 1;
export const MAX_ROWS_PER_DAY = 50;
export const MIN_ROWS_COUNT = 0;
export const MAX_ROWS_COUNT = 200;
export const MIN_TEMP = -80;
export const MAX_TEMP = 150;
export const MIN_ENTRY_DATE = '1900-01-01';

export const DEFAULT_STITCHES_PER_ROW = 150;
export const DEFAULT_ROWS_PER_DAY = 1;

/** A real calendar day written YYYY-MM-DD. */
export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value);
}

/** `#abc` → `#AABBCC`; already-long hex is uppercased. Null if it isn't a hex color. */
export function normalizeHex(value: unknown): string | null {
  if (!isHexColor(value)) return null;
  const hex = value.slice(1);
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
  return `#${full.toUpperCase()}`;
}

export function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

export function asInt(value: unknown): number | null {
  if (isInt(value)) return value;
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
    const n = Number(value.trim());
    return Number.isInteger(n) ? n : null;
  }
  return null;
}

/** Trimmed, inner whitespace collapsed; null if empty, too long, or has control characters. */
export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/gu, ' ').trim();
  return text && text.length <= max && !/\p{Cc}/u.test(text) ? text : null;
}

/** Optional text: empty becomes null; otherwise the same rules as cleanText. */
export function cleanOptional(value: unknown, max: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  if (!value.trim()) return null;
  return cleanText(value, max) ?? undefined;
}

export interface YarnBandSeed {
  minTemp: number | null;
  maxTemp: number | null;
  yarnName: string;
  colorHex: string;
}

/** Default 10-band Fahrenheit yarn key, seeded on every new project. */
export const DEFAULT_YARN_BANDS: readonly YarnBandSeed[] = [
  { minTemp: null, maxTemp: 29, yarnName: 'Deep Navy', colorHex: '#1B365D' },
  { minTemp: 30, maxTemp: 39, yarnName: 'Slate Blue', colorHex: '#5B7C99' },
  { minTemp: 40, maxTemp: 49, yarnName: 'Sage', colorHex: '#8A9A7B' },
  { minTemp: 50, maxTemp: 59, yarnName: 'Moss', colorHex: '#6B7F4A' },
  { minTemp: 60, maxTemp: 69, yarnName: 'Buttercup', colorHex: '#E0B84A' },
  { minTemp: 70, maxTemp: 79, yarnName: 'Peach', colorHex: '#E8A07A' },
  { minTemp: 80, maxTemp: 89, yarnName: 'Terracotta', colorHex: '#C46B4A' },
  { minTemp: 90, maxTemp: 99, yarnName: 'Berry', colorHex: '#A33B5A' },
  { minTemp: 100, maxTemp: 109, yarnName: 'Burgundy', colorHex: '#6E2C3A' },
  { minTemp: 110, maxTemp: null, yarnName: 'Crimson', colorHex: '#8B1E3F' },
];

/** Curated cozy yarn colors for the picker. */
export const YARN_PRESETS: readonly { name: string; hex: string }[] = [
  { name: 'Deep Navy', hex: '#1B365D' },
  { name: 'Slate Blue', hex: '#5B7C99' },
  { name: 'Dusty Blue', hex: '#7A93A7' },
  { name: 'Sage', hex: '#8A9A7B' },
  { name: 'Moss', hex: '#6B7F4A' },
  { name: 'Buttercup', hex: '#E0B84A' },
  { name: 'Honey', hex: '#D4A017' },
  { name: 'Peach', hex: '#E8A07A' },
  { name: 'Terracotta', hex: '#C46B4A' },
  { name: 'Clay', hex: '#B85C38' },
  { name: 'Berry', hex: '#A33B5A' },
  { name: 'Dusty Rose', hex: '#C4848A' },
  { name: 'Burgundy', hex: '#6E2C3A' },
  { name: 'Crimson', hex: '#8B1E3F' },
  { name: 'Cream', hex: '#F3E6D0' },
  { name: 'Oatmeal', hex: '#D8CBB8' },
  { name: 'Cocoa', hex: '#6B4A3A' },
  { name: 'Lavender', hex: '#9B8BB4' },
  { name: 'Teal', hex: '#3D7A78' },
  { name: 'Forest', hex: '#2F5D50' },
];

export interface ProjectSummary {
  id: string;
  name: string;
  year: number;
  stitchesPerRow: number;
  rowsPerDay: number;
  yarnWeight: string | null;
  hookSize: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
}

export interface YarnRange {
  id: string;
  minTemp: number | null;
  maxTemp: number | null;
  yarnName: string;
  colorHex: string;
  sortOrder: number;
  /** How many logged days currently match this band. */
  dayCount: number;
}

export interface DayEntry {
  id: string;
  entryDate: string;
  highTemp: number;
  rowsCount: number;
  crocheted: boolean;
  notes: string | null;
  updatedBy: string;
  updatedAt: string;
}

export interface ProjectStats {
  daysLogged: number;
  daysCrocheted: number;
  daysQueued: number;
  rowsCrocheted: number;
  rowsQueued: number;
  stitchesCrocheted: number;
}

export interface ProjectState {
  project: ProjectSummary;
  ranges: YarnRange[];
  entries: DayEntry[];
  stats: ProjectStats;
}

export interface ProjectInput {
  name: string;
  year: number;
  stitchesPerRow: number;
  rowsPerDay: number;
  yarnWeight: string | null;
  hookSize: string | null;
  notes: string | null;
}

export interface RangeInput {
  minTemp: number | null;
  maxTemp: number | null;
  yarnName: string;
  colorHex: string;
}

export interface EntryInput {
  entryDate: string;
  highTemp: number;
  rowsCount: number;
  crocheted: boolean;
  notes: string | null;
}

export function rangeLabel(minTemp: number | null, maxTemp: number | null): string {
  if (minTemp === null && maxTemp === null) return 'Any temp';
  if (minTemp === null) return `Under ${maxTemp! + 1}°F`;
  if (maxTemp === null) return `${minTemp}°F+`;
  if (minTemp === maxTemp) return `${minTemp}°F`;
  return `${minTemp}°–${maxTemp}°F`;
}

export function rangeContains(range: { minTemp: number | null; maxTemp: number | null }, temp: number): boolean {
  if (range.minTemp !== null && temp < range.minTemp) return false;
  if (range.maxTemp !== null && temp > range.maxTemp) return false;
  return true;
}

/** First matching band in sort order, or null if none cover this high. */
export function matchYarn<T extends { minTemp: number | null; maxTemp: number | null; sortOrder: number }>(
  temp: number,
  ranges: readonly T[],
): T | null {
  const sorted = [...ranges].sort((a, b) => a.sortOrder - b.sortOrder);
  return sorted.find((range) => rangeContains(range, temp)) ?? null;
}

export function withDayCounts<T extends { minTemp: number | null; maxTemp: number | null; sortOrder: number }>(
  ranges: readonly T[],
  entries: readonly { highTemp: number }[],
): (T & { dayCount: number })[] {
  return ranges.map((range) => ({
    ...range,
    dayCount: entries.filter((entry) => matchYarn(entry.highTemp, ranges)?.sortOrder === range.sortOrder).length,
  }));
}

export function projectStats(entries: readonly DayEntry[], stitchesPerRow: number): ProjectStats {
  let daysCrocheted = 0;
  let rowsCrocheted = 0;
  let rowsQueued = 0;
  for (const entry of entries) {
    if (entry.crocheted) {
      daysCrocheted += 1;
      rowsCrocheted += entry.rowsCount;
    } else {
      rowsQueued += entry.rowsCount;
    }
  }
  return {
    daysLogged: entries.length,
    daysCrocheted,
    daysQueued: entries.length - daysCrocheted,
    rowsCrocheted,
    rowsQueued,
    stitchesCrocheted: rowsCrocheted * stitchesPerRow,
  };
}

export function latestAllowedDate(now = Date.now()): string {
  // "Today" can be up to 14 hours ahead of UTC.
  return new Date(now + 14 * 3600_000).toISOString().slice(0, 10);
}

/** Oldest logged day not yet marked crocheted, or null when every logged day is crocheted. */
export function nextUnmarkedEntry(entries: readonly DayEntry[]): DayEntry | null {
  let oldest: DayEntry | null = null;
  for (const entry of entries) {
    if (entry.crocheted) continue;
    if (!oldest || entry.entryDate.localeCompare(oldest.entryDate) < 0) {
      oldest = entry;
    }
  }
  return oldest;
}
