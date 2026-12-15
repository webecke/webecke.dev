/**
 * What every venue's API does the same way: who a signed-in person is in a game, new join
 * codes, opening a venue under one (with a limit on how many one person hosts), and
 * passing a page's WebSocket to the venue. Each game keeps its own paths and queries.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { CODE_ALPHABET, CODE_LENGTH, type Person } from '../../shared/venue';
import { fail, json } from '../http';
import { codeTaken } from './codes';
import { PLAYER_HEADER } from './object';

/** Only a first name goes in a game; the app is public. */
export const firstName = (user: WebeckeUser) => user.name.trim().split(/\s+/)[0]?.slice(0, 40) || 'Player';
export const personFor = (user: WebeckeUser): Person => ({ id: user.id, name: firstName(user), picture: user.picture });

export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

/**
 * Opens a venue under a new code: answers the code (201), or 429 when this person hosts
 * `max` unfinished games already. A code any game is using is skipped (codes.ts), and
 * `create` asks the code's object, which also says no if its code is still in use; after
 * 8 codes in use it gives up.
 */
export async function openVenue(opts: {
  db: D1Database;
  hosting: number;
  max: number;
  tooMany: string;
  failed: string;
  create(code: string): Promise<boolean>;
}): Promise<Response> {
  if (opts.hosting >= opts.max) return fail(opts.tooMany, 429);
  for (let tries = 0; tries < 8; tries++) {
    const code = newCode();
    if (await codeTaken(opts.db, code)) continue;
    if (await opts.create(code)) return json({ code }, 201);
  }
  return fail(opts.failed, 500);
}

/**
 * Passes a page's WebSocket to the venue, as this person (null: as a watcher). A fresh
 * request, so nothing the browser sent but the upgrade reaches it.
 */
export function connect(request: Request, venue: { fetch(input: string, init?: RequestInit): Promise<Response> }, person: Person | null): Promise<Response> | Response {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return fail('Connect with a WebSocket.', 426);
  const headers = new Headers({ upgrade: 'websocket' });
  if (person) headers.set(PLAYER_HEADER, JSON.stringify(person));
  return venue.fetch('https://venue/socket', { headers });
}
