import { type Quote } from '../shared/quotes';

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** Today here, not in UTC, as YYYY-MM-DD. */
export function today(): string {
  const d = new Date();
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const format = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/** When it was said; or, if nobody gave a date, when it was pinned. */
export function quoteDate({ saidOn, createdAt }: Pick<Quote, 'saidOn' | 'createdAt'>): string {
  if (!saidOn) return `Pinned ${format(new Date(createdAt))}`;
  const [y, m, d] = saidOn.split('-').map(Number);
  return format(new Date(y!, m! - 1, d!)); // local midnight, so the day can't shift
}
