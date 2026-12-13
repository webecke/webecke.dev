/**
 * Show colors: a few to pick from, or any color from the color wheel (#RRGGBB). Both the
 * page and the Worker use this file, so it has no DOM in it.
 */

/** The dark text color, for light show colors. */
export const INK = '#2A1F3D';

/** The colors to pick from. `on` is the text color that reads on it. */
export const PALETTE = [
  { c: '#EF5B6E', on: '#FFFFFF' },
  { c: '#1FA59A', on: '#FFFFFF' },
  { c: '#4C7BEA', on: '#FFFFFF' },
  { c: '#9B5DE5', on: '#FFFFFF' },
  { c: '#F2A922', on: INK },
  { c: '#6DBB4A', on: '#1F2A15' },
  { c: '#F07A3A', on: INK },
  { c: '#D94FA6', on: '#FFFFFF' },
  { c: '#34B6E4', on: INK },
  { c: '#24407E', on: '#FFFFFF' },
  { c: '#8C5A3C', on: '#FFFFFF' },
] as const;

const HEX = /^#[0-9a-f]{6}$/i;

/** A color as stored: `#RRGGBB` in capitals (so the wheel's `#ef5b6e` is the first pick), or null. */
export function normalizeColor(raw: unknown): string | null {
  return typeof raw === 'string' && HEX.test(raw) ? raw.toUpperCase() : null;
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colors, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** The text color for buttons and tiles filled with a show's color: the palette's own, else white or ink, whichever reads better. */
export function textOn(color: string): string {
  const c = normalizeColor(color) ?? PALETTE[0].c;
  const picked = PALETTE.find((p) => p.c === c);
  if (picked) return picked.on;
  return contrast(c, '#FFFFFF') >= contrast(c, INK) ? '#FFFFFF' : INK;
}

/**
 * The show's color as text on a background: the color itself when it reads (3:1, as for
 * large text), else nudged toward black or white until it does. Titles in the show's
 * color stay readable whatever was picked on the wheel, in light and dark mode.
 */
export function inkOn(color: string, background: string, min = 3): string {
  const c = normalizeColor(color) ?? PALETTE[0].c;
  if (contrast(c, background) >= min) return c;
  const toward: [number, number, number] = luminance(background) > 0.5 ? [0, 0, 0] : [255, 255, 255];
  const from = rgb(c);
  for (let i = 1; i <= 20; i++) {
    const t = i / 20;
    const mixed = toHex(from.map((v, k) => v + (toward[k]! - v) * t) as [number, number, number]);
    if (contrast(mixed, background) >= min) return mixed;
  }
  return toHex(toward);
}
