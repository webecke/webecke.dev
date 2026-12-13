/** How numbers and dates read in Vroom. */
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const miles = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const one = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const three = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });

export const dollars = (cents: number) => money.format(cents / 100);
export const perGallon = (dollarsPerGallon: number) => `${money.format(dollarsPerGallon)}/gal`;
export const mi = (n: number) => `${miles.format(n)} mi`;
export const mpg = (n: number) => `${one.format(n)} mpg`;
export const gal = (n: number) => `${three.format(n)} gal`;

export function day(iso: string): string {
  const d = new Date(iso);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(thisYear ? {} : { year: 'numeric' }) });
}

export const dayAndTime = (iso: string) => `${day(iso)}, ${new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;

const pad = (n: number) => String(n).padStart(2, '0');
/** For <input type="datetime-local">: local time, to the minute. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
/** For <input type="date">. */
export const toDateInput = (iso: string) => toLocalInput(iso).slice(0, 10);
/** A date from <input type="date"> as noon that day, so no time zone moves it to another day. */
export const fromDateInput = (date: string) => new Date(`${date}T12:00`).toISOString();

/** "12.5" → 12.5; null if it isn't a plain positive number. */
export function parseNumber(s: string): number | null {
  const t = s.trim().replace(/,/g, '');
  return /^\d*\.?\d+$|^\d+\.$/.test(t) ? parseFloat(t) : null;
}
