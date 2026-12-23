import { describe, expect, it } from 'vitest';
import { isShortMapsLink, parseLocation, planLocations, readLocations } from '../shared/importLocations';
import type { Station } from '../shared/types';

describe('reading a place', () => {
  it('takes coordinates as people write them', () => {
    expect(parseLocation('40.29671, -111.69411')).toEqual({ lat: 40.29671, lng: -111.69411 });
    expect(parseLocation('40.29671,-111.69411')).toEqual({ lat: 40.29671, lng: -111.69411 });
    expect(parseLocation(' 40.29671 -111.69411 ')).toEqual({ lat: 40.29671, lng: -111.69411 });
  });

  it('prefers the place’s own pin in a Google Maps link over the middle of the map', () => {
    const link = 'https://www.google.com/maps/place/Costco+Gasoline/@40.2971,-111.7001,15z/data=!4m6!3m5!1s0x874d!8m2!3d40.2967123!4d-111.6941129!16s%2Fg%2F11';
    expect(parseLocation(link)).toEqual({ lat: 40.2967123, lng: -111.6941129 });
    expect(parseLocation('https://www.google.com/maps/@40.2971,-111.7001,15z')).toEqual({ lat: 40.2971, lng: -111.7001 });
  });

  it('reads search and directions links that name a place by its coordinates', () => {
    expect(parseLocation('https://www.google.com/maps/search/?api=1&query=40.2967,-111.6941')).toEqual({ lat: 40.2967, lng: -111.6941 });
    expect(parseLocation('https://maps.google.com/?q=40.2967,-111.6941')).toEqual({ lat: 40.2967, lng: -111.6941 });
    expect(parseLocation('https://www.google.com/maps/place/40.2967,-111.6941')).toEqual({ lat: 40.2967, lng: -111.6941 });
    expect(parseLocation('https://www.google.com/maps/search/40.2967,+-111.6941')).toEqual({ lat: 40.2967, lng: -111.6941 });
  });

  it('won’t guess: no place, off the map, or not a link', () => {
    expect(parseLocation('https://www.google.com/maps/place/Costco+Gasoline')).toBeNull();
    expect(parseLocation('91, 10')).toBeNull();
    expect(parseLocation('40, -181')).toBeNull();
    expect(parseLocation('0, 0')).toBeNull();
    expect(parseLocation('Costco on University')).toBeNull();
    expect(parseLocation('')).toBeNull();
  });

  it('knows a short share link, which only says where once it’s opened', () => {
    expect(isShortMapsLink('https://maps.app.goo.gl/AbC123')).toBe(true);
    expect(isShortMapsLink('maps.app.goo.gl/AbC123')).toBe(true);
    expect(isShortMapsLink('https://goo.gl/maps/AbC123')).toBe(true);
    expect(isShortMapsLink('https://www.google.com/maps/@40,-111,15z')).toBe(false);
  });
});

describe('reading a file of locations', () => {
  it('takes Latitude and Longitude columns', () => {
    const r = readLocations('Station,Latitude,Longitude\nOrem Costco,40.29671,-111.69411\n\n"Exxon, Dillon",45.2,-112.6\n');
    expect(r).toEqual({
      ok: true,
      rows: [
        { line: 2, name: 'Orem Costco', lat: 40.29671, lng: -111.69411 },
        { line: 4, name: 'Exxon, Dillon', lat: 45.2, lng: -112.6 },
      ],
      skipped: [],
    });
  });

  it('takes a Location column of links or coordinates, and says what it left out', () => {
    const r = readLocations(
      ['Station\tLocation', 'Orem Costco\thttps://www.google.com/maps/@40.2971,-111.7001,15z', 'Alpine Junction\thttps://maps.app.goo.gl/AbC123', '\t40.1, -111.1', 'Somewhere\tnear the freeway', 'Nowhere\t'].join('\n'),
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.rows).toEqual([{ line: 2, name: 'Orem Costco', lat: 40.2971, lng: -111.7001 }]);
    expect(r.skipped.map((s) => [s.line, s.reason.split(/[.:]/)[0]])).toEqual([
      [3, 'A short Google Maps link doesn’t say where the place is'],
      [4, 'No station name'],
      [5, 'Can’t tell where that is'],
      [6, 'No location'],
    ]);
  });

  it('keeps a link or coordinates whole when they weren’t quoted', () => {
    const r = readLocations('Station,Location\nOrem Costco,https://www.google.com/maps/place/Costco/@40.29,-111.69,17z/data=!3d40.2967!4d-111.6941\nAlpine Junction,40.4532, -111.7783');
    if (!r.ok) throw new Error(r.error);
    expect(r.rows).toEqual([
      { line: 2, name: 'Orem Costco', lat: 40.2967, lng: -111.6941 },
      { line: 3, name: 'Alpine Junction', lat: 40.4532, lng: -111.7783 },
    ]);
  });

  it('says what the header needs when it can’t find the columns', () => {
    expect(readLocations('Station,Notes\nCostco,good')).toMatchObject({ ok: false });
    expect(readLocations('Name,Latitude\nCostco,40')).toMatchObject({ ok: false });
    expect(readLocations('')).toEqual({ ok: false, error: 'That file is empty.' });
  });
});

describe('matching locations to stations', () => {
  const st = (name: string, at: [number, number] | null = null): Station => ({ id: crypto.randomUUID(), name, lat: at?.[0] ?? null, lng: at?.[1] ?? null });

  it('places stations by name, like the fill-up import, and leaves placed ones as they are', () => {
    const provo = st('Provo Chevron');
    const provo2 = st('chevron provo');
    const costco = st('Orem Costco', [40.3, -111.7]);
    const rows = [
      { line: 2, name: 'Provo  Chevron', lat: 40.25, lng: -111.66 },
      { line: 3, name: 'Orem Costco', lat: 40.29, lng: -111.69 },
      { line: 4, name: 'Chevron Provo', lat: 41, lng: -112 },
      { line: 5, name: 'Nowhere Gas', lat: 41, lng: -112 },
    ];
    const plan = planLocations(rows, [provo, provo2, costco]);
    expect(plan.input.locations).toEqual([
      { stationId: provo.id, lat: 40.25, lng: -111.66 },
      { stationId: provo2.id, lat: 40.25, lng: -111.66 },
    ]);
    expect(plan.matches.map((m) => [m.row.name, m.place.length, m.placed.length])).toEqual([
      ['Provo  Chevron', 2, 0],
      ['Orem Costco', 0, 1],
    ]);
    expect(plan.unmatched.map((u) => [u.line, u.reason])).toEqual([
      [4, 'Same station as row 2'],
      [5, 'No station you can see has this name'],
    ]);
  });
});
