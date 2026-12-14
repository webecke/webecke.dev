/**
 * Mafia online: what the page and the Worker send each other. Each game lives in its own
 * Durable Object (worker/mafia/), which the page talks to over a WebSocket. The game
 * sends everyone the game as *they* may see it: your own role, your Mafia teammates if
 * you're in the Mafia, the dead's roles if the settings reveal them, and everything at the
 * end (or to a narrating host). Account ids never leave the Worker: players are known by a
 * short `key` the game makes up.
 */
import { parseSettings, type NightAction, type RoleId, type Settings, type Team, type Winner } from './roles';

export type Phase = 'lobby' | 'roles' | 'night' | 'hunter' | 'day' | 'over' | 'cancelled';

/** How someone died: killed at night, voted out, shot by the Hunter, or left the game. */
export type DeathCause = 'night' | 'vote' | 'hunter' | 'left';

/** What the Detective learns. */
export type Finding = 'mafia' | 'killer' | 'innocent';

export interface PlayerView {
  key: string;
  /** First name only: the app is public. */
  name: string;
  picture: string | null;
  alive: boolean;
  /** Has the game open right now. */
  online: boolean;
  host: boolean;
  /** Their role, if the person looking may know it (see the top of this file). */
  role: RoleId | null;
  /** Their side, when only that's known (or with the role). */
  team: Team | null;
  /** Has seen their role and is ready for the night (while roles are dealt). */
  ready: boolean;
  /** Who they're voting for today (a key or 'skip'), out in the open as at a real town meeting. */
  vote: string | null;
  died: { day: number; how: DeathCause } | null;
}

/** What everyone hears at the start of a phase. */
export type NewsItem =
  | { k: 'dawn'; day: number }
  | { k: 'dusk'; day: number }
  | { k: 'died'; who: string; how: DeathCause; role: RoleId | null; team: Team | null }
  /** Nobody died in the night. */
  | { k: 'quiet' }
  /** Someone was attacked in the night but lived. */
  | { k: 'survived' }
  /** Nobody was voted out: a tie, not enough votes, or the town chose to skip. */
  | { k: 'spared'; why: 'tie' | 'short' | 'skip' | 'nobody' }
  | { k: 'mayor'; who: string }
  /** The Hunter takes aim, or holds their fire. */
  | { k: 'aim'; who: string }
  | { k: 'held'; who: string };

/** A private message to one player. */
export type Note = { day: number } & (
  | { k: 'found'; target: string; result: Finding }
  /** The Bartender got to you: you did nothing last night. */
  | { k: 'blocked' }
  /** You (the Doctor) saved them. */
  | { k: 'saved'; target: string }
  /** You were attacked but lived. */
  | { k: 'attacked' }
);

/** One thing that happened, for the full story at the end. */
export interface StoryLine {
  day: number;
  time: 'night' | 'day';
  k: 'mafia' | 'protect' | 'investigate' | 'block' | 'shoot' | 'kill' | 'saved' | 'died' | 'voted' | 'spared' | 'hunter' | 'mayor';
  actor?: string;
  target?: string;
  result?: Finding;
  how?: DeathCause;
  /** Votes against the person voted out. */
  votes?: number;
}

export interface ChatLine {
  from: string;
  text: string;
  at: string;
}

/** Tonight's move, for the person looking. */
export interface NightMove {
  action: NightAction;
  /** Who they may pick. */
  targets: string[];
  /** Whether they've moved yet; `choice` is null when they passed. */
  chosen: boolean;
  choice: string | null;
}

export interface YouView {
  key: string;
  role: RoleId | null;
  alive: boolean;
  night: NightMove | null;
  /** The Mafia's picks tonight, for the Mafia: who each member wants dead. */
  mafiaVotes: { voter: string; target: string | null; chosen: boolean }[] | null;
  /** The Mafia's whispers, for the Mafia (and a narrating host). */
  chat: ChatLine[] | null;
  /** Your vote today: a key, 'skip', or null. */
  vote: string | null;
  /** The Mayor may reveal themself now. */
  canReveal: boolean;
  /** The Vigilante's bullets left. */
  bullets: number | null;
  /** You're the Hunter taking your last shot: who you may take with you. */
  aim: string[] | null;
  notes: Note[];
}

