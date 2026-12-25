/** Every Quest map, by id. */
import type { MapId, QuestMap } from '../map';
import { ISLES } from './isles';
import { MOUNTAIN } from './mountain';
import { STATION } from './station';

export const MAPS: Record<MapId, QuestMap> = { mountain: MOUNTAIN, isles: ISLES, station: STATION };
