/**
 * Undertow: what the page and the game send each other, the settings, and the join codes.
 * No React. Online, a game plays in a Webecke Party room (activity.ts), which the page
 * talks to over the room's WebSocket; practice games run the same rules in the page.
 *
 * The game sends two kinds of news:
 * - `state`: the game as *you* may see it (your role, your jobs, the meeting…), after
 *   anything changes but walking.
 * - `pos`: ten times a second while people are moving about, where everyone *you can
 *   see* is: those your lamp reaches and nothing tall hides. Ghosts see everyone.
 *
 * Account ids never leave the Worker: players are known by a short made-up `key`.
 */
import type { FixId } from './map';
import { MAP_IDS, type MapChoice, type MapId } from './maps';

export type Role = 'diver' | 'mimic';
export type Phase = 'lobby' | 'reveal' | 'play' | 'meeting' | 'over' | 'cancelled';
export type SabotageKind = 'lights' | 'breach';
/** How a game was won. */
export type WinWhy = 'caught' | 'tasks' | 'outnumber' | 'breach';

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 12;

/** The diving suits, one per player. */
export const SUITS = [
  { name: 'Coral', color: '#ff5d5d' },
  { name: 'Cobalt', color: '#3d7bff' },
  { name: 'Kelp', color: '#3fbf5a' },
  { name: 'Pink', color: '#ff7bd0' },
  { name: 'Tangerine', color: '#ff9a2e' },
  { name: 'Lemon', color: '#f5d63d' },
  { name: 'Pearl', color: '#e9edf2' },
  { name: 'Violet', color: '#9a5cff' },
  { name: 'Teal', color: '#22c7c0' },
  { name: 'Rust', color: '#a8572e' },
  { name: 'Slate', color: '#6f7d8c' },
  { name: 'Mint', color: '#9ff0b8' },
] as const;

export interface Settings {
  /** Where the dive is ('random': a different draw each dive). */
  map: MapChoice;
  /** How many Mimics. */
  mimics: 1 | 2 | 3;
  /** Seconds between a Mimic's ambushes. */
  cooldown: 20 | 30 | 45;
  /** Seconds to talk at a meeting before voting opens (0: vote straight away). */
  talk: 0 | 15 | 30 | 60;
  /** Seconds to vote. */
  vote: 30 | 60 | 90 | 120;
  /** Jobs each diver gets. */
  tasks: 3 | 5 | 7;
  /** Say whether whoever is sent up was a Mimic. */
  reveal: boolean;
  /** Times each player may ring the bell. */
  bells: 1 | 2 | 3;
}

export const DEFAULT_SETTINGS: Settings = { map: 'station', mimics: 1, cooldown: 30, talk: 15, vote: 60, tasks: 5, reveal: true, bells: 1 };

export const SETTING_CHOICES = {
  mimics: [1, 2, 3],
  cooldown: [20, 30, 45],
  talk: [0, 15, 30, 60],
  vote: [30, 60, 90, 120],
  tasks: [3, 5, 7],
  bells: [1, 2, 3],
} as const;

export const MAP_CHOICES: readonly MapChoice[] = [...MAP_IDS, 'random'];

/** The most Mimics a game of `n` may have: there must be at least three divers for each. */
export const maxMimics = (n: number) => Math.max(1, Math.min(3, Math.floor((n - 1) / 3)));

export function parseSettings(v: unknown): Settings | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const pick = <K extends keyof typeof SETTING_CHOICES>(k: K) => ((SETTING_CHOICES[k] as readonly unknown[]).includes(o[k]) ? (o[k] as Settings[K]) : null);
  // Settings kept from before there was a choice of map have none.
  const map = o.map === undefined ? DEFAULT_SETTINGS.map : MAP_CHOICES.includes(o.map as MapChoice) ? (o.map as MapChoice) : null;
  const s = {
    map,
    mimics: pick('mimics'),
    cooldown: pick('cooldown'),
    talk: pick('talk'),
    vote: pick('vote'),
    tasks: pick('tasks'),
    bells: pick('bells'),
    reveal: typeof o.reveal === 'boolean' ? o.reveal : null,
  };
  return Object.values(s).some((x) => x === null) ? null : (s as Settings);
}

export interface PlayerView {
  key: string;
  /** First name only: the app is public. */
  name: string;
  picture: string | null;
  /** Their suit, an index into SUITS. */
  suit: number;
  /** Has the game open right now. */
  online: boolean;
  host: boolean;
  /** As far as the person looking knows: a diver taken in the dark looks alive until they're found. */
  alive: boolean;
  /** Left the game, or was taken off it by the host. */
  left: boolean;
  /** Their role, if the person looking may know it. */
  role: Role | null;
  /** Has voted at this meeting. */
  voted: boolean;
}

export interface Body {
  key: string;
  x: number;
  y: number;
  suit: number;
}

export interface ChatLine {
  from: string;
  text: string;
  /** Said by a ghost: only other ghosts hear it. */
  ghost: boolean;
}

export interface MeetingResult {
  /** Who was sent up to the surface, or null. */
  out: string | null;
  why: 'votes' | 'tie' | 'skip' | 'nobody';
  /** Whether they were a Mimic, when the settings say so. */
  mimic: boolean | null;
  /** Mimics still down here, when the settings say so. */
  mimicsLeft: number | null;
  /** Who voted for whom ('skip' for skipping). */
  tally: { target: string; voters: string[] }[];
}

export interface MeetingView {
  /** Who called it. */
  by: string;
  /** Whose helmet was found, or null for the bell. */
  body: string | null;
  stage: 'talk' | 'vote' | 'result';
  timeLeft: number;
  chat: ChatLine[];
  result: MeetingResult | null;
}

