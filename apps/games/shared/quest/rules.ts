/**
 * Webecke Quest's rules (docs/quest.md): pieces on a map, one turn at a time, minigames
 * that pay marbles, and Boxes bought with them. Quest runs on the server inside a party
 * room (shared/quest/activity.ts); this file is plain functions on its saved data.
 *
 * A round: a short card, then every piece's turn (last place first), then a minigame
 * everyone plays (its card waits until everyone's ready or the host starts it), then the
 * payout. Some rounds the spaces the pieces end on split them into two sides first (`sides`;
 * sides.ts), for a minigame of one or two against everyone. A turn: maybe a power-up, a roll, moving (stopping to pick a way at a fork, to
 * shop when passing the Shop, or to buy or skip the Box when passing or landing on it with
 * the marbles), then whatever the space does (a Box space pays first, Start pays when
 * landed on). On a line map the Box waits at the summit and every goat that reaches it goes
 * back to the start, then on with any steps left (the slide itself is never a landing on
 * Start, and pays nothing); on a loop or a grid it's delivered to another spot once bought,
 * and the buyer walks on.
 *
 * Before round 1 everyone picks (`pick`), while people are still arriving in the room (Quest
 * opens as soon as the host chooses it): solo, each person is their own team at once; with
 * teams, people make a team or join one with room (the setting is the most a team can be),
 * and a team's first person (its maker) picks its piece and color, none shared. The host can
 * change the settings, and starts it when everyone's here: anyone not on a team is dealt to
 * one, and a team missing a piece or color gets a free one. It never starts by itself. No React.
 */
import type { ActivityChange, ActivityCtx, ActivitySeat, Looking, Result } from '../party/activity';
import { placesOf } from '../party/activity';
import { MAX_POWER_UPS, POWER_UP_IDS, type DieKind, type PowerUpId } from './items';
import { stepsFrom, wayBetween, type MapId, type QuestMap, type SpaceKind } from './map';
import { MAPS } from './maps/index';
import { rankBy, type Minigame, type SideRole, type Sides } from './minigame';
import { MINIGAMES, MINIGAME_IDS, type MinigameId } from './minigames/index';
import { FREE_FOR_ALL, HALVES_FROM, SIDE_PAYOUT, mostFew, splitUp, type Split } from './sides';
import { COLOR_IDS, TOKEN_IDS, isColor, isToken, tokenNow, type ColorId, type TokenId } from './tokens';
import { makeWheel, type Wheel } from './wheel';

// ---------- Numbers (to tune after a real Quest night) ----------

export const BOX_PRICE = 20;
/** A Box that moves goes at least this many steps away (either way), if a spot is that far. */
export const BOX_FAR = 5;
/** A minigame's marbles by place: 10, 7, 5, 3, then 1 for everyone else who played. */
export const PAYOUT = [10, 7, 5, 3] as const;
export const PAYOUT_REST = 1;
/** The last rounds that pay double. */
export const DOUBLE_ROUNDS = 3;
export const SPACE_MARBLES = 3;
/** Landing on a Box space (a Box spot, or Goat Mountain's summit) pays this many marbles, the Box there or not. */
export const BOX_SPACE_MARBLES = 10;
/** Landing on the Start space at the end of a move pays this many marbles. The slide back from Goat Mountain's summit isn't one. */
export const START_MARBLES = 8;
export const THORNS = 3;
/** Duel stakes in marbles: up to this many go from the loser to the winner. */
export const DUEL_MARBLES = 10;
/** How long the TV shows a duel's face-off before the wheel spins for its minigame (ms). */
export const FACEOFF_MS = 4200;
export const MAX_PIECES = 8;
export const SHOP_PRICES: Record<PowerUpId, number> = { double: 5, steady: 4, gamble: 4, extra: 6, shield: 5 };

export const ROUND_CARD_MS = 3_500;
/** A turn's time to roll before the die rolls itself. */
export const ROLL_MS = 30_000;
/** Time to pick a way at a fork, shop at the Shop, answer the Box offer (time's up buys it, if they can pay), or pick a rival and the stakes on a Duel space. */
export const DECIDE_MS = 30_000;
export const PAYOUT_MS = 9_000;
/** How long the TV gets to show the pieces taking sides (their spaces' colors, the coin flips, then the two sides). */
export const SIDES_MS = 7_500;
/** How long a practice run's places stay up, before the room goes back to the intro card. */
export const PRACTICED_MS = 8_000;
/** A piece nobody holds rolls, picks and passes by itself, after this long. */
export const AUTO_MS = 1_500;
/** How long the TV gets to show a move before the next thing: a hop a space, plus a moment. */
export const HOP_MS = 380;
/**
 * How long the TV takes to show a slide (`slide` on a move): back down the trail after the
 * summit, a rockslide back along the way, a gust across the map. Longer slides go faster,
 * so the whole trail down the mountain is about 2 seconds.
 */
export function slideMs(legs: number): number {
  return 500 + 100 * Math.max(1, legs);
}
/** The moment after a move before the next thing (a space's toast, the next turn). */
export const MOVE_REST_MS = 250;
export const SETTLE_MS = 1_400;
export const BONUS_MS = 4_000;
/** How long the TV shows a die tumbling before it lands. */
export const ROLL_SHOW_MS = 1_300;
/** How long the TV shows a bought Box going to its new spot, on a map where it moves. */
export const DELIVER_MS = 3_000;

/** How long the TV takes to show an event: the server waits this long before moving on. */
export function showMs(e: QuestEvent): number {
  switch (e.t) {
    case 'roll':
      return ROLL_SHOW_MS;
    case 'move':
      return (e.slide ? slideMs(e.path.length - 1) : (e.path.length - 1) * HOP_MS) + MOVE_REST_MS;
    case 'box':
      // A Box bought gets the whole moment on the TV (BoxBought, about 5 s); one let go, a moment.
      return e.bought ? 5_200 : e.skipped ? SETTLE_MS : 2_400;
    case 'deliver':
      // The Box sails, or beams, to its new spot.
      return DELIVER_MS;
    case 'duel':
      // A Shield turning one down gets the whole TV (ShieldCard).
      return e.outcome === 'shield' ? 3_600 : 2_400;
    case 'surprise':
      return 2_400;
    default:
      return SETTLE_MS;
  }
}

export const ROUNDS = [6, 10, 15] as const;
export type Rounds = (typeof ROUNDS)[number];
/** The most people on a team, for each Teams setting. */
export const TEAM_SIZES = { solo: 1, pairs: 2, threes: 3 } as const;
export type Teams = keyof typeof TEAM_SIZES;

export interface QuestSettings {
  map: MapId;
  rounds: Rounds;
  teams: Teams;
  /** Three Bonus Boxes at the end. */
  bonus: boolean;
}

export const DEFAULT_SETTINGS: QuestSettings = { map: 'mountain', rounds: 10, teams: 'solo', bonus: false };

export function parseSettings(raw: unknown): QuestSettings | null {
  const s = raw as Partial<QuestSettings> | null;
  if (!s || typeof s !== 'object') return null;
  if (!(s.map! in MAPS) || !ROUNDS.includes(s.rounds as Rounds) || !(s.teams! in TEAM_SIZES) || typeof s.bonus !== 'boolean') return null;
  // Anything else is left out: settings saved when The Library was a setting (`mode:
  // 'library'`) read as the full Quest's, the rest kept.
  return { map: s.map!, rounds: s.rounds as Rounds, teams: s.teams!, bonus: s.bonus };
}

/** The Library is open (any minigame on its own), not the full Quest or its pick step. */
export const isLibrary = (d: QuestData) => !!d.library;

// ---------- The data ----------

export interface Person {
  name: string;
  picture: string | null;
}

export interface Piece {
  /** Seat keys, in rolling order; the first made the team. None: nobody's left on it, and it plays itself. */
  players: string[];
  /** The team's piece and color: picked at the start (null until then), none shared. */
  token: TokenId | null;
  color: ColorId | null;
  /** Whose turn it is to roll, in `players`. */
  roller: number;
  at: number;
  marbles: number;
  boxes: number;
  items: PowerUpId[];
  /** For Bonus Boxes: minigames won, marbles found on the map, duels won. */
  won: number;
  found: number;
  duels: number;
}

export const SURPRISES = ['shower', 'treasure', 'rockslide', 'gust', 'gift'] as const;
export type Surprise = (typeof SURPRISES)[number];
export type Stakes = 'marbles' | 'box';

/** What happened, for the TV to show in order. `n` counts up, so a page plays each once. */
export type QuestEvent = { n: number; piece: number } & (
  | { t: 'roll'; die: DieKind; roll: number[] }
  /**
   * The spaces a piece passes, in order. A walk hops one space at a time (each a step on,
   * `next`); a `slide` glides the whole way in one go, back down the trail (after the
   * summit, a rockslide), or `blown` straight there through the air (a gust).
   */
  | { t: 'move'; path: number[]; slide?: true; blown?: true }
  | { t: 'space'; kind: SpaceKind; marbles: number }
  | { t: 'item'; item: PowerUpId; how: 'found' | 'bought' | 'used' | 'back' | 'full' }
  /** At the Box: bought, or not (`skipped`: they could have, and said no; otherwise they hadn't the marbles). */
  | { t: 'box'; bought: boolean; skipped?: true }
  /** A bought Box goes to another spot (a map where it moves). */
  | { t: 'deliver'; from: number; to: number }
  | { t: 'surprise'; card: Surprise; other: number | null; marbles: number }
  | { t: 'duel'; other: number; stakes: Stakes; outcome: 'won' | 'lost' | 'tie' | 'shield' | 'passed'; amount: number }
);

export interface Turn {
  piece: number;
  die: DieKind;
  /** The power-up used this turn: one a turn. */
  used: PowerUpId | null;
  rolled: boolean;
  left: number;
  path: number[];
  /** An Extra roll waits after this move. */
  extra: boolean;
  /**
   * The TV shows the whole map, not the goat in close: asked for from a phone on the piece
   * whose turn it is, while it has a choice to make. Missing (games from before) is off, and
   * it goes off by itself when the goat moves on (`decide`, `moved`).
   */
  wide?: boolean;
}

export interface Running {
  id: MinigameId;
  data: unknown;
  players: string[];
  /** A duel's two pieces (challenger first) and what's at stake; null for a round's minigame. */
  duel: { a: number; b: number; stakes: Stakes } | null;
  /** Who's on each side, for a minigame with two (missing for any other). */
  sides?: Sides | null;
}

/**
 * `sides`: the TV shows the pieces taking sides, before the wheel of a round with two sides.
 * `box`: the goat is on the Box's space (passing or landing) with the marbles for it, and its
 * roller buys it or skips. `library` and `results` are The Library's own: the host picks a
 * minigame, and a minigame's places. `practiced`: a practice run's places, before the intro
 * card comes back.
 */
export type Phase = 'pick' | 'round' | 'roll' | 'fork' | 'shop' | 'box' | 'duel' | 'faceoff' | 'moved' | 'sides' | 'wheel' | 'intro' | 'minigame' | 'payout' | 'bonus' | 'over' | 'library' | 'results' | 'practiced';

export interface Bonus {
  title: 'Minigame star' | 'Marble finder' | 'Duelist';
  pieces: number[];
}

export interface QuestData {
  settings: QuestSettings;
  people: Record<string, Person>;
  pieces: Piece[];
  round: number;
  /** This round's turn order (piece indexes) and whose turn it is in it. */
  order: number[];
  turnAt: number;
  turn: Turn | null;
  phase: Phase;
  /** When this phase ends by itself (ms), or null (the pick step and a minigame's intro wait for the host). A minigame keeps its own. */
  until: number | null;
  events: QuestEvent[];
  nextEvent: number;
  /** The first event not yet counted in `showUntil`. */
  mark: number;
  /** When the TV will have shown every event so far (ms): waits start from then. */
  showUntil: number;
  deck: Surprise[];
  /** The round's minigame, picked (`wheel`, `intro`) or running, or a duel. */
  mg: Running | null;
  /** The TV's wheel that lands on the round's pick (`wheel`, shared/quest/wheel.ts). */
  wheel?: Wheel | null;
  /** Who said Ready on the intro card: once everyone playing has, it starts (or when the host taps Start). */
  ready: string[];
  /**
   * The room is practicing the intro's minigame: who started it, or null (missing in games
   * from before). It's the minigame itself, on the phones and the TV (`minigame`, with a run of
   * its own in `mg.data`), then its places (`practiced`), then the intro card again. It pays
   * nothing and the real one rolls its own run. Start and Ready wait for it to end.
   */
  practice?: string | null;
  /** Minigames played, so none comes back until all have. */
  played: MinigameId[];
  /** This round's two sides, by piece, or null in a free-for-all (missing in games from before). */
  split?: Split | null;
  /** The last minigame's places (piece indexes, each list a tie) and marbles. */
  payout: { places: number[][]; earned: number[]; double: boolean } | null;
  /** People not on a team yet: in the pick step, or joined mid-Quest, to place at the next round. */
  waiting: string[];
  /** How many minigames each person has sat out (uneven teams), and who sat out the last one. */
  sat?: Record<string, number>;
  satLast?: string[];
  bonus: Bonus[];
  box: { space: number; price: number };
  /** The Library's last minigame's places, or a practice run's (seat keys, each list a tie). */
  last?: { id: MinigameId; places: string[][]; players: string[]; sides?: Sides } | null;
  /**
   * The Library is open (the host's Go to the Library in the pick step): the pick step's teams
   * and who was waiting, as they were then, for Back to Quest setup. Missing or null: the full
   * Quest, or its pick step.
   */
  library?: { pieces: Piece[]; waiting: string[] } | null;
}

