/**
 * What's left of Goat Royale's old party mode (no React): the goats' colors, which the
 * brawl here and in a party room (src/games/royale/) draw with. Party mode is a Webecke
 * Party room now (shared/royale-activity.ts).
 */

/** The goats' colors, by slot. */
export const GOAT_LOOKS = [
  { name: 'Red', coat: '#fbf6ec', shade: '#d9cdb6', color: '#e03131' },
  { name: 'Blue', coat: '#5a4132', shade: '#3c2a1f', color: '#1c7ed6' },
  { name: 'Green', coat: '#e9dcc3', shade: '#c4b08c', color: '#2f9e44' },
  { name: 'Gold', coat: '#2b2b2b', shade: '#151515', color: '#f59f00' },
] as const;
