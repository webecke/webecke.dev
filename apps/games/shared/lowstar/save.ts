/**
 * What Lowstar keeps between visits, and everything you do with it outside a fight:
 * summoning with pity, levels, promotions, trinkets, the squad, hurt heroes, and what a
 * floor pays. Plain data in, plain data out; the page keeps it on the phone
 * (src/games/lowstar/storage.ts). No React.
 */
import { HEROES, HERO_BY_ID, ROLE_STATS, STARTERS, TRAIT_STARS, type HeroDef, type Stars } from './data';
import { FLOOR_COUNT, floorReward, isBossFloor, lossReward, type Reward } from './tower';

/* ---------- Heroes you own ---------- */

export interface Owned {
  stars: Stars;
  level: number;
  /** Extra copies summoned, up to 5; each makes the hero a little stronger. */
  echo: number;
  /** The trinket it wears, by id. */
  trinket: number | null;
  /** How many more floors it sits out after falling in a fight. */
  hurt: number;
}

export const TRINKET_KINDS = ['atk', 'hp', 'def', 'spd', 'crit'] as const;
export type TrinketKind = (typeof TRINKET_KINDS)[number];
export const TRINKET_INFO: Record<TrinketKind, { name: string; per: number; unit: '%' | '' }> = {
  atk: { name: 'Fang Charm', per: 5, unit: '%' },
  hp: { name: 'Heart Locket', per: 6, unit: '%' },
  def: { name: 'Shell Brooch', per: 6, unit: '%' },
  spd: { name: 'Feather Pin', per: 3, unit: '' },
  crit: { name: 'Lucky Die', per: 4, unit: '%' },
};
export const TRINKET_STAT: Record<TrinketKind, string> = { atk: 'attack', hp: 'health', def: 'armor', spd: 'speed', crit: 'critical chance' };

export interface Trinket {
  id: number;
  kind: TrinketKind;
  /** 1 to 5. */
  tier: number;
}
export const trinketValue = (t: Trinket) => TRINKET_INFO[t.kind].per * t.tier;
export const trinketText = (t: Trinket) => `+${trinketValue(t)}${TRINKET_INFO[t.kind].unit} ${TRINKET_STAT[t.kind]}`;
export const trinketSellPrice = (t: Trinket) => 40 * t.tier * t.tier;
export const MAX_TRINKETS = 40;

export interface Save {
  v: 1;
  crystals: number;
  gold: number;
  shards: number;
  heroes: Record<string, Owned>;
  /** Up to four heroes, by id. A hurt hero stays in its slot but sits the fight out. */
  squad: (string | null)[];
  trinkets: Trinket[];
  nextTrinket: number;
  /** The highest floor cleared. */
  best: number;
  /** Summons since the last 5-star, and since the last 4-star or better. */
  pity5: number;
  pity4: number;
  pulls: number;
  fights: number;
}

export const START_CRYSTALS = 1000;
export const PULL_COST = 100;
export const SQUAD_SIZE = 4;

const newOwned = (stars: Stars): Owned => ({ stars, level: 1, echo: 0, trinket: null, hurt: 0 });

export function emptySave(): Save {
  return {
    v: 1,
    crystals: START_CRYSTALS,
    gold: 300,
    shards: 0,
    heroes: Object.fromEntries(STARTERS.map((id) => [id, newOwned(HERO_BY_ID[id].base)])),
    squad: [...STARTERS],
    trinkets: [],
    nextTrinket: 1,
    best: 0,
    pity5: 0,
    pity4: 0,
    pulls: 0,
    fights: 0,
  };
}

const int = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : d);