/** Everything that happened tonight, for a narrating host. */
export interface Secrets {
  moves: { actor: string; action: NightAction; target: string | null; chosen: boolean }[];
  chat: ChatLine[];
}

export interface GameView {
  code: string;
  phase: Phase;
  /** Games played in this room, counting this one. */
  round: number;
  /** Night N comes before day N. */
  day: number;
  /** The person looking is the host (they set up the game and can hurry it along). */
  host: boolean;
  /** The person looking is narrating: they see everything. */
  narrator: boolean;
  hostName: string;
  settings: Settings;
  players: PlayerView[];
  you: YouView | null;
  /** What everyone heard when this phase began; `newsId` changes with each new batch. */
  news: NewsItem[];
  newsId: number;
  /** Milliseconds left on this phase's clock, as of when this was sent, or null for no clock. */
  timeLeft: number | null;
  /** The Mayor who has revealed themself (their vote counts twice), by key. */
  mayor: string | null;
  /** Everyone has voted: the vote closes when the clock runs out. */
  closing: boolean;
  /** How many still have to move (night), vote (day), or say they're ready (roles). */
  waiting: number;
  winner: { side: Winner; keys: string[] } | null;
  /** Everything that happened: at the end, or to a narrating host. */
  story: StoryLine[] | null;
  secrets: Secrets | null;
  /** People connected who aren't playing. */
  watching: number;
}

/** What the page sends the game. Players are named by their `key`. */
export type ClientMessage =
  | { t: 'join' }
  | { t: 'leave' }
  | { t: 'kick'; key: string }
  | { t: 'settings'; settings: Settings }
  | { t: 'start' }
  | { t: 'ready' }
  | { t: 'act'; target: string | null }
  | { t: 'chat'; text: string }
  | { t: 'vote'; target: string }
  | { t: 'reveal' }
  | { t: 'shoot'; target: string | null }
  | { t: 'advance' }
  | { t: 'remove'; key: string }
  | { t: 'again' }
  | { t: 'cancel' };

export type ServerMessage = { t: 'state'; game: GameView } | { t: 'error'; message: string } | { t: 'gone' };

export const CHAT_MAX = 200;
const KEY = /^[a-z0-9]{1,12}$/;
const isKey = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);

/** The page's message, or null if it isn't one. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case 'join':
    case 'leave':
    case 'start':
    case 'ready':
    case 'reveal':
    case 'advance':
    case 'again':
    case 'cancel':
      return { t: o.t };
    case 'kick':
    case 'remove':
      return isKey(o.key) ? { t: o.t, key: o.key } : null;
    case 'act':
    case 'shoot':
      return o.target === null || isKey(o.target) ? { t: o.t, target: o.target } : null;
    case 'vote':
      return o.target === 'skip' || isKey(o.target) ? { t: 'vote', target: o.target } : null;
    case 'chat': {
      if (typeof o.text !== 'string') return null;
      const text = o.text.replace(/\s+/g, ' ').trim();
      return text && text.length <= CHAT_MAX ? { t: 'chat', text } : null;
    }
    case 'settings': {
      const settings = parseSettings(o.settings);
      return settings ? { t: 'settings', settings } : null;
    }
    default:
      return null;
  }
}

/** Join codes: four letters with no vowels (so no words) and nothing easily mixed up. */
export const CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
export const CODE_LENGTH = 4;
export const isCode = (v: string) => v.length === CODE_LENGTH && [...v].every((c) => CODE_ALPHABET.includes(c));
/** Tidies what someone typed: capitals, no spaces. */
export const normalizeCode = (v: string) => v.toUpperCase().replace(/[^A-Z]/g, '');

/** A code's game may start over as a new one after this long without a change. */
export const CODE_REUSE_MS = 2 * 24 * 60 * 60 * 1000;
/** How many unfinished games one person may host at once. */
export const MAX_HOSTED = 5;

/** A game, as GET /api/mafia/games/<code> tells the join box. */
export interface GameSummary {
  code: string;
  phase: Phase;
  players: number;
}

/** A signed-in person's Mafia record. */
export interface MafiaRecord {
  played: number;
  won: number;
  survived: number;
  bySide: Record<Team, { played: number; won: number }>;
  byRole: { role: RoleId; played: number; won: number }[];
}
