/**
 * Bannerfall's computer players. No React. `botThink` runs inside the rules' `step`
 * (game.ts) every so often for each computer player and says what it does: play a card
 * from its hand somewhere (behind a crossing, or in front of whatever's crossed over, a
 * barricade in their way), fire the catapult, sound the rally horn. Every player earns
 * the same and plays from a hand like a person; harder players think more often, answer
 * what they see with the card that beats it, and use their powers well.
 */
import { canPlace, cantSend, keepOf, random, POWERS, type Command, type Game, type Player, type Side, type Unit } from './game';
import { DEPLOY_Y, H, W, onOwnSide, type Pt } from './maps';
import { TROOPS, type TroopId } from './troops';

export const BOT_LEVELS = {
  easy: { name: 'Easy', think: 2.2, smart: 0.15, powers: 0.25 },
  normal: { name: 'Normal', think: 1.05, smart: 0.65, powers: 0.8 },
  hard: { name: 'Hard', think: 0.65, smart: 0.9, powers: 1 },
  lord: { name: 'Warlord', think: 0.5, smart: 1, powers: 1 },
} as const;
export type BotLevel = keyof typeof BOT_LEVELS;
export const BOT_IDS = Object.keys(BOT_LEVELS) as BotLevel[];
export const isBotLevel = (v: unknown): v is BotLevel => typeof v === 'string' && Object.hasOwn(BOT_LEVELS, v);

/** A rough worth of a troop in a fight, for sizing up a crowd. */
const worth = (u: Unit) => TROOPS[u.troop].cost * (u.hp / u.max);
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

/** How far up the field toward the enemy a point is, from 0 (home) to 1 (their keep). */
const ahead = (side: Side, y: number) => (side === 0 ? (160 - y) / 160 : y / 160);

export function botThink(g: Game, index: number): Command[] {
  const p = g.players[index]!;
  const level = BOT_LEVELS[p.bot ?? 'normal'];
  const out: Command[] = [];
  const side = p.side;
  const mine = g.units.filter((u) => u.side === side);
  const foes = g.units.filter((u) => u.side !== side);
  const keep = keepOf(g, side);

  // Powers first.
  if (random(g) < level.powers) {
    const s = g.sides[side];
    if (p.powers.includes('catapult') && s.cd.catapult <= 0) {
      let best: Unit | null = null;
      let bestWorth = 0;
      for (const f of foes) {
        let w = 0;
        for (const o of foes) if (dist(f.x, f.y, o.x, o.y) <= POWERS.catapult.radius) w += worth(o);
        if (w > bestWorth) {
          best = f;
          bestWorth = w;
        }
      }
      const near = best ? dist(best.x, best.y, keep.x, keep.y) < 45 : false;
      if (best && (bestWorth >= 220 || (near && bestWorth >= 120))) {
        // Aim a little ahead of where they're going.
        const lead = side === 0 ? 1.5 : -1.5;
        out.push({ kind: 'catapult', player: index, x: best.x, y: best.y + lead });
      }
    }
    if (p.powers.includes('rally') && s.cd.rally <= 0) {
      const fighting = mine.filter((u) => u.busy).length;
      const pushing = mine.filter((u) => ahead(side, u.y) > 0.6).length;
      if (fighting >= 5 || pushing >= 5) out.push({ kind: 'rally', player: index });
    }
  }

  // What's on our side of the river, and how near home.
  const threat = (x: number, y: number, r: number) => foes.reduce((n, f) => n + (dist(f.x, f.y, x, y) < r ? worth(f) : 0), 0);
  const invaders = foes.filter((f) => onOwnSide(side, f.y));
  const keepThreat = threat(keep.x, keep.y, 34);

  const smart = random(g) < level.smart;
  // The nearest crowd of invaders, if any.
  let front0: Unit | null = null;
  for (const f of invaders) if (!front0 || dist(f.x, f.y, keep.x, keep.y) < dist(front0.x, front0.y, keep.x, keep.y)) front0 = f;
  const danger = (front0 ? threat(front0.x, front0.y, 14) : 0) >= 80 || keepThreat >= 120;
  // A sharp player builds a push: it saves up, then sends a few together over one crossing,
  // the tough one in front and the ones that shoot or heal behind it.
  if (!danger && level.smart >= 0.5) {
    const saveTo = 140 + 260 * level.smart;
    if (p.gold < saveTo) return out;
    const lane = pushLane(g, p, mine);
    const order = [...p.hand].filter((t) => !TROOPS[t].wall).sort((a, b) => toughness(b) - toughness(a));
    let gold = p.gold;
    let army = p.army;
    let first = true;
    for (const t of order) {
      const tr = TROOPS[t];
      if (tr.cost > gold || army + tr.supply > p.cap) continue;
      const at = pushSpot(g, side, lane, t, first);
      if (!at) continue;
      out.push({ kind: 'send', player: index, troop: t, x: at.x, y: at.y });
      gold -= tr.cost;
      army += tr.supply;
      first = false;
      if (out.filter((c) => c.kind === 'send').length >= 3) break;
    }
    return out;
  }
  const want = pickTroop(g, p, foes, mine, smart);
  // The nearest crowd of invaders, if any.
  let front: Unit | null = null;
  for (const f of invaders) if (!front || dist(f.x, f.y, keep.x, keep.y) < dist(front.x, front.y, keep.x, keep.y)) front = f;
  const frontThreat = front ? threat(front.x, front.y, 14) : 0;
  const underAttack = frontThreat >= 80 || keepThreat >= 120;
  const anywhere = { x: keep.x, y: keep.y - (side === 0 ? 12 : -12) };

  let troop: TroopId | null = want;
  const why = troop ? cantSend(g, index, troop, anywhere) : null;
  if (troop && why === 'gold') {
    // Saving up, unless there's a fight at the door: then the best thing it can afford now.
    p.plan = troop;
    troop = underAttack ? cheapestReady(g, index, anywhere) : null;
  } else if (troop && why !== null) {
    troop = cheapestReady(g, index, anywhere);
  }
  if (!troop) return out;

  const at = underAttack && front ? meet(g, side, front, troop) : push(g, p, mine, smart, troop);
  if (at && cantSend(g, index, troop, at) === null) {
    out.push({ kind: 'send', player: index, troop, x: at.x, y: at.y });
    if (troop === p.plan) p.plan = undefined;
  }
  return out;
}

