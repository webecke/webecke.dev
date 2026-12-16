/**
 * What 36 Questions keeps on this phone (localStorage): the game you're partway through,
 * the two names you last played with, and your last setup in the deck maker. Nothing
 * goes to the server.
 */
import { parseGame, type Game } from '../../../shared/questions/deck';
import { DEFAULT_SETUP, parseSetup, type Setup } from '../../../shared/questions/generate';

const GAME = 'games:questions:v1:game';
const NAMES = 'games:questions:v1:names';
const SETUP = 'games:questions:v1:setup';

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

export const loadGame = (): Game | null => parseGame(read(GAME));
export const saveGame = (game: Game | null) => write(GAME, game);

export function loadNames(): [string, string] {
  const names = read(NAMES);
  return Array.isArray(names) && names.length === 2 && names.every((n) => typeof n === 'string') ? [names[0].slice(0, 20), names[1].slice(0, 20)] : ['', ''];
}
export const saveNames = (names: [string, string]) => write(NAMES, names);

export const loadSetup = (): Setup => parseSetup(read(SETUP)) ?? DEFAULT_SETUP;
export const saveSetup = (setup: Setup) => write(SETUP, setup);

/** A fresh seed for dealing a deck. */
export const newSeed = () => Math.floor(Math.random() * 2 ** 31);
