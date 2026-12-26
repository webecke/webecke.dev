import { MINIGAMES, MINIGAME_IDS, type MinigameId } from '../../../shared/quest/minigames/index';

/** The minigames in The Library's lists, A to Z by name. */
export const LIBRARY_ORDER: readonly MinigameId[] = [...MINIGAME_IDS].sort((a, b) => MINIGAMES[a].name.localeCompare(MINIGAMES[b].name));
