/**
 * Everyone's profile picture is one of the personality goats in public/avatars/,
 * picked from their account id, so it's the same on every page, every app, and every
 * visit, with nothing stored.
 *
 * The list's order decides who gets which goat: only ever add to the end. Adding one
 * still moves some people to a different goat (the pick is id modulo the list's
 * length); if that matters, store each person's goat instead.
 */
export const AVATARS = [
  'coder',
  'scholar',
  'gamer',
  'coffee',
  'detective',
  'artist',
  'musician',
  'adventurer',
  'wizard',
  'astronaut',
  'gardener',
  'christmas',
  'hacker',
  'chill',
  'engineer',
  'royal',
  'debugger',
  'thinker',
  'celebrator',
  'sleepy',
] as const;

export type AvatarName = (typeof AVATARS)[number];

/** FNV-1a: a small, stable string hash (the same everywhere, unlike Math.random). */
function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export function avatarFor(userId: string): AvatarName {
  return AVATARS[fnv1a(userId) % AVATARS.length]!;
}

/** The picture's path on account.webecke.dev. */
export function avatarPath(userId: string): string {
  return `/avatars/${avatarFor(userId)}.webp`;
}

/** The full URL, for tokens (apps show it as `user.picture`). */
export function avatarUrl(accountOrigin: string, userId: string): string {
  return new URL(avatarPath(userId), accountOrigin).toString();
}
