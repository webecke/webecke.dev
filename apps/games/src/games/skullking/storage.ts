/**
 * What Skull King's score tracker keeps on this phone (localStorage): the game being scored, the
 * last finished games, the names you've played with, and how you last set a game up.
 * It also remembers the room people are watching in, if one's open (room.tsx).
 */
import { DEFAULT_RULES, HISTORY_SIZE, NAME_LENGTH, PLAN_IDS, parseLedger, type Ledger, type PlanId, type Rules } from '../../../shared/skullking';
import { isCode } from '../../../shared/venue';

const GAME = 'games:skullking:v1:game';
const HISTORY = 'games:skullking:v1:history';
const NAMES = 'games:skullking:v1:names';
const SETUP = 'games:skullking:v1:setup';
const ROOM = 'games:skullking:v1:room';
/** How many names it remembers to offer. */
const NAMES_KEPT = 12;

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
    // Private browsing or a full phone: the score still works, it just isn't kept.
  }
}

export const loadGame = (): Ledger | null => parseLedger(read(GAME));
export const saveGame = (game: Ledger | null) => write(GAME, game);

/** Finished games, newest first. */
export function loadHistory(): Ledger[] {
  const raw = read(HISTORY);
  if (!Array.isArray(raw)) return [];
  return raw.map(parseLedger).filter((g): g is Ledger => g !== null && g.endedAt !== null).slice(0, HISTORY_SIZE);
}

/** Files a finished game away (once, by its id). */
export function keepFinished(game: Ledger) {
  if (game.endedAt === null || game.rounds.length === 0) return;
  write(HISTORY, [game, ...loadHistory().filter((g) => g.id !== game.id)].slice(0, HISTORY_SIZE));
}

export const forgetHistory = () => write(HISTORY, null);
export const forgetFinished = (id: string) => write(HISTORY, loadHistory().filter((g) => g.id !== id));

/** Names from earlier games, most recent first. */
export function loadNames(): string[] {
  const raw = read(NAMES);
  if (!Array.isArray(raw)) return [];
  return raw.filter((n): n is string => typeof n === 'string' && n.trim().length > 0).map((n) => n.slice(0, NAME_LENGTH)).slice(0, NAMES_KEPT);
}

export function rememberNames(names: string[]) {
  const seen = new Set<string>();
  const all = [...names, ...loadNames()].map((n) => n.trim()).filter((n) => {
    const key = n.toLowerCase();
    if (!n || /^Player \d+$/.test(n) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  write(NAMES, all.slice(0, NAMES_KEPT));
}

export interface Setup {
  names: string[];
  plan: PlanId;
  custom: number[];
  rules: Rules;
}

export function loadSetup(): Setup {
  const raw = read(SETUP) as Partial<Setup> | null;
  const rules = { ...DEFAULT_RULES };
  if (raw?.rules && typeof raw.rules === 'object')
    for (const k of Object.keys(DEFAULT_RULES) as (keyof Rules)[]) {
      const v = (raw.rules as unknown as Record<string, unknown>)[k];
      if (typeof v === typeof DEFAULT_RULES[k]) (rules as unknown as Record<string, unknown>)[k] = v;
    }
  if (rules.scoring !== 'classic' && rules.scoring !== 'rascal') rules.scoring = 'classic';
  const names = Array.isArray(raw?.names) && raw.names.length >= 2 && raw.names.length <= 8 && raw.names.every((n) => typeof n === 'string') ? raw.names.map((n) => n.slice(0, NAME_LENGTH)) : ['', '', ''];
  const plan = PLAN_IDS.includes(raw?.plan as PlanId) ? (raw!.plan as PlanId) : 'standard';
  const custom = Array.isArray(raw?.custom) && raw.custom.length > 0 && raw.custom.every((c) => Number.isInteger(c) && c >= 1 && c <= 10) ? raw.custom.slice(0, 20) : [1, 2, 3, 4, 5];
  return { names, plan, custom, rules };
}

/** The open room's code, while people can watch this phone's game. */
export function loadRoom(): string | null {
  const raw = read(ROOM);
  return typeof raw === 'string' && isCode(raw) ? raw : null;
}
export const saveRoom = (code: string | null) => write(ROOM, code);

export const saveSetup = (s: Setup) => write(SETUP, s);
