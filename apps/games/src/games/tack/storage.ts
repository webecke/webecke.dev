/**
 * What Tack keeps on the phone, under games:tack:v1:
 *
 * - `prefs`: the board, computer level and side picked last.
 * - `local:<board>:<opponent>`: a game on this phone (against a friend or the computer),
 *   so a refresh or closing the tab doesn't lose it, with its score.
 * - `unsent`: finished games against the computer waiting to go to your records. They go
 *   up whenever a Tack page opens while you're signed in (sync.ts), so games played
 *   signed out count once you sign in.
 */
import type { Level } from '../../../shared/tack/ai';
import type { ComputerResult, SidePick } from '../../../shared/tack/online';
import { isVariant, type Mark, type Variant } from '../../../shared/tack/rules';

const PREFIX = 'games:tack:v1:';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Private mode or a full phone: the game still plays, it just isn't kept.
  }
}

export interface Prefs {
  variant: Variant;
  level: Level;
  side: SidePick;
}
const DEFAULT_PREFS: Prefs = { variant: 'classic', level: 'medium', side: 'random' };

export function loadPrefs(): Prefs {
  const p = read<Partial<Prefs>>('prefs') ?? {};
  return {
    variant: isVariant(p.variant) ? p.variant : DEFAULT_PREFS.variant,
    level: p.level === 'easy' || p.level === 'medium' || p.level === 'hard' ? p.level : DEFAULT_PREFS.level,
    side: p.side === 'X' || p.side === 'O' || p.side === 'random' ? p.side : DEFAULT_PREFS.side,
  };
}

export function savePrefs(p: Prefs): void {
  write('prefs', p);
}

/** Who you're playing on this phone: a friend, or the computer at a level. */
export type Opponent = 'friend' | Level;
export const isOpponent = (v: string): v is Opponent => v === 'friend' || v === 'easy' || v === 'medium' || v === 'hard';

export interface LocalGame {
  /** A random id for this game, so its result is recorded once. */
  id: string;
  moves: number[];
  /** The computer's mark this game (it swaps each game, so you take turns going first); null against a friend. */
  computer: Mark | null;
  /** Against the computer: you, it and draws. Against a friend: X, O and draws. */
  score: [number, number, number];
}

export function loadLocal(variant: Variant, opponent: Opponent): LocalGame | null {
  const g = read<LocalGame>(`local:${variant}:${opponent}`);
  if (!g || typeof g.id !== 'string' || !Array.isArray(g.moves) || !Array.isArray(g.score)) return null;
  return g;
}

export function saveLocal(variant: Variant, opponent: Opponent, game: LocalGame): void {
  write(`local:${variant}:${opponent}`, game);
}

export function unsentResults(): ComputerResult[] {
  return read<ComputerResult[]>('unsent') ?? [];
}

export function queueResult(result: ComputerResult): void {
  const all = unsentResults().filter((r) => r.id !== result.id);
  // A long-signed-out phone keeps its most recent 200.
  write('unsent', [...all, result].slice(-200));
}

export function markResultSent(id: string): void {
  const left = unsentResults().filter((r) => r.id !== id);
  write('unsent', left.length ? left : null);
}
