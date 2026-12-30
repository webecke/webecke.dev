/** Types and limits used by both the page (src/) and the Worker (worker/). */
export const MAX_QUOTE_LENGTH = 500;
export const MAX_NAME_LENGTH = 100;
export const MAX_PARTS = 10;
export const MIN_SAID_ON = '1800-01-01';

export const QUOTE_COLORS = ['yellow', 'pink', 'mint', 'blue', 'peach'] as const;
export type QuoteColor = (typeof QUOTE_COLORS)[number];

/** The paper colors, for the preview picture. Same as .sticky-note in src/styles.css. */
export const NOTE_COLORS: Record<QuoteColor, string> = {
  yellow: '#fff59a',
  pink: '#ffc9de',
  mint: '#c8f5d4',
  blue: '#c5e4ff',
  peach: '#ffd7b0',
};

/** The preview picture for a shared quote's link: the shape chats show wide. */
export const PICTURE_WIDTH = 1200;
export const PICTURE_HEIGHT = 630;
export const MAX_PICTURE_BYTES = 1_000_000;

export const COLOR_LABELS: Record<QuoteColor, string> = {
  yellow: 'Yellow',
  pink: 'Pink',
  mint: 'Mint',
  blue: 'Blue',
  peach: 'Peach',
};

/** One thing one person said. */
export interface QuotePart {
  text: string;
  /** Who said it: an id from the board's `people`. Null only on an old quote, with `saidBy`. */
  person: string | null;
  /** The name typed before the shared list existed, when there's no `person`. */
  saidBy: string | null;
}

export interface Quote {
  id: string;
  /** What was said, in order. At least one. */
  parts: QuotePart[];
  color: QuoteColor;
  /** The day it was said (YYYY-MM-DD), or null if nobody said. */
  saidOn: string | null;
  createdAt: string;
  /** You pinned it, so you can edit and remove it. */
  mine: boolean;
  /** It has a public link, so anyone with that can see it. */
  shared: boolean;
}

/** Someone on the shared list: an account (`userId`) or just a `name`, never both. */
export interface Person {
  id: string;
  userId: string | null;
  name: string | null;
  /** How many quotes they have a part in. */
  quotes: number;
  /** You may rename, link or remove them (only people who are just a name). */
  canManage: boolean;
}

export interface Board {
  quotes: Quote[];
  people: Person[];
}

/** A speaker sent with a quote: someone on the list, an account, or a new name. */
export type Speaker = { id: string } | { userId: string } | { name: string };

export interface QuoteInput {
  parts: { text: string; speaker: Speaker }[];
  color: QuoteColor;
  saidOn: string | null;
}

export function isQuoteColor(value: unknown): value is QuoteColor {
  return typeof value === 'string' && (QUOTE_COLORS as readonly string[]).includes(value);
}

/** Trimmed, with inner whitespace collapsed; null if it's empty, too long or has control characters. */
export function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.replace(/\s+/gu, ' ').trim();
  return name && name.length <= MAX_NAME_LENGTH && !/\p{Cc}/u.test(name) ? name : null;
}

/** A real calendar day written YYYY-MM-DD. */
export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
