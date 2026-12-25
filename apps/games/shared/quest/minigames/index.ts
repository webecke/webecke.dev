/** Every Quest minigame, by id (docs/quest.md, "Minigames"). */
import type { Minigame, MinigameId } from '../minigame';
import { dial } from './dial';
import { quickdraw } from './quickdraw';

export const MINIGAMES: Record<MinigameId, Minigame> = { dial, quickdraw };