export interface YouView {
  key: string;
  role: Role | null;
  alive: boolean;
  /** Where the game has you. The page follows it when `warp` changes (start, meetings, pipes, an ambush). */
  x: number;
  y: number;
  warp: number;
  /** Your jobs. A Mimic's are pretend: doing them changes nothing. */
  tasks: { id: string; done: boolean }[];
  /** Milliseconds until a Mimic may ambush again, or null for divers. */
  killIn: number | null;
  /** Milliseconds until a Mimic may sabotage again, or null for divers. */
  sabotageIn: number | null;
  /** Milliseconds until the bell can be rung. */
  bellIn: number;
  bells: number;
  /** The pipe a Mimic is hiding in. */
  pipe: string | null;
  /** Your vote at this meeting: a key, 'skip', or null. */
  vote: string | null;
  /** The other Mimics, for a Mimic. */
  mates: string[];
}

export interface StoryLine {
  /** Seconds since the dive began. */
  at: number;
  k: 'taken' | 'report' | 'bell' | 'surfaced' | 'spared' | 'sabotage' | 'fixed' | 'left';
  who?: string;
  by?: string;
  kind?: SabotageKind;
}

export interface GameView {
  code: string;
  /** The map it's on. */
  map: MapId;
  phase: Phase;
  /** Games played with this code, counting this one. */
  round: number;
  /** The person looking is the host. */
  host: boolean;
  hostName: string;
  settings: Settings;
  players: PlayerView[];
  you: YouView | null;
  /** All the divers' jobs together. */
  taskBar: { done: number; total: number };
  /** Helmets lying about (the page only shows those in your lamp). */
  bodies: Body[];
  sabotage: { kind: SabotageKind; timeLeft: number | null; fixed: FixId[] } | null;
  meeting: MeetingView | null;
  /** Milliseconds left of the role reveal. */
  revealLeft: number | null;
  winner: { side: Role; why: WinWhy } | null;
  /** Everything that happened, at the end. */
  story: StoryLine[] | null;
  /** People connected who aren't playing. */
  watching: number;
}

/** Where someone is: [key, x, y, flags]. Flags: 1 a ghost, 2 facing left, 4 walking. */
export type Pos = [string, number, number, number];
export const GHOST = 1;
export const FACING_LEFT = 2;
export const WALKING = 4;

export type ClientMessage =
  | { t: 'join' }
  | { t: 'leave' }
  | { t: 'kick'; key: string }
  | { t: 'remove'; key: string }
  | { t: 'suit'; suit: number }
  | { t: 'settings'; settings: Settings }
  | { t: 'start' }
  | { t: 'again' }
  | { t: 'cancel' }
  /** Where you've walked to. */
  | { t: 'm'; x: number; y: number }
  | { t: 'kill'; key: string }
  | { t: 'report'; key: string }
  | { t: 'bell' }
  /** Started a job (or a fix) at a spot. */
  | { t: 'open'; id: string }
  /** Finished it. */
  | { t: 'done'; id: string }
  | { t: 'sabotage'; kind: SabotageKind }
  /** Into a pipe (its id), along to another, or out (null). */
  | { t: 'pipe'; to: string | null }
  | { t: 'vote'; target: string }
  | { t: 'chat'; text: string };

export type ServerMessage = { t: 'state'; game: GameView } | { t: 'pos'; p: Pos[] } | { t: 'error'; message: string } | { t: 'gone' };

export const CHAT_MAX = 120;
const KEY = /^[a-z0-9]{1,12}$/;
const ID = /^[a-z-]{1,20}$/;
const isKey = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);
const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The page's message, or null if it isn't one. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > 1000) return null;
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
    case 'again':
    case 'cancel':
    case 'bell':
      return { t: o.t };
    case 'kick':
    case 'remove':
    case 'kill':
    case 'report':
      return isKey(o.key) ? { t: o.t, key: o.key } : null;
    case 'suit':
      return Number.isInteger(o.suit) && (o.suit as number) >= 0 && (o.suit as number) < SUITS.length ? { t: 'suit', suit: o.suit as number } : null;
    case 'settings': {
      const settings = parseSettings(o.settings);
      return settings ? { t: 'settings', settings } : null;
    }
    case 'm':
      return isNum(o.x) && isNum(o.y) ? { t: 'm', x: o.x, y: o.y } : null;
    case 'open':
    case 'done':
      return isId(o.id) ? { t: o.t, id: o.id } : null;
    case 'sabotage':
      return o.kind === 'lights' || o.kind === 'breach' ? { t: 'sabotage', kind: o.kind } : null;
    case 'pipe':
      return o.to === null || isId(o.to) ? { t: 'pipe', to: o.to } : null;
    case 'vote':
      return o.target === 'skip' || isKey(o.target) ? { t: 'vote', target: o.target } : null;
    case 'chat': {
      if (typeof o.text !== 'string') return null;
      const text = o.text.replace(/\s+/g, ' ').trim();
      return text && text.length <= CHAT_MAX ? { t: 'chat', text } : null;
    }
    default:
      return null;
  }
}

export { CODE_ALPHABET, CODE_LENGTH, isCode, normalizeCode } from '../venue';

/**
 * How long an old Undertow game (from before it moved onto party rooms) kept its code:
 * worker/venue/codes.ts still looks for those until the cleanup.
 */
export const CODE_REUSE_MS = 2 * 24 * 60 * 60 * 1000;
/** A signed-in person's record. */
export interface UndertowRecord {
  played: number;
  won: number;
  survived: number;
  asDiver: { played: number; won: number };
  asMimic: { played: number; won: number };
}
