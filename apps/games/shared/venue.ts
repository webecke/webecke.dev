/**
 * What every online game held in a venue shares, page and Worker: the person in a seat
 * and the join codes. A venue is one Durable Object named by its code, holding one
 * table or one party room (worker/venue/ has the rest). No React.
 */

/** Someone signed in, as a venue knows them: their account id (never sent to pages), first name and goat. */
export interface Person {
  id: string;
  /** First name only: the app is public. */
  name: string;
  picture: string | null;
}

/** Join codes: four letters with no vowels (so no words) and nothing easily mixed up. */
export const CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
export const CODE_LENGTH = 4;
export const isCode = (v: string) => v.length === CODE_LENGTH && [...v].every((c) => CODE_ALPHABET.includes(c));
/** Tidies what someone typed: capitals, no spaces. */
export const normalizeCode = (v: string) => v.toUpperCase().replace(/[^A-Z]/g, '');
