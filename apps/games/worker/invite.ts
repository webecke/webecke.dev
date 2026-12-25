/**
 * Starting a game with people you picked (an invite): the table games and Tack take a
 * list of people when a game is opened, seat them at once, and the game starts with the
 * first of them to move. They find it in Your games, and get a notification
 * (worker/turns.ts).
 *
 * The people come from the page, picked with the SDK's `usePeopleSearch()`: only a
 * browser can look people up, so the Worker can't check a name itself. It takes only an
 * account id, a first name and one of Account's goat pictures, and a person's own name and
 * goat replace them when they open the game (`refreshSeat` in shared/table/table.ts).
 */
import type { Person } from '../shared/venue';

/** One of Account's goat pictures: nothing else may be shown as someone's face. */
const GOAT = /^https:\/\/account\.webecke\.dev\/avatars\/[a-z0-9-]{1,40}\.webp$/;

/** Longest account id taken. */
const MAX_ID = 128;

/**
 * The people a request invites, checked: `max` at most, none of them `self`, none twice.
 * No `invite` in the body is an empty list (a table opened for anyone with its code).
 */
export function readInvite(body: unknown, opts: { max: number; self: string }): Person[] | { error: string } {
  const raw = body && typeof body === 'object' ? (body as { invite?: unknown }).invite : undefined;
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length === 0) return { error: 'Pick someone to play with.' };
  if (raw.length > opts.max) return { error: opts.max === 1 ? 'This game is for two: pick one person.' : `Pick at most ${opts.max} people.` };
  const people: Person[] = [];
  for (const p of raw) {
    const { id, name, picture } = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
    if (typeof id !== 'string' || id.length === 0 || id.length > MAX_ID) return { error: 'That person couldn’t be found.' };
    if (id === opts.self) return { error: 'You can’t invite yourself.' };
    if (people.some((q) => q.id === id)) return { error: 'You picked someone twice.' };
    if (picture !== null && (typeof picture !== 'string' || !GOAT.test(picture))) return { error: 'That person couldn’t be found.' };
    const first = typeof name === 'string' ? name.trim().split(/\s+/)[0]?.slice(0, 40) : '';
    people.push({ id, name: first || 'Player', picture });
  }
  return people;
}
