/** STUB: replaced by the real save rules. */
import type { SaveSpec } from './saves';

export const WEAVE_SAVE: SaveSpec<unknown> = { parse: (raw) => raw ?? null, merge: (_a, b) => b };
