/**
 * Every Quest minigame, by id (docs/quest.md, "Minigames"): Quest's own, and games' rules
 * fitted to a kit (`../kits/`). Add one here and its screens in
 * src/games/quest/minigames/index.ts; tests/quest-minigames.test.ts plays every one.
 */
import type { Minigame } from '../minigame';
import { billy } from './billy';
import { buzzybee } from './buzzybee';
import { connect4 } from './connect4';
import { copycat } from './copycat';
import { dash } from './dash';
import { dots } from './dots';
import { filler } from './filler';
import { flock } from './flock';
import { followbox } from './followbox';
import { giant } from './giant';
import { herd } from './herd';
import { maki } from './maki';
import { marblejar } from './marblejar';
import { parry } from './parry';
import { quickdraw } from './quickdraw';
import { roundup } from './roundup';
import { rps } from './rps';
import { saucer } from './saucer';
import { slinger } from './slinger';
import { starslice } from './starslice';
import { stopclock } from './stopclock';
import { sudoku } from './sudoku';
import { tack } from './tack';
import { tiles } from './tiles';
import { trollbridge } from './trollbridge';
import { turkeytrot } from './turkeytrot';
import { waddles } from './waddles';
import { wordwood } from './wordwood';

const LIST = { quickdraw, connect4, dots, filler, tack, tiles, waddles, sudoku, wordwood, maki, dash, parry, slinger, buzzybee, turkeytrot, starslice, stopclock, flock, followbox, copycat, rps, trollbridge, saucer, herd, giant, billy, roundup, marblejar } satisfies Record<string, Minigame>;
export type MinigameId = keyof typeof LIST;
export const MINIGAMES: Record<MinigameId, Minigame> = LIST;
export const MINIGAME_IDS = Object.keys(MINIGAMES) as MinigameId[];
