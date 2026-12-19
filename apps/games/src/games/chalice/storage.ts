/**
 * What Chalice keeps on this phone (localStorage): the game you're playing, the setup you
 * picked last, and your record against the computer.
 * The record is an account save (src/saves.ts): kept for each person, and in their
 * account once they're signed in.
 */
import { CHALICE_RECORD, type DrawnRecord } from '../../../shared/chalice/save';
import { localSave } from '../../saves';
import { claimGuestSlot, knownUser, slotKey } from '@webecke/sdk/offline';
import { DIMS, GARNET, GOLD, LEVELS, isGame, type Dims, type Game, type Opponent, type Side } from '../../../shared/chalice/rules';

const GAME = 'games:chalice:v1:game';
const SETUP = 'games:chalice:v1:setup';
const RECORD = 'games:chalice:v1:record';
const record = localSave('chalice-record', CHALICE_RECORD);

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
  dims: Dims;
  opponent: Opponent;
  you: Side;
}

export function loadSetup(): Setup {
  const s = read(SETUP) as Partial<Setup> | null;
  const dims = DIMS.includes(s?.dims as Dims) ? (s!.dims as Dims) : 3;
  const opponent = s?.opponent === 'friend' || LEVELS.includes(s?.opponent as never) ? (s!.opponent as Opponent) : 'normal';
  const you = s?.you === GARNET ? GARNET : GOLD;
  return { dims, opponent, you };
}
export const saveSetup = (s: Setup) => write(SETUP, s);

export type Record = DrawnRecord;

/** Your record: an account save (src/saves.ts), on the phone for each person and in their account once signed in. */
export const loadRecord = (): Record => record.load();

/** Adds a finished game against the computer to the record, once. */
export function recordGame(g: Game) {
  if (!g.over || g.opponent === 'friend') return;
  if (read(`${RECORD}:last`) === g.id) return;
  const r = loadRecord();
  if (g.over.winner === 0) r.drawn++;
  else if (g.over.winner === g.you) r.won++;
  else r.lost++;
  record.store(r);
  write(`${RECORD}:last`, g.id);
}

export const newId = () => Math.floor(Math.random() * 2 ** 31);
