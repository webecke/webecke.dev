/**
 * Rang Riot online (no React): what the TV, the phones and the venue (a Durable Object
 * per join code, worker/rangriot/) send each other. It works like Goat Royale's party
 * mode: the TV runs the match itself (rules.ts) and draws it; the phones are only
 * controllers. Each phone's stick and buttons go to the venue, which passes them straight
 * to the TV. The TV tells the venue what the phones should show (the lobby, each
 * critter's points and power-up, the end), and the venue passes that on to every phone.
 */
import { CODE_ALPHABET, CODE_LENGTH, isCode } from '../venue';
import { MAX_CRITTERS, TARGETS, type AmmoKind, type BotLevel } from './rules';

export { CODE_ALPHABET, CODE_LENGTH, isCode };

/** A Rang Riot code can be used again a day after it was opened. */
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

export type ShowPhase = 'lobby' | 'countdown' | 'fight' | 'roundEnd' | 'over';

export interface ShowCritter {
  points: number;
  alive: boolean;
  ammo: AmmoKind | null;
  bot: boolean;
}

/** What the TV says is going on, for the phones. */
export interface Show {
  phase: ShowPhase;
  /** Each slot's critter: a person's (from a phone), a computer's, or nobody. */
  critters: (ShowCritter | null)[];
  /** The slot that won the last round, or the match once it's over. */
  winner: number | null;
  target: number;
  /** Fill empty slots with computer critters, and how hard. */
  bots: BotLevel | null;
  /** Which match this is: a new number for each one the TV starts, so a phone counts each match it plays once. 0 before the first. */
  match: number;
}

const empty = () => Array.from({ length: MAX_CRITTERS }, () => null);
export const NO_SHOW: Show = { phase: 'lobby', critters: empty(), winner: null, target: 5, bots: 'medium', match: 0 };

export interface SlotView {
  name: string;
  picture: string | null;
  /** Has a phone connected right now. */
  online: boolean;
}

export interface RiotView {
  code: string;
  slots: (SlotView | null)[];
  show: Show;
  /** The phone's own slot, or null (the TV, or a phone that found the game full). */
  you: number | null;
  /** A TV is connected. */
  tv: boolean;
}

/** A phone's controls: the stick, and RANG, DASH and FIRE held. */
export interface PadInput {
  x: number;
  y: number;
  r: boolean;
  d: boolean;
  f: boolean;
}

export type PadMessage = ({ t: 'in' } & PadInput) | { t: 'start' } | { t: 'leave' } | { t: 'join' };
export type TvMessage = { t: 'show'; show: Show };

export type ServerMessage =
  | { t: 'view'; view: RiotView }
  /** To the TV: a phone's controls. */
  | ({ t: 'in'; slot: number } & PadInput)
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
    if (x === null || y === null || typeof m.r !== 'boolean' || typeof m.d !== 'boolean' || typeof m.f !== 'boolean') return null;
    return { t: 'in', x, y, r: m.r, d: m.d, f: m.f };
  }
  if (m.t === 'start' || m.t === 'leave' || m.t === 'join') return { t: m.t };
  return null;
}

const AMMO_KINDS = ['sling', 'bolt', 'trap'];
const PHASES: ShowPhase[] = ['lobby', 'countdown', 'fight', 'roundEnd', 'over'];

export function parseTvMessage(raw: string | null): TvMessage | null {
  if (!raw || raw.length > 3000) return null;
  let m: { t?: unknown; show?: Partial<Show> };
  try {
    m = JSON.parse(raw) as typeof m;
  } catch {
    return null;
  }
  const s = m?.show;
  if (m?.t !== 'show' || !s || typeof s !== 'object') return null;
  if (!PHASES.includes(s.phase as ShowPhase)) return null;
  if (!Array.isArray(s.critters) || s.critters.length !== MAX_CRITTERS) return null;
  const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0);
  const critters = s.critters.map((c) =>
    c && typeof c === 'object' ? { points: num(c.points, 99), alive: c.alive === true, ammo: AMMO_KINDS.includes(c.ammo as string) ? (c.ammo as AmmoKind) : null, bot: c.bot === true } : null,
  );
  const winner = typeof s.winner === 'number' && Number.isInteger(s.winner) && s.winner >= 0 && s.winner < MAX_CRITTERS ? s.winner : null;
  const target = (TARGETS as readonly number[]).includes(s.target as number) ? (s.target as number) : 5;
  const bots = s.bots === null || s.bots === 'easy' || s.bots === 'medium' || s.bots === 'hard' ? s.bots : 'medium';
  const match = typeof s.match === 'number' && Number.isSafeInteger(s.match) && s.match > 0 ? s.match : 0;
  return { t: 'show', show: { phase: s.phase as ShowPhase, critters, winner, target, bots, match } };
}

/** A phone's own made-up id (kept on the phone), so it gets its slot back after a reconnect. */
export const isPadId = (v: string | null): v is string => !!v && /^[a-zA-Z0-9]{16,40}$/.test(v);