/** How much a troop belongs at the front of a push. */
const toughness = (t: TroopId) => {
  const tr = TROOPS[t];
  return tr.ranged || tr.healer ? 0 : tr.hp + (tr.shield ? 200 : 0) + (tr.mounted ? 60 : 0);
};

/** The crossing for a push: the one in front of the weakest enemy tower still standing, mostly. */
function pushLane(g: Game, p: Player, mine: Unit[]): number {
  const side = p.side;
  const lanes = g.map.lanes;
  const towers = g.buildings.filter((b) => b.side !== side && b.kind === 'tower' && b.hp > 0);
  if (!towers.length || random(g) < 0.2) {
    const own = (x: number) => mine.filter((u) => Math.abs(u.x - x) < 14).length;
    return lanes.reduce((best, x, i) => (own(x) > own(lanes[best]!) ? i : best), Math.floor(random(g) * lanes.length));
  }
  const weak = towers.reduce((a, b) => (b.hp < a.hp ? b : a));
  return lanes.reduce((best, x, i) => (Math.abs(x - weak.x) < Math.abs(lanes[best]! - weak.x) ? i : best), 0);
}

/** Where a troop in a push goes down: behind the crossing, the front one nearest the river. */
function pushSpot(g: Game, side: Side, lane: number, troop: TroopId, front: boolean): Pt | null {
  const x = g.map.lanes[lane] ?? 50;
  const home = side === 0 ? 1 : -1;
  const bank = side === 0 ? DEPLOY_Y : H - DEPLOY_Y;
  const t = TROOPS[troop];
  const back = front ? 2 : t.ranged || t.healer ? 9 : 5;
  return nearestPlace(g, side, { x: x + (random(g) * 2 - 1) * 2, y: bank + home * (back + random(g) * 2) });
}

/** A spot to drop a troop so it meets invaders: in front of them toward home, back a bit for ones that shoot or heal. */
function meet(g: Game, side: Side, front: Unit, troop: TroopId): Pt | null {
  const t = TROOPS[troop];
  const home = side === 0 ? 1 : -1;
  const back = t.wall ? -3 : t.ranged || t.healer ? 9 : t.bomber ? 0 : 4;
  const want = { x: front.x + (random(g) * 2 - 1) * 2, y: front.y + home * back };
  return nearestPlace(g, side, want);
}

