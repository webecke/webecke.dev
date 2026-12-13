/**
 * Everyone's profile picture is one of the personality goats in public/avatars/.
 * Each person's goat is stored in "user"."avatar": a random one at sign-up, and they can
 * switch at /picture. Only names on this list are ever shown or put in a pass, whatever
 * the database holds.
 *
 * The list's order matters only to `legacyAvatar` (the pick from before goats were
 * stored): only ever add to the end.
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

const KNOWN: ReadonlySet<string> = new Set(AVATARS);

export function isAvatar(value: unknown): value is AvatarName {
  return typeof value === 'string' && KNOWN.has(value);
}

/** A random goat, for someone signing up. */
export function randomAvatar(): AvatarName {
  // 2^32 isn't a multiple of 20, so skip the few values that would favor the first goats.
  const limit = Math.floor(0x1_0000_0000 / AVATARS.length) * AVATARS.length;
  const n = new Uint32Array(1);
  do crypto.getRandomValues(n);
  while (n[0]! >= limit);
  return AVATARS[n[0]! % AVATARS.length]!;
}

/** FNV-1a: a small, stable string hash. */
function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * The goat everyone had before goats were stored: picked from their account id.
 * migrations/0003_user_avatar.sql stored it for existing accounts (the same hash, in
 * SQL), and it's the fallback for a missing or unknown stored value.
 */
export function legacyAvatar(userId: string): AvatarName {
  return AVATARS[fnv1a(userId) % AVATARS.length]!;
}

/** This person's goat: the stored one if it's on the list, otherwise their old pick. */
export function avatarOf(userId: string, stored: unknown): AvatarName {
  return isAvatar(stored) ? stored : legacyAvatar(userId);
}

/** The picture's path on account.webecke.dev. */
export function avatarPath(avatar: AvatarName): string {
  return `/avatars/${avatar}.webp`;
}

/** The full URL, for passes (apps show it as `user.picture`). */
export function avatarUrl(accountOrigin: string, avatar: AvatarName): string {
  return new URL(avatarPath(avatar), accountOrigin).toString();
}
