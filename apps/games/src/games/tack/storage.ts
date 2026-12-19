/**
 * What Tack keeps on the phone, under games:tack:v1:
 *
 * - `prefs`: the board, computer level and side picked last.
 * - `local:<board>:<opponent>`: a game on this phone (against a friend or the computer),
 *   so a refresh or closing the tab doesn't lose it, with its score. Unfinished ones show
 *   under Continue on Tack's page (`listLocal`). Games against the computer are each
 *   person's (`local:<board>:<level>@<user id>`; the guest's has no `@`, and goes to the
 *   next person who signs in if they have none of their own); a game against a friend is
 *   the phone's. Your record against the computer is in your account (`/tack/records`).
 * Finished games against the computer waiting to go to your records are in the outbox
 * (`results`, src/waiting.ts; they used to wait under `unsent`), stamped with whoever
 * played them. They go up whenever a Tack page opens while that person is signed in
 * (api.ts). Games played signed out go to the next person who signs in, and count unless
 * they were lost.
 */
import { claimGuestSlot, knownUser, slotKey } from '@webecke/sdk/offline';
import type { Level } from '../../../shared/tack/ai';
import type { ComputerResult, SidePick } from '../../../shared/tack/online';
import { isVariant, type Mark, type Variant } from '../../../shared/tack/rules';
import { waiting } from '../../waiting';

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
  /** You gave this game up against the computer (it counts as a loss). */
  forfeited?: boolean;
  /** When the last move was made (ms), to sort Continue. */
  playedAt?: number;
}

/** Where a game on this phone is kept: against the computer, each person's own. */
function localName(variant: Variant, opponent: Opponent): string {
  const base = `local:${variant}:${opponent}`;
  if (opponent === 'friend') return base;
  const owner = knownUser()?.id ?? null;
  if (owner) claimGuestSlot(PREFIX + base, owner, (mine, guest) => mine ?? guest);
  return slotKey(base, owner);
}

export function loadLocal(variant: Variant, opponent: Opponent): LocalGame | null {
  const g = read<LocalGame>(localName(variant, opponent));
  if (!g || typeof g.id !== 'string' || !Array.isArray(g.moves) || !Array.isArray(g.score)) return null;
  return g;
}

export function saveLocal(variant: Variant, opponent: Opponent, game: LocalGame): void {
  write(localName(variant, opponent), game);
}

/** A fresh game against a friend (computer null) or the computer playing `computer`, keeping the score. */
export const freshLocal = (computer: Mark | null, score: LocalGame['score'] = [0, 0, 0]): LocalGame => ({ id: crypto.randomUUID(), moves: [], computer, score });

export interface SavedGame {
  variant: Variant;
  opponent: Opponent;
  game: LocalGame;
}

/**
 * Games on this phone that have started and aren't over (the moves are replayed by the
 * caller to tell), newest first. `isOver` says whether a saved game has finished.
 */
export function listLocal(isOver: (variant: Variant, moves: number[]) => boolean): SavedGame[] {
  const found: SavedGame[] = [];
  for (const variant of ['classic', 'ultimate'] as const)
    for (const opponent of ['easy', 'medium', 'hard', 'friend'] as const) {
      const game = loadLocal(variant, opponent);
      if (game && game.moves.length > 0 && !game.forfeited && !isOver(variant, game.moves)) found.push({ variant, opponent, game });
    }
  return found.sort((a, b) => (b.game.playedAt ?? 0) - (a.game.playedAt ?? 0));
}

const isResult = (v: unknown): v is ComputerResult => !!v && typeof (v as ComputerResult).id === 'string' && Array.isArray((v as ComputerResult).moves);

/** Games against the computer waiting for your records. A long-signed-out phone keeps its most recent 200. */
export const results = waiting<ComputerResult>('tack-results', {
  isBody: isResult,
  max: 200,
  moveOld(add) {
    const old = read<unknown>('unsent');
    if (Array.isArray(old)) for (const r of old) if (isResult(r)) add(r.id, r);
    write('unsent', null);
  },
});

/** Games against the computer waiting to go up, for whoever is signed in here. */
export function unsentResults(): ComputerResult[] {
  return results.list();
}

export function queueResult(result: ComputerResult): void {
  results.add(result.id, result);
}

/** Against the computer: you've made at least one move this game (X moves first). */
export function youHaveMoved(game: LocalGame): boolean {
  if (!game.computer) return game.moves.length > 0;
  return game.moves.length >= (game.computer === 'O' ? 1 : 2);
}

/**
 * Gives up an unfinished game against the computer: it goes to your records as a loss
 * (if you'd moved at all; otherwise it's just dropped) and counts for the computer in
 * the score. Returns the game as it's now saved.
 */
export function forfeitLocal(variant: Variant, level: Level, game: LocalGame): LocalGame {
  if (!game.computer || game.forfeited) return game;
  const counts = youHaveMoved(game);
  const you: Mark = game.computer === 'X' ? 'O' : 'X';
  if (counts) queueResult({ id: game.id, variant, level, mark: you, moves: game.moves, forfeit: true });
  const next: LocalGame = { ...game, forfeited: true, score: counts ? [game.score[0], game.score[1] + 1, game.score[2]] : game.score };
  saveLocal(variant, level, next);
  return next;
}
