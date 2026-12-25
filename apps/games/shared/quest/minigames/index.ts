/**
 * Every Quest minigame, by id (docs/quest.md, "Minigames"): Quest's own, and games' rules
 * fitted to a kit (`../kits/`). Add one here and its screens in
 * src/games/quest/minigames/index.ts; tests/quest-minigames.test.ts plays every one.
 */
import type { Minigame } from '../minigame';
import { connect4 } from './connect4';
import { dial } from './dial';
import { dots } from './dots';
import { filler } from './filler';
import { maki } from './maki';
import { quickdraw } from './quickdraw';
import { sudoku } from './sudoku';
import { tack } from './tack';
import { tiles } from './tiles';
import { waddles } from './waddles';
import { wordwood } from './wordwood';

const LIST = { dial, quickdraw, connect4, dots, filler, tack, tiles, waddles, sudoku, wordwood, maki } satisfies Record<string, Minigame>;
export type MinigameId = keyof typeof LIST;
export const MINIGAMES: Record<MinigameId, Minigame> = LIST;
export const MINIGAME_IDS = Object.keys(MINIGAMES) as MinigameId[];
