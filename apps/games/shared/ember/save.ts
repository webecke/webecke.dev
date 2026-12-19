/** Emberwild's account save (shared/saves.ts): wins, losses and best score. */
import { whole, type SaveSpec } from '../saves';

export interface ScoreRecord {
  won: number;
  lost: number;
  best: number;
}

export const EMBER_RECORD: SaveSpec<ScoreRecord> = {
  parse: (raw) => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    return { won: whole(r.won), lost: whole(r.lost), best: whole(r.best) };
  },
  // Counts from two phones can't be told apart, so the bigger of each: never fewer games than either.
  merge: (a, b) => ({ won: Math.max(a.won, b.won), lost: Math.max(a.lost, b.lost), best: Math.max(a.best, b.best) }),
};
