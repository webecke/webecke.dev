/**
 * Reads a spreadsheet of fill-ups into what POST /api/cars/:id/import takes. It runs on
 * the phone, so the person sees what will happen before anything saves.
 *
 * - Takes a CSV file (Google Sheets, Excel, Numbers) or rows pasted straight from one
 *   (tab-separated). Finds the columns by their names in the first row: Date, Odometer,
 *   Gallons, Cost (or Total, Paid, Amount) and, if there is one, Station. Anything else
 *   (distance, price per gallon, MPG) is left out: Vroom works those out.
 * - A row it can't import is listed with the reason. When one sits between two fill-ups
 *   it can, a fill-up is probably missing there, so the next one is marked "missed one
 *   before this" and MPG skips that stretch.
 * - Each fill-up's id is made from the car, its date and its odometer, so importing the
 *   same file again updates those fill-ups instead of adding them twice.
 */
import type { FillUp, ImportInput, Station } from './types';
import { MAX_GALLONS, MAX_ODOMETER, MAX_STATION_NAME, MAX_COST_CENTS } from './validate';

export interface CsvFillUp {
  /** The row's line in the file, counting the header as 1: what the person sees. */
  line: number;
  /** YYYY-MM-DD. */
  date: string;
  odometer: number;
  gallons: number;
  costCents: number;
  /** As written, with spaces tidied; null when the row has none. */
  station: string | null;
  missedBefore: boolean;
}

export interface CsvSkipped {
  line: number;
  reason: string;
  /** What the row says, short, so the person can find it. */
  text: string;
}

export type CsvRead = { ok: true; rows: CsvFillUp[]; skipped: CsvSkipped[] } | { ok: false; error: string };

// ---------- Cells ----------