/** A save read back from the phone, checked: anything odd is dropped or set back. */
export function parseSave(raw: unknown): Save {
  const base = emptySave();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1) return base;
  const trinkets: Trinket[] = [];
  const seen = new Set<number>();
  if (Array.isArray(r.trinkets)) {
    for (const t of r.trinkets.slice(0, MAX_TRINKETS)) {
      if (!t || typeof t !== 'object') continue;
      const tt = t as Record<string, unknown>;
      const id = int(tt.id, 1, 1e9, 0);
      if (!id || seen.has(id) || !TRINKET_KINDS.includes(tt.kind as TrinketKind)) continue;
      seen.add(id);
      trinkets.push({ id, kind: tt.kind as TrinketKind, tier: int(tt.tier, 1, 5, 1) });
    }
  }
  const heroes: Record<string, Owned> = {};
  const worn = new Set<number>();
  if (r.heroes && typeof r.heroes === 'object') {
    for (const [id, o] of Object.entries(r.heroes as Record<string, unknown>)) {
      const def = HERO_BY_ID[id];
      if (!def || !o || typeof o !== 'object') continue;
      const oo = o as Record<string, unknown>;
      const stars = int(oo.stars, def.base, 5, def.base) as Stars;
      const trinket = typeof oo.trinket === 'number' && seen.has(oo.trinket) && !worn.has(oo.trinket) ? oo.trinket : null;
      if (trinket !== null) worn.add(trinket);
      heroes[id] = { stars, level: int(oo.level, 1, levelCap(stars), 1), echo: int(oo.echo, 0, 5, 0), trinket, hurt: int(oo.hurt, 0, 3, 0) };
    }
  }
  if (Object.keys(heroes).length === 0) return base;
  const squad: (string | null)[] = Array.from({ length: SQUAD_SIZE }, (_, i) => {
    const id = Array.isArray(r.squad) ? r.squad[i] : null;
    return typeof id === 'string' && heroes[id] ? id : null;
  });
  // The same hero can't stand in two slots.
  squad.forEach((id, i) => {
    if (id && squad.indexOf(id) !== i) squad[i] = null;
  });
  return {
    v: 1,
    crystals: int(r.crystals, 0, 1e9, base.crystals),
    gold: int(r.gold, 0, 1e12, base.gold),
    shards: int(r.shards, 0, 1e9, 0),
    heroes,
    squad,
    trinkets,
    nextTrinket: Math.max(int(r.nextTrinket, 1, 1e9, 1), ...trinkets.map((t) => t.id + 1)),
    best: int(r.best, 0, FLOOR_COUNT, 0),
    pity5: int(r.pity5, 0, 39, 0),
    pity4: int(r.pity4, 0, 9, 0),
    pulls: int(r.pulls, 0, 1e9, 0),
    fights: int(r.fights, 0, 1e9, 0),
  };
}

/* ---------- Stats ---------- */

export const STAR_MULT = [1, 1.18, 1.4, 1.66, 1.98];
export const levelCap = (stars: number) => 10 + 10 * stars;
export const traitAwake = (o: Pick<Owned, 'stars'>) => o.stars >= TRAIT_STARS;

export interface HeroStats {
  hp: number;
  atk: number;
  def: number;
  spd: number;
  crit: number;
}

/** A hero's stats at its stars, level, copies and trinket. */
export function heroStats(def: HeroDef, o: Pick<Owned, 'stars' | 'level' | 'echo'>, trinket?: Trinket | null): HeroStats {
  const role = ROLE_STATS[def.role];
  const t = def.tweak ?? {};
  const mult = (1 + 0.06 * (def.base - 1)) * STAR_MULT[o.stars - 1] * (1 + 0.08 * (o.level - 1)) * (1 + 0.06 * o.echo);
  const pct = (k: 'atk' | 'hp' | 'def') => (trinket?.kind === k ? 1 + trinketValue(trinket) / 100 : 1);
  const tough = def.trait === 'tough' && traitAwake(o) ? 1.15 : 1;
  return {
    hp: Math.round(role.hp * (1 + (t.hp ?? 0)) * mult * pct('hp') * tough),
    atk: Math.round(role.atk * (1 + (t.atk ?? 0)) * mult * pct('atk')),
    def: Math.round(role.def * (1 + (t.def ?? 0)) * mult * pct('def')),
    spd: Math.round(role.spd * (1 + (t.spd ?? 0)) + 2 * (o.stars - 1) + (trinket?.kind === 'spd' ? trinketValue(trinket) : 0)),
    crit: 0.05 + (def.trait === 'keen' && traitAwake(o) ? 0.15 : 0) + (trinket?.kind === 'crit' ? trinketValue(trinket) / 100 : 0),
  };
}

/** A rough number for how strong a hero is, for sorting and the squad's total. */
export function power(s: HeroStats): number {
  return Math.round(s.hp * 0.3 + s.atk * 3 + s.def * 2 + s.spd * 2 + s.crit * 200);
}

export const trinketOf = (save: Save, o: Owned) => (o.trinket === null ? null : (save.trinkets.find((t) => t.id === o.trinket) ?? null));
export const statsOf = (save: Save, id: string) => heroStats(HERO_BY_ID[id], save.heroes[id], trinketOf(save, save.heroes[id]));

/* ---------- Levels and stars ---------- */

/** Gold to go from `level` to the next. */
export const levelCost = (level: number) => Math.round(8 * Math.pow(level, 1.5));
/** Star shards to go from `stars` to the next. */
export const PROMOTE_COST = [10, 25, 60, 120];
export const promoteCost = (stars: number) => PROMOTE_COST[stars - 1] ?? Infinity;

export function canLevel(save: Save, id: string): boolean {
  const o = save.heroes[id];
  return !!o && o.level < levelCap(o.stars) && save.gold >= levelCost(o.level);
}

