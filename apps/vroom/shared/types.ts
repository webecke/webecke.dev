/** What the page and the Worker say to each other. People are user ids; the page looks names up. */
import type { Reminders } from './reminders';

export type Role = 'owner' | 'member';
export type ServiceKind = 'oil' | 'tires' | 'rotation' | 'other';

export interface Member {
  userId: string;
  role: Role;
}

export interface FillUp {
  id: string;
  carId: string;
  /** When they filled up: ISO, UTC. */
  at: string;
  /** Miles. */
  odometer: number;
  gallons: number;
  costCents: number;
  stationId: string | null;
  addedBy: string;
  /** A fill-up wasn't logged before this one, so MPG skips the stretch before it. */
  missedBefore: boolean;
}

export interface Service {
  id: string;
  carId: string;
  kind: ServiceKind;
  at: string;
  odometer: number | null;
  costCents: number | null;
  notes: string;
  addedBy: string;
}

/** People see the stations they named, ones on fill-ups of cars they're on, and ones named by people in their groups. */
export interface Station {
  id: string;
  name: string;
  /** Both empty until someone picks it at the pump (stations imported from a spreadsheet). */
  lat: number | null;
  lng: number | null;
}

export interface Car {
  id: string;
  name: string;
  color: string;
  /** The signed-in person's role on this car. */
  role: Role;
  members: Member[];
  /** Newest first. */
  fillups: FillUp[];
  /** Newest first. */
  services: Service[];
  /** How often oil, rotations and tires are due: the car's own, or the defaults. */
  reminders: Reminders;
}

/** GET /api/data: everything the signed-in person can see. Also what the page keeps for offline. */
export interface VroomData {
  cars: Car[];
  stations: Station[];
}

/** PUT /api/fillups/:id. `station` carries its name and place, so a station named offline is created when it's sent. */
export interface FillUpInput {
  carId: string;
  at: string;
  odometer: number;
  gallons: number;
  costCents: number;
  /**
   * Its location, for a new one or one that doesn't have one yet; a station's location
   * is never moved once set.
   */
  station: Station | null;
  /** Left out by phones that saved before this existed: false. */
  missedBefore?: boolean;
}

/** One row of POST /api/cars/:id/import. Ids come from the row (shared/importCsv.ts), so importing again updates instead of adding. */
export interface ImportFillUp {
  id: string;
  at: string;
  odometer: number;
  gallons: number;
  costCents: number;
  stationId: string | null;
  missedBefore: boolean;
}

/** POST /api/cars/:id/import: stations it names, with no location yet, and the fill-ups. All of it saves, or none. */
export interface ImportInput {
  stations: { id: string; name: string }[];
  fillups: ImportFillUp[];
}

/** POST /api/stations/locations: where stations are, for ones that don't know yet. A location already set never moves. */
export interface LocationsInput {
  locations: { stationId: string; lat: number; lng: number }[];
}

/** PUT /api/services/:id. */
export interface ServiceInput {
  carId: string;
  kind: ServiceKind;
  at: string;
  odometer: number | null;
  costCents: number | null;
  notes: string;
}