/** Rows of cells. Quotes work as in any CSV ("32,129", "say ""hi"""). Tabs or commas, whichever the first line uses. */
export function parseDelimited(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const sep = firstLine.includes('\t') ? '\t' : firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** "$1,234.56", " 32,129 " → a number; null if it isn't one. */
export function parseAmount(s: string | undefined): number | null {
  const t = (s ?? '').trim().replace(/^\$/, '').replace(/[,\s]/g, '');
  return /^\d*\.?\d+$|^\d+\.$/.test(t) ? parseFloat(t) : null;
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const month = (word: string) => MONTHS[word.toLowerCase().slice(0, 4)] ?? MONTHS[word.toLowerCase().slice(0, 3)];

/**
 * A date as people write them, to YYYY-MM-DD: "Aug 3 2024", "August 3, 2024",
 * "Sept 2 2025", "3 Aug 2024", "2024-08-03", "8/3/2024", "8/3/24". Numbers with slashes
 * are month first, as in the US. Null if it can't tell, or the day doesn't exist.
 */
export function parseDate(s: string | undefined, now = new Date()): string | null {
  const t = (s ?? '').trim().replace(/\s+/g, ' ');
  let y: number, m: number | undefined, d: number;
  let r: RegExpMatchArray | null;
  if ((r = t.match(/^([a-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/i))) [m, d, y] = [month(r[1]!), +r[2]!, +r[3]!];
  else if ((r = t.match(/^(\d{1,2}) ([a-z]+)\.?,? (\d{4})$/i))) [d, m, y] = [+r[1]!, month(r[2]!), +r[3]!];
  else if ((r = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/))) [y, m, d] = [+r[1]!, +r[2]!, +r[3]!];
  else if ((r = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?: .*)?$/))) [m, d, y] = [+r[1]!, +r[2]!, r[3]!.length === 2 ? 2000 + +r[3]! : +r[3]!];
  else return null;
  if (!m || y < 1990 || y > now.getFullYear() + 1) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

// ---------- Columns ----------

type Column = 'date' | 'odometer' | 'gallons' | 'cost' | 'station';
const LABELS: Record<Column, string> = { date: 'Date', odometer: 'Odometer', gallons: 'Gallons', cost: 'Cost', station: 'Station' };
const REQUIRED: Column[] = ['date', 'odometer', 'gallons', 'cost'];

/** Which column is which, from the header's names. "$ Per Gallon" is a price, not gallons or a cost. */
function columnsOf(header: string[]): Partial<Record<Column, number>> {
  const out: Partial<Record<Column, number>> = {};
  const tests: [Column, RegExp][] = [
    ['date', /\bdate\b|^day$|^when$/],
    ['odometer', /odo|mileage|^miles$/],
    ['gallons', /gallon|^gals?$/],
    ['cost', /cost|total|paid|amount|^price$/],
    ['station', /station|^where$|location|place/],
  ];
  header.forEach((raw, i) => {
    const name = raw.trim().toLowerCase();
    if (!name || /\bper\b|\//.test(name)) return;
    const hit = tests.find(([col, re]) => out[col] === undefined && re.test(name));
    if (hit) out[hit[0]] = i;
  });
  return out;
}

const blank = (cells: string[]) => cells.every((c) => !c.trim());
const tidy = (s: string) => s.trim().replace(/\s+/g, ' ');

// ---------- Rows ----------

/** The fill-ups in a spreadsheet, and the rows it had to leave out. */
export function readFillUps(text: string, now = new Date()): CsvRead {
  const rows = parseDelimited(text);
  const firstFull = rows.findIndex((r) => !blank(r));
  if (firstFull < 0) return { ok: false, error: 'That file is empty.' };
  // The header is the first row naming the columns Vroom needs; there may be a title above it.
  let headerAt = -1;
  let cols: Partial<Record<Column, number>> = {};
  for (let i = firstFull; i < Math.min(rows.length, firstFull + 10); i++) {
    const c = columnsOf(rows[i]!);
    if (REQUIRED.every((k) => c[k] !== undefined)) {
      headerAt = i;
      cols = c;
      break;
    }
  }
  if (headerAt < 0) {
    const found = columnsOf(rows[firstFull]!);
    const missing = REQUIRED.filter((k) => found[k] === undefined).map((k) => LABELS[k]);
    return { ok: false, error: `Couldn’t find a column for ${missing.join(', ').replace(/, ([^,]*)$/, ' or $1')}. The first row should name the columns: Date, Odometer, Gallons, Cost and Station.` };
  }

  const out: CsvFillUp[] = [];
  const skipped: CsvSkipped[] = [];
  const seen = new Map<string, number>();
  let gap = false;
  const cell = (r: string[], k: Column) => (cols[k] === undefined ? '' : (r[cols[k]!] ?? '').trim());
  for (let i = headerAt + 1; i < rows.length; i++) {
    const r = rows[i]!;
    if (blank(r)) continue;
    const line = i + 1;
    const text = [cell(r, 'date'), cell(r, 'odometer'), cell(r, 'cost'), cell(r, 'gallons'), cell(r, 'station')].filter(Boolean).join(' · ').slice(0, 100);
    const skip = (reason: string, missing = true) => {
      skipped.push({ line, reason, text: text || '(empty)' });
      // Something was there but can't be imported: a fill-up is probably missing here.
      if (missing && out.length) gap = true;
    };
    const rawDate = cell(r, 'date');
    if (!rawDate) {
      skip('No date');
      continue;
    }
    const date = parseDate(rawDate, now);
    if (!date) {
      skip(`Can’t read the date “${rawDate.slice(0, 30)}”`);
      continue;
    }
    const odometer = parseAmount(cell(r, 'odometer'));
    if (odometer === null || odometer > MAX_ODOMETER) {
      skip('No odometer reading');
      continue;
    }
    const gallons = parseAmount(cell(r, 'gallons'));
    if (gallons === null || gallons <= 0 || gallons > MAX_GALLONS) {
      skip('No gallons');
      continue;
    }
    const cost = parseAmount(cell(r, 'cost'));
    if (cost === null || Math.round(cost * 100) > MAX_COST_CENTS) {
      skip('No cost');
      continue;
    }
    const key = `${date}|${odometer}`;
    if (seen.has(key)) {
      skip(`Same date and odometer as row ${seen.get(key)}`, false);
      continue;
    }
    seen.set(key, line);
    const station = tidy(cell(r, 'station')).slice(0, MAX_STATION_NAME) || null;
    out.push({ line, date, odometer, gallons: Math.round(gallons * 1000) / 1000, costCents: Math.round(cost * 100), station, missedBefore: gap });
    gap = false;
  }
  out.sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer);
  return { ok: true, rows: out, skipped };
}

// ---------- Stations ----------

/** Names that differ only in capitals, spaces, punctuation or word order are one station: "Provo Chevron" and "Chevron  Provo". */
export function stationKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .sort()
    .join(' ');
}

export interface StationGroup {
  key: string;
  /** The spelling used most. */
  name: string;
  spellings: string[];
  count: number;
  /** A station the person already has: the one these rows got when imported before, or one with the same name. */
  existingId: string | null;
}

/**
 * The stations a file names, most used first. Each is matched to a station the person
 * already has: the one its rows got last time, when the file was imported before (so a
 * name fixed or folded then stays that way), or else one with the same name.
 */
export function groupStations(rows: CsvFillUp[], known: Station[], usedBefore = new Map<string, string>()): StationGroup[] {
  const byKey = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (!r.station) continue;
    const k = stationKey(r.station);
    if (!k) continue;
    const names = byKey.get(k) ?? new Map<string, number>();
    names.set(r.station, (names.get(r.station) ?? 0) + 1);
    byKey.set(k, names);
  }
  const knownIds = new Set(known.map((s) => s.id));
  const knownByKey = new Map(known.map((s) => [stationKey(s.name), s.id]));
  const match = (key: string) => {
    const before = usedBefore.get(key);
    return before && knownIds.has(before) ? before : (knownByKey.get(key) ?? null);
  };
  return [...byKey.entries()]
    .map(([key, names]) => {
      const spellings = [...names.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      return { key, name: spellings[0]![0], spellings: spellings.map(([n]) => n), count: spellings.reduce((n, [, c]) => n + c, 0), existingId: match(key) };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** What to do with one name: make it a station, use one the person has, fold it into another name in the file, or leave the station off. */
export type StationChoice = { kind: 'new'; name: string } | { kind: 'existing'; stationId: string } | { kind: 'same'; key: string } | { kind: 'none' };

export const defaultChoice = (g: StationGroup): StationChoice => (g.existingId ? { kind: 'existing', stationId: g.existingId } : { kind: 'new', name: g.name });

// ---------- The import ----------

/** An id in the shape the API takes, made from the car, date and odometer: the same row always gets the same one. */
export async function rowId(carId: string, date: string, odometer: number): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`vroom-import|${carId}|${date}|${odometer}`)));
  const h = [...bytes.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

/** For a file imported before: the station most of each name's rows ended up with on this car. */
export async function stationsUsedBefore(carId: string, rows: CsvFillUp[], existing: Pick<FillUp, 'id' | 'stationId'>[]): Promise<Map<string, string>> {
  const stationOf = new Map(existing.map((f) => [f.id, f.stationId]));
  const votes = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (!r.station) continue;
    const was = stationOf.get(await rowId(carId, r.date, r.odometer));
    if (!was) continue;
    const key = stationKey(r.station);
    const v = votes.get(key) ?? new Map<string, number>();
    v.set(was, (v.get(was) ?? 0) + 1);
    votes.set(key, v);
  }
  return new Map([...votes.entries()].map(([key, v]) => [key, [...v.entries()].sort((a, b) => b[1] - a[1])[0]![0]]));
}

export interface ImportPlan {
  input: ImportInput;
  /** Rows imported before, which this updates. */
  updates: number;
  /** Rows at an odometer the car already has a fill-up for, logged some other way. */
  alreadyLogged: CsvSkipped[];
}

/**
 * The request for the rows and station choices. Each day's fill-ups get noon, a minute
 * apart in odometer order, so they sort the way they happened. `newId` names new stations.
 */
export async function planImport(carId: string, rows: CsvFillUp[], choices: Map<string, StationChoice>, existing: Pick<FillUp, 'id' | 'odometer'>[], newId: () => string = () => crypto.randomUUID()): Promise<ImportPlan> {
  const spelled = new Map<string, string>();
  for (const r of rows) if (r.station && !spelled.has(stationKey(r.station))) spelled.set(stationKey(r.station), r.station);
  // Follow "same as" to the name it ends at. A loop, or no choice, makes a new station.
  const resolve = (key: string): { end: string; choice: Exclude<StationChoice, { kind: 'same' }> } => {
    let end = key;
    let c = choices.get(end);
    for (let hops = 0; c?.kind === 'same' && hops <= choices.size; hops++) {
      end = c.key;
      c = choices.get(end);
    }
    return c && c.kind !== 'same' ? { end, choice: c } : { end: key, choice: { kind: 'new', name: spelled.get(key) ?? key } };
  };
  const stations: ImportInput['stations'] = [];
  const made = new Map<string, string>();
  const idFor = (key: string): string | null => {
    const { end, choice } = resolve(key);
    if (choice.kind === 'none') return null;
    if (choice.kind === 'existing') return choice.stationId;
    if (!made.has(end)) {
      const id = newId();
      made.set(end, id);
      stations.push({ id, name: tidy(choice.name).slice(0, MAX_STATION_NAME) || spelled.get(end) || end });
    }
    return made.get(end)!;
  };

  const ids = new Set(existing.map((f) => f.id));
  const odometers = new Set(existing.map((f) => f.odometer));
  const perDay = new Map<string, number>();
  const fillups: ImportInput['fillups'] = [];
  const alreadyLogged: CsvSkipped[] = [];
  let updates = 0;
  for (const r of rows) {
    const id = await rowId(carId, r.date, r.odometer);
    if (ids.has(id)) updates++;
    else if (odometers.has(r.odometer)) {
      alreadyLogged.push({ line: r.line, reason: 'Already in Vroom at this odometer', text: `${r.date} · ${r.odometer}` });
      continue;
    }
    const n = perDay.get(r.date) ?? 0;
    perDay.set(r.date, n + 1);
    const [y, m, d] = r.date.split('-').map(Number) as [number, number, number];
    const at = new Date(y, m - 1, d, 12, n).toISOString();
    const key = r.station ? stationKey(r.station) : '';
    fillups.push({ id, at, odometer: r.odometer, gallons: r.gallons, costCents: r.costCents, stationId: key ? idFor(key) : null, missedBefore: r.missedBefore });
  }
  return { input: { stations, fillups }, updates, alreadyLogged };
}