/** Level a hero up once, or as many times as `times` and the gold allow. */
export function levelUp(save: Save, id: string, times = 1): Save {
  let s = save;
  for (let i = 0; i < times && canLevel(s, id); i++) {
    const o = s.heroes[id];
    s = { ...s, gold: s.gold - levelCost(o.level), heroes: { ...s.heroes, [id]: { ...o, level: o.level + 1 } } };
  }
  return s;
}

/** Can it be promoted: at its level cap, below 5 stars, with the shards. */
export function canPromote(save: Save, id: string): boolean {
  const o = save.heroes[id];
  return !!o && o.stars < 5 && o.level >= levelCap(o.stars) && save.shards >= promoteCost(o.stars);
}

export function promote(save: Save, id: string): Save {
  if (!canPromote(save, id)) return save;
  const o = save.heroes[id];
  return { ...save, shards: save.shards - promoteCost(o.stars), heroes: { ...save.heroes, [id]: { ...o, stars: (o.stars + 1) as Stars } } };
}

/* ---------- The squad ---------- */

export const isReady = (save: Save, id: string | null) => !!id && !!save.heroes[id] && save.heroes[id].hurt === 0;
/** The heroes who'd fight now: in the squad and not hurt. */
export const fighters = (save: Save) => save.squad.filter((id): id is string => isReady(save, id));

/** Put a hero in a squad slot (or empty it with null). A hero already in another slot swaps over. */
export function setSlot(save: Save, slot: number, id: string | null): Save {
  if (slot < 0 || slot >= SQUAD_SIZE || (id && !save.heroes[id])) return save;
  const squad = [...save.squad];
  const from = id ? squad.indexOf(id) : -1;
  if (from >= 0) squad[from] = squad[slot];
  squad[slot] = id;
  return { ...save, squad };
}

/* ---------- Hurt heroes ---------- */

/** Floors a hero sits out after falling. */
export const HURT_FLOORS = 3;
export const mendCost = (o: Owned) => 50 + 15 * o.level;

/** Pay gold to have a hurt hero back now. */
export function mend(save: Save, id: string): Save {
  const o = save.heroes[id];
  if (!o || o.hurt === 0 || save.gold < mendCost(o)) return save;
  return { ...save, gold: save.gold - mendCost(o), heroes: { ...save.heroes, [id]: { ...o, hurt: 0 } } };
}

/** When every hero you have is hurt, you can rest a floor for free. */
export const mustRest = (save: Save) => Object.values(save.heroes).every((o) => o.hurt > 0);
export function rest(save: Save): Save {
  if (!mustRest(save)) return save;
  return { ...save, heroes: tickHurt(save.heroes) };
}

function tickHurt(heroes: Record<string, Owned>): Record<string, Owned> {
  return Object.fromEntries(Object.entries(heroes).map(([id, o]) => [id, o.hurt > 0 ? { ...o, hurt: o.hurt - 1 } : o]));
}

/* ---------- Trinkets ---------- */

/** Wear a trinket (it comes off whoever wore it), or take one off with null. */
export function equip(save: Save, heroId: string, trinketId: number | null): Save {
  if (!save.heroes[heroId] || (trinketId !== null && !save.trinkets.some((t) => t.id === trinketId))) return save;
  const heroes = Object.fromEntries(
    Object.entries(save.heroes).map(([id, o]) => {
      if (id === heroId) return [id, { ...o, trinket: trinketId }];
      if (trinketId !== null && o.trinket === trinketId) return [id, { ...o, trinket: null }];
      return [id, o];
    }),
  );
  return { ...save, heroes };
}

export function sell(save: Save, trinketId: number): Save {
  const t = save.trinkets.find((x) => x.id === trinketId);
  if (!t) return save;
  const heroes = Object.fromEntries(Object.entries(save.heroes).map(([id, o]) => [id, o.trinket === trinketId ? { ...o, trinket: null } : o]));
  return { ...save, gold: save.gold + trinketSellPrice(t), heroes, trinkets: save.trinkets.filter((x) => x.id !== trinketId) };
}

/** A trinket found on a floor: better the higher you climb. */
export function rollTrinket(floor: number, id: number, rng: () => number): Trinket {
  const kind = TRINKET_KINDS[Math.floor(rng() * TRINKET_KINDS.length)];
  const tier = Math.max(1, Math.min(5, 1 + Math.floor(floor / 22) + (rng() < 0.35 ? 1 : 0)));
  return { id, kind, tier };
}

/* ---------- Summoning ---------- */

/** The chance of a 5-star on a pull: 2%, rising from the 31st pull since the last, sure on the 40th. */
export const PITY5 = 40;
export const SOFT_PITY5 = 30;
/** A 4-star or better at least every 10 pulls. */
export const PITY4 = 10;
export const RATES: Record<Stars, number> = { 5: 0.02, 4: 0.08, 3: 0.2, 2: 0.3, 1: 0.4 };