export type QuestMessage =
  | { t: 'use'; item: PowerUpId }
  /** Put back the power-up picked this turn, before rolling. */
  | { t: 'unuse' }
  | { t: 'roll' }
  | { t: 'way'; i: 0 | 1 }
  | { t: 'buy'; item: PowerUpId }
  | { t: 'done' }
  /** At the Box with the marbles for it: buy it, or skip it and walk on. Only the roller decides. */
  | { t: 'box'; buy: boolean }
  | { t: 'duel'; piece: number; stakes: Stakes }
  | { t: 'pass' }
  /** On your turn, while you choose: the TV shows the whole map (`wide`), or goes back in close. */
  | { t: 'look'; wide: boolean }
  | { t: 'ready' }
  /** On the intro card: the room practices its minigame (anyone playing it), or stops (anyone in the game, or the host). */
  | { t: 'practice' }
  | { t: 'endPractice' }
  /** The host starts the round's minigame from its intro card, ready or not. */
  | { t: 'start' }
  | { t: 'skip' }
  | { t: 'mg'; m: unknown }
  // The pick step: make a team, join one, leave it, pick its piece and color, and the host's Start.
  | { t: 'make' }
  | { t: 'join'; team: number; first?: string }
  // The host moves someone: onto the team with `first` on it, a new team of their own, or off any team.
  | { t: 'move'; who: string; to: 'team'; first: string }
  | { t: 'move'; who: string; to: 'new' | 'waiting' }
  | { t: 'leave' }
  | { t: 'token'; token: TokenId }
  | { t: 'color'; color: ColorId }
  // The host changes the settings during the pick step.
  | { t: 'settings'; settings: QuestSettings }
  | { t: 'go' }
  // The host opens The Library from the pick step.
  | { t: 'library' }
  // The Library, the host's: play this minigame (a duel's two named, or two at random; the few
  // against everyone named, or one at random; or in halves, split at random), spin the wheel, the same one again, back to the
  // list, or back to Quest's setup.
  | { t: 'play'; id: MinigameId; two?: [string, string]; few?: string[]; halves?: true }
  | { t: 'spin' }
  | { t: 'again' }
  | { t: 'menu' }
  | { t: 'setup' };

export function parseMessage(raw: unknown): QuestMessage | null {
  const m = raw as Record<string, unknown> | null;
  if (!m || typeof m !== 'object') return null;
  const item = POWER_UP_IDS.includes(m.item as PowerUpId) ? (m.item as PowerUpId) : null;
  switch (m.t) {
    case 'use':
    case 'buy':
      return item ? { t: m.t, item } : null;
    case 'unuse':
      return { t: 'unuse' };
    case 'way':
      return m.i === 0 || m.i === 1 ? { t: 'way', i: m.i } : null;
    case 'box':
      return typeof m.buy === 'boolean' ? { t: 'box', buy: m.buy } : null;
    case 'look':
      return typeof m.wide === 'boolean' ? { t: 'look', wide: m.wide } : null;
    case 'duel':
      return Number.isInteger(m.piece) && (m.stakes === 'marbles' || m.stakes === 'box') ? { t: 'duel', piece: m.piece as number, stakes: m.stakes } : null;
    case 'join':
      if (!Number.isInteger(m.team) || (m.team as number) < 0) return null;
      return typeof m.first === 'string' ? { t: 'join', team: m.team as number, first: m.first } : { t: 'join', team: m.team as number };
    case 'move':
      if (typeof m.who !== 'string') return null;
      if (m.to === 'new' || m.to === 'waiting') return { t: 'move', who: m.who, to: m.to };
      return m.to === 'team' && typeof m.first === 'string' ? { t: 'move', who: m.who, to: 'team', first: m.first } : null;
    case 'token':
      return isToken(m.token) ? { t: 'token', token: m.token } : null;
    case 'color':
      return isColor(m.color) ? { t: 'color', color: m.color } : null;
    case 'settings': {
      const settings = parseSettings(m.settings);
      return settings ? { t: 'settings', settings } : null;
    }
    case 'roll':
    case 'done':
    case 'pass':
    case 'ready':
    case 'practice':
    case 'endPractice':
    case 'start':
    case 'skip':
    case 'make':
    case 'leave':
    case 'go':
      return { t: m.t };
    case 'mg':
      return 'm' in m ? { t: 'mg', m: m.m } : null;
    case 'play': {
      if (typeof m.id !== 'string' || !Object.hasOwn(MINIGAMES, m.id)) return null;
      const id = m.id as MinigameId;
      if (m.few !== undefined) {
        const few = m.few as unknown[];
        const ok = Array.isArray(few) && few.length >= 1 && few.length <= 2 && few.every((k) => typeof k === 'string') && new Set(few).size === few.length;
        return ok ? { t: 'play', id, few: few as string[] } : null;
      }
      if (m.halves === true) return { t: 'play', id, halves: true };
      if (m.two === undefined) return { t: 'play', id };
      const two = m.two as unknown[];
      return Array.isArray(two) && two.length === 2 && two.every((k) => typeof k === 'string') && two[0] !== two[1] ? { t: 'play', id, two: [two[0] as string, two[1] as string] } : null;
    }
    case 'library':
    case 'spin':
    case 'again':
    case 'menu':
    case 'setup':
      return { t: m.t };
    default:
      return null;
  }
}

// ---------- Helpers ----------

/**
 * Saved data as this code reads it: a Quest saved by an older version (still going in its
 * room) may have a piece that's since been taken out (the Box), which becomes its
 * replacement; one from when The Library was a setting (`mode: 'library'`) has that
 * setting, which goes, and if it's open, `library` instead (back to setup finds everyone on
 * their own piece, as it did then); and a minigame that's since been taken out (Dial),
 * which `dropGone` moves past; and one saved while practice was each phone's own, with the
 * room still on the intro card, is just on the intro card. Returns the same object when
 * there's nothing to change.
 */
export function upgrade(d: QuestData): QuestData {
  const { mode, ...settings } = d.settings as QuestSettings & { mode?: unknown };
  if (mode !== undefined) {
    d = { ...d, settings };
    if (mode === 'library' && d.phase !== 'pick' && !d.library) d = { ...d, library: { pieces: d.pieces, waiting: [] } };
  }
  if (!d.pieces.every((p) => p.token === null || isToken(p.token))) {
    d = { ...d, pieces: d.pieces.map((p) => (p.token === null || isToken(p.token) ? p : { ...p, token: tokenNow(p.token) })) };
  }
  if (d.phase === 'intro' && d.practice) d = { ...d, practice: null };
  return dropGone(d);
}

/** A minigame this version still has. */
const isMinigame = (id: string): id is MinigameId => Object.hasOwn(MINIGAMES, id);

/**
 * A minigame that's been taken out of Quest (Dial, which only Tuned In has now) leaves
 * `played`, the wheel and The Library's last results. If it was the one picked or on, the
 * room moves on: in The Library back to the list, and in Quest to the intro card of another
 * minigame for the same lineup (one not played yet first, in the list's order, so every way
 * in reads the same pick). A wheel with it on a slice skips to the intro card.
 */
function dropGone(d: QuestData): QuestData {
  const gone = (id: string) => !isMinigame(id);
  if (!d.played.some(gone) && !(d.mg && gone(d.mg.id)) && !d.wheel?.slices.some(gone) && !(d.last && gone(d.last.id))) return d;
  d = { ...d, played: d.played.filter(isMinigame) };
  if (d.last && gone(d.last.id)) d = d.phase === 'results' ? { ...toLibrary(d), last: null } : { ...d, last: null };
  const mg = d.mg;
  if (mg && gone(mg.id)) {
    if (isLibrary(d)) return toLibrary(d);
    // Only ever a round's minigame (Dial was never a duel): another one that fits, everyone for themselves.
    d = { ...d, split: null };
    const fits = freeForAlls(d, mg.players);
    const pick = fits.find((id) => !d.played.includes(id)) ?? fits[0];
    if (!pick) return { ...d, phase: 'payout', until: 0, wheel: null, mg: null, payout: { places: [], earned: d.pieces.map(() => 0), double: isDouble(d) } };
    const played = d.played.includes(pick) ? d.played : [...d.played, pick];
    return { ...d, phase: 'intro', until: null, wheel: null, ready: [], practice: null, played, mg: { id: pick, data: null, players: mg.players, duel: null } };
  }
  if (d.phase === 'wheel' && d.wheel?.slices.some(gone)) return { ...d, phase: 'intro', until: null, wheel: null };
  return d.wheel?.slices.some(gone) ? { ...d, wheel: null } : d;
}

const mapOf = (d: QuestData): QuestMap => MAPS[d.settings.map];
const nowOf = (ctx: ActivityCtx) => ctx.now.getTime();
const isDouble = (d: QuestData) => d.round > d.settings.rounds - DOUBLE_ROUNDS;

