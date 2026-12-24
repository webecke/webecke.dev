/**
 * What 20 Questions keeps on this phone (localStorage): a game with friends partway
 * through, the names you last played with, and a game against the phone either way round.
 * Nothing goes to the server.
 */
import { parseFriendsGame, type FriendsGame, NAME_LENGTH, MAX_PLAYERS, MIN_PLAYERS } from '../../../shared/twenty/friends';
import { parseSoloGame, type SoloGame } from '../../../shared/twenty/solo';
import { parsePhoneGame, type PhoneGame } from '../../../shared/twenty/solver';

const FRIENDS = 'games:twenty:v1:friends';
const NAMES = 'games:twenty:v1:names';
const PHONE = 'games:twenty:v1:phone';
const SOLO = 'games:twenty:v1:solo';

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

export const loadFriends = (): FriendsGame | null => parseFriendsGame(read(FRIENDS));
export const saveFriends = (game: FriendsGame | null) => write(FRIENDS, game);

export function loadNames(): string[] {
  const names = read(NAMES);
  if (!Array.isArray(names) || names.length < MIN_PLAYERS || names.length > MAX_PLAYERS || !names.every((n) => typeof n === 'string')) return ['', ''];
  return names.map((n: string) => n.slice(0, NAME_LENGTH));
}
export const saveNames = (names: string[]) => write(NAMES, names);

export const loadPhone = (): PhoneGame | null => parsePhoneGame(read(PHONE));
export const savePhone = (game: PhoneGame | null) => write(PHONE, game);

export const loadSolo = (): SoloGame | null => parseSoloGame(read(SOLO));
export const saveSolo = (game: SoloGame | null) => write(SOLO, game);

/** A fresh seed. */
export const newSeed = () => Math.floor(Math.random() * 2 ** 31);