export function chance5(pity5: number): number {
  const n = pity5 + 1;
  if (n >= PITY5) return 1;
  return Math.min(1, RATES[5] + Math.max(0, n - SOFT_PITY5) * 0.08);
}

export interface Pull {
  id: string;
  stars: Stars;
  isNew: boolean;
  /** An extra copy: the hero's echo went up. */
  echo: boolean;
  /** Shards from a copy. */
  shards: number;
}

const SHARDS_FOR: Record<Stars, number> = { 1: 2, 2: 4, 3: 8, 4: 15, 5: 30 };

/** Summon `n` heroes, if the crystals allow. */
export function summon(save: Save, n: number, rng: () => number): { save: Save; pulls: Pull[] } {
  if (n < 1 || save.crystals < n * PULL_COST) return { save, pulls: [] };
  let s: Save = { ...save, heroes: { ...save.heroes }, crystals: save.crystals - n * PULL_COST };
  const pulls: Pull[] = [];
  for (let i = 0; i < n; i++) {
    let stars: Stars;
    const r = rng();
    if (r < chance5(s.pity5)) stars = 5;
    else if (s.pity4 + 1 >= PITY4 || rng() < RATES[4] / (1 - RATES[5])) stars = 4;
    else {
      const q = rng() * (RATES[3] + RATES[2] + RATES[1]);
      stars = q < RATES[3] ? 3 : q < RATES[3] + RATES[2] ? 2 : 1;
    }
    s.pity5 = stars === 5 ? 0 : s.pity5 + 1;
    s.pity4 = stars >= 4 ? 0 : s.pity4 + 1;
    s.pulls += 1;
    const pool = HEROES.filter((h) => h.base === stars);
    const def = pool[Math.floor(rng() * pool.length)];
    const had = s.heroes[def.id];
    if (!had) {
      s.heroes[def.id] = newOwned(def.base);
      pulls.push({ id: def.id, stars, isNew: true, echo: false, shards: 0 });
    } else if (had.echo < 5) {
      const shards = Math.floor(SHARDS_FOR[stars] / 2);
      s.heroes[def.id] = { ...had, echo: had.echo + 1 };
      s.shards += shards;
      pulls.push({ id: def.id, stars, isNew: false, echo: true, shards });
    } else {
      s.shards += SHARDS_FOR[stars];
      pulls.push({ id: def.id, stars, isNew: false, echo: false, shards: SHARDS_FOR[stars] });
    }
  }
  // A new hero fills an empty squad slot.
  for (const p of pulls) {
    const empty = s.squad.indexOf(null);
    if (p.isNew && empty >= 0) s = { ...s, squad: s.squad.map((x, i) => (i === empty ? p.id : x)) };
  }
  return { save: s, pulls };
}

/* ---------- After a fight ---------- */

export interface FloorResult {
  save: Save;
  reward: Reward;
  first: boolean;
  trinket: Trinket | null;
  /** Heroes that fell and now sit out. */
  hurt: string[];
}

/** Can this floor be played: cleared already, or the next one up. */
export const isOpen = (save: Save, floor: number) => floor >= 1 && floor <= Math.min(FLOOR_COUNT, save.best + 1);

/**
 * Settle a fight: every hero hurt before it gets one floor closer to fighting again, the
 * ones that fell sit out the next 3 floors, and the floor pays out.
 */
export function finishFloor(save: Save, floor: number, won: boolean, fallen: string[], rng: () => number): FloorResult {
  const first = won && floor > save.best;
  const reward = won ? floorReward(floor, first) : lossReward(floor);
  const heroes = tickHurt(save.heroes);
  const hurt = fallen.filter((id) => heroes[id]);
  for (const id of hurt) heroes[id] = { ...heroes[id], hurt: HURT_FLOORS };
  let trinket: Trinket | null = null;
  let s: Save = {
    ...save,
    heroes,
    gold: save.gold + reward.gold,
    crystals: save.crystals + reward.crystals,
    shards: save.shards + reward.shards,
    best: first ? floor : save.best,
    fights: save.fights + 1,
  };
  const dropChance = !won ? 0 : first ? (isBossFloor(floor) ? 1 : 0.6) : 0.25;
  if (s.trinkets.length < MAX_TRINKETS && rng() < dropChance) {
    trinket = rollTrinket(floor + (isBossFloor(floor) && first ? 10 : 0), s.nextTrinket, rng);
    s = { ...s, trinkets: [...s.trinkets, trinket], nextTrinket: s.nextTrinket + 1 };
  }
  return { save: s, reward, first, trinket, hurt };
}
