/**
 * Emotes: the reactions people send once a game is over, at a table, in Tack and in a
 * party room. A fixed set, drawn in src/emotes/icons.tsx; the app is public, so there's
 * nothing to type. They show in this order, six to a row. A page sends
 * `{ t: 'emote', emote }`; the game passes it to every other page as `{ t: 'emote', from, emote }`, `from` being the seat as that game's pages know it.
 */
export const EMOTES = [
  ...(['smile', 'grin', 'laugh', 'shock', 'cry', 'sob'] as const),
  ...(['angry', 'bruv', 'gross', 'skull', 'heart', 'fire'] as const),
  ...(['clap', 'up', 'sideways', 'down', 'gg', 'w'] as const),
  ...(['l', 'goat', 'potato', 'cheese', 'box'] as const),
] as const;
export type Emote = (typeof EMOTES)[number];

export const isEmote = (v: unknown): v is Emote => (EMOTES as readonly unknown[]).includes(v);

/** What a game sends the other pages. `from`: a seat's number, its key, or its mark. */
export interface EmoteMessage<F = string | number> {
  t: 'emote';
  from: F;
  emote: Emote;
}

/** How many one person may send in a row, and how long until they get each one back. */
export const EMOTE_BURST = 5;
export const EMOTE_REFILL_MS = 500;

/**
 * Keeps one person from flooding everyone's screens: a few at once, then two a second. The
 * page uses the same limit, so it never shows someone an emote nobody else will see.
 * Kept in memory only.
 */
export class EmoteLimit {
  readonly #used = new Map<string, { left: number; at: number }>();

  /** Whether this person may send one now; counts it if so. */
  take(who: string, now: number): boolean {
    const was = this.#used.get(who);
    const left = was ? Math.min(EMOTE_BURST, was.left + Math.max(0, now - was.at) / EMOTE_REFILL_MS) : EMOTE_BURST;
    const ok = left >= 1;
    this.#used.set(who, { left: ok ? left - 1 : left, at: now });
    return ok;
  }
}
