/**
 * A room for watching a Skull King score, page and Worker alike: the phone keeping score
 * sends its whole game after every change, and everyone with the code sees it. Only the
 * person who opened the room can change what it shows. No React.
 */
import { parseLedger, type Ledger } from './skullking';
import type { Person } from './venue';

/** How long a room lasts after its score last changed. */
export const ROOM_FOR_MS = 24 * 60 * 60 * 1000;
/** Rooms one person can have open at once. */
export const MAX_ROOMS = 5;
/** The longest message a room reads; a full 20-round, 12-player game is well under it. */
export const MAX_MESSAGE = 64_000;

export type RoomMessage = { t: 'score'; ledger: Ledger } | { t: 'end' };

/** The room as its Durable Object keeps it. */
export interface RoomData {
  code: string;
  host: Person;
  /** The game as the phone last sent it, or null until it has. */
  ledger: Ledger | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  endedAt: string | null;
  unreported: never[];
  retryAt: number | null;
}

/** The room as a page sees it: no account ids. */
export interface RoomView {
  code: string;
  /** First name of whoever is keeping score. */
  host: string;
  /** Whether that's you. */
  yours: boolean;
  ledger: Ledger | null;
  /** People connected besides the score keeper. */
  watching: number;
  ended: boolean;
}

export function createRoom(code: string, host: Person, now: Date): RoomData {
  const at = now.toISOString();
  return { code, host, ledger: null, version: 1, createdAt: at, updatedAt: at, endedAt: null, unreported: [], retryAt: null };
}

/** A page's message with its game checked, or null when it makes no sense. */
export function parseMessage(raw: string | null): RoomMessage | null {
  if (raw === null || raw.length > MAX_MESSAGE) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const { t, ledger } = m as { t?: unknown; ledger?: unknown };
  if (t === 'end') return { t };
  if (t !== 'score') return null;
  const game = parseLedger(ledger);
  return game && game.id.length <= 40 ? { t, ledger: game } : null;
}

export function applyMessage(d: RoomData, user: Person | null, msg: RoomMessage, now: Date): { data: RoomData } | { error: string } {
  if (user?.id !== d.host.id) return { error: 'Only the score keeper can change the score.' };
  if (d.endedAt !== null) return { error: 'This room is closed.' };
  const at = now.toISOString();
  if (msg.t === 'end') return { data: { ...d, version: d.version + 1, updatedAt: at, endedAt: at } };
  // A phone sends its game again each time it reconnects: often nothing changed.
  if (JSON.stringify(msg.ledger) === JSON.stringify(d.ledger)) return { data: d };
  return { data: { ...d, ledger: msg.ledger, version: d.version + 1, updatedAt: at } };
}

export const viewFor = (d: RoomData, userId: string | null, watching: number): RoomView => ({
  code: d.code,
  host: d.host.name,
  yours: userId === d.host.id,
  ledger: d.ledger,
  watching,
  ended: d.endedAt !== null,
});
