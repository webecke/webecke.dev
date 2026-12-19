/**
 * Lowstar's account save (shared/saves.ts): the whole save (save.ts), kept for each person
 * on the phone and in their account once they're signed in.
 */
import type { SaveSpec } from '../saves';
import { HERO_BY_ID } from './data';
import { MAX_TRINKETS, SQUAD_SIZE, levelCap, parseSave, type Owned, type Save, type Trinket } from './save';

const isHero = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(HERO_BY_ID, id);

/** A save from anywhere, checked by `parseSave`; only real heroes' ids get that far. */
export function parseLowstar(raw: unknown): Save {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return parseSave(null);
  const r = raw as Record<string, unknown>;
  const heroes = r.heroes && typeof r.heroes === 'object' ? Object.fromEntries(Object.entries(r.heroes).filter(([id]) => isHero(id))) : r.heroes;
  const squad = Array.isArray(r.squad) ? r.squad.map((id) => (isHero(id) ? id : null)) : r.squad;
  return parseSave({ ...r, heroes, squad });
}

/**
 * Two saves put together, never less than either: every hero either has at its most stars,
 * level and copies and fewest floors left hurt, every trinket either has, and the most of
 * each currency, floor and count.
 */
export function mergeLowstar(a: Save, b: Save): Save {
  // Trinkets: all of a's, then b's. Two phones can each find a different trinket with the
  // same id; b's then gets a new id past both. If a already has the same kind and tier
  // under an id b never handed out, that's b's from an earlier merge (the same copy sent
  // twice), so it isn't added again.
  const trinkets = new Map<number, Trinket>(a.trinkets.map((t) => [t.id, t]));
  let nextTrinket = Math.max(a.nextTrinket, b.nextTrinket);
  const bId = new Map<number, number>();
  const same = (x: Trinket, y: Trinket) => x.kind === y.kind && x.tier === y.tier;
  const taken = new Set<number>();
  for (const t of b.trinkets) {
    const had = trinkets.get(t.id);
    if (!had || same(had, t)) {
      bId.set(t.id, t.id);
      trinkets.set(t.id, t);
      continue;
    }
    const earlier = a.trinkets.find((x) => x.id >= b.nextTrinket && !taken.has(x.id) && same(x, t));
    if (earlier) {
      taken.add(earlier.id);
      bId.set(t.id, earlier.id);
    } else {
      bId.set(t.id, nextTrinket);
      trinkets.set(nextTrinket, { ...t, id: nextTrinket++ });
    }
  }

  const heroes: Record<string, Owned> = {};
  for (const id of new Set([...Object.keys(a.heroes), ...Object.keys(b.heroes)])) {
    const x = a.heroes[id];
    const y = b.heroes[id];
    if (!x || !y) {
      heroes[id] = { ...(x ?? y)!, trinket: null };
      continue;
    }
    const stars = Math.max(x.stars, y.stars) as Owned['stars'];
    heroes[id] = { stars, level: Math.min(levelCap(stars), Math.max(x.level, y.level)), echo: Math.max(x.echo, y.echo), trinket: null, hurt: Math.min(x.hurt, y.hurt) };
  }

  // Who wears what: b's choice first, then a's where that trinket's still free.
  const worn = new Set<number>();
  for (const [id, o] of Object.entries(b.heroes)) {
    const t = o.trinket === null ? undefined : bId.get(o.trinket);
    if (t !== undefined && !worn.has(t)) {
      heroes[id]!.trinket = t;
      worn.add(t);
    }
  }
  for (const [id, o] of Object.entries(a.heroes)) {
    if (heroes[id]!.trinket !== null || o.trinket === null || worn.has(o.trinket) || !trinkets.has(o.trinket)) continue;
    heroes[id]!.trinket = o.trinket;
    worn.add(o.trinket);
  }

  // Past the most a bag holds, the worn ones stay, then the best.
  let kept = [...trinkets.values()];
  if (kept.length > MAX_TRINKETS) {
    const keep = new Set([...kept].sort((p, q) => Number(worn.has(q.id)) - Number(worn.has(p.id)) || q.tier - p.tier).slice(0, MAX_TRINKETS));
    kept = kept.filter((t) => keep.has(t));
    for (const o of Object.values(heroes)) if (o.trinket !== null && !kept.some((t) => t.id === o.trinket)) o.trinket = null;
  }

  const squadOk = (s: (string | null)[]) => s.length === SQUAD_SIZE && s.every((id) => id === null || !!heroes[id]);
  return {
    v: 1,
    crystals: Math.max(a.crystals, b.crystals),
    gold: Math.max(a.gold, b.gold),
    shards: Math.max(a.shards, b.shards),
    heroes,
    squad: [...(squadOk(b.squad) ? b.squad : a.squad)],
    trinkets: kept,
    nextTrinket: Math.max(nextTrinket, ...kept.map((t) => t.id + 1)),
    best: Math.max(a.best, b.best),
    pity5: Math.max(a.pity5, b.pity5),
    pity4: Math.max(a.pity4, b.pity4),
    pulls: Math.max(a.pulls, b.pulls),
    fights: Math.max(a.fights, b.fights),
  };
}

export const LOWSTAR_SAVE: SaveSpec<Save> = { parse: parseLowstar, merge: mergeLowstar };
