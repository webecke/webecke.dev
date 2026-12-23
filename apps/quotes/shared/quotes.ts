/** Types and limits used by both the page (src/) and the Worker (worker/). */
export const MAX_QUOTE_LENGTH = 500;
export const MAX_SAID_BY_LENGTH = 100;

export const QUOTE_COLORS = ['yellow', 'pink', 'mint', 'blue', 'peach'] as const;
export type QuoteColor = (typeof QUOTE_COLORS)[number];

export const COLOR_LABELS: Record<QuoteColor, string> = {
  yellow: 'Yellow',
  pink: 'Pink',
  mint: 'Mint',
  blue: 'Blue',
  peach: 'Peach',
};

export interface Quote {
  id: string;
  quote: string;
  saidBy: string;
  color: QuoteColor;
  createdAt: string;
  canDelete: boolean;
}

export function isQuoteColor(value: unknown): value is QuoteColor {
  return typeof value === 'string' && (QUOTE_COLORS as readonly string[]).includes(value);
}
