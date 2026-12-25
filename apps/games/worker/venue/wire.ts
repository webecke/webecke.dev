/**
 * What the one venue Durable Object (object.ts) and each kind of game held in it agree
 * on: the kinds, the headers the Worker sends, and what a kind provides (`Kind`) and
 * gets (`VenueTools`).
 */
import type { Person } from '../../shared/venue';
import type { TurnNotices } from '../turns';

/** Every kind of game a venue can hold. One join code is one venue, so one kind at a time. */
export const VENUE_KINDS = ['table', 'party', 'skullking'] as const;
export type VenueKind = (typeof VENUE_KINDS)[number];

/** The signed-in person, as JSON ({ id, name, picture }), from the Worker. Absent for someone not signed in. */
export const PLAYER_HEADER = 'x-venue-player';
/** Which kind of game the page connecting expects; a venue holding another kind says it's gone. */
export const KIND_HEADER = 'x-venue-kind';

export function readPerson(header: string | null): Person | null {
  if (!header) return null;
  try {
    const v = JSON.parse(header) as Partial<Person>;
    if (typeof v.id !== 'string' || typeof v.name !== 'string') return null;
    return { id: v.id, name: v.name, picture: typeof v.picture === 'string' ? v.picture : null };
  } catch {
    return null;
  }
}

/** A number from 0 up to 1, from the platform's secure randomness: games are dealt fairly. */
export function secureRandom(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
}

/** What a venue gives the game it holds. */
export interface VenueTools {
  /** The game, saved in the venue's own storage. */
  load<D>(): D | null;
  save<D>(data: D): void;
  /** Every open page, as this kind's socket. The same page is the same object each time. */
  sockets<S>(): S[];
  db: D1Database;
  /** Run the kind's alarm() at this time, or never (null). */
  alarmAt(when: number | null): void;
  rand(): number;
  /** Runs `fn` every `ms` until the returned function is called (while the venue is awake). */
  every(ms: number, fn: () => void): () => void;
  /** Sends a game's turn notifications (worker/turns.ts). Never throws. */
  notify(n: TurnNotices): Promise<void>;
}

/** What a kind of game does in a venue. `S` is its socket: what it knows about a connected page. */
export interface Kind<S = unknown> {
  create(input: unknown): Promise<boolean> | boolean;
  /** When the game here lets its code go (ms since 1970), or null when there's no game. */
  holdsUntil(): number | null;
  /** A page asking to connect: what to remember about it, or why not. */
  accept(request: Request): { attachment: unknown } | { refuse: Response };
  /** A connected page, from what accept() remembered. */
  socket(attachment: unknown, send: (message: string) => void): S;
  welcome(socket: S): void;
  message(socket: S, raw: string | ArrayBuffer): Promise<void> | void;
  left(): void;
  alarm(): Promise<void> | void;
}

/** A page known by who's signed in (null for someone who isn't): tables and Mafia. */
export interface PersonSocket {
  user: Person | null;
  send(message: string): void;
}

/** Connecting as the person the Worker named in PLAYER_HEADER, or as a watcher. */
export const acceptPerson = (request: Request) => ({ attachment: { user: readPerson(request.headers.get(PLAYER_HEADER)) } });
export const personSocket = (attachment: unknown, send: (message: string) => void): PersonSocket => ({
  user: (attachment as { user?: Person | null } | null)?.user ?? null,
  send,
});
