/** Every Quest map, by id. */
import type { MapId, QuestMap } from '../map';
import { MOUNTAIN } from './mountain';

export const MAPS: Record<MapId, QuestMap> = { mountain: MOUNTAIN };
