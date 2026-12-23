/**
 * Rang Riot's critters' colors (no React), for every screen that draws them. Party mode
 * is a Webecke Party room now (activity.ts); `GAME_FOR_MS` is left from its own old
 * party mode, for the codes it may still hold (worker/venue/codes.ts).
 */

/** An old party mode code could be used again a day after it was opened. */
export const GAME_FOR_MS = 24 * 60 * 60 * 1000;

/** The critters, by slot: who each is and its colors. */
export const CRITTERS = [
  { kind: 'fox', name: 'Fox', color: '#f76707', dark: '#a84300', light: '#ffe8cc' },
  { kind: 'frog', name: 'Frog', color: '#2f9e44', dark: '#1b5e2a', light: '#d3f9d8' },
  { kind: 'owl', name: 'Owl', color: '#7048e8', dark: '#3f2a8c', light: '#e5dbff' },
  { kind: 'seal', name: 'Seal', color: '#1c7ed6', dark: '#0b4f8a', light: '#d0ebff' },
  { kind: 'bunny', name: 'Bunny', color: '#e64980', dark: '#9c1d4f', light: '#ffdeeb' },
  { kind: 'bee', name: 'Bee', color: '#f2b705', dark: '#8a6100', light: '#fff3bf' },
] as const;
export type CritterKind = (typeof CRITTERS)[number]['kind'];
