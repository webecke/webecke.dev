/**
 * Reads a spreadsheet of where gas stations are, for "Import station locations". It runs
 * on the phone, so the person sees which stations it places before anything saves.
 *
 * - Columns are found by name in the first row: Station, and either Latitude and
 *   Longitude or one column (Location, Coordinates, Map, Link) holding "40.29, -111.69"
 *   or a full Google Maps link. Short share links (maps.app.goo.gl) don't say where the
 *   place is until they're opened, so those rows are listed with how to fix them.
 * - Each row is matched by name to the stations the person can see, the same way the
 *   fill-up import matches names (shared/importCsv.ts stationKey). Only stations with no
 *   location yet get one; a location never moves once set.
 */
import { parseDelimited, stationKey, type CsvSkipped } from './importCsv';
import type { LocationsInput, Station } from './types';

export interface LatLng {
  lat: number;
  lng: number;
}

const NUM = String.raw`(-?\d{1,3}(?:\.\d+)?)`;
const valid = (lat: number, lng: number): LatLng | null => (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0) ? { lat, lng } : null);

/** A short Google Maps link: it says nothing about the place until it's opened. */
export const isShortMapsLink = (s: string) => /^(https?:\/\/)?(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(s.trim());

/**
 * Where a cell says a place is: "40.2967, -111.6941", or a Google Maps link with the
 * place in it. In a link, the place's own pin (!3d…!4d…) comes before a q= or query=
 * search, which comes before the middle of the map (@lat,lng). Null if it can't tell.
 */
export function parseLocation(s: string | undefined): LatLng | null {
  const t = (s ?? '').trim();
  if (!t) return null;
  let r: RegExpMatchArray | null;
  if ((r = t.match(new RegExp(`^${NUM}\\s*[,;\\s]\\s*${NUM}$`)))) return valid(+r[1]!, +r[2]!);
  if (!/^https?:\/\//i.test(t)) return null;
  let decoded = t;
  try {
    decoded = decodeURIComponent(t);
  } catch {
    // A stray % doesn't stop the rest of the link being read.
  }
  if ((r = decoded.match(new RegExp(`!3d${NUM}!4d${NUM}`)))) return valid(+r[1]!, +r[2]!);
  if ((r = decoded.match(new RegExp(`[?&](?:q|query|ll|destination|center)=(?:loc:)?${NUM}\\s*,\\s*${NUM}`)))) return valid(+r[1]!, +r[2]!);
  if ((r = decoded.match(new RegExp(`/(?:place|search|dir)/${NUM}\\s*,\\s*\\+?${NUM}`)))) return valid(+r[1]!, +r[2]!);
  if ((r = decoded.match(new RegExp(`@${NUM},${NUM}`)))) return valid(+r[1]!, +r[2]!);
  return null;
}

type Column = 'station' | 'lat' | 'lng' | 'location';

function columnsOf(header: string[]): Partial<Record<Column, number>> {
  const out: Partial<Record<Column, number>> = {};
  const tests: [Column, RegExp][] = [
    ['lat', /^lat(itude)?$/],
    ['lng', /^(lng|lon|long|longitude)$/],
    ['location', /location|coord|^map|link|url|^gps$|^place$/],
    ['station', /station|^name$|^where$/],
  ];
  header.forEach((raw, i) => {
    const name = raw.trim().toLowerCase();
    const hit = tests.find(([col, re]) => out[col] === undefined && re.test(name));
    if (hit) out[hit[0]] = i;
  });
  return out;
}

export interface LocationRow extends LatLng {
  line: number;
  /** As written, with spaces tidied. */
  name: string;
}

export type LocationsRead = { ok: true; rows: LocationRow[]; skipped: CsvSkipped[] } | { ok: false; error: string };

const tidy = (s: string) => s.trim().replace(/\s+/g, ' ');

/** The station names and places in a spreadsheet, and the rows it had to leave out. */
export function readLocations(text: string): LocationsRead {
  const rows = parseDelimited(text);
  const headerAt = rows.findIndex((r) => r.some((c) => c.trim()));
  if (headerAt < 0) return { ok: false, error: 'That file is empty.' };
  const cols = columnsOf(rows[headerAt]!);
  const hasPlace = cols.location !== undefined || (cols.lat !== undefined && cols.lng !== undefined);
  if (cols.station === undefined || !hasPlace) {
    return { ok: false, error: 'The first row should name the columns: Station, and either Latitude and Longitude or Location (a Google Maps link, or “40.29, -111.69”).' };
  }
  const width = rows[headerAt]!.length;
  // Links and "lat, lng" have commas in them. Typed or pasted without quotes, they spill
  // into extra cells: when Location is the last column, the spill is part of it.
  const lastIsLocation = cols.location === width - 1;
  const cell = (r: string[], k: Column) => {
    if (cols[k] === undefined) return '';
    if (k === 'location' && lastIsLocation && r.length > width) return r.slice(cols[k]).join(',').trim();
    return (r[cols[k]!] ?? '').trim();
  };
  const out: LocationRow[] = [];
  const skipped: CsvSkipped[] = [];
  for (let i = headerAt + 1; i < rows.length; i++) {
    const r = rows[i]!;
    if (r.every((c) => !c.trim())) continue;
    const line = i + 1;
    const name = tidy(cell(r, 'station'));
    const where = cell(r, 'location');
    const text = [name, where || [cell(r, 'lat'), cell(r, 'lng')].filter(Boolean).join(', ')].filter(Boolean).join(' · ').slice(0, 100);
    const skip = (reason: string) => skipped.push({ line, reason, text: text || '(empty)' });
    if (!name) {
      skip('No station name');
      continue;
    }
    let place: LatLng | null = null;
    if (cols.lat !== undefined && cols.lng !== undefined && (cell(r, 'lat') || cell(r, 'lng'))) place = valid(parseFloat(cell(r, 'lat')), parseFloat(cell(r, 'lng')));
    else if (where) {
      if (isShortMapsLink(where)) {
        skip('A short Google Maps link doesn’t say where the place is. Open it, then copy the long link from the address bar');
        continue;
      }
      place = parseLocation(where);
    }
    if (!place) {
      skip(where || cell(r, 'lat') || cell(r, 'lng') ? 'Can’t tell where that is' : 'No location');
      continue;
    }
    out.push({ line, name, ...place });
  }
  return { ok: true, rows: out, skipped };
}

/** What one row of the file does. */
export interface LocationMatch {
  row: LocationRow;
  /** Stations by this name with no location yet: these get the row's. */
  place: Station[];
  /** Stations by this name that already know where they are: left as they are. */
  placed: Station[];
}

export interface LocationsPlan {
  matches: LocationMatch[];
  /** Rows naming no station the person can see, or a name an earlier row already gave. */
  unmatched: CsvSkipped[];
  input: LocationsInput;
}

/** Matches the rows to the stations the person can see, by name. The first row for a name wins. */
export function planLocations(rows: LocationRow[], stations: Station[]): LocationsPlan {
  const byKey = new Map<string, Station[]>();
  for (const s of stations) {
    const k = stationKey(s.name);
    byKey.set(k, [...(byKey.get(k) ?? []), s]);
  }
  const seen = new Map<string, number>();
  const matches: LocationMatch[] = [];
  const unmatched: CsvSkipped[] = [];
  for (const row of rows) {
    const key = stationKey(row.name);
    const text = `${row.name} · ${row.lat}, ${row.lng}`;
    if (seen.has(key)) {
      unmatched.push({ line: row.line, reason: `Same station as row ${seen.get(key)}`, text });
      continue;
    }
    seen.set(key, row.line);
    const found = byKey.get(key) ?? [];
    if (!found.length) {
      unmatched.push({ line: row.line, reason: 'No station you can see has this name', text });
      continue;
    }
    matches.push({ row, place: found.filter((s) => s.lat === null), placed: found.filter((s) => s.lat !== null) });
  }
  const input = { locations: matches.flatMap((m) => m.place.map((s) => ({ stationId: s.id, lat: m.row.lat, lng: m.row.lng }))) };
  return { matches, unmatched, input };
}
