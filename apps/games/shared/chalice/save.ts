/** Chalice's account save (shared/saves.ts): wins, losses and draws against the computer. */
import { whole, type SaveSpec } from '../saves';

export interface DrawnRecord {
  won: number;
  lost: number;
  drawn: number;
}

export const CHALICE_RECORD: SaveSpec<DrawnRecord> = {
  parse: (raw) => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    return { won: whole(r.won), lost: whole(r.lost), drawn: whole(r.drawn) };
  },
  // Counts from two phones can't be told apart, so the bigger of each: never fewer games than either.
  merge: (a, b) => ({ won: Math.max(a.won, b.won), lost: Math.max(a.lost, b.lost), drawn: Math.max(a.drawn, b.drawn) }),
};
