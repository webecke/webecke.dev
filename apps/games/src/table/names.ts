/**
 * Names at a table: who else is at one of yours, and friends sharing a phone.
 *
 * The names of friends passing this phone (`games:table:v1:names`), in seat order, kept on
 * the phone so the same people don't type them again in the next game. A blank one is a
 * seat nobody named: the game calls it "Player 2".
 */
const KEY = 'games:table:v1:names';
const MAX_SEATS = 4;
export const NAME_LENGTH = 20;

const clean = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, NAME_LENGTH) : '');

/** The names typed last time, one for each of the most seats a game has. */
export function loadNames(): string[] {
  let saved: unknown;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    // No storage, or not ours: nobody's named yet.
  }
  return Array.from({ length: MAX_SEATS }, (_, i) => clean(Array.isArray(saved) ? saved[i] : ''));
}

export function saveNames(names: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(names.map(clean)));
  } catch {
    // Private mode: they're "Player 1" and "Player 2" this time.
  }
}

/** Who else is at a table, all of them: "Ann, Ben and 2 computers". Empty when it's only you. */
export function othersAt(people: string[], computers: number): string {
  const all = computers > 0 ? [...people, computers === 1 ? 'the computer' : `${computers} computers`] : people;
  return all.length < 2 ? (all[0] ?? '') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
}

/** What a game calls a seat nobody named: "Wizard 2". */
export const seatLabel = (player: string, i: number) => `${player[0]!.toUpperCase()}${player.slice(1)} ${i + 1}`;

/** Everyone's name for a game of this many, with a seat nobody named called by its number. */
export const namesFor = (names: string[], players: number, player: string) => Array.from({ length: players }, (_, i) => clean(names[i]) || seatLabel(player, i));
