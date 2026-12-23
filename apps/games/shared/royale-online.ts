/**
 * Goat Royale online (no React): what the TV, the phones and the venue (a Durable Object
 * per join code, worker/royale/) send each other.
 *
 * The TV runs the brawl itself (shared/royale.ts) and draws it; the phones are only
 * controllers. Each phone's stick and button go to the venue, which passes them straight
 * on to the TV. The TV tells the venue what the phones should show (the lobby, each goat's
 * lives, the end), and the venue passes that on to every phone.
 */
import { CODE_ALPHABET, CODE_LENGTH, isCode } from './venue';
import { MAX_GOATS, type BotLevel } from './royale';

export { CODE_ALPHABET, CODE_LENGTH, isCode };

/** A Goat Royale code can be used again a day after it was opened. */
export const GAME_FOR_MS = 24 * 60 * 60 * 1000;

/** The goats' colors, by slot. */
export const GOAT_LOOKS = [
  { name: 'Red', coat: '#fbf6ec', shade: '#d9cdb6', color: '#e03131' },
  { name: 'Blue', coat: '#5a4132', shade: '#3c2a1f', color: '#1c7ed6' },
  { name: 'Green', coat: '#e9dcc3', shade: '#c4b08c', color: '#2f9e44' },
  { name: 'Gold', coat: '#2b2b2b', shade: '#151515', color: '#f59f00' },
] as const;

/** What the TV says is going on, for the phones. */
export interface Show {
  phase: 'lobby' | 'countdown' | 'fight' | 'over';
  /** Each slot's goat: a person's (from a phone), a computer's, or nobody. */
  goats: ({ lives: number; kos: number; daze: number; bot: boolean } | null)[];
  places: number[] | null;
  /** Fill empty slots with computer goats, and how hard. */
  bots: BotLevel | null;
  /** Which brawl this is: a new number for each one the TV starts, so a phone counts each brawl it plays once. 0 before the first. */
  brawl: number;
}

export const NO_SHOW: Show = { phase: 'lobby', goats: [null, null, null, null], places: null, bots: 'medium', brawl: 0 };

export interface SlotView {
  name: string;
  picture: string | null;
  /** Has a phone connected right now. */
  online: boolean;
}

export interface RoyaleView {
  code: string;
  slots: (SlotView | null)[];
  show: Show;
  /** The phone's own slot, or null (the TV, or a phone that found the game full). */
  you: number | null;
  /** A TV is connected. */
  tv: boolean;
}

export type PadMessage = { t: 'in'; x: number; y: number; b: boolean } | { t: 'start' } | { t: 'leave' } | { t: 'join' };
export type TvMessage = { t: 'show'; show: Show };

export type ServerMessage =
  | { t: 'view'; view: RoyaleView }
  /** To the TV: a phone's controls. */
  | { t: 'in'; slot: number; x: number; y: number; b: boolean }
  /** To the TV: a phone pressed Start (or Again). */
  | { t: 'start'; slot: number }
  | { t: 'gone' }
  | { t: 'error'; message: string };

const clamp = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : null);

export function parsePadMessage(raw: string | null): PadMessage | null {
  if (!raw || raw.length > 200) return null;
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  if (m.t === 'in') {
    const x = clamp(m.x);
    const y = clamp(m.y);
    if (x === null || y === null || typeof m.b !== 'boolean') return null;
    return { t: 'in', x, y, b: m.b };
  }
  if (m.t === 'start' || m.t === 'leave' || m.t === 'join') return { t: m.t };
  return null;
}

export function parseTvMessage(raw: string | null): TvMessage | null {
  if (!raw || raw.length > 2000) return null;
  let m: { t?: unknown; show?: Partial<Show> };
  try {
    m = JSON.parse(raw) as typeof m;
  } catch {
    return null;
  }
  const s = m?.show;
  if (m?.t !== 'show' || !s || typeof s !== 'object') return null;
  if (!['lobby', 'countdown', 'fight', 'over'].includes(s.phase as string)) return null;
  if (!Array.isArray(s.goats) || s.goats.length !== MAX_GOATS) return null;
  const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0);
  const goats = s.goats.map((g) => (g && typeof g === 'object' ? { lives: num(g.lives, 9), kos: num(g.kos, 99), daze: num(g.daze, 999), bot: g.bot === true } : null));
  const places = Array.isArray(s.places) && s.places.length === MAX_GOATS ? s.places.map((p) => num(p, MAX_GOATS)) : null;
  const bots = s.bots === null || s.bots === 'easy' || s.bots === 'medium' || s.bots === 'hard' ? s.bots : 'medium';
  const brawl = typeof s.brawl === 'number' && Number.isSafeInteger(s.brawl) && s.brawl > 0 ? s.brawl : 0;
  return { t: 'show', show: { phase: s.phase as Show['phase'], goats, places, bots, brawl } };
}

/** A phone's own made-up id (kept on the phone), so it gets its slot back after a reconnect. */
export const isPadId = (v: string | null): v is string => !!v && /^[a-zA-Z0-9]{16,40}$/.test(v);