function shuffle<T>(xs: readonly T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function setPiece(d: QuestData, i: number, change: Partial<Piece>): QuestData {
  return { ...d, pieces: d.pieces.map((p, j) => (j === i ? { ...p, ...change } : p)) };
}

/** An event before it's numbered (Omit spread over each kind). */
type NewEvent = QuestEvent extends infer E ? (E extends QuestEvent ? Omit<E, 'n' | 'piece'> : never) : never;

function addEvent(d: QuestData, piece: number, e: NewEvent): QuestData {
  const ev = { ...e, n: d.nextEvent, piece } as QuestEvent;
  // Only the latest few: the TV plays them as they come.
  return { ...d, events: [...d.events, ev].slice(-40), nextEvent: d.nextEvent + 1 };
}

/** The piece a seat plays on, or -1. */
export function pieceOf(d: QuestData, seat: string | null): number {
  return seat === null ? -1 : d.pieces.findIndex((p) => p.players.includes(seat));
}

/** Who rolls for a piece this turn, or null for a piece nobody holds. */
export const rollerOf = (p: Piece): string | null => p.players[p.roller % Math.max(1, p.players.length)] ?? null;

/** Pieces by standing: most Boxes, then most marbles; equal ones share a place. */
export function standings(d: QuestData): number[][] {
  return rankBy(
    d.pieces.map((_, i) => i),
    (a, b) => {
      const x = d.pieces[a]!;
      const y = d.pieces[b]!;
      return y.boxes - x.boxes || y.marbles - x.marbles;
    },
  );
}

// ---------- Starting ----------

/** A new piece at the start, for these people. */
function newPiece(map: QuestMap, players: string[], extra: Partial<Piece> = {}): Piece {
  return { players, token: null, color: null, roller: 0, at: map.start, marbles: 0, boxes: 0, items: [], won: 0, found: 0, duels: 0, ...extra };
}

export function start(players: ActivitySeat[], settings: QuestSettings, ctx: ActivityCtx): ActivityChange<QuestData> {
  const size = TEAM_SIZES[settings.teams];
  // It opens with whoever is here, the host alone too: the rest join the pick step as they arrive.
  if (players.length < 1) return { error: 'Quest needs someone to play.' };
  if (players.length > MAX_PIECES * size) return { error: `That’s more than ${MAX_PIECES} ${size === 1 ? 'players' : 'teams'}: try ${size === 3 ? 'fewer people' : 'bigger teams'}.` };
  const map = MAPS[settings.map];
  const solo = size === 1;
  const d: QuestData = {
    settings,
    people: Object.fromEntries(players.map((p) => [p.key, { name: p.name, picture: p.picture }])),
    // Solo, everyone is their own team at once; with teams, nobody's on one yet.
    pieces: solo ? players.map((p) => newPiece(map, [p.key])) : [],
    round: 0,
    order: [],
    turnAt: 0,
    turn: null,
    phase: 'pick',
    until: null,
    events: [],
    nextEvent: 1,
    mark: 1,
    showUntil: 0,
    deck: [],
    mg: null,
    ready: [],
    played: [],
    payout: null,
    waiting: solo ? [] : players.map((p) => p.key),
    bonus: [],
    box: { space: map.boxMoves ? farSpot(map, map.start, ctx.rand) : map.boxSpots[0]!, price: BOX_PRICE },
  };
  return { data: d };
}

// ---------- Picking teams, pieces and colors ----------

/** Everyone's on a team, there are two or more, and every team has its piece and color. */
export const allPicked = (d: QuestData) => d.waiting.length === 0 && d.pieces.length >= 2 && d.pieces.every((p) => p.token && p.color);

/** Takes someone off their team in the pick step; a team left with nobody goes. Its next person becomes its maker. */
function offTeam(d: QuestData, seat: string): QuestData {
  const i = pieceOf(d, seat);
  if (i < 0) return d;
  const players = d.pieces[i]!.players.filter((k) => k !== seat);
  if (!players.length) return { ...d, pieces: d.pieces.filter((_, j) => j !== i) };
  return setPiece(d, i, { players });
}

const free = <T extends string>(all: readonly T[], used: (T | null)[]): T[] => all.filter((x) => !used.includes(x));
const pickFrom = <T>(xs: T[], rand: () => number): T | undefined => xs[Math.floor(rand() * xs.length)];

/** `who` makes a team of their own (off any other), unless they're alone on one already. */
function makeTeam(d: QuestData, who: string): ActivityChange<QuestData> {
  const mine = pieceOf(d, who);
  if (mine >= 0 && d.pieces[mine]!.players.length === 1) return { data: d };
  if (d.pieces.length >= MAX_PIECES) return { error: `There are ${MAX_PIECES} teams already. Join one.` };
  d = offTeam(d, who);
  return { data: { ...d, pieces: [...d.pieces, newPiece(mapOf(d), [who])], waiting: d.waiting.filter((k) => k !== who) } };
}

/** `who` joins `target` (off any other team), if it's there and has room. */
function joinTeam(d: QuestData, who: string, target: Piece | undefined): ActivityChange<QuestData> {
  if (!target) return { error: 'That team is gone.' };
  const mine = pieceOf(d, who);
  if (mine >= 0 && d.pieces[mine] === target) return { data: d };
  if (target.players.length >= TEAM_SIZES[d.settings.teams]) return { error: 'That team is full.' };
  d = offTeam(d, who);
  const at = d.pieces.indexOf(target);
  return { data: setPiece({ ...d, waiting: d.waiting.filter((k) => k !== who) }, at, { players: [...target.players, who] }) };
}

/** `who` goes off their team to wait (the team's next person picks for it now). */
function toWaiting(d: QuestData, who: string): QuestData {
  if (pieceOf(d, who) < 0) return d;
  d = offTeam(d, who);
  return { ...d, waiting: [...d.waiting, who] };
}

/**
 * New settings in the pick step. Changing the teams keeps who's together where it can: to
 * solo, each team's maker keeps its piece and everyone else gets one of their own; to
 * smaller teams, a team's last people go back to picking. A new map puts every piece at its
 * start and the Box on its spot.
 */
function newSettings(d: QuestData, settings: QuestSettings, ctx: ActivityCtx): ActivityChange<QuestData> {
  const map = MAPS[settings.map];
  const size = TEAM_SIZES[settings.teams];
  let pieces = d.pieces;
  let waiting = d.waiting;
  if (size === 1) {
    const rest = [...d.pieces.flatMap((p) => p.players.slice(1)), ...d.waiting];
    if (d.pieces.length + rest.length > MAX_PIECES) return { error: `Solo takes ${MAX_PIECES} people at most. Try teams.` };
    pieces = [...d.pieces.map((p) => ({ ...p, players: p.players.slice(0, 1) })), ...rest.map((k) => newPiece(map, [k]))];
    waiting = [];
  } else if (size < TEAM_SIZES[d.settings.teams]) {
    waiting = [...waiting, ...d.pieces.flatMap((p) => p.players.slice(size))];
    pieces = d.pieces.map((p) => ({ ...p, players: p.players.slice(0, size) }));
  }
  if (settings.map !== d.settings.map) {
    pieces = pieces.map((p) => ({ ...p, at: map.start }));
    d = { ...d, box: { space: map.boxMoves ? farSpot(map, map.start, ctx.rand) : map.boxSpots[0]!, price: BOX_PRICE } };
  }
  return { data: { ...d, settings, pieces, waiting } };
}

function applyPick(d: QuestData, seat: string, host: boolean, msg: QuestMessage, ctx: ActivityCtx, tvs?: number): ActivityChange<QuestData> {
  const solo = d.settings.teams === 'solo';
  const mine = pieceOf(d, seat);
  const known = seat in d.people;
  switch (msg.t) {
    case 'make': {
      if (solo) return { error: 'In solo, everyone is their own team.' };
      if (!known) return { error: 'You’re not in this Quest.' };
      const c = makeTeam(d, seat);
      // Nothing changed (already there): nothing to settle.
      if ('error' in c || c.data === d) return c;
      d = c.data;
      break;
    }
    case 'join': {
      if (solo) return { error: 'In solo, everyone is their own team.' };
      if (!known) return { error: 'You’re not in this Quest.' };
      // `first` names the team by a person on it, so a list that shifted since the tap still finds it.
      const want = msg.first;
      const c = joinTeam(d, seat, want === undefined ? d.pieces[msg.team] : d.pieces.find((p) => p.players.includes(want)));
      // Nothing changed (already there): nothing to settle.
      if ('error' in c || c.data === d) return c;
      d = c.data;
      break;
    }
    case 'leave': {
      if (solo) return { error: 'In solo, everyone is their own team.' };
      d = toWaiting(d, seat);
      break;
    }
    case 'move': {
      if (!host) return { error: 'Only the host can move people.' };
      if (solo) return { error: 'In solo, everyone is their own team.' };
      if (!(msg.who in d.people)) return { error: 'They’re not in this Quest.' };
      const want = msg.to === 'team' ? msg.first : null;
      const c =
        msg.to === 'new'
          ? makeTeam(d, msg.who)
          : msg.to === 'waiting'
            ? { data: toWaiting(d, msg.who) }
            : joinTeam(d, msg.who, d.pieces.find((p) => want !== null && p.players.includes(want)));
      // Nothing changed (already there): nothing to settle.
      if ('error' in c || c.data === d) return c;
      d = c.data;
      break;
    }
    case 'token':
    case 'color': {
      if (mine < 0) return { error: 'Make or join a team first.' };
      const p = d.pieces[mine]!;
      if (p.players[0] !== seat) return { error: `${d.people[p.players[0]!]?.name ?? 'Your teammate'} picks your team’s ${msg.t === 'token' ? 'piece' : 'color'}.` };
      if (msg.t === 'token') {
        if (d.pieces.some((q, j) => j !== mine && q.token === msg.token)) return { error: 'That piece is taken.' };
        d = setPiece(d, mine, { token: msg.token });
      } else {
        if (d.pieces.some((q, j) => j !== mine && q.color === msg.color)) return { error: 'That color is taken.' };
        d = setPiece(d, mine, { color: msg.color });
      }
      break;
    }
    case 'settings':
      if (!host) return { error: 'Only the host can change the settings.' };
      return newSettings(d, msg.settings, ctx);
    case 'go':
      if (!host) return { error: 'Only the host can start.' };
      if (d.pieces.flatMap((p) => p.players).length + d.waiting.length < 2) return { error: 'Quest needs at least 2 players.' };
      if (tvs === 0) return { error: 'Quest plays on a TV. Open this party on one first.' };
      return { data: beginGame(d, ctx) };
    case 'library':
      // The Library takes one person; the full Quest needs two.
      if (!host) return { error: 'Only the host can open The Library.' };
      if (d.pieces.flatMap((p) => p.players).length + d.waiting.length < 1) return { error: 'The Library needs someone in it.' };
      if (tvs === 0) return { error: 'The Library plays on a TV. Open this party on one first.' };
      return { data: openLibrary(d, ctx) };
    default:
      return { error: 'Pick your team first.' };
  }
  return { data: d };
}

/**
 * The pick step is over (the host started): anyone not on a team goes on the
 * smallest one with room, or a team of their own (or, with every team made and full, the
 * smallest); there are at least two teams if there are two people; any team without a piece
 * or a color gets a free one. Then round 1.
 */
function beginGame(d: QuestData, ctx: ActivityCtx): QuestData {
  const size = TEAM_SIZES[d.settings.teams];
  const map = mapOf(d);
  for (const key of shuffle(d.waiting, ctx.rand)) {
    if (pieceOf(d, key) >= 0) continue;
    const room = d.pieces.map((p, i) => ({ n: p.players.length, i })).filter((x) => x.n < size);
    const fewest = room.sort((a, b) => a.n - b.n)[0];
    if (fewest) d = setPiece(d, fewest.i, { players: [...d.pieces[fewest.i]!.players, key] });
    else if (d.pieces.length < MAX_PIECES) d = { ...d, pieces: [...d.pieces, newPiece(map, [key])] };
    else {
      const smallest = d.pieces.reduce((best, p, i) => (p.players.length < d.pieces[best]!.players.length ? i : best), 0);
      d = setPiece(d, smallest, { players: [...d.pieces[smallest]!.players, key] });
    }
  }
  d = { ...d, waiting: [] };
  // Everyone on one team: the last of them makes a second.
  if (d.pieces.length === 1 && d.pieces[0]!.players.length > 1) {
    const ps = d.pieces[0]!.players;
    d = { ...d, pieces: [{ ...d.pieces[0]!, players: ps.slice(0, -1) }, newPiece(map, [ps.at(-1)!])] };
  }
  d = fillPicks(d, ctx.rand);
  // Only the people still here.
  const here = new Set(d.pieces.flatMap((p) => p.players));
  d = { ...d, people: Object.fromEntries(Object.entries(d.people).filter(([k]) => here.has(k))) };
  return beginRound(d, ctx);
}

/** Gives every piece without a piece or color a free one. */
function fillPicks(d: QuestData, rand: () => number): QuestData {
  d.pieces.forEach((p, i) => {
    const token = p.token ?? pickFrom(free(TOKEN_IDS, d.pieces.map((q) => q.token)), rand) ?? null;
    const color = p.color ?? pickFrom(free(COLOR_IDS, d.pieces.map((q) => q.color)), rand) ?? null;
    d = setPiece(d, i, { token, color });
  });
  return d;
}

function beginRound(d: QuestData, ctx: ActivityCtx): QuestData {
  d = seatLatecomers({ ...d, round: d.round + 1 }, ctx);
  // Last place goes first: fewest Boxes, then fewest marbles. The first round, in a random order.
  const order =
    d.round === 1
      ? shuffle(
          d.pieces.map((_, i) => i),
          ctx.rand,
        )
      : standings(d).reverse().flatMap((tie) => shuffle(tie, ctx.rand));
  return { ...d, order, turnAt: 0, turn: null, phase: 'round', until: nowOf(ctx) + ROUND_CARD_MS, mg: null, payout: null, split: null };
}

/** Latecomers join the smallest team; solo, they get a new goat with a free piece and color. */
function seatLatecomers(d: QuestData, ctx: ActivityCtx): QuestData {
  for (const key of d.waiting) {
    if (pieceOf(d, key) >= 0) continue;
    if (d.settings.teams !== 'solo') {
      // The team with the fewest people.
      const fewest = d.pieces.reduce((best, p, i) => (p.players.length < d.pieces[best]!.players.length ? i : best), 0);
      d = setPiece(d, fewest, { players: [...d.pieces[fewest]!.players, key] });
    } else if (d.pieces.length < MAX_PIECES) {
      const least = Math.min(...d.pieces.map((p) => p.marbles));
      d = fillPicks({ ...d, pieces: [...d.pieces, newPiece(mapOf(d), [key], { marbles: least })] }, ctx.rand);
    }
  }
  return { ...d, waiting: [] };
}

// ---------- Turns ----------

function startTurn(d: QuestData, ctx: ActivityCtx): QuestData {
  const piece = d.order[d.turnAt]!;
  const p = d.pieces[piece]!;
  return {
    ...d,
    turn: { piece, die: 'plain', used: null, rolled: false, left: 0, path: [p.at], extra: false },
    phase: 'roll',
    until: nowOf(ctx) + (p.players.length ? ROLL_MS : AUTO_MS),
  };
}

function nextTurn(d: QuestData, ctx: ActivityCtx): QuestData {
  const t = d.turn!;
  // An Extra roll: the same piece goes again.
  if (t.extra) {
    const p = d.pieces[t.piece]!;
    return { ...d, turn: { ...t, die: 'plain', rolled: false, left: 0, path: [p.at], extra: false }, phase: 'roll', until: nowOf(ctx) + (p.players.length ? ROLL_MS : AUTO_MS) };
  }
  const p = d.pieces[t.piece]!;
  d = setPiece(d, t.piece, { roller: p.players.length ? (p.roller + 1) % p.players.length : 0 });
  if (d.turnAt + 1 < d.order.length) return startTurn({ ...d, turnAt: d.turnAt + 1 }, ctx);
  return takeSides({ ...d, turn: null }, ctx);
}

function rollDie(die: DieKind, rand: () => number): number[] {
  const d6 = () => 1 + Math.floor(rand() * 6);
  if (die === 'double') return [d6(), d6()];
  if (die === 'steady') return [1 + Math.floor(rand() * 3)];
  if (die === 'gamble') return [rand() < 0.5 ? 0 : 10];
  return [d6()];
}

function roll(d: QuestData, ctx: ActivityCtx): QuestData {
  const t = d.turn!;
  const r = rollDie(t.die, ctx.rand);
  const left = r.reduce((a, b) => a + b, 0);
  d = addEvent(d, t.piece, { t: 'roll', die: t.die, roll: r });
  return advance({ ...d, turn: { ...t, rolled: true, left, path: [d.pieces[t.piece]!.at] } }, ctx);
}

/** The steps taken so far go to the TV as one move. */
function flushMove(d: QuestData): QuestData {
  const t = d.turn!;
  if (t.path.length < 2) return d;
  d = addEvent(d, t.piece, { t: 'move', path: t.path });
  return { ...d, turn: { ...t, path: [t.path.at(-1)!] } };
}

/**
 * Walks the piece on until it needs a choice or its steps run out, then lands. `stepped`:
 * it has just stepped onto the space it's on (a way picked at a fork), so that space's
 * passing counts first.
 */
function advance(d: QuestData, ctx: ActivityCtx, stepped = false): QuestData {
  const map = mapOf(d);
  const now = nowOf(ctx);
  for (;;) {
    if (stepped) {
      const t = d.turn!;
      const p = d.pieces[t.piece]!;
      // The Box's space: the summit (always the end of the climb), or a Box that moves, passed
      // with the marbles for it (landing on it is `land`'s).
      if (p.at === d.box.space) {
        if (!map.boxMoves) return summit(d, ctx);
        if (t.left > 0 && p.marbles >= d.box.price) return offerBox(d, ctx);
      }
      // Passing the Shop stops you to decide (landing on it, too, in `land`).
      if (map.spaces[p.at]!.kind === 'shop' && d.turn!.left > 0 && p.players.length) return decide(flushMove(d), 'shop', DECIDE_MS, now);
    }
    const t = d.turn!;
    const p = d.pieces[t.piece]!;
    if (t.left <= 0) return land(d, ctx);
    const here = map.spaces[p.at]!;
    if (here.next.length > 1) return decide(flushMove(d), 'fork', (p.players.length ? DECIDE_MS : AUTO_MS), now);
    d = step(d, here.next[0]!);
    stepped = true;
  }
}

function step(d: QuestData, to: number): QuestData {
  const t = d.turn!;
  d = setPiece(d, t.piece, { at: to });
  return { ...d, turn: { ...t, left: t.left - 1, path: [...t.path, to] } };
}

/**
 * Another of the map's Box spots for the Box, picked with the dice: one at least `BOX_FAR`
 * steps from `from` if there is one, never `from` itself (unless it's the only one). On a map
 * with `boxAhead`, given where the goats who could buy it next stand (`goats`), it's also at
 * most that many steps ahead of one of them, when such a spot is far enough from `from`.
 */
export function farSpot(map: QuestMap, from: number, rand: () => number, goats: number[] = []): number {
  const apart = stepsFrom(map, from, true);
  const others = map.boxSpots.filter((s) => s !== from);
  let far = others.filter((s) => apart[s]! >= BOX_FAR);
  if (map.boxAhead && goats.length) {
    const aheads = goats.map((g) => stepsFrom(map, g));
    const near = far.filter((s) => aheads.some((a) => a[s]! >= 1 && a[s]! <= map.boxAhead!));
    if (near.length) far = near;
  }
  const pool = far.length ? far : others;
  return pool.length ? pool[Math.floor(rand() * pool.length)]! : from;
}

/**
 * The goat is on the Box's space with the marbles for it: its roller buys it or skips
 * (`{ t: 'box', buy }`), with as long as a fork or the Shop gives, counted from when the TV
 * has shown them getting there. Time's up buys it: Boxes win the game.
 */
function offerBox(d: QuestData, ctx: ActivityCtx): QuestData {
  const p = d.pieces[d.turn!.piece]!;
  return decide(flushMove(d), 'box', p.players.length ? DECIDE_MS : AUTO_MS, nowOf(ctx));
}

/** Can the goat whose turn it is pay for the Box? */
const canBuyBox = (d: QuestData) => d.pieces[d.turn!.piece]!.marbles >= d.box.price;

/** The Box offer answered (or timed out): buy it or let it go, then on as the map says. */
function answerBox(d: QuestData, buy: boolean, ctx: ActivityCtx): QuestData {
  const t = d.turn!;
  const p = d.pieces[t.piece]!;
  const bought = buy && canBuyBox(d);
  if (bought) d = setPiece(d, t.piece, { marbles: p.marbles - d.box.price, boxes: p.boxes + 1 });
  d = addEvent(d, t.piece, bought ? { t: 'box', bought: true } : { t: 'box', bought: false, skipped: true });
  // Goat Mountain: back to the start, bought or not.
  if (!mapOf(d).boxMoves) return slideBack(d, ctx);
  if (bought) d = deliverBox(d, ctx);
  // Passing: walk on with the steps left. Landing: that was the move (its marbles were paid first).
  return d.turn!.left > 0 ? advance(d, ctx) : moved(d, ctx);
}

/** A Box that moves was bought: it goes to another spot. */
function deliverBox(d: QuestData, ctx: ActivityCtx): QuestData {
  const t = d.turn!;
  // Ahead of the other goats who could buy it next, or of the buyer if nobody else can.
  const next = d.pieces.filter((q, i) => i !== t.piece && q.marbles >= d.box.price).map((q) => q.at);
  const to = farSpot(mapOf(d), d.box.space, ctx.rand, next.length ? next : [d.box.space]);
  d = addEvent(d, t.piece, { t: 'deliver', from: d.box.space, to });
  return { ...d, box: { ...d.box, space: to } };
}

/** Landing on a Box space pays, the Box there or not. */
function payBoxSpace(d: QuestData): QuestData {
  const t = d.turn!;
  const p = d.pieces[t.piece]!;
  const kind = mapOf(d).spaces[p.at]!.kind;
  d = setPiece(d, t.piece, { marbles: p.marbles + BOX_SPACE_MARBLES, found: p.found + BOX_SPACE_MARBLES });
  return addEvent(d, t.piece, { t: 'space', kind: kind === 'summit' ? 'summit' : 'boxspot', marbles: BOX_SPACE_MARBLES });
}

/**
 * At the summit, which a climb always ends on: landing there exactly (no steps left) pays
 * `BOX_SPACE_MARBLES` first. Then the Box is offered if they can pay; either way it's back
 * to the start after, and on up the trail with whatever steps are left (a 6 with 4 to go at
 * the summit walks 4 from the start). With none left, the move is over.
 */
function summit(d: QuestData, ctx: ActivityCtx): QuestData {
  d = flushMove(d);
  if (d.turn!.left === 0) d = payBoxSpace(d);
  if (canBuyBox(d)) return offerBox(d, ctx);
  d = addEvent(d, d.turn!.piece, { t: 'box', bought: false });
  return slideBack(d, ctx);
}

/**
 * Back down to the start, in one slide, then on with any steps left, and the space they end
 * on does its thing. Sliding to the start is never a landing on it, so it pays nothing: a
 * goat with no steps left is just back at the start, and its move is over.
 */
function slideBack(d: QuestData, ctx: ActivityCtx): QuestData {
  const t = d.turn!;
  const p = d.pieces[t.piece]!;
  const start = mapOf(d).start;
  d = addEvent(d, t.piece, { t: 'move', path: (wayBetween(mapOf(d), start, p.at) ?? [start, p.at]).reverse(), slide: true });
  d = setPiece(d, t.piece, { at: start });
  d = { ...d, turn: { ...d.turn!, path: [start] } };
  if (d.turn!.left > 0) return advance(d, ctx);
  return moved(d, ctx);
}

/** Landing on Start, walking, pays `START_MARBLES`. */
function payStart(d: QuestData): QuestData {
  const t = d.turn!;
  const p = d.pieces[t.piece]!;
  d = setPiece(d, t.piece, { marbles: p.marbles + START_MARBLES, found: p.found + START_MARBLES });
  return addEvent(d, t.piece, { t: 'space', kind: 'start', marbles: START_MARBLES });
}

/** The steps ran out: the space does its thing. */
function land(d: QuestData, ctx: ActivityCtx): QuestData {
  d = flushMove(d);
  const t = d.turn!;
  const p = d.pieces[t.piece]!;
  const kind = mapOf(d).spaces[p.at]!.kind;
  const now = nowOf(ctx);
  // A Box space (or wherever the Box is, in a game from before the Box spots moved) pays first,
  // then offers the Box if it's here and they can pay for it now.
  if (kind === 'boxspot' || p.at === d.box.space) {
    d = payBoxSpace(d);
    if (p.at !== d.box.space) return moved(d, ctx);
    if (canBuyBox(d)) return offerBox(d, ctx);
    return moved(addEvent(d, t.piece, { t: 'box', bought: false }), ctx);
  }
  switch (kind) {
    case 'marbles':
      d = setPiece(d, t.piece, { marbles: p.marbles + SPACE_MARBLES, found: p.found + SPACE_MARBLES });
      return moved(addEvent(d, t.piece, { t: 'space', kind, marbles: SPACE_MARBLES }), ctx);
    case 'thorns': {
      const lost = Math.min(THORNS, p.marbles);
      d = setPiece(d, t.piece, { marbles: p.marbles - lost });
      return moved(addEvent(d, t.piece, { t: 'space', kind, marbles: -lost }), ctx);
    }
    case 'powerup': {
      const item = POWER_UP_IDS[Math.floor(ctx.rand() * POWER_UP_IDS.length)]!;
      if (p.items.length >= MAX_POWER_UPS) {
        // Full: marbles instead.
        d = setPiece(d, t.piece, { marbles: p.marbles + SPACE_MARBLES, found: p.found + SPACE_MARBLES });
        return moved(addEvent(d, t.piece, { t: 'item', item, how: 'full' }), ctx);
      }
      d = setPiece(d, t.piece, { items: [...p.items, item] });
      return moved(addEvent(d, t.piece, { t: 'item', item, how: 'found' }), ctx);
    }
    case 'shop':
      return p.players.length ? decide(d, 'shop', DECIDE_MS, now) : moved(d, ctx);
    case 'duel':
      return p.players.length && rivals(d, t.piece).length ? decide(d, 'duel', DECIDE_MS, now) : moved(d, ctx);
    case 'surprise':
      return surprise(d, ctx);
    case 'start':
      return moved(payStart(d), ctx);
    default:
      return moved(d, ctx);
  }
}

/** Counts the events since the last count into when the TV will have shown them all. */
function caughtUp(d: QuestData, now: number): QuestData {
  const ms = d.events.filter((e) => e.n >= d.mark).reduce((sum, e) => sum + showMs(e), 0);
  return { ...d, showUntil: Math.max(d.showUntil, now) + ms, mark: d.nextEvent };
}

/** Moving on: the TV goes back in close if it was showing the whole map. */
const closeIn = (d: QuestData): QuestData => (d.turn?.wide ? { ...d, turn: { ...d.turn, wide: false } } : d);

/** Someone has a choice to make: `ms` to make it, counted from when the TV has shown how they got here. */
function decide(d: QuestData, phase: 'fork' | 'shop' | 'box' | 'duel', ms: number, now: number): QuestData {
  d = caughtUp(closeIn(d), now);
  return { ...d, phase, until: d.showUntil + ms };
}

/** The move is done: the TV gets time to show it all, then the next turn. */
function moved(d: QuestData, ctx: ActivityCtx): QuestData {
  d = caughtUp(closeIn(d), nowOf(ctx));
  return { ...d, phase: 'moved', until: d.showUntil + 600 };
}

function surprise(d: QuestData, ctx: ActivityCtx): QuestData {
  let deck = d.deck.length ? d.deck : shuffle([...SURPRISES, ...SURPRISES], ctx.rand);
  const card = deck[0]!;
  deck = deck.slice(1);
  d = { ...d, deck };
  const me = d.turn!.piece;
  const p = d.pieces[me]!;
  const others = d.pieces.map((_, i) => i).filter((i) => i !== me);
  switch (card) {
    case 'shower':
      d = { ...d, pieces: d.pieces.map((q) => ({ ...q, marbles: q.marbles + 2 })) };
      d = setPiece(d, me, { found: d.pieces[me]!.found + 2 });
      return moved(addEvent(d, me, { t: 'surprise', card, other: null, marbles: 2 }), ctx);
    case 'treasure':
      d = setPiece(d, me, { marbles: p.marbles + 5, found: p.found + 5 });
      return moved(addEvent(d, me, { t: 'surprise', card, other: null, marbles: 5 }), ctx);
    case 'rockslide': {
      // Back 3 spaces; where two ways meet, down either at random (on a loop, back past the start too).
      const map = mapOf(d);
      let at = p.at;
      const path = [at];
      for (let i = 0; i < 3; i++) {
        const back = map.spaces.filter((s) => s.next.includes(at));
        if (!back.length) break;
        at = back[back.length > 1 ? Math.floor(ctx.rand() * back.length) : 0]!.id;
        path.push(at);
      }
      d = addEvent(d, me, { t: 'surprise', card, other: null, marbles: 0 });
      d = setPiece(d, me, { at });
      // Back along the way it came, in one slide.
      if (at !== p.at) d = addEvent(d, me, { t: 'move', path, slide: true });
      return moved(d, ctx);
    }
    case 'gust': {
      if (!others.length) return moved(d, ctx);
      const o = others[Math.floor(ctx.rand() * others.length)]!;
      const there = d.pieces[o]!.at;
      d = addEvent(d, me, { t: 'surprise', card, other: o, marbles: 0 });
      d = setPiece(setPiece(d, o, { at: p.at }), me, { at: there });
      d = addEvent(addEvent(d, me, { t: 'move', path: [p.at, there], slide: true, blown: true }), o, { t: 'move', path: [there, p.at], slide: true, blown: true });
      return moved(d, ctx);
    }
    case 'gift': {
      // To whoever has the fewest marbles, besides you.
      if (!others.length) return moved(d, ctx);
      const o = others.reduce((a, b) => (d.pieces[b]!.marbles < d.pieces[a]!.marbles ? b : a));
      const amount = Math.min(5, p.marbles);
      d = setPiece(setPiece(d, me, { marbles: p.marbles - amount }), o, { marbles: d.pieces[o]!.marbles + amount });
      return moved(addEvent(d, me, { t: 'surprise', card, other: o, marbles: amount }), ctx);
    }
  }
}

/** Pieces a piece can duel: someone's on them. */
function rivals(d: QuestData, piece: number): number[] {
  return d.pieces.map((p, i) => (i !== piece && p.players.length ? i : -1)).filter((i) => i >= 0);
}

function useItem(d: QuestData, item: PowerUpId): ActivityChange<QuestData> {
  const t = d.turn!;
  const p = d.pieces[t.piece]!;
  if (t.rolled) return { error: 'Use a power-up before you roll.' };
  if (t.used) return { error: 'One power-up a turn.' };
  if (item === 'shield') return { error: 'A Shield works by itself when someone duels you.' };
  const at = p.items.indexOf(item);
  if (at < 0) return { error: 'You don’t have that one.' };
  d = setPiece(d, t.piece, { items: p.items.filter((_, i) => i !== at) });
  d = addEvent(d, t.piece, { t: 'item', item, how: 'used' });
  const turn: Turn = item === 'extra' ? { ...t, used: item, extra: true } : { ...t, used: item, die: item };
  return { data: { ...d, turn } };
}

/** Whether the power-up picked this turn can still go back: picked, and not rolled with yet. */
export function canPutBack(t: Turn): boolean {
  if (!t.used || t.rolled) return false;
  return t.used === 'extra' ? t.extra : t.die === t.used;
}

/** Changed your mind: the power-up goes back in your pocket and the plain die comes back. */
function unuseItem(d: QuestData): ActivityChange<QuestData> {
  const t = d.turn!;
  if (!canPutBack(t)) return { error: t.used ? 'It’s too late to put it back.' : 'You haven’t picked one.' };
  const item = t.used!;
  const p = d.pieces[t.piece]!;
  d = setPiece(d, t.piece, { items: [...p.items, item] });
  d = addEvent(d, t.piece, { t: 'item', item, how: 'back' });
  const turn: Turn = item === 'extra' ? { ...t, used: null, extra: false } : { ...t, used: null, die: 'plain' };
  return { data: { ...d, turn } };
}

function buy(d: QuestData, item: PowerUpId): ActivityChange<QuestData> {
  const t = d.turn!;
  const p = d.pieces[t.piece]!;
  const price = SHOP_PRICES[item];
  if (p.items.length >= MAX_POWER_UPS) return { error: `You can carry ${MAX_POWER_UPS}.` };
  if (p.marbles < price) return { error: 'Not enough marbles.' };
  d = setPiece(d, t.piece, { marbles: p.marbles - price, items: [...p.items, item] });
  return { data: addEvent(d, t.piece, { t: 'item', item, how: 'bought' }) };
}

/** Done shopping: carry on walking, or the turn's over. */
function leaveShop(d: QuestData, ctx: ActivityCtx): QuestData {
  return d.turn!.left > 0 ? advance(d, ctx) : moved(d, ctx);
}

function challenge(d: QuestData, other: number, stakes: Stakes, ctx: ActivityCtx): ActivityChange<QuestData> {
  const me = d.turn!.piece;
  if (!rivals(d, me).includes(other)) return { error: 'Pick someone else to duel.' };
  if (stakes === 'box' && (d.pieces[me]!.boxes < 1 || d.pieces[other]!.boxes < 1)) return { error: 'You both need a Box to duel for one.' };
  const o = d.pieces[other]!;
  const shield = o.items.indexOf('shield');
  if (shield >= 0) {
    d = setPiece(d, other, { items: o.items.filter((_, i) => i !== shield) });
    return { data: moved(addEvent(d, me, { t: 'duel', other, stakes, outcome: 'shield', amount: 0 }), ctx) };
  }
  // The face-off: the TV shows who's fighting for what, then its wheel spins to the duel's minigame.
  const game = duelGame(ctx)!;
  d = caughtUp(d, nowOf(ctx));
  return { data: { ...d, phase: 'faceoff', until: d.showUntil + FACEOFF_MS, mg: { id: game, data: null, players: [], duel: { a: me, b: other, stakes } } } };
}

/**
 * The face-off is over, or the host skipped its minigame (`not`, for another one): the wheel
 * spins to the duel's minigame, then its intro card, as for a round's. It's off if either
 * goat has nobody left.
 */
function duelWheel(d: QuestData, ctx: ActivityCtx, not?: MinigameId): QuestData {
  d = duelLineup(d, ctx);
  const mg = d.mg;
  if (!mg) return d;
  const id = not ? (duelGame(ctx, not) ?? mg.id) : mg.id;
  return toWheel(d, { ...mg, id, data: null }, DUEL_GAMES, !!not, ctx);
}

/**
 * A duel's two: each goat's roller. Whoever's in it stays; if they've left, their goat's
 * roller now takes over, and with nobody left on it the duel is off and the turn's over.
 */
function duelLineup(d: QuestData, ctx: ActivityCtx): QuestData {
  const mg = d.mg!;
  const { a, b, stakes } = mg.duel!;
  const [ka, kb] = [a, b].map((i) => mg.players.find((k) => pieceOf(d, k) === i) ?? rollerOf(d.pieces[i]!));
  if (!ka || !kb) return moved(addEvent({ ...d, mg: null, wheel: null, ready: [], practice: null }, a, { t: 'duel', other: b, stakes, outcome: 'passed', amount: 0 }), ctx);
  return { ...d, mg: { ...mg, players: [ka, kb] } };
}

/** The minigames a duel can be. */
const DUEL_GAMES = MINIGAME_IDS.filter((id) => MINIGAMES[id].duel);

/** One of them at random, other than `not`. */
function duelGame(ctx: ActivityCtx, not?: MinigameId): MinigameId | undefined {
  const ids = DUEL_GAMES.filter((id) => id !== not);
  return ids[Math.floor(ctx.rand() * ids.length)];
}

// ---------- Minigames ----------

const everyone = (d: QuestData) => d.pieces.flatMap((p) => p.players);

/** The fewest people on a team that still has anyone: how many each team plays a minigame with. */
const evenSize = (d: QuestData) => Math.min(...d.pieces.map((p) => p.players.length).filter((n) => n > 0));

/** `keys` has the same number from every team that has anyone (the fewest on one), and nobody gone. */
function evenLineup(d: QuestData, keys: string[]): boolean {
  if (!keys.every((k) => pieceOf(d, k) >= 0)) return false;
  const n = evenSize(d);
  return d.pieces.every((p) => !p.players.length || p.players.filter((k) => keys.includes(k)).length === n);
}

/**
 * Who plays the round's minigame. Solo and even teams: everyone. Uneven teams play with as
 * many each as the smallest team has, and the extras on bigger teams sit it out: whoever sat
 * out the last one plays if anyone else can sit out, then whoever has sat out least, ties at
 * random.
 */
export function lineup(d: QuestData, rand: () => number): string[] {
  if (d.settings.teams === 'solo') return everyone(d);
  const n = evenSize(d);
  const sat = d.sat ?? {};
  const last = d.satLast ?? [];
  return d.pieces.flatMap((p) => {
    if (p.players.length <= n) return p.players;
    const order = shuffle(p.players, rand).sort((x, y) => Number(last.includes(x)) - Number(last.includes(y)) || (sat[x] ?? 0) - (sat[y] ?? 0));
    const out = order.slice(0, p.players.length - n);
    return p.players.filter((k) => !out.includes(k));
  });
}

/**
 * The round's minigame's lineup, kept if it's still even (someone may have left), else picked
 * again. With two sides, one that's lost too many people to play goes to a free-for-all: the
 * wheel spins again. A duel's two are kept up the same way, and it's off if a goat has nobody left.
 */
function relineup(d: QuestData, ctx: ActivityCtx): QuestData {
  const mg = d.mg;
  if (!mg) return d;
  if (mg.duel) return duelLineup(d, ctx);
  const keep = mg.players.filter((k) => pieceOf(d, k) >= 0);
  const players = evenLineup(d, keep) ? keep : lineup(d, ctx.rand);
  if (!mg.sides) return { ...d, mg: { ...mg, players } };
  const sides = sidesOf(d, players);
  if (!sides || !sidesFit(mg.id, sides)) return pickMinigame({ ...d, split: null, played: d.played.filter((id) => id !== mg.id) }, ctx, mg.id);
  return { ...d, mg: { ...mg, players, sides } };
}

// ---------- Two sides ----------
//
// Some rounds, the spaces the pieces end their turns on split them into two sides
// (shared/quest/sides.ts). Half are a free-for-all whatever the spaces say. Minigames with
// sides go round like the others: none again till the rest that fit have been played. One that
// people also play one on one in a duel (`Minigame.halves`) is a round's only in halves, unless
// there are just two pieces, which never split: then it's one against one, or team against team.

/** A minigame as it's played: with sides, one that's also a free-for-all is its `halves`. */
export const gameFor = (id: MinigameId, sided: boolean): Minigame => (sided && MINIGAMES[id].halves) || MINIGAMES[id];
const runningGame = (mg: Running) => gameFor(mg.id, !!mg.sides);

/** The two teams left, one against the other, for a minigame played one on one: so nobody's paired with their own teammate. */
function versus(d: QuestData, players: string[]): Split {
  const first = pieceOf(d, players[0]!);
  return {
    shape: 'half',
    from: d.pieces.map(() => 'green'),
    color: d.pieces.map((_, i) => (!players.some((k) => pieceOf(d, k) === i) ? null : i === first ? 'red' : 'blue')),
    a: 'red',
  };
}

/** Every minigame that can be a round's free-for-all for these players: with three pieces or more, not the ones played one on one. */
function freeForAlls(d: QuestData, players: string[]): MinigameId[] {
  const pieces = new Set(players.map((k) => pieceOf(d, k))).size;
  return MINIGAME_IDS.filter((id) => {
    const g = MINIGAMES[id];
    return g.round && !(g.halves && pieces > 2) && players.length >= g.players.min && players.length <= g.players.max;
  });
}

/** This round's sides among these players: a piece's people are all on its side. Null without a split. */
function sidesOf(d: QuestData, players: string[]): Sides | null {
  const split = d.split;
  if (!split) return null;
  const on = (a: boolean) => players.filter((k) => {
    const c = split.color[pieceOf(d, k)];
    return !!c && (c === split.a) === a;
  });
  return { shape: split.shape, a: on(true), b: on(false) };
}

/** Enough people, and someone on both sides; a few are fewer than everyone else, even once some have left. */
function sidesFit(id: MinigameId, s: Sides): boolean {
  const g = gameFor(id, true);
  const n = s.a.length + s.b.length;
  if (s.shape === 'few' && s.a.length >= s.b.length) return false;
  return g.sides?.shape === s.shape && s.a.length > 0 && s.b.length > 0 && n >= g.players.min && n <= g.players.max;
}

/** The minigames for these sides. */
const sidedFor = (s: Sides) => MINIGAME_IDS.filter((id) => sidesFit(id, s));
/** The sides there are minigames for. */
const shapesPlayed = () => [...new Set(MINIGAME_IDS.flatMap((id) => gameFor(id, true).sides?.shape ?? []))];

/** Everyone's turn is over: the pieces take sides, if this round has them, then the minigame. */
function takeSides(d: QuestData, ctx: ActivityCtx): QuestData {
  if (ctx.rand() < FREE_FOR_ALL) return pickMinigame({ ...d, split: null }, ctx);
  const split = splitUp(
    d.pieces.map((p) => (p.players.length ? mapOf(d).spaces[p.at]!.kind : null)),
    shapesPlayed(),
    ctx.rand,
  );
  const next = { ...d, split };
  const sides = split && sidesOf(next, lineup(next, () => 0));
  if (sides && sidedFor(sides).length) return { ...next, phase: 'sides', until: nowOf(ctx) + SIDES_MS, mg: null };
  return pickMinigame({ ...d, split: null }, ctx);
}

/** Everyone in the intro's lineup has said Ready (a piece nobody's left on has nobody in it). */
const allReady = (d: QuestData) => (d.mg?.players ?? everyone(d)).every((k) => d.ready.includes(k));

/**
 * Picks the round's minigame, then the TV's wheel spins to it (`wheel`) before its intro
 * card. Phones don't hear which until the wheel lands. `not`: the one the host skipped,
 * and the wheel spins again, shorter.
 */
function pickMinigame(d: QuestData, ctx: ActivityCtx, not?: MinigameId): QuestData {
  const players = lineup(d, ctx.rand);
  const n = players.length;
  // Two pieces never take sides over the spaces: any split they have is the last pick's (`versus`).
  if (d.split && new Set(players.map((k) => pieceOf(d, k))).size <= 2) d = { ...d, split: null };
  const sides = sidesOf(d, players);
  if (sides) {
    // Two sides: one of theirs, unplayed first. None (skipped, or someone went): a free-for-all.
    const fits = sidedFor(sides);
    const others = fits.filter((id) => id !== not);
    const fresh = others.filter((id) => !d.played.includes(id));
    const pool = fresh.length ? fresh : others;
    const pick = pool[Math.floor(ctx.rand() * pool.length)];
    if (!pick) return pickMinigame({ ...d, split: null }, ctx, not);
    // All that fit played: those start over, everything else's round untouched.
    const played = fresh.length ? [...d.played, pick] : [...d.played.filter((id) => !fits.includes(id)), pick];
    return toWheel({ ...d, played }, { id: pick, data: null, players, duel: null, sides }, fits, !!not, ctx);
  }
  // Two at least, as always in Quest: a minigame that one person can play is for The Library.
  const fits = n >= ROUND_LEAST ? freeForAlls(d, players) : [];
  const fresh = fits.filter((id) => !d.played.includes(id) && id !== not);
  const pool = fresh.length ? fresh : fits.filter((id) => id !== not);
  const pick = (pool.length ? pool : fits)[Math.floor(ctx.rand() * (pool.length || fits.length))];
  if (!pick) return endRound(d, ctx, null);
  // Starting over leaves the minigames with sides as they were: they go round on their own.
  const played = fresh.length ? [...d.played, pick] : [...d.played.filter((id) => !fits.includes(id)), pick];
  if (MINIGAMES[pick].halves && n > 2) {
    const next = { ...d, played, split: versus(d, players) };
    const teams = sidesOf(next, players)!;
    if (sidesFit(pick, teams)) return toWheel(next, { id: pick, data: null, players, duel: null, sides: teams }, fits, !!not, ctx);
  }
  return toWheel({ ...d, played }, { id: pick, data: null, players, duel: null }, fits, !!not, ctx);
}

/** The TV's wheel spins to this one, among those that fit. */
function toWheel(d: QuestData, mg: Running, fits: MinigameId[], again: boolean, ctx: ActivityCtx): QuestData {
  const wheel = makeWheel({ pick: mg.id, fits, round: d.round, at: nowOf(ctx), again });
  return { ...d, phase: 'wheel', until: nowOf(ctx) + wheel.ms, wheel, ready: [], practice: null, mg };
}

function startMinigame(d: QuestData, ctx: ActivityCtx): QuestData {
  if (isLibrary(d)) {
    // Everyone here now (or the duel's two); one that no longer fits goes back to the list.
    d = libraryLineup(d, ctx);
    const mg = d.mg;
    if (!mg || d.phase === 'library') return d;
    const data = runningGame(mg).start(
      mg.players.map((k) => ({ key: k, ...d.people[k]! })),
      ctx,
      mg.sides ?? undefined,
    );
    return { ...d, phase: 'minigame', until: null, wheel: null, practice: null, mg: { ...mg, data } };
  }
  d = relineup(d, ctx);
  // Its sides fell through (someone left): the wheel is spinning for another. Or a duel is off.
  if (d.phase !== 'intro') return d;
  const mg = d.mg!;
  const players = mg.players;
  if (!mg.duel) {
    // Who sits this one out, counted so it goes round fairly (watching a duel isn't sitting out).
    const out = everyone(d).filter((k) => !players.includes(k));
    const sat = { ...(d.sat ?? {}) };
    for (const k of out) sat[k] = (sat[k] ?? 0) + 1;
    d = { ...d, sat, satLast: out };
  }
  const data = runningGame(mg).start(
    players.map((k) => ({ key: k, ...d.people[k]! })),
    ctx,
    mg.sides ?? undefined,
  );
  return { ...d, phase: 'minigame', until: null, wheel: null, practice: null, mg: { ...mg, data, players } };
}

/** After every change to a running minigame: if it's over, pay out (in The Library, just its places). */
function checkMinigame(d: QuestData, ctx: ActivityCtx): QuestData {
  const mg = d.mg;
  if (d.phase !== 'minigame' || !mg) return d;
  const result = runningGame(mg).result(mg.data);
  if (!result) return d;
  if (d.practice) return practiceOver(d, result, ctx);
  if (isLibrary(d)) return libraryResults(d, result);
  return mg.duel ? endDuel(d, result, ctx) : endRound(d, ctx, result);
}

function endDuel(d: QuestData, result: Result, ctx: ActivityCtx): QuestData {
  const { a, b, stakes } = d.mg!.duel!;
  const first = placesOf(result, d.mg!.players)[0] ?? [];
  // By the winner's piece: `players` has only one left if the other has gone.
  const won = first.length === 1 ? pieceOf(d, first[0]!) : -1;
  const winner = won === a || won === b ? won : null;
  d = { ...d, mg: null };
  if (winner === null) return moved(addEvent(d, a, { t: 'duel', other: b, stakes, outcome: 'tie', amount: 0 }), ctx);
  const loser = winner === a ? b : a;
  const w = d.pieces[winner]!;
  const l = d.pieces[loser]!;
  const amount = stakes === 'box' ? Math.min(1, l.boxes) : Math.min(DUEL_MARBLES, l.marbles);
  d =
    stakes === 'box'
      ? setPiece(setPiece(d, loser, { boxes: l.boxes - amount }), winner, { boxes: w.boxes + amount, duels: w.duels + 1 })
      : setPiece(setPiece(d, loser, { marbles: l.marbles - amount }), winner, { marbles: w.marbles + amount, duels: w.duels + 1 });
  return moved(addEvent(d, a, { t: 'duel', other: b, stakes, outcome: winner === a ? 'won' : 'lost', amount }), ctx);
}

/** The round's minigame is over (or none fit): pay each piece by its best player's place. */
function endRound(d: QuestData, ctx: ActivityCtx, result: Result | null): QuestData {
  const double = isDouble(d);
  if (result && d.mg?.sides && d.split) return paySides(d, ctx, result, d.split);
  if (!result) return { ...d, phase: 'payout', until: nowOf(ctx) + PAYOUT_MS, mg: null, payout: { places: [], earned: d.pieces.map(() => 0), double } };
  const places = placesOf(result, d.mg!.players);
  const placeOf = (k: string) => {
    const i = places.findIndex((tie) => tie.includes(k));
    return i < 0 ? Infinity : i;
  };
  const best = d.pieces.map((p) => Math.min(Infinity, ...p.players.map(placeOf)));
  const ranked = rankBy(
    d.pieces.map((_, i) => i),
    (x, y) => (best[x] === best[y] ? 0 : best[x]! < best[y]! ? -1 : 1),
  );
  const earned = d.pieces.map(() => 0);
  let pos = 0;
  for (const tie of ranked) {
    for (const i of tie) if (best[i]! < Infinity) earned[i] = (PAYOUT[pos] ?? PAYOUT_REST) * (double ? 2 : 1);
    pos += tie.length;
  }
  d = { ...d, pieces: d.pieces.map((p, i) => ({ ...p, marbles: p.marbles + earned[i]!, won: p.won + (ranked[0]!.includes(i) && best[i]! < Infinity ? 1 : 0) })) };
  return { ...d, phase: 'payout', until: nowOf(ctx) + PAYOUT_MS, mg: null, payout: { places: ranked, earned, double } };
}

/** Two sides: every piece on the winning side wins the same, and the other side a little (SIDE_PAYOUT), and any marbles its players earned on their own (`bonus`). */
function paySides(d: QuestData, ctx: ActivityCtx, result: Result & { side?: 'a' | 'b'; bonus?: Record<string, number> }, split: Split): QuestData {
  const double = isDouble(d);
  const { a, b } = d.mg!.sides!;
  const aWon = result.side ? result.side === 'a' : result.winners.some((k) => a.includes(k)) || (!result.winners.some((k) => b.includes(k)) && !b.length);
  const pay = SIDE_PAYOUT[split.shape];
  // A piece whose people all left mid-minigame gets nothing, like in any other.
  const at = (won: boolean) => d.pieces.flatMap((p, i) => (p.players.length && split.color[i] && (split.color[i] === split.a) === (won === aWon) ? [i] : []));
  const [first, rest] = [at(true), at(false)];
  const own = (i: number) => d.pieces[i]!.players.reduce((n, k) => n + Math.max(0, Math.min(20, Math.floor(result.bonus?.[k] ?? 0))), 0);
  const earned = d.pieces.map((_, i) => (first.includes(i) ? (aWon ? pay.a : pay.b) + own(i) : rest.includes(i) ? pay.lost + own(i) : 0) * (double ? 2 : 1));
  const none = d.pieces.flatMap((_, i) => (first.includes(i) || rest.includes(i) ? [] : [i]));
  const pieces = d.pieces.map((p, i) => ({ ...p, marbles: p.marbles + earned[i]!, won: p.won + (first.includes(i) ? 1 : 0) }));
  return { ...d, pieces, phase: 'payout', until: nowOf(ctx) + PAYOUT_MS, mg: null, payout: { places: [first, rest, none].filter((tie) => tie.length), earned, double } };
}

function afterPayout(d: QuestData, ctx: ActivityCtx): QuestData {
  if (d.round < d.settings.rounds) return beginRound(d, ctx);
  if (!d.settings.bonus) return { ...d, phase: 'over', until: null };
  const award = (title: Bonus['title'], of: (p: Piece) => number): Bonus | null => {
    const top = Math.max(...d.pieces.map(of));
    return top > 0 ? { title, pieces: d.pieces.map((p, i) => (of(p) === top ? i : -1)).filter((i) => i >= 0) } : null;
  };
  const bonus = [award('Minigame star', (p) => p.won), award('Marble finder', (p) => p.found), award('Duelist', (p) => p.duels)].filter((b): b is Bonus => !!b);
  const pieces = d.pieces.map((p, i) => ({ ...p, boxes: p.boxes + bonus.filter((b) => b.pieces.includes(i)).length }));
  return { ...d, pieces, bonus, phase: 'bonus', until: nowOf(ctx) + BONUS_MS * (bonus.length + 1) };
}

// ---------- The Library ----------
//
// Any minigame on its own, to try it or practice (docs/quest.md, "The Library"): the host
// picks one from the list, or spins the wheel, and it plays as in Quest (its intro card,
// Practice, the minigame), then its places, then Play again or Pick another. No board, no
// dice, Shop or Box, no marbles, and nothing counts toward the party's wins. One person is
// enough. Everyone is their own piece (for the color round their picture); people come and go
// between minigames.

/** The fewest a round's minigame takes in the full Quest. */
export const ROUND_LEAST = 2;

/**
 * Why a minigame can't be played in The Library with this many people, or null when it can.
 * `halves`: half against half, for one that can be (`canHalve`).
 * A round's minigame is everyone at once; one that's only a duel is two of them, picked.
 */
export function libraryFit(id: MinigameId, n: number, halves = false): string | null {
  const g = gameFor(id, halves);
  if (halves && n < HALVES_FROM) return `Two sides need ${HALVES_FROM} or more players`;
  if (!g.round && !g.sides) return n < 2 ? 'A duel: it needs 2 players' : null;
  if (n < g.players.min) return `Needs ${g.players.min} or more players`;
  if (n > g.players.max) return `Takes ${g.players.max} at most`;
  return null;
}

/** Whether a minigame the free-for-alls have can be played half against half too. */
export const canHalve = (id: MinigameId): boolean => !!MINIGAMES[id].halves;

/** Every minigame that can be played with this many, in the list's order. */
export const libraryFits = (n: number): MinigameId[] => MINIGAME_IDS.filter((id) => libraryFit(id, n) === null);

/**
 * The host opened The Library from the pick step: everyone's their own piece (free picks for
 * anyone who didn't), then the list. The pick step's teams are kept in `library` for Back to
 * Quest setup.
 */
function openLibrary(d: QuestData, ctx: ActivityCtx): QuestData {
  const map = mapOf(d);
  const setup = { pieces: d.pieces, waiting: d.waiting };
  const everyoneIn = [...d.pieces.flatMap((p) => p.players), ...d.waiting];
  const kept = d.pieces.filter((p) => p.players.length).map((p) => ({ ...p, players: p.players.slice(0, 1) }));
  const mine = new Set(kept.map((p) => p.players[0]));
  const more = everyoneIn.filter((k) => !mine.has(k)).slice(0, Math.max(0, MAX_PIECES - kept.length));
  d = fillPicks({ ...d, pieces: [...kept, ...more.map((k) => newPiece(map, [k]))], waiting: [] }, ctx.rand);
  return toLibrary({ ...d, round: 0, played: [], library: setup });
}

/**
 * Back to Quest's pick step from The Library: the teams, pieces and colors as they were when
 * it opened (anyone who's left since is off theirs), and anyone who joined in The Library
 * picks like a newcomer (solo, a piece of their own; with teams, not on one yet).
 */
function closeLibrary(d: QuestData): QuestData {
  const setup = d.library ?? { pieces: [], waiting: [] };
  const placed = new Set([...setup.pieces.flatMap((p) => p.players), ...setup.waiting]);
  const newcomers = everyone(d).filter((k) => !placed.has(k));
  const solo = d.settings.teams === 'solo';
  const pieces = solo ? [...setup.pieces, ...newcomers.map((k) => newPiece(mapOf(d), [k]))] : setup.pieces;
  const waiting = solo ? setup.waiting : [...setup.waiting, ...newcomers];
  return { ...toLibrary(d), phase: 'pick', last: null, round: 0, played: [], library: null, pieces, waiting };
}

/** Back to the list: nothing picked, nobody ready. */
function toLibrary(d: QuestData): QuestData {
  return { ...d, phase: 'library', until: null, mg: null, wheel: null, ready: [], turn: null, payout: null };
}

/** Whether a minigame is only ever a duel: two of those here play it. */
export const onlyDuel = (id: MinigameId): boolean => !MINIGAMES[id].round && !MINIGAMES[id].sides;

/**
 * The Library's sides, for a minigame that has them: the few who were named, or one at random
 * (not `was`, who had their go last, when there's someone else); in halves, everyone shuffled.
 */
function librarySides(d: QuestData, id: MinigameId, few: string[] | undefined, was: string[], rand: () => number, halves = false): Sides | null | { error: string } {
  const shape = gameFor(id, halves).sides?.shape;
  if (!shape) return null;
  const all = everyone(d);
  let a: string[];
  // With an odd number, either side may be the bigger.
  if (shape === 'half') a = shuffle(all, rand).slice(0, Math.floor((all.length + (rand() < 0.5 ? 1 : 0)) / 2));
  else if (few) {
    if (!few.every((k) => all.includes(k))) return { error: 'Pick people who are here.' };
    if (few.length > mostFew(all.length)) return { error: 'That leaves too few on the other side.' };
    a = few;
  } else {
    // As many as last time, where there's room for them.
    const others = all.filter((k) => !was.includes(k));
    a = shuffle(others.length ? others : all, rand).slice(0, Math.max(1, Math.min(was.length, mostFew(all.length))));
  }
  return { shape, a, b: all.filter((k) => !a.includes(k)) };
}

/** Who plays this minigame: everyone, or a duel's two (named, or two at random). */
function libraryPlayers(d: QuestData, id: MinigameId, two: [string, string] | undefined, rand: () => number, halves = false): string[] | { error: string } {
  const all = everyone(d);
  if (halves && !canHalve(id)) return { error: `${MINIGAMES[id].name} isn’t played half against half.` };
  const why = libraryFit(id, all.length, halves);
  if (why) return { error: `${MINIGAMES[id].name}: ${why.charAt(0).toLowerCase()}${why.slice(1)}.` };
  if (!onlyDuel(id)) return all;
  if (two) return two.every((k) => all.includes(k)) ? [...two] : { error: 'Pick two people who are here.' };
  return shuffle(all, rand).slice(0, 2);
}

/** A minigame picked (from the list, the wheel, or Play again): counted as played, so the wheel comes round to the rest first. */
function libraryPick(d: QuestData, id: MinigameId, players: string[], sides: Sides | null): QuestData {
  const played = d.played.includes(id) ? d.played : [...d.played, id];
  return { ...d, round: d.round + 1, played, ready: [], last: null, mg: { id, data: null, players, duel: null, ...(sides && { sides }) } };
}

/**
 * The wheel: any minigame that fits how many are here, one not yet played first (so every
 * one comes up before any comes round again), shown on the TV's wheel as Quest's is.
 */
function librarySpin(d: QuestData, ctx: ActivityCtx): ActivityChange<QuestData> {
  const fits = libraryFits(everyone(d).length);
  if (!fits.length) return { error: 'No minigame fits this many people.' };
  const fresh = fits.filter((id) => !d.played.includes(id));
  const pool = fresh.length ? fresh : fits;
  const pick = pool[Math.floor(ctx.rand() * pool.length)]!;
  const players = libraryPlayers(d, pick, undefined, ctx.rand);
  if ('error' in players) return players;
  const sides = librarySides(d, pick, undefined, [], ctx.rand);
  if (sides && 'error' in sides) return sides;
  d = libraryPick({ ...d, played: fresh.length ? d.played : [] }, pick, players, sides);
  const wheel = makeWheel({ pick, fits, round: d.round, at: nowOf(ctx), again: false });
  return { data: { ...d, phase: 'wheel', until: nowOf(ctx) + wheel.ms, wheel } };
}

/** A minigame's places by person, for `last`. */
function lastOf(mg: Running, result: Result): NonNullable<QuestData['last']> {
  const places = placesOf(result, mg.players)
    .map((tie) => tie.filter((k) => mg.players.includes(k)))
    .filter((tie) => tie.length);
  return { id: mg.id, places, players: mg.players, ...(mg.sides && { sides: mg.sides }) };
}

/** A Library minigame is over: its places, and that's all (no marbles, no wins). */
function libraryResults(d: QuestData, result: Result): QuestData {
  return { ...d, phase: 'results', until: null, mg: null, last: lastOf(d.mg!, result) };
}

/**
 * Someone came or went while a minigame waits to start (the wheel, its intro card): a round's
 * minigame is everyone here now; a duel keeps its two, or takes someone else for one who went.
 * One that no longer fits goes back to the list.
 */
function libraryLineup(d: QuestData, ctx: ActivityCtx): QuestData {
  const mg = d.mg;
  if (!mg || (d.phase !== 'wheel' && d.phase !== 'intro')) return d;
  const all = everyone(d);
  if (mg.sides?.shape === 'half') {
    // Newcomers join the smaller side; a split that's left too uneven is made again.
    let [a, b] = [mg.sides.a.filter((k) => all.includes(k)), mg.sides.b.filter((k) => all.includes(k))];
    for (const k of all) if (!a.includes(k) && !b.includes(k)) a.length < b.length ? a.push(k) : b.push(k);
    if (Math.abs(a.length - b.length) > 1) {
      const mixed = shuffle(all, ctx.rand);
      [a, b] = [mixed.slice(0, Math.floor(all.length / 2)), mixed.slice(Math.floor(all.length / 2))];
    }
    const sides: Sides = { shape: 'half', a, b };
    if (!sidesFit(mg.id, sides)) return toLibrary(d);
    return { ...d, mg: { ...mg, players: all, sides }, ready: d.ready.filter((k) => all.includes(k)) };
  }
  if (libraryFit(mg.id, all.length)) return toLibrary(d);
  if (mg.sides) {
    // Newcomers join side b; if the few have all gone, someone else is.
    const a = mg.sides.a.filter((k) => all.includes(k));
    const next = a.length ? { ...mg.sides, a: a.slice(0, Math.max(1, mg.sides.shape === 'few' ? mostFew(all.length) : a.length)) } : librarySides(d, mg.id, undefined, [], ctx.rand);
    if (!next || 'error' in next) return toLibrary(d);
    const sides = { ...next, b: all.filter((k) => !next.a.includes(k)) };
    return { ...d, mg: { ...mg, players: all, sides }, ready: d.ready.filter((k) => all.includes(k)) };
  }
  if (!onlyDuel(mg.id)) return { ...d, mg: { ...mg, players: all }, ready: d.ready.filter((k) => all.includes(k)) };
  const keep = mg.players.filter((k) => all.includes(k));
  const more = shuffle(
    all.filter((k) => !keep.includes(k)),
    ctx.rand,
  ).slice(0, 2 - keep.length);
  return { ...d, mg: { ...mg, players: [...keep, ...more] } };
}

/** The host's Library messages, and the intro card's skip (back to the list). Null for any other message. */
function applyLibrary(d: QuestData, host: boolean, msg: QuestMessage, ctx: ActivityCtx): ActivityChange<QuestData> | null {
  if (msg.t !== 'play' && msg.t !== 'spin' && msg.t !== 'again' && msg.t !== 'menu' && msg.t !== 'setup' && msg.t !== 'skip') return null;
  if (!host) return { error: 'Only the host picks the minigame.' };
  // While the room practices, nothing leaves this minigame until practice ends.
  if (d.practice && (msg.t === 'skip' || msg.t === 'menu' || msg.t === 'setup')) return { error: PRACTICING };
  const choosing = d.phase === 'library' || d.phase === 'results';
  switch (msg.t) {
    case 'play': {
      if (!choosing) return { error: 'A minigame is on. Wait for it to end.' };
      const players = libraryPlayers(d, msg.id, msg.two, ctx.rand, msg.halves);
      if ('error' in players) return players;
      const sides = librarySides(d, msg.id, msg.few, [], ctx.rand, msg.halves);
      if (sides && 'error' in sides) return sides;
      return { data: { ...libraryPick(d, msg.id, players, sides), phase: 'intro', until: null } };
    }
    case 'spin':
      return choosing ? librarySpin(d, ctx) : { error: 'A minigame is on. Wait for it to end.' };
    case 'again': {
      const last = d.last;
      if (d.phase !== 'results' || !last) return { error: 'There’s no minigame to play again.' };
      const all = everyone(d);
      const halves = !!last.sides && canHalve(last.id);
      // A duel: the same two if they're both still here.
      const two = onlyDuel(last.id) && last.players.length === 2 && last.players.every((k) => all.includes(k)) ? (last.players as [string, string]) : undefined;
      const players = libraryPlayers(d, last.id, two, ctx.rand, halves);
      if ('error' in players) return players;
      // With two sides, someone else has a go as the few.
      const sides = librarySides(d, last.id, undefined, last.sides?.a ?? [], ctx.rand, halves);
      if (sides && 'error' in sides) return sides;
      return { data: { ...libraryPick(d, last.id, players, sides), phase: 'intro', until: null } };
    }
    case 'skip':
      if (d.phase !== 'intro') return { error: 'There’s no minigame to skip.' };
      return { data: toLibrary(d) };
    case 'menu':
      if (d.phase === 'minigame') return { error: 'A minigame is on. Wait for it to end.' };
      return { data: { ...toLibrary(d), last: null } };
    case 'setup':
      // Back to Quest's first step, its teams as they were: the host can start the full Quest there.
      if (d.phase === 'minigame') return { error: 'A minigame is on. Wait for it to end.' };
      return { data: closeLibrary(d) };
  }
  return null;
}

// ---------- Messages, the clock, people ----------

/** The phases of a turn where someone on its piece has a choice to make, with the board on the TV. */
export const choosingPhase = (phase: Phase): boolean => phase === 'roll' || phase === 'fork' || phase === 'shop' || phase === 'box' || phase === 'duel';

const PRACTICING = 'Everyone’s practicing: end practice first.';

/**
 * Practice on the intro card: anyone playing the minigame starts it for the whole room, and
 * anyone in the game (or the host) can end it early. It's the minigame as it always plays,
 * on the phones and the TV, with a run of its own; the real one rolls a fresh run when it
 * starts, so practice is never a preview of it.
 */
function practice(d: QuestData, seat: string, host: boolean, on: boolean, ctx: ActivityCtx): ActivityChange<QuestData> {
  const mg = d.mg;
  if (!mg || (d.phase !== 'intro' && !d.practice)) return { error: 'There’s no minigame to practice.' };
  if (on) {
    if (!mg.players.includes(seat)) return { error: 'Only those playing it can practice.' };
    if (d.practice) return { data: d };
    const data = runningGame(mg).start(
      mg.players.map((k) => ({ key: k, ...d.people[k]! })),
      ctx,
      mg.sides ?? undefined,
    );
    return { data: { ...d, phase: 'minigame', until: null, practice: seat, last: null, mg: { ...mg, data } } };
  }
  if (!host && pieceOf(d, seat) < 0) return { error: 'Only those in the game can end practice.' };
  return { data: d.practice ? practiceEnd(d, ctx) : d };
}

/** A practice run is over: its places for a moment, and nothing paid. */
function practiceOver(d: QuestData, result: Result, ctx: ActivityCtx): QuestData {
  const mg = d.mg!;
  return { ...d, phase: 'practiced', until: nowOf(ctx) + PRACTICED_MS, mg: { ...mg, data: null }, last: lastOf(mg, result) };
}

/**
 * Practice ends: back to the intro card, with who's ready as it was. People may have come or
 * gone meanwhile, so the lineup is checked again; if everyone left is ready (the last one who
 * wasn't left), the real minigame starts.
 */
function practiceEnd(d: QuestData, ctx: ActivityCtx): QuestData {
  d = { ...d, phase: 'intro', until: null, practice: null, last: null, mg: { ...d.mg!, data: null } };
  d = isLibrary(d) ? libraryLineup(d, ctx) : relineup(d, ctx);
  return d.phase === 'intro' && allReady(d) ? startMinigame(d, ctx) : d;
}

/** A message from a seat. `tvs`: how many TVs are here, when the room says (Start needs one). */
export function apply(d: QuestData, seat: string, host: boolean, msg: QuestMessage, ctx: ActivityCtx, tvs?: number): ActivityChange<QuestData> {
  if (d.phase === 'pick') return applyPick(d, seat, host, msg, ctx, tvs);
  if (msg.t === 'library') return { error: 'The Library opens from Quest’s setup.' };
  if (isLibrary(d)) {
    const c = applyLibrary(d, host, msg, ctx);
    if (c) return c;
  }
  const mine = pieceOf(d, seat);
  if (msg.t === 'mg') {
    const mg = d.mg;
    if (d.phase !== 'minigame' || !mg) return { error: 'No minigame is on.' };
    const game = runningGame(mg);
    const m = game.parse(msg.m);
    if (m === null) return { error: 'That didn’t make sense.' };
    const c = game.apply(mg.data, seat, m, ctx);
    if ('error' in c) return c;
    return { data: checkMinigame({ ...d, mg: { ...mg, data: c.data } }, ctx) };
  }
  if (msg.t === 'ready') {
    if (mine < 0 || d.ready.includes(seat)) return { data: d };
    if (d.practice) return { error: PRACTICING };
    if (d.phase !== 'intro') return { data: d };
    // A duel, here or in The Library: only its two say Ready.
    if ((isLibrary(d) || d.mg?.duel) && !d.mg?.players.includes(seat)) return { data: d };
    const next = { ...d, ready: [...d.ready, seat] };
    return { data: allReady(next) ? startMinigame(next, ctx) : next };
  }
  if (msg.t === 'practice' || msg.t === 'endPractice') return practice(d, seat, host, msg.t === 'practice', ctx);
  if (msg.t === 'start') {
    if (!host) return { error: 'Only the host can start the minigame.' };
    if (d.practice) return { error: PRACTICING };
    if (d.phase !== 'intro') return { error: 'There’s no minigame to start.' };
    return { data: startMinigame(d, ctx) };
  }
  if (msg.t === 'skip') {
    if (!host) return { error: 'Only the host can skip a minigame.' };
    if (d.practice) return { error: PRACTICING };
    if (d.phase !== 'intro') return { error: 'There’s no minigame to skip.' };
    return { data: d.mg!.duel ? duelWheel(d, ctx, d.mg!.id) : pickMinigame(d, ctx, d.mg!.id) };
  }
  const t = d.turn;
  if (!t || mine !== t.piece) return { error: 'It’s not your turn.' };
  const roller = rollerOf(d.pieces[t.piece]!);
  switch (msg.t) {
    case 'use':
      return d.phase === 'roll' ? useItem(d, msg.item) : { error: 'Use a power-up before you roll.' };
    case 'unuse':
      return d.phase === 'roll' ? unuseItem(d) : { error: 'It’s too late to put it back.' };
    case 'roll':
      if (d.phase !== 'roll' || t.rolled) return { error: 'Not now.' };
      if (seat !== roller) return { error: `It’s ${d.people[roller!]?.name ?? 'your teammate'}’s roll.` };
      return { data: roll(d, ctx) };
    case 'way': {
      if (d.phase !== 'fork') return { error: 'There’s no way to pick.' };
      const here = mapOf(d).spaces[d.pieces[t.piece]!.at]!;
      return { data: walkWay(d, here.next[msg.i]!, ctx) };
    }
    case 'buy':
      return d.phase === 'shop' ? buy(d, msg.item) : { error: 'You’re not at the Shop.' };
    case 'done':
      return d.phase === 'shop' ? { data: leaveShop(d, ctx) } : { error: 'Not now.' };
    case 'box':
      if (d.phase !== 'box') return { error: 'There’s no Box to buy here.' };
      if (seat !== roller) return { error: `It’s ${d.people[roller!]?.name ?? 'your teammate'}’s call.` };
      return { data: answerBox(d, msg.buy, ctx) };
    case 'duel':
      return d.phase === 'duel' ? challenge(d, msg.piece, msg.stakes, ctx) : { error: 'Not now.' };
    case 'pass':
      return d.phase === 'duel' ? { data: moved(d, ctx) } : { error: 'Not now.' };
    case 'look':
      // Anyone on the piece, as for the way at a fork. Only what the TV shows: no clock, dice or event.
      if (!choosingPhase(d.phase)) return { error: 'Not now.' };
      return { data: !!t.wide === msg.wide ? d : { ...d, turn: { ...t, wide: msg.wide } } };
    default:
      return { error: 'Not now.' };
  }
}

/** A message from the TV running the minigame (one that runs there: shared/quest/kits/live.ts). */
export function fromRunner(d: QuestData, raw: unknown, ctx: ActivityCtx): ActivityChange<QuestData> {
  const mg = d.mg;
  const game = mg ? runningGame(mg) : null;
  // A word from the TV just after the minigame ended: let go quietly.
  if (d.phase !== 'minigame' || !mg || !game?.runner) return { data: d };
  const c = game.runner(mg.data, raw, ctx);
  if ('error' in c) return c;
  return { data: c.data === mg.data ? d : checkMinigame({ ...d, mg: { ...mg, data: c.data } }, ctx) };
}

/** A way picked at a fork: one step down it, then on. */
function walkWay(d: QuestData, to: number, ctx: ActivityCtx): QuestData {
  return advance(step(d, to), ctx, true);
}

export function deadline(d: QuestData): number | null {
  if (d.phase === 'minigame' && d.mg) return runningGame(d.mg).deadline(d.mg.data);
  return d.until;
}

/** Time's up for whatever is on: it happens by itself. */
export function timeout(d: QuestData, ctx: ActivityCtx): QuestData | null {
  const now = nowOf(ctx);
  if (d.phase === 'minigame' && d.mg) {
    const next = runningGame(d.mg).timeout(d.mg.data, ctx);
    return next ? checkMinigame({ ...d, mg: { ...d.mg, data: next } }, ctx) : null;
  }
  if (d.until === null || now < d.until) return null;
  switch (d.phase) {
    case 'round':
      return startTurn(d, ctx);
    case 'roll':
      return roll(d, ctx);
    case 'fork': {
      // Nobody picked: the first way.
      const here = mapOf(d).spaces[d.pieces[d.turn!.piece]!.at]!;
      return walkWay(d, here.next[0]!, ctx);
    }
    case 'shop':
      return leaveShop(d, ctx);
    case 'box':
      // Nobody answered: buy it (they can, or it wouldn't be offered). Boxes win the game.
      return answerBox(d, true, ctx);
    case 'duel':
      return moved(addEvent(d, d.turn!.piece, { t: 'duel', other: d.turn!.piece, stakes: 'marbles', outcome: 'passed', amount: 0 }), ctx);
    case 'moved':
      return nextTurn(d, ctx);
    case 'sides':
      return pickMinigame(d, ctx);
    case 'wheel':
      // The wheel has landed: now everyone sees which, on the intro card. No clock: it
      // starts when everyone playing is ready, or when the host taps Start.
      return { ...d, phase: 'intro', until: null };
    case 'faceoff':
      return duelWheel(d, ctx);
    case 'payout':
      return afterPayout(d, ctx);
    case 'practiced':
      return practiceEnd(d, ctx);
    case 'bonus':
      return { ...d, phase: 'over', until: null };
    default:
      return null;
  }
}

/**
 * Someone joined the room mid-Quest: in the pick step they pick too; later, they're placed at
 * the next round. In The Library they're in at once, with a piece of their own, and play the
 * next minigame (one waiting to start takes them too).
 */
export function join(d: QuestData, seat: ActivitySeat, ctx?: ActivityCtx): ActivityChange<QuestData> {
  if (pieceOf(d, seat.key) >= 0 || d.waiting.includes(seat.key)) return { data: d };
  if (isLibrary(d) && d.phase !== 'pick' && d.phase !== 'over') {
    if (d.pieces.length >= MAX_PIECES) return { error: `The Library has ${MAX_PIECES} people already.` };
    const rand = ctx?.rand ?? Math.random;
    d = fillPicks({ ...d, people: { ...d.people, [seat.key]: { name: seat.name, picture: seat.picture } }, pieces: [...d.pieces, newPiece(mapOf(d), [seat.key])] }, rand);
    return { data: libraryLineup(d, ctx ?? { now: new Date(), rand }) };
  }
  if (d.phase === 'pick') {
    const people = { ...d.people, [seat.key]: { name: seat.name, picture: seat.picture } };
    if (d.settings.teams !== 'solo') return { data: { ...d, people, waiting: [...d.waiting, seat.key] } };
    if (d.pieces.length >= MAX_PIECES) return { error: `Quest has ${MAX_PIECES} pieces already.` };
    return { data: { ...d, people, pieces: [...d.pieces, newPiece(mapOf(d), [seat.key])] } };
  }
  if (d.settings.teams === 'solo' && d.pieces.length + d.waiting.length >= MAX_PIECES) return { error: `Quest has ${MAX_PIECES} pieces already.` };
  return { data: { ...d, people: { ...d.people, [seat.key]: { name: seat.name, picture: seat.picture } }, waiting: [...d.waiting, seat.key] } };
}

/** Someone left: their goat stays and plays itself if nobody's left on it. */
export function leave(d: QuestData, seat: string, ctx: ActivityCtx): QuestData {
  if (d.phase === 'pick') {
    // Their spot is free: off their team (a team left with nobody goes; its next person becomes its maker).
    const { [seat]: _gone, ...people } = d.people;
    d = { ...offTeam(d, seat), people, waiting: d.waiting.filter((k) => k !== seat) };
    if (!d.waiting.length && !d.pieces.length) return { ...d, phase: 'over', until: null };
    return d;
  }
  d = { ...d, waiting: d.waiting.filter((k) => k !== seat), ready: d.ready.filter((k) => k !== seat) };
  // The Library: they're off the team they'll come back to in setup, too.
  if (d.library) {
    const setup = offTeam({ ...d, pieces: d.library.pieces }, seat);
    d = { ...d, library: { pieces: setup.pieces, waiting: d.library.waiting.filter((k) => k !== seat) } };
  }
  const i = pieceOf(d, seat);
  if (i < 0) return d;
  const p = d.pieces[i]!;
  const at = p.players.indexOf(seat);
  const players = p.players.filter((k) => k !== seat);
  d = setPiece(d, i, { players, roller: players.length ? (p.roller > at ? p.roller - 1 : p.roller) % players.length : 0 });
  // The Library has no board: a piece nobody's on just goes.
  if (isLibrary(d) && !players.length) d = { ...d, pieces: d.pieces.filter((_, j) => j !== i) };
  if (!everyone(d).length) return { ...d, phase: 'over', until: null, mg: null, practice: null };
  if (d.mg && d.phase === 'minigame') {
    const s = d.mg.sides;
    const mg: Running = {
      ...d.mg,
      data: runningGame(d.mg).leave(d.mg.data, seat, ctx),
      players: d.mg.players.filter((k) => k !== seat),
      ...(s && { sides: { ...s, a: s.a.filter((k) => k !== seat), b: s.b.filter((k) => k !== seat) } }),
    };
    // Everyone practicing it left (a duel's two, or a lineup with teammates sitting out).
    if (d.practice && !mg.players.length) return practiceEnd({ ...d, mg }, ctx);
    return checkMinigame({ ...d, mg }, ctx);
  }
  if (isLibrary(d) && (d.phase === 'wheel' || d.phase === 'intro')) {
    d = libraryLineup(d, ctx);
    return d.phase === 'intro' && allReady(d) ? startMinigame(d, ctx) : d;
  }
  if (d.phase === 'wheel') return relineup(d, ctx);
  if (d.phase === 'intro') {
    d = relineup(d, ctx);
    if (d.phase === 'intro' && allReady(d)) return startMinigame(d, ctx);
  }
  return d;
}

export function result(d: QuestData): Result | null {
  if (d.phase !== 'over') return null;
  // The Library counts for nobody: it only ends once everyone's gone.
  if (isLibrary(d)) return { winners: [] };
  const places = standings(d).map((tie) => tie.flatMap((i) => d.pieces[i]!.players));
  return { winners: places[0] ?? [], places: places.filter((p) => p.length) };
}

// ---------- What each page sees ----------

export interface PersonView {
  key: string;
  name: string;
  picture: string | null;
}

export interface PieceView {
  /** Its people, in rolling order; the first made the team (and picks its piece and color). */
  players: PersonView[];
  token: TokenId | null;
  color: ColorId | null;
  roller: string | null;
  at: number;
  marbles: number;
  boxes: number;
  items: PowerUpId[];
  /** Its place now, from 1. */
  place: number;
}

export interface QuestView {
  map: MapId;
  settings: QuestSettings;
  /** The Library is open (any minigame on its own), not the full Quest or its pick step. */
  library: boolean;
  round: number;
  rounds: number;
  double: boolean;
  phase: Phase;
  pieces: PieceView[];
  order: number[];
  /** Which turn of the round it is, in `order`. */
  turnAt: number;
  turn: (Turn & { roller: string | null }) | null;
  /** Your piece, or null for a TV or someone watching. */
  you: number | null;
  /** People not on a team yet (the pick step), or joining next round. */
  waiting: PersonView[];
  /** The pick step: the most on a team, and whether everyone's set (for the host to start). */
  pick: { size: number; ready: boolean } | null;
  box: { space: number; price: number };
  events: QuestEvent[];
  /** ms until this phase ends by itself, or null. */
  endsIn: number | null;
  /** The duel that's on, from its face-off (when `minigame` is still secret) to its end: its two pieces and the stakes. */
  duel: Running['duel'];
  minigame: {
    id: MinigameId;
    name: string;
    how: string;
    controls: string;
    players: string[];
    /** Who sits a round's minigame out (uneven teams): everyone on a team who isn't playing it. */
    out: string[];
    /** Its two sides, with what each is called and does; null in any other. */
    sides: (Sides & { roles: { a: SideRole; b: SideRole } }) | null;
    ready: string[];
    /** This is a practice run (`minigame`, then its places in `practiced`), started by this seat; or null. */
    practice: string | null;
    /** Its own view, while it runs. */
    view: unknown;
  } | null;
  payout: QuestData['payout'];
  /** This round's two sides, by piece, from when the pieces take them (`sides`) to the payout; null in a free-for-all. */
  split: Split | null;
  bonus: Bonus[];
  prices: Record<PowerUpId, number>;
  /**
   * The minigame wheel, for TVs only, while it spins (`wheel`): its slices, the one it
   * lands on, and how long ago it started (`elapsed`, ms), so a TV that opens mid-spin
   * joins it where it is. Phones get null, and no `minigame` either until it lands.
   */
  wheel: (Omit<Wheel, 'slices' | 'at'> & { slices: { id: MinigameId; name: string }[]; elapsed: number }) | null;
  /** The Library's last minigame's places (`results`), or a practice run's (`practiced`), with everyone's name, someone who's since left too. */
  last: {
    id: MinigameId;
    name: string;
    places: PersonView[][];
    players: string[];
    /** With two sides: what the winners are called ("Trolls"), and everyone who was one of side `a`. */
    sides: { won: string; a: string[]; roles: { a: SideRole; b: SideRole } } | null;
  } | null;
}

function lastSides(last: NonNullable<QuestData['last']>): NonNullable<QuestView['last']>['sides'] {
  const roles = isMinigame(last.id) ? gameFor(last.id, !!last.sides).sides : undefined;
  if (!last.sides || !roles) return null;
  const aWon = !!last.places[0]?.some((k) => last.sides!.a.includes(k));
  const [side, role] = aWon ? [last.sides.a, roles.a] : [last.sides.b, roles.b];
  return { won: side.length === 1 ? role.one : role.many, a: last.sides.a, roles: { a: roles.a, b: roles.b } };
}

export function view(d: QuestData, looking: Looking): QuestView {
  const place = new Map<number, number>();
  standings(d).forEach((tie, i, all) => {
    const before = all.slice(0, i).reduce((n, t) => n + t.length, 0);
    for (const p of tie) place.set(p, before + 1);
  });
  // While the wheel spins nobody is told the pick: TVs get the wheel, which lands on it. Nor in the face-off before a duel's.
  const spinning = d.phase === 'wheel';
  const mg = spinning || d.phase === 'faceoff' ? null : d.mg;
  const game = mg ? runningGame(mg) : null;
  const until = deadline(d);
  const w = spinning && looking.tv ? d.wheel : null;
  return {
    map: d.settings.map,
    settings: d.settings,
    library: isLibrary(d),
    round: d.round,
    rounds: d.settings.rounds,
    double: isDouble(d),
    phase: d.phase,
    pieces: d.pieces.map((p, i) => ({
      players: p.players.map((key) => ({ key, ...d.people[key]! })),
      token: p.token,
      color: p.color,
      roller: rollerOf(p),
      at: p.at,
      marbles: p.marbles,
      boxes: p.boxes,
      items: p.items,
      place: place.get(i)!,
    })),
    order: d.order,
    turnAt: d.turnAt,
    turn: d.turn ? { ...d.turn, roller: rollerOf(d.pieces[d.turn.piece]!) } : null,
    you: (() => {
      const i = pieceOf(d, looking.seat);
      return i < 0 ? null : i;
    })(),
    waiting: d.waiting.map((key) => ({ key, name: d.people[key]?.name ?? '', picture: d.people[key]?.picture ?? null })),
    pick: d.phase === 'pick' ? { size: TEAM_SIZES[d.settings.teams], ready: allPicked(d) } : null,
    box: d.box,
    events: d.events,
    endsIn: until === null ? null : Math.max(0, until - looking.now),
    duel: d.mg?.duel ?? null,
    minigame:
      mg && game
        ? {
            id: mg.id,
            name: game.name,
            how: game.how,
            controls: game.controls,
            players: mg.players,
            out: mg.duel ? [] : everyone(d).filter((k) => !mg.players.includes(k)),
            sides: mg.sides && game.sides ? { ...mg.sides, roles: { a: game.sides.a, b: game.sides.b } } : null,
            ready: d.ready,
            practice: d.practice ?? null,
            view: d.phase === 'minigame' ? game.view(mg.data, looking) : null,
          }
        : null,
    payout: d.payout,
    split: d.split ?? null,
    bonus: d.bonus,
    prices: SHOP_PRICES,
    wheel: w
      ? {
          slices: w.slices.map((id) => ({ id, name: MINIGAMES[id]?.name ?? id })),
          land: w.land,
          ms: w.ms,
          turns: w.turns,
          nudge: w.nudge,
          elapsed: Math.max(0, looking.now - w.at),
        }
      : null,
    last: d.last
      ? {
          id: d.last.id,
          name: MINIGAMES[d.last.id]?.name ?? d.last.id,
          places: d.last.places.map((tie) => tie.map((key) => ({ key, name: d.people[key]?.name ?? 'Someone', picture: d.people[key]?.picture ?? null }))),
          players: d.last.players,
          sides: lastSides(d.last),
        }
      : null,
  };
}
