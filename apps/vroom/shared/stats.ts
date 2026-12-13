/**
 * Numbers about a car, worked out from its fill-ups and maintenance. MPG assumes each
 * fill-up fills the tank: miles since the fill-up before it, over the gallons added. A
 * fill-up marked "missed one before this" has no MPG: the gallons for those miles weren't
 * all logged.
 */
import type { Car, FillUp, Service, ServiceKind, Station } from './types';

/** Miles per gallon for each fill-up that has one before it (by odometer). */
export function mpgById(fillups: FillUp[]): Map<string, number> {
  const out = new Map<string, number>();
  const byOdo = [...fillups].sort((a, b) => a.odometer - b.odometer || a.at.localeCompare(b.at));
  for (let i = 1; i < byOdo.length; i++) {
    if (byOdo[i]!.missedBefore) continue;
    const miles = byOdo[i]!.odometer - byOdo[i - 1]!.odometer;
    const mpg = miles / byOdo[i]!.gallons;
    // A missed fill-up or a typo gives nonsense; leave those out rather than skew things.
    if (miles > 0 && mpg >= 1 && mpg <= 150) out.set(byOdo[i]!.id, mpg);
  }
  return out;
}

/** Miles per gallon across every fill-up that has one: all the miles over all the gallons. */
export function averageMpg(fillups: FillUp[]): number | null {
  const each = mpgById(fillups);
  let miles = 0;
  let gallons = 0;
  for (const f of fillups) {
    const mpg = each.get(f.id);
    if (mpg === undefined) continue;
    miles += mpg * f.gallons;
    gallons += f.gallons;
  }
  return gallons ? miles / gallons : null;
}

/** The highest odometer reading anyone logged. */
export function lastOdometer(car: Pick<Car, 'fillups' | 'services'>): number | null {
  const readings = [...car.fillups.map((f) => f.odometer), ...car.services.map((s) => s.odometer).filter((o): o is number => o !== null)];
  return readings.length ? Math.max(...readings) : null;
}

/** The newest maintenance of a kind. */
export function lastService(services: Service[], kind: ServiceKind): Service | null {
  return services.filter((s) => s.kind === kind).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
}

/** Dollars (in cents) spent on gas and maintenance since a time. */
export function spentSince(car: Pick<Car, 'fillups' | 'services'>, sinceIso: string): number {
  const gas = car.fillups.filter((f) => f.at >= sinceIso).reduce((n, f) => n + f.costCents, 0);
  const upkeep = car.services.filter((s) => s.at >= sinceIso).reduce((n, s) => n + (s.costCents ?? 0), 0);
  return gas + upkeep;
}

export const pricePerGallon = (f: Pick<FillUp, 'costCents' | 'gallons'>) => f.costCents / 100 / f.gallons;

// ---------- Places ----------

/** Meters between two points (haversine). */
export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** How close counts as "the same station": a big lot plus a phone's GPS wobble. */
export const SAME_STATION_METERS = 150;

export type Located = Station & { lat: number; lng: number };
/** Stations imported from a spreadsheet don't know where they are until someone picks one at the pump. */
export const isLocated = (s: Station): s is Located => s.lat !== null && s.lng !== null;

/** Stations that know where they are, by distance from here, nearest first. */
export function stationsByDistance(stations: Station[], here: { lat: number; lng: number }): { station: Located; meters: number }[] {
  return stations
    .filter(isLocated)
    .map((station) => ({ station, meters: metersBetween(here, station) }))
    .sort((a, b) => a.meters - b.meters);
}

/** The station you're at, if one you know is close enough. */
export function stationHere(stations: Station[], here: { lat: number; lng: number }, within = SAME_STATION_METERS): Station | null {
  const nearest = stationsByDistance(stations, here)[0];
  return nearest && nearest.meters <= within ? nearest.station : null;
}
