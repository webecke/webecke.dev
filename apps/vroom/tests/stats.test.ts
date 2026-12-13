import { describe, expect, it } from 'vitest';
import { averageMpg, lastOdometer, lastService, metersBetween, mpgById, pricePerGallon, spentSince, stationHere, stationsByDistance } from '../shared/stats';
import type { FillUp, Service } from '../shared/types';
import { parseDollars } from '../shared/validate';

const f = (id: string, odometer: number, gallons: number, at = '2026-12-01T00:00:00.000Z', costCents = 3500): FillUp => ({ id, carId: 'c', at, odometer, gallons, costCents, stationId: null, addedBy: 'u', missedBefore: false });
const s = (kind: Service['kind'], at: string, odometer: number | null = null, costCents: number | null = null): Service => ({ id: at, carId: 'c', kind, at, odometer, costCents, notes: '', addedBy: 'u' });

describe('miles per gallon', () => {
  it('uses the miles since the fill-up before, in odometer order', () => {
    const each = mpgById([f('c', 10_600, 10), f('a', 10_000, 12), f('b', 10_300, 10)]);
    expect(each.get('a')).toBeUndefined();
    expect(each.get('b')).toBe(30);
    expect(each.get('c')).toBe(30);
    expect(averageMpg([f('a', 10_000, 12), f('b', 10_300, 10), f('c', 10_500, 10)])).toBe(25);
  });

  it('leaves out nonsense from a missed fill-up or a typo', () => {
    expect(mpgById([f('a', 10_000, 10), f('b', 13_000, 10)]).size).toBe(0);
    expect(averageMpg([f('a', 10_000, 10)])).toBeNull();
  });

  it('skips the stretch before a fill-up that follows a missed one', () => {
    // 600 miles on 10 gallons would be 60 MPG: believable enough to skew the average.
    const each = mpgById([f('a', 10_000, 10), f('b', 10_300, 10), { ...f('c', 10_900, 10), missedBefore: true }, f('d', 11_200, 10)]);
    expect([...each.keys()]).toEqual(['b', 'd']);
    expect(averageMpg([f('a', 10_000, 10), f('b', 10_300, 10), { ...f('c', 10_900, 10), missedBefore: true }])).toBe(30);
  });
});

describe('the rest of the numbers', () => {
  it('finds the last odometer reading from fill-ups and maintenance', () => {
    expect(lastOdometer({ fillups: [f('a', 10_000, 10)], services: [s('oil', '2026-12-02', 10_250), s('rotation', '2026-12-03')] })).toBe(10_250);
    expect(lastOdometer({ fillups: [], services: [] })).toBeNull();
  });

  it('finds the newest maintenance of a kind', () => {
    const list = [s('oil', '2026-01-01'), s('oil', '2026-06-01'), s('tires', '2026-07-01')];
    expect(lastService(list, 'oil')!.at).toBe('2026-06-01');
    expect(lastService(list, 'rotation')).toBeNull();
  });

  it('adds up gas and maintenance since a date', () => {
    const car = { fillups: [f('a', 1, 1, '2025-12-31T00:00:00.000Z', 1000), f('b', 2, 1, '2026-01-02T00:00:00.000Z', 2000)], services: [s('oil', '2026-02-01', null, 5000), s('rotation', '2026-03-01')] };
    expect(spentSince(car, '2026-01-01')).toBe(7000);
    expect(pricePerGallon({ costCents: 3456, gallons: 10 })).toBeCloseTo(3.456);
  });

  it('reads dollar amounts the way people type them', () => {
    expect(parseDollars('34.56')).toBe(3456);
    expect(parseDollars('$1,234.5')).toBe(123450);
    expect(parseDollars('.99')).toBe(99);
    expect(parseDollars('40')).toBe(4000);
    for (const bad of ['', 'abc', '1.234', '-5', '1.2.3']) expect(parseDollars(bad), bad).toBeNull();
  });
});

describe('knowing the station you’re at', () => {
  const costco = { id: 'costco', name: 'Costco', lat: 40.2967, lng: -111.6941 };
  const maverik = { id: 'maverik', name: 'Maverik', lat: 40.3001, lng: -111.6941 };

  it('measures distance on the earth', () => {
    // 0.001° of latitude is about 111 m.
    expect(metersBetween({ lat: 40, lng: -111 }, { lat: 40.001, lng: -111 })).toBeCloseTo(111.2, 0);
  });

  it('picks a known station within 150 m, and none farther away', () => {
    expect(stationHere([maverik, costco], { lat: 40.2975, lng: -111.6943 })?.id).toBe('costco');
    expect(stationHere([maverik, costco], { lat: 40.31, lng: -111.6941 })).toBeNull();
    expect(stationHere([], { lat: 40, lng: -111 })).toBeNull();
    expect(stationsByDistance([costco, maverik], { lat: 40.3, lng: -111.6941 }).map((x) => x.station.id)).toEqual(['maverik', 'costco']);
  });

  it('leaves out stations that don’t know where they are yet', () => {
    const imported = { id: 'alpine', name: 'Alpine Junction', lat: null, lng: null };
    expect(stationsByDistance([imported, costco], { lat: 40.2975, lng: -111.6943 }).map((x) => x.station.id)).toEqual(['costco']);
    expect(stationHere([imported], { lat: 40, lng: -111 })).toBeNull();
  });
});
