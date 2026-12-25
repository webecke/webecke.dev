/**
 * What Gambit Grove keeps on this phone. Progress (lessons, daily puzzles, the puzzle
 * rating, each coach's record) is an account save (src/saves.ts): kept for each person,
 * and in their account once they're signed in. A game in progress against a coach, and
 * the puzzles seen lately, stay on the phone, each person's own.
 */
import { claimGuestSlot, knownUser, slotKey } from '@webecke/sdk/offline';
import { localSave } from '../../saves';
import { GAMBIT_SAVE, type GambitSave } from '../../../shared/gambit/save';
import { botById, type BotId } from '../../../shared/gambit/bots';
import type { MoveReview } from '../../../shared/gambit/coach';

export type { GambitSave } from '../../../shared/gambit/save';

const save = localSave('gambit', GAMBIT_SAVE);

export const loadSave = (): GambitSave => save.load();

export function updateSave(change: (s: GambitSave) => GambitSave): GambitSave {
  return save.store(change(save.load()));
}

const GAME = 'games:gambit:v1:game';
const SEEN = 'games:gambit:v1:seen';
const SETTINGS = 'games:gambit:v1:settings';

function read(key: string): unknown {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full phone: it still plays, it just isn't kept.
  }
}

/** Each person's own slot on a shared phone; the guest's goes to the next to sign in. */
function mine(key: string): string {
  const owner = knownUser()?.id ?? null;
  if (owner) claimGuestSlot(key, owner, (m, guest) => m ?? guest);
  return slotKey(key, owner);
}

/** A game against a coach. */
export interface SavedGame {
  bot: BotId;
  /** The side you play. */
  you: 'w' | 'b';
  start: string;
  moves: string[];
  /** The coach's review of each of your moves, by its index in `moves`. */
  reviews: Record<number, MoveReview>;
  hints: number;
  takebacks: number;
  /** How it ended, once it has. */
  result?: 'win' | 'loss' | 'draw';
  reason?: string;
  /** Counted in the record already. */
  counted?: boolean;
}

function isSavedGame(g: unknown): g is SavedGame {
  if (!g || typeof g !== 'object') return false;
  const x = g as SavedGame;
  return !!botById(x.bot) && (x.you === 'w' || x.you === 'b') && typeof x.start === 'string' && Array.isArray(x.moves) && x.moves.every((m) => typeof m === 'string') && !!x.reviews && typeof x.reviews === 'object';
}

/** The game in progress against a coach, if any. */
export function loadGame(bot: BotId): SavedGame | null {
  const all = read(mine(GAME)) as Record<string, unknown> | null;
  const g = all?.[bot];
  return isSavedGame(g) && g.bot === bot ? g : null;
}

export function saveGame(bot: BotId, g: SavedGame | null) {
  const key = mine(GAME);
  const all = { ...((read(key) as Record<string, unknown> | null) ?? {}) };
  if (g) all[bot] = g;
  else delete all[bot];
  write(key, all);
}

/** Games in progress, by coach. */
export function gamesInProgress(): BotId[] {
  const all = read(mine(GAME)) as Record<string, unknown> | null;
  return all ? (Object.keys(all).filter((k) => isSavedGame(all[k]) && !(all[k] as SavedGame).result) as BotId[]) : [];
}

/** Puzzle ids seen lately in the trainer, newest last. */
export function loadSeen(): string[] {
  const s = read(mine(SEEN));
  return Array.isArray(s) ? s.filter((x): x is string => typeof x === 'string').slice(-300) : [];
}
export function addSeen(id: string) {
  write(mine(SEEN), [...loadSeen().filter((x) => x !== id), id].slice(-300));
}

export interface Settings {
  /** Comment on every move, or only on mistakes. */
  coach: 'every' | 'mistakes' | 'off';
  side: 'w' | 'b' | 'random';
}

export function loadSettings(): Settings {
  const s = read(SETTINGS) as Partial<Settings> | null;
  return {
    coach: s?.coach === 'mistakes' || s?.coach === 'off' ? s.coach : 'every',
    side: s?.side === 'b' || s?.side === 'random' ? s.side : 'w',
  };
}
export const saveSettings = (s: Settings) => write(SETTINGS, s);