/** A spot to drop a troop on the attack: just behind the bank, at a crossing, spread out (or where the help's needed). */
function push(g: Game, p: Player, mine: Unit[], smart: boolean, troop: TroopId): Pt | null {
  const side = p.side;
  const lanes = g.map.lanes.map((x) => (side === 0 ? x : W - x));
  let lane: number;
  if (smart) {
    // The crossing with the fewest of our own near it, or follow up a push that's going well.
    const scored = lanes.map((x) => {
      const own = mine.filter((u) => Math.abs(u.x - x) < 14).length;
      const support = TROOPS[troop].healer || TROOPS[troop].ranged ? own * 1.5 : -own;
      return { x, score: support + random(g) * 1.5 };
    });
    lane = scored.reduce((a, b) => (b.score > a.score ? b : a)).x;
  } else lane = lanes[Math.floor(random(g) * lanes.length)]!;
  const home = side === 0 ? 1 : -1;
  const bank = side === 0 ? DEPLOY_Y : H - DEPLOY_Y;
  // Slow, long-reaching troops start further back.
  const back = TROOPS[troop].ranged || TROOPS[troop].healer ? 10 : 3;
  return nearestPlace(g, side, { x: lane + (random(g) * 2 - 1) * 4, y: bank + home * (back + random(g) * 6) });
}

/** The nearest spot to `want` where this side may drop a troop. */
function nearestPlace(g: Game, side: Side, want: Pt): Pt | null {
  const bank = side === 0 ? DEPLOY_Y : H - DEPLOY_Y;
  const home = side === 0 ? 1 : -1;
  // Pull it back to its own side first.
  const start = { x: Math.max(2, Math.min(W - 2, want.x)), y: side === 0 ? Math.max(bank + 0.5, Math.min(H - 2, want.y)) : Math.min(bank - 0.5, Math.max(2, want.y)) };
  for (let r = 0; r <= 24; r += 2) {
    for (let a = 0; a < 8; a++) {
      const x = start.x + (r ? Math.cos((a / 8) * Math.PI * 2) * r : 0);
      const y = start.y + (r ? Math.sin((a / 8) * Math.PI * 2) * r * 0.6 : 0) + (r ? home * r * 0.3 : 0);
      if (canPlace(g, side, x, y)) return { x, y };
      if (!r) break;
    }
  }
  return null;
}

function cheapestReady(g: Game, index: number, at: Pt): TroopId | null {
  const p = g.players[index]!;
  const list = p.hand.filter((t) => !TROOPS[t].wall && cantSend(g, index, t, at) === null).sort((a, b) => TROOPS[a].cost - TROOPS[b].cost);
  return list[0] ?? null;
}

/** The troop this player wants next: what beats what's coming, when it's thinking well; otherwise a fair mix. */
function pickTroop(g: Game, p: Player, foes: Unit[], mine: Unit[], smart: boolean): TroopId | null {
  const has = (t: TroopId) => p.hand.includes(t);
  const count = (list: Unit[], f: (u: Unit) => boolean) => list.filter(f).length;
  if (p.plan && !has(p.plan)) p.plan = undefined;
  if (p.plan && random(g) < 0.8) return p.plan;
  const invaders = foes.filter((u) => onOwnSide(p.side, u.y)).length;
  if (smart) {
    const riders = count(foes, (u) => !!TROOPS[u.troop].mounted);
    const archers = count(foes, (u) => u.troop === 'archer' || u.troop === 'mangonel');
    const crowd = count(foes, (u) => u.troop === 'squire' || u.troop === 'archer' || u.troop === 'friar');
    const big = count(foes, (u) => u.troop === 'champion');
    const fighters = count(mine, (u) => u.troop !== 'friar');
    const healers = count(mine, (u) => u.troop === 'friar');
    if (invaders >= 2 && has('barricade') && random(g) < 0.5) return 'barricade';
    if (riders >= 2 && has('pikeman')) return 'pikeman';
    if (archers >= 3 && has('knight')) return 'knight';
    if (archers >= 2 && has('shieldbearer')) return 'shieldbearer';
    if (has('ram') && foes.length < 4 && random(g) < 0.4) return 'ram';
    if (big >= 1 && has('archer') && random(g) < 0.6) return 'archer';
    if (crowd >= 6 && has('champion')) return 'champion';
    if (crowd >= 5 && has('mangonel')) return 'mangonel';
    if (fighters >= 5 && healers < 2 && has('friar')) return 'friar';
    // The enemy is thin on the ground: send a sapper at a tower now and then.
    if (has('sapper') && foes.length < 3 && random(g) < 0.3) return 'sapper';
  }
  const weights: Partial<Record<TroopId, number>> = { squire: 5, archer: 4, pikeman: 3, knight: 3, friar: 1.2, sapper: 1.2, shieldbearer: 2, mangonel: 1.2, ram: 1.2, champion: 1.4 };
  const options = p.hand.filter((t) => (weights[t] ?? 0) > 0);
  const total = options.reduce((n, t) => n + weights[t]!, 0);
  let r = random(g) * total;
  for (const t of options) {
    r -= weights[t]!;
    if (r <= 0) return t;
  }
  return options[0] ?? null;
}
