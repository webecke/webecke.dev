/**
 * What the one venue Durable Object does with the kind of game it holds, written against
 * small interfaces so tests can run it with fakes (object.ts plugs Cloudflare's in).
 *
 * A venue is named by its join code and holds one game at a time, of any kind. It
 * remembers the kind (storage key "kind") next to the game ("game"). A new game of
 * another kind may take the code only once the old one has let it go, by the old kind's
 * own rule (a month for a table, two days for Mafia…); then the old game's storage and
 * alarm are cleared and any pages still open on it are told it's gone.
 */
import type { Kind, VenueKind, VenueTools } from './wire';

const KIND_KEY = 'kind';
export const GAME_KEY = 'game';

export interface CoreDeps {
  get<T>(key: string): T | undefined;
  put(key: string, value: unknown): void;
  delete(key: string): void;
  tools: VenueTools;
  now(): number;
  /** Stops any alarm the old game set. */
  clearAlarm(): void;
  /** Tells every open page the game is gone, and closes it. */
  closeAll(): void;
}

export type MakeKind = (tools: VenueTools) => Kind;

export class VenueCore {
  #kind: VenueKind | null | undefined;
  #plug: Kind | null = null;
  #stale = false;

  constructor(
    private readonly deps: CoreDeps,
    private readonly kinds: Record<VenueKind, MakeKind>,
  ) {}

  /**
   * The kind of game here, or null for a venue that never held one, or held a kind that's
   * since been taken out (a game moved onto party rooms): its game is left over (`#stale`),
   * and the next game to open here clears it out.
   */
  kind(): VenueKind | null {
    if (this.#kind === undefined) {
      const stored = this.deps.get<string>(KIND_KEY) ?? null;
      this.#kind = stored !== null && Object.hasOwn(this.kinds, stored) ? (stored as VenueKind) : null;
      this.#stale = stored !== null && this.#kind === null;
    }
    return this.#kind;
  }

  /** The game here, as its kind runs it. */
  plug(): Kind | null {
    const kind = this.kind();
    if (!kind) return null;
    this.#plug ??= this.kinds[kind](this.deps.tools);
    return this.#plug;
  }

  /** Opens a game of this kind under the venue's code. False while another game holds it. */
  async create(kind: VenueKind, input: unknown): Promise<boolean> {
    const now = this.kind();
    if (this.#stale) {
      // A game of a kind that's gone: nobody can play it, so it holds nothing.
      this.deps.closeAll();
      this.deps.delete(GAME_KEY);
      this.deps.clearAlarm();
      this.#stale = false;
    }
    if (now !== null && now !== kind) {
      const until = this.plug()!.holdsUntil();
      if (until !== null && this.deps.now() < until) return false;
      // The old game let the code go: clear it out for the new one.
      this.deps.closeAll();
      this.deps.delete(GAME_KEY);
      this.deps.clearAlarm();
      this.#plug = null;
    }
    if (now !== kind) {
      this.deps.put(KIND_KEY, kind);
      this.#kind = kind;
      this.#plug = null;
    }
    return this.plug()!.create(input);
  }
}
