/**
 * The look people pick in Settings. Retro TV is everyone's default. Classic, the plum couch
 * from the first Couch Log, is plain styles.css; every other theme restyles the whole app
 * (the layout is the same in all) through `data-theme` on <html> (the rules are in
 * src/themes.css). The choice is kept on this device only, and
 * useTheme.ts puts it on the page. This file has no DOM in it, so the tests can use it.
 *
 * public/theme-boot.js applies the saved choice before the page first paints, so keep
 * its key and names in step with these.
 */
export const THEMES = [
  {
    id: 'retro-tv',
    name: 'Retro TV',
    blurb: 'An old TV guide: bold colors, scan lines and an on-air light.',
    swatch: ['#fff6df', '#ffffff', '#1d3fcf', '#ffcc00'],
    bar: '#1d3fcf',
  },
  {
    id: 'classic',
    name: 'Classic',
    blurb: 'The plum couch and sunny yellow you know.',
    // Swatches for the picker: background, card, lead color, highlight.
    swatch: ['#fbf7f0', '#ffffff', '#3b2a5c', '#ffc94a'],
    // The phone's browser bar.
    bar: '#3b2a5c',
  },
  {
    id: 'slick',
    name: 'Slick',
    blurb: 'Clean, quiet and modern, with frosted glass.',
    swatch: ['#f6f6f8', '#ffffff', '#0f0f14', '#8b7bff'],
    bar: '#0f0f14',
  },
  {
    id: 'movie-night',
    name: 'Movie Night',
    blurb: 'A dark cinema: red velvet, marquee lights and a ticket stub.',
    swatch: ['#120a0c', '#1e1215', '#8e1b2c', '#f3c35b'],
    bar: '#6d1120',
  },
  {
    id: 'cozy',
    name: 'Cozy',
    blurb: 'Warm and soft: oatmeal, terracotta and sage, with a knitted header.',
    swatch: ['#f6efe4', '#fffaf2', '#b0533a', '#9db896'],
    bar: '#a84e36',
  },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];
export const DEFAULT_THEME: ThemeId = 'retro-tv';
/** The theme that is styles.css alone, with no `data-theme`. */
export const PLAIN_THEME: ThemeId = 'classic';
export const THEME_KEY = 'couchlog-theme';

export function isTheme(v: unknown): v is ThemeId {
  return THEMES.some((t) => t.id === v);
}

/** The saved theme, or the default when nothing (or something unknown, like a removed theme) is saved. */
export function readTheme(storage: { getItem(key: string): string | null } | null | undefined): ThemeId {
  try {
    const v = storage?.getItem(THEME_KEY);
    return isTheme(v) ? v : DEFAULT_THEME;
  } catch {
    // Storage can be blocked (private modes, strict settings): fall back to the default.
    return DEFAULT_THEME;
  }
}

/** Saves the choice. The default is saved by removing the key, so it stays the default. */
export function saveTheme(storage: { setItem(key: string, value: string): void; removeItem(key: string): void } | null | undefined, id: ThemeId) {
  try {
    if (id === DEFAULT_THEME) storage?.removeItem(THEME_KEY);
    else storage?.setItem(THEME_KEY, id);
  } catch {
    // Not saved; the theme still applies until the page reloads.
  }
}
