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

export interface Station {
  id: string;
  name: string;
  lat: number;
  lng: number;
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
  station: Station | null;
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
