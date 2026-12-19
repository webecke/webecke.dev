/** STUB: replaced by the real save rules. */
import type { SaveSpec } from '../saves';

export const BEACON_SAVE: SaveSpec<unknown> = { parse: (raw) => raw ?? null, merge: (_a, b) => b };
