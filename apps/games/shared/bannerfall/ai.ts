/**
 * Bannerfall's computer players. No React. `botThink` runs inside the rules' `step`
 * (game.ts) every so often for each computer player and says what it does: send a troop,
 * fire the catapult, sound the rally horn. Harder players think more often, earn a little
 * more, keep more farmhands, answer what they see with the troop that beats it, and use
 * their powers well.
 */
import { cantSend, gateOf, keepOf, random, POWERS, type Command, type Game, type Player, type Side, type Unit } from './game';
import { TROOPS, type TroopId } from './troops';

export const BOT_LEVELS = {
  easy: { name: 'Easy', think: 1.7, income: 0.8, farmhands: 1, smart: 0.25, powers: 0.3 },
  normal: { name: 'Normal', think: 1.05, income: 1, farmhands: 2, smart: 0.65, powers: 0.8 },
  hard: { name: 'Hard', think: 0.65, income: 1.12, farmhands: 3, smart: 0.9, powers: 1 },
  lord: { name: 'Warlord', think: 0.5, income: 1.3, farmhands: 4, smart: 1, powers: 1 },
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
      const pushing = mine.filter((u) => u.troop !== 'farmhand' && ahead(side, u.y) > 0.6).length;
      if (fighting >= 5 || pushing >= 5) out.push({ kind: 'rally', player: index });
    }
  }

  // What's coming at each of this player's gates.
  const threat = (gx: number, gy: number) => foes.reduce((n, f) => n + (dist(f.x, f.y, gx, gy) < 34 ? worth(f) : 0), 0);
  const gates = p.gates.filter((i) => gateOf(g, side, i).down <= 0);
  const danger = gates.map((i) => {
    const b = gateOf(g, side, i);
    return { gate: i, threat: threat(b.x, b.y) };
  });
  const keepThreat = threat(keep.x, keep.y);

  // Farmhands early, while home is safe.
  const hands = mine.filter((u) => u.owner === index && u.troop === 'farmhand').length;
  if (hands < level.farmhands && g.t < 240 && keepThreat < 60 && cantSend(g, index, 'farmhand') === null && random(g) < 0.7) {
    out.push({ kind: 'send', player: index, troop: 'farmhand', gate: p.gates[0]! });
    return out;
  }
  if (!gates.length) return out;

  const smart = random(g) < level.smart;
  const want = pickTroop(g, p, foes, mine, smart);
  const worst = danger.reduce((a, b) => (b.threat > a.threat ? b : a));
  const underAttack = worst.threat >= 90 || keepThreat >= 120;

  let troop: TroopId | null = want;
  if (troop && cantSend(g, index, troop, gates[0]) === 'gold') {
    // Saving up, unless there's a fight at the door: then the best thing it can afford now.
    p.plan = troop;
    troop = underAttack ? cheapestReady(g, index, gates[0]!) : null;
  } else if (troop && cantSend(g, index, troop, gates[0]) !== null) {
    troop = cheapestReady(g, index, gates[0]!);
  }
  if (!troop) return out;

  let gate: number;
  if (underAttack) gate = worst.gate;
  else if (smart) {
    // Spread out: the gate with the fewest of our own on its road, and an enemy gate down helps.
    const scored = gates.map((i) => {
      const own = mine.filter((u) => u.road === i && u.troop !== 'farmhand').length;
      return { i, score: -own + random(g) * 1.5 };
    });
    gate = scored.reduce((a, b) => (b.score > a.score ? b : a)).i;
  } else gate = gates[Math.floor(random(g) * gates.length)]!;

  if (cantSend(g, index, troop, gate) === null) {
    out.push({ kind: 'send', player: index, troop, gate });
    if (troop === p.plan) p.plan = undefined;
  }
  return out;
}

function cheapestReady(g: Game, index: number, gate: number): TroopId | null {
  const p = g.players[index]!;
  const list = p.troops.filter((t) => t !== 'farmhand' && cantSend(g, index, t, gate) === null).sort((a, b) => TROOPS[a].cost - TROOPS[b].cost);
  return list[0] ?? null;
}

/** The troop this player wants next: what beats what's coming, when it's thinking well; otherwise a fair mix. */
function pickTroop(g: Game, p: Player, foes: Unit[], mine: Unit[], smart: boolean): TroopId | null {
  const has = (t: TroopId) => p.troops.includes(t);
  const count = (list: Unit[], f: (u: Unit) => boolean) => list.filter(f).length;
  if (p.plan && has(p.plan) && random(g) < 0.8) return p.plan;
  if (smart) {
    const riders = count(foes, (u) => !!TROOPS[u.troop].mounted);
    const archers = count(foes, (u) => u.troop === 'archer' || u.troop === 'mangonel');
    const crowd = count(foes, (u) => u.troop === 'squire' || u.troop === 'archer' || u.troop === 'friar');
    const big = count(foes, (u) => u.troop === 'champion');
    const fighters = count(mine, (u) => u.troop !== 'farmhand' && u.troop !== 'friar');
    const healers = count(mine, (u) => u.troop === 'friar');
    if (riders >= 2 && has('pikeman')) return 'pikeman';
    if (archers >= 3 && has('knight')) return 'knight';
    if (big >= 1 && has('archer') && random(g) < 0.6) return 'archer';
    if (crowd >= 6 && has('champion')) return 'champion';
    if (crowd >= 5 && has('mangonel')) return 'mangonel';
    if (fighters >= 5 && healers < 2 && has('friar')) return 'friar';
    // The enemy gates are thinly held: send a sapper now and then.
    if (has('sapper') && foes.length < 3 && random(g) < 0.3) return 'sapper';
  }
  const weights: Partial<Record<TroopId, number>> = { squire: 5, archer: 4, pikeman: 3, knight: 3, friar: 1.2, sapper: 1.2, mangonel: 1.2, champion: 1.4 };
  const options = p.troops.filter((t) => t !== 'farmhand' && (weights[t] ?? 0) > 0);
  const total = options.reduce((n, t) => n + weights[t]!, 0);
  let r = random(g) * total;
  for (const t of options) {
    r -= weights[t]!;
    if (r <= 0) return t;
  }
  return options[0] ?? null;
}
