/** STUB: replaced by the real save rules. */
import type { SaveSpec } from '../saves';

export const ROUNDS_PROGRESS: SaveSpec<unknown> = { parse: (raw) => raw ?? null, merge: (_a, b) => b };
export const ROUNDS_CUSTOM: SaveSpec<unknown> = { parse: (raw) => raw ?? null, merge: (_a, b) => b };
