/**
 * What Emberwild keeps on this phone (localStorage): the game you're playing, the last
 * setup you picked, and your wins and losses.
 * The record is an account save (src/saves.ts): kept for each person, and in their
 * account once they're signed in.
 */
import { EMBER_RECORD, type ScoreRecord } from '../../../shared/ember/save';
import { localSave } from '../../saves';
import { claimGuestSlot, knownUser, slotKey } from '@webecke/sdk/offline';
import { LEVELS, type Level } from '../../../shared/ember/data';
import { isGame, type Game } from '../../../shared/ember/game';

const GAME = 'games:ember:v1:game';
const SETUP = 'games:ember:v1:setup';
const RECORD = 'games:ember:v1:record';
const record = localSave('ember-record', EMBER_RECORD);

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
    // Private browsing or a full phone: the game still plays, it just isn't kept.
  }
}

/** The game being played is each person's on a shared phone: the guest's goes to the next to sign in, if they have none. */
function gameKey(): string {
  const owner = knownUser()?.id ?? null;
  if (owner) claimGuestSlot(GAME, owner, (mine, guest) => mine ?? guest);
  return slotKey(GAME, owner);
}

export function loadGame(): Game | null {
  const g = read(gameKey());
  return isGame(g) ? g : null;
}
export const saveGame = (g: Game | null) => write(gameKey(), g);

export interface Setup {
  tribe: number;
  foes: number;
  level: Level;
}

export function loadSetup(): Setup {
  const s = read(SETUP) as Partial<Setup> | null;
  const tribe = typeof s?.tribe === 'number' && s.tribe >= 0 && s.tribe < 4 ? Math.floor(s.tribe) : 0;
  const foes = typeof s?.foes === 'number' && s.foes >= 1 && s.foes <= 3 ? Math.floor(s.foes) : 2;
  const level = LEVELS.includes(s?.level as Level) ? (s!.level as Level) : 'normal';
  return { tribe, foes, level };
}
export const saveSetup = (s: Setup) => write(SETUP, s);

export type Record = ScoreRecord;

/** Your record: an account save (src/saves.ts), on the phone for each person and in their account once signed in. */
export const loadRecord = (): Record => record.load();

/** Adds a finished game to the record (once: the game's seed is remembered). */
export function recordGame(g: Game) {
  if (!g.over) return;
  const done = read(`${RECORD}:last`);
  if (done === g.seed) return;
  const r = loadRecord();
  const mine = g.over.scores[0] ?? 0;
  if (g.over.winner === 0) r.won++;
  else r.lost++;
  r.best = Math.max(r.best, mine);
  record.store(r);
  write(`${RECORD}:last`, g.seed);
}

/** A fresh seed. */
export const newSeed = () => Math.floor(Math.random() * 2 ** 31);
