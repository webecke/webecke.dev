/**
 * Rang Riot as a Webecke Party activity (shared/party/activity.ts), on the lead TV like
 * its party mode (worker/rangriot/): the TV runs the match (rules.ts) and draws it, and
 * each phone is a stick with RANG, DASH and FIRE. The room's part is shared/tv-brawl.ts,
 * as for Goat Royale: slots, a newcomer taking over a computer critter, the stream and
 * the result.
 *
 * - **Settings:** how many computer critters and how hard, the arena or a mix, and the
 *   points to win. A match has a critter for each player and each computer, up to 6, and
 *   at least 2.
 * - **Controls** (`{x, y, r, d, f}`: the stick, and RANG, DASH and FIRE held) go from each
 *   phone to the lead TV only.
 * - **The lead TV says** what the phones show (`Hud`): the phase, the round, each
 *   critter's points, whether it's still in, its KOs and its power-up, and who took the
 *   round. At the end, the critter that got to the points first wins; a computer's win is
 *   nobody's.
 * - **Other TVs** show the scoreboard: a match is too big to stream to them. No React.
 */
import { brawlActivity, type BrawlData, type BrawlView } from '../tv-brawl';
import { ARENA_IDS, type ArenaId } from './maps';
import { MAX_CRITTERS, TARGETS, type AmmoKind, type BotLevel } from './rules';

export interface RiotSettings {
  /** Computer critters in the match, beside the players (fewer when there's no room). */
  bots: number;
  level: BotLevel;
  /** One arena, or a different one each round. */
  arena: ArenaId | 'all';
  /** Points to win. */
  target: number;
}

export const RIOT_SETTINGS: RiotSettings = { bots: 2, level: 'medium', arena: 'all', target: 5 };

export interface HudCritter {
  points: number;
  /** Still in this round. */
  alive: boolean;
  kos: number;
  ammo: AmmoKind | null;
}

/** What the lead TV says the phones show. */
export interface Hud {
  phase: 'countdown' | 'fight' | 'roundEnd' | 'over';
  /** The round, counting from 0. */
  round: number;
  /** Each slot's critter. */
  critters: HudCritter[];
  /** The slot that took the round (`roundEnd`) or the match (`over`), else null. */
  winner: number | null;
}

export type RiotData = BrawlData<RiotSettings, Hud>;
export type RiotActivityView = BrawlView<RiotSettings, Hud>;

/** A phone's controls: the stick, and RANG, DASH and FIRE held. */
export interface PadInput {
  x: number;
  y: number;
  r: boolean;
  d: boolean;
  f: boolean;
}

const LEVELS = ['easy', 'medium', 'hard'] as const;
const PHASES = ['countdown', 'fight', 'roundEnd', 'over'] as const;
const AMMO = ['sling', 'bolt', 'trap'] as const;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** A whole number from 0 to `max`, or null. */
const whole = (v: unknown, max: number) => (finite(v) && Number.isInteger(v) && v >= 0 && v <= max ? v : null);

export function parseRiotSettings(raw: unknown): RiotSettings | null {
  if (!isObject(raw)) return null;
  const bots = whole(raw.bots, MAX_CRITTERS - 1);
  if (bots === null) return null;
  if (!(LEVELS as readonly unknown[]).includes(raw.level)) return null;
  if (raw.arena !== 'all' && !(ARENA_IDS as readonly unknown[]).includes(raw.arena)) return null;
  if (!(TARGETS as readonly unknown[]).includes(raw.target)) return null;
  return { bots, level: raw.level as BotLevel, arena: raw.arena as RiotSettings['arena'], target: raw.target as number };
}

/** A phone's stick (each axis from −1 to 1) and its three buttons. */
export function parseRiotInput(raw: unknown): PadInput | null {
  if (!isObject(raw) || Object.keys(raw).length !== 5) return null;
  const { x, y, r, d, f } = raw;
  if (!finite(x) || !finite(y) || Math.abs(x) > 1 || Math.abs(y) > 1) return null;
  if (typeof r !== 'boolean' || typeof d !== 'boolean' || typeof f !== 'boolean') return null;
  return { x, y, r, d, f };
}

/**
 * The lead TV's word, as strictly as party mode's `parseTvMessage`: a critter for each
 * slot, points up to the target, a winner only after a round or the match, and the
 * match's winner at the target.
 */
export function parseRiotHud(raw: unknown, slots: number, settings: RiotSettings): { hud: Hud; won: number[] | null } | null {
  if (!isObject(raw)) return null;
  if (!(PHASES as readonly unknown[]).includes(raw.phase)) return null;
  const phase = raw.phase as Hud['phase'];
  const round = whole(raw.round, 999);
  if (round === null) return null;
  if (!Array.isArray(raw.critters) || raw.critters.length !== slots) return null;
  const critters: HudCritter[] = [];
  for (const c of raw.critters) {
    if (!isObject(c)) return null;
    const points = whole(c.points, settings.target);
    const kos = whole(c.kos, 999);
    if (points === null || kos === null || typeof c.alive !== 'boolean') return null;
    if (c.ammo !== null && !(AMMO as readonly unknown[]).includes(c.ammo)) return null;
    critters.push({ points, alive: c.alive, kos, ammo: c.ammo as AmmoKind | null });
  }
  const winner = raw.winner === null ? null : whole(raw.winner, slots - 1);
  if (winner === null && raw.winner !== null) return null;
  if (winner !== null && phase !== 'roundEnd' && phase !== 'over') return null;
  const hud: Hud = { phase, round, critters, winner };
  if (phase !== 'over') return { hud, won: null };
  if (winner === null || critters[winner]!.points !== settings.target) return null;
  return { hud, won: [winner] };
}

export const riotActivity = brawlActivity<RiotSettings, Hud>({
  id: 'rangriot',
  name: 'Rang Riot',
  slots: MAX_CRITTERS,
  settings: { initial: RIOT_SETTINGS, parse: parseRiotSettings },
  lineup: (people, settings) => {
    const n = Math.min(MAX_CRITTERS, people + settings.bots);
    return n >= 2 ? n : { error: 'Add a computer critter to play alone.' };
  },
  input: parseRiotInput,
  hud: parseRiotHud,
});
