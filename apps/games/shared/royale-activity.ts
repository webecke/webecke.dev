/**
 * Goat Royale as a Webecke Party activity (shared/party/activity.ts), on the lead TV like
 * its party mode (worker/royale/): the TV runs the brawl (shared/royale.ts) and draws it,
 * and each phone is a stick and a BUTT button. The room's part is shared/tv-brawl.ts:
 * slots, a newcomer taking over a computer goat, the stream and the result.
 *
 * - **Settings:** computer goats in the empty spots (off, easy, medium or hard). With them
 *   on, every brawl has 4 goats; off, one for each player, so it needs two.
 * - **Controls** (`{x, y, b}`) go from each phone to the lead TV only.
 * - **The lead TV says** what the phones show: the phase and each goat's lives,
 *   knock-outs and % (`Hud`), and at the end each goat's place. The goats in first place
 *   win; a computer's win is nobody's.
 * - **Other TVs** draw the brawl from snapshots the lead TV streams them (`Snapshot`).
 *   No React.
 */
import { brawlActivity, type BrawlData, type BrawlView } from './tv-brawl';
import { LIVES, MAX_GOATS, type BotLevel, type Goat, type Input, type RoyaleState } from './royale';

export interface RoyaleSettings {
  /** Computer goats in the empty spots, and how hard; null for none. */
  bots: BotLevel | null;
}

export const ROYALE_SETTINGS: RoyaleSettings = { bots: 'medium' };

export interface HudGoat {
  lives: number;
  kos: number;
  daze: number;
}

/** What the lead TV says the phones show. */
export interface Hud {
  phase: 'countdown' | 'fight' | 'over';
  /** Each slot's goat. */
  goats: HudGoat[];
  /** Each slot's place once it's over (1 is best; ties share), else null. */
  places: number[] | null;
}

export type RoyaleData = BrawlData<RoyaleSettings, Hud>;
export type RoyaleActivityView = BrawlView<RoyaleSettings, Hud>;

/** A snapshot of the brawl, for the TVs that don't run it. */
export interface Snapshot {
  s: RoyaleState;
}

const BOT_LEVELS = ['easy', 'medium', 'hard'] as const;
const PHASES = ['countdown', 'fight', 'over'] as const;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** A whole number from 0 to `max`, or null. */
const whole = (v: unknown, max: number) => (finite(v) && Number.isInteger(v) && v >= 0 && v <= max ? v : null);

export function parseRoyaleSettings(raw: unknown): RoyaleSettings | null {
  if (!isObject(raw)) return null;
  if (raw.bots === null) return { bots: null };
  return (BOT_LEVELS as readonly unknown[]).includes(raw.bots) ? { bots: raw.bots as BotLevel } : null;
}

/** A phone's stick and button: each axis from −1 to 1. */
export function parseRoyaleInput(raw: unknown): Input | null {
  if (!isObject(raw) || Object.keys(raw).length !== 3) return null;
  const { x, y, b } = raw;
  if (!finite(x) || !finite(y) || Math.abs(x) > 1 || Math.abs(y) > 1 || typeof b !== 'boolean') return null;
  return { x, y, b };
}

/** The lead TV's word, as strictly as party mode's `parseTvMessage`: the right number of goats, numbers in range, places only at the end. */
export function parseRoyaleHud(raw: unknown, slots: number): { hud: Hud; won: number[] | null } | null {
  if (!isObject(raw)) return null;
  if (!(PHASES as readonly unknown[]).includes(raw.phase)) return null;
  const phase = raw.phase as Hud['phase'];
  if (!Array.isArray(raw.goats) || raw.goats.length !== slots) return null;
  const goats: HudGoat[] = [];
  for (const g of raw.goats) {
    if (!isObject(g)) return null;
    const lives = whole(g.lives, LIVES);
    const kos = whole(g.kos, 99);
    const daze = whole(g.daze, 999);
    if (lives === null || kos === null || daze === null) return null;
    goats.push({ lives, kos, daze });
  }
  if (phase !== 'over') return raw.places === null || raw.places === undefined ? { hud: { phase, goats, places: null }, won: null } : null;
  if (!Array.isArray(raw.places) || raw.places.length !== slots) return null;
  const places: number[] = [];
  for (const p of raw.places) {
    const n = whole(p, slots);
    if (n === null || n < 1) return null;
    places.push(n);
  }
  if (!places.includes(1)) return null;
  return { hud: { phase, goats, places }, won: places.flatMap((p, i) => (p === 1 ? [i] : [])) };
}

const num = (v: unknown, lo: number, hi: number) => (finite(v) ? Math.max(lo, Math.min(hi, v)) : 0);
const orNull = (v: unknown, lo: number, hi: number) => (finite(v) ? Math.max(lo, Math.min(hi, v)) : null);

/** A snapshot rebuilt from what the lead TV sent, with only the fields drawing needs, each in range. Null when it isn't one. */
export function parseRoyaleSnapshot(raw: unknown): Snapshot | null {
  if (!isObject(raw) || !isObject(raw.s)) return null;
  const s = raw.s;
  if (!(PHASES as readonly unknown[]).includes(s.phase) || !Array.isArray(s.goats) || s.goats.length < 2 || s.goats.length > MAX_GOATS) return null;
  if (!Array.isArray(s.rocks) || s.rocks.length > 8) return null;
  const goats: Goat[] = [];
  for (const g of s.goats) {
    if (!isObject(g)) return null;
    goats.push({
      x: num(g.x, -999, 999),
      y: num(g.y, -999, 999),
      vx: num(g.vx, -9999, 9999),
      vy: num(g.vy, -9999, 9999),
      face: num(g.face, -99, 99),
      charge: num(g.charge, 0, 1),
      holding: g.holding === true,
      cooldown: num(g.cooldown, 0, 99),
      dash: num(g.dash, 0, 99),
      power: num(g.power, 0, 9999),
      stun: num(g.stun, 0, 99),
      daze: num(g.daze, 0, 999),
      heavy: num(g.heavy, 0, 99),
      lives: Math.round(num(g.lives, 0, LIVES)),
      kos: Math.round(num(g.kos, 0, 99)),
      fall: orNull(g.fall, 0, 99),
      safe: num(g.safe, 0, 99),
      lastHit: null,
      outAt: orNull(g.outAt, 0, 999),
    });
  }
  const rocks = [];
  for (const r of s.rocks) {
    if (!isObject(r)) return null;
    rocks.push({ x: num(r.x, -999, 999), y: num(r.y, -999, 999), r: num(r.r, 0, 99) });
  }
  const clover = isObject(s.clover) ? { x: num(s.clover.x, -999, 999), y: num(s.clover.y, -999, 999) } : null;
  return {
    s: { phase: s.phase as RoyaleState['phase'], t: num(s.t, 0, 9999), island: num(s.island, 0, 999), goats, rocks, clover, cloverIn: 0, seed: 0, events: [], places: null },
  };
}

export const royaleActivity = brawlActivity<RoyaleSettings, Hud>({
  id: 'royale',
  name: 'Goat Royale',
  slots: MAX_GOATS,
  settings: { initial: ROYALE_SETTINGS, parse: parseRoyaleSettings },
  lineup: (people, settings) => (settings.bots ? MAX_GOATS : people >= 2 ? people : { error: 'Turn on computer goats to brawl alone.' }),
  input: parseRoyaleInput,
  hud: parseRoyaleHud,
  snapshot: parseRoyaleSnapshot,
});
