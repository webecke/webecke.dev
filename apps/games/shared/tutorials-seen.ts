/**
 * The games whose tutorial card someone has seen, an account save (`tutorials-seen`,
 * shared/saves.ts), so a card shows by itself once per person, not once per phone. It's a
 * plain list of game ids, as phones kept it before it was an account save. No React.
 */
import { GAME_IDS, type GameId } from './games';
import type { SaveSpec } from './saves';

export type TutorialsSeen = GameId[];

/** Always in GAME_IDS' order, so two copies with the same games are the same JSON. */
export const parseSeen = (raw: unknown): TutorialsSeen => (Array.isArray(raw) ? GAME_IDS.filter((id) => raw.includes(id)) : []);

/** Every game either has: once seen, always seen. */
export const mergeSeen = (a: TutorialsSeen, b: TutorialsSeen): TutorialsSeen => parseSeen([...a, ...b]);

export const TUTORIALS_SEEN: SaveSpec<TutorialsSeen> = { parse: parseSeen, merge: mergeSeen };
