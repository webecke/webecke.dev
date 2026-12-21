/**
 * A Lowstar fight: up to four heroes against waves of monsters, turn by turn.
 *
 * - **Turn order** comes from speed. Everyone runs the same 10,000-step track; whoever
 *   reaches the end first acts, then starts again. Faster fighters act more often, and
 *   some moves push a fighter forward or back along the track.
 * - **Skill points** are shared by the squad, up to 5. A basic attack earns one; a skill
 *   spends one.
 * - **Charge**: acting and being hit fill a hero's charge. A full charge lets the hero cut
 *   in with an ultimate at any moment the squad is choosing a move.
 * - **Guard**: each monster has a guard that only its weak elements crack. Breaking it
 *   deals extra damage, knocks the monster back in line, and does something by element
 *   (data.ts). A broken monster takes 10% more damage until its next turn, when it
 *   recovers. Breaking a boss while it gathers power stops its slam.
 *
 * The rules mutate the battle they're given; the page copies it first. Random rolls come
 * from the battle's own seed, so a seed and the same choices always play the same.
 * No React.
 */
import {
  BEHAVIOR_INFO,
  BOSS_MOVE_INFO,
  ELEMENT_INFO,
  HERO_BY_ID,
  MONSTER_BY_ID,
  ROLE_INFO,
  BOSSES,
  type Behavior,
  type BossMove,
  type Element,
  type HeroDef,
  type Role,
  type Shape,
  type Trait,
} from './data';
import { foeScale, floorPlan, type FoeSpec } from './tower';
import type { HeroStats } from './save';

export const TRACK = 10000;
export const MAX_SP = 5;
export const START_SP = 3;

export type StatName = 'atk' | 'def' | 'spd';
export interface Buff {
  stat: StatName;
  /** A fraction: 0.3 is 30% more, −0.25 is 25% less. */
  amount: number;
  turns: number;
}
export interface Dot {
  kind: 'burn' | 'shock';
  dmg: number;
  turns: number;
}

export interface Fighter {
  side: 'hero' | 'foe';
  /** The hero's id, or `f<n>` for a monster. */
  key: string;
  name: string;
  /** Heroes: their element. Monsters have none. */
  element: Element | null;
  role: Role | null;
  /** A hero's trait, if it's awake. */
  trait: Trait | null;
  /** A monster's look. */
  shape: Shape | null;
  color: string;
  boss: boolean;
  maxHp: number;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  crit: number;
  energy: number;
  ultCost: number;
  guard: number;
  maxGuard: number;
  weak: Element[];
  broken: boolean;
  frozen: boolean;
  gauge: number;
  buffs: Buff[];
  dots: Dot[];
  shield: number;
  shieldTurns: number;
  behavior: Behavior | null;
  pattern: BossMove[] | null;
  minions: string[];
  /** Turns taken; bosses use it to walk their pattern. */
  step: number;
  charging: boolean;
  enraged: boolean;
  down: boolean;
}

export type EventKind = 'dmg' | 'heal' | 'shield' | 'break' | 'down' | 'buff' | 'text' | 'wave' | 'ult';
export interface BattleEvent {
  id: number;
  kind: EventKind;
  key: string | null;
  amount?: number;
  crit?: boolean;
  text: string;
}

export interface Battle {
  floor: number;
  heroes: Fighter[];
  foes: Fighter[];
  /** The waves still to come. */
  waves: FoeSpec[][];
  wave: number;
  waveCount: number;
  sp: number;
  seed: number;
  /** The hero whose move it is, by index, or null while nobody's choosing. */
  current: number | null;
  events: BattleEvent[];
  nextEvent: number;
  nextFoe: number;
  result: null | 'won' | 'lost';
  turns: number;
}

export interface HeroLoadout {
  def: HeroDef;
  stats: HeroStats;
  traitAwake: boolean;
}

/* ---------- Random rolls and the log ---------- */

function rand(b: Battle): number {
  b.seed = (b.seed + 0x6d2b79f5) >>> 0;
  let t = b.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function log(b: Battle, kind: EventKind, key: string | null, text: string, extra: { amount?: number; crit?: boolean } = {}) {
  b.events.push({ id: b.nextEvent++, kind, key, text, ...extra });
  // Keep the log short; the page only needs the newest.
  if (b.events.length > 80) b.events.splice(0, b.events.length - 80);
}

/* ---------- Setting up ---------- */

function heroFighter(l: HeroLoadout): Fighter {
  const trait = l.traitAwake ? l.def.trait : null;
  const cost = ROLE_INFO[l.def.role].ultCost;
  return {
    side: 'hero',
    key: l.def.id,
    name: l.def.name.split(' ')[0],
    element: l.def.element,
    role: l.def.role,
    trait,
    shape: null,
    color: ELEMENT_INFO[l.def.element].color,
    boss: false,
    maxHp: l.stats.hp,
    hp: l.stats.hp,
    atk: l.stats.atk,
    def: l.stats.def,
    spd: l.stats.spd,
    crit: l.stats.crit,
    energy: trait === 'charged' ? cost / 2 : 0,
    ultCost: cost,
    guard: 0,
    maxGuard: 0,
    weak: [],
    broken: false,
    frozen: false,
    gauge: trait === 'quick' ? (TRACK * 2) / 3 : TRACK,
    buffs: [],
    dots: [],
    shield: 0,
    shieldTurns: 0,
    behavior: null,
    pattern: null,
    minions: [],
    step: 0,
    charging: false,
    enraged: false,
    down: false,
  };
}

/** A plain monster's stats on floor 1. */
const PLAIN = { hp: 96, atk: 25, def: 14, spd: 92 };

function foeFighter(b: Battle, spec: FoeSpec): Fighter {
  const s = foeScale(b.floor);
  const def = spec.kind === 'boss' ? BOSSES.find((x) => x.id === spec.id)! : MONSTER_BY_ID[spec.id];
  const boss = spec.kind === 'boss';
  const guardUp = boss ? 0 : Math.floor(Math.min(b.floor, 100) / 25) * 10;
  const hp = Math.round(PLAIN.hp * s * def.hp);
  return {
    side: 'foe',
    key: `f${b.nextFoe++}`,
    name: def.name,
    element: null,
    role: null,
    trait: null,
    shape: def.shape,
    color: def.color,
    boss,
    maxHp: hp,
    hp,
    atk: Math.round(PLAIN.atk * s * def.atk),
    def: Math.round(PLAIN.def * s * def.def),
    spd: Math.round((PLAIN.spd + Math.min(b.floor, 100) * 0.25 + Math.max(0, b.floor - 100) * 0.04) * def.spd),
    crit: 0.05,
    energy: 0,
    ultCost: 0,
    guard: def.guard * 10 + guardUp,
    maxGuard: def.guard * 10 + guardUp,
    weak: [...def.weak],
    broken: false,
    frozen: false,
    gauge: TRACK,
    buffs: [],
    dots: [],
    shield: 0,
    shieldTurns: 0,
    behavior: boss ? null : (def as { behavior: Behavior }).behavior,
    pattern: boss ? [...(def as { pattern: BossMove[] }).pattern] : null,
    minions: boss ? [...(def as { minions: string[] }).minions] : [],
    step: 0,
    charging: false,
    enraged: false,
    down: false,
  };
}

/** A fight on a floor with these heroes (up to four, in squad order). */
export function startBattle(floor: number, squad: HeroLoadout[], seed: number): Battle {
  const plan = floorPlan(floor);
  const b: Battle = {
    floor: plan.floor,
    heroes: squad.slice(0, 4).map(heroFighter),
    foes: [],
    waves: plan.waves.slice(1),
    wave: 1,
    waveCount: plan.waves.length,
    sp: START_SP,
    seed: seed >>> 0,
    current: null,
    events: [],
    nextEvent: 1,
    nextFoe: 1,
    result: null,
    turns: 0,
  };
  b.foes = plan.waves[0].map((spec) => foeFighter(b, spec));
  log(b, 'wave', null, plan.waves.length > 1 ? `Wave 1 of ${plan.waves.length}` : 'Fight!');
  return b;
}

/** Make a squad's loadouts from hero definitions and stats. */
export function loadout(id: string, stats: HeroStats, traitAwake: boolean): HeroLoadout {
  return { def: HERO_BY_ID[id], stats, traitAwake };
}

/* ---------- Stats in the moment ---------- */

const sumBuff = (f: Fighter, stat: StatName) => f.buffs.reduce((s, x) => (x.stat === stat ? s + x.amount : s), 0);
export const atkNow = (f: Fighter) => Math.max(0, f.atk * (1 + sumBuff(f, 'atk')));
export const defNow = (f: Fighter) => Math.max(0, f.def * (1 + sumBuff(f, 'def')));
export const spdNow = (f: Fighter) => Math.max(f.spd * 0.3, f.spd * (1 + sumBuff(f, 'spd')));
export const isUp = (f: Fighter) => !f.down;

/** Who acts next, in order: the next `n` turns, for the line along the top. */
export function turnOrder(b: Battle, n = 6): Fighter[] {
  const live = [...b.heroes, ...b.foes].filter(isUp).map((f) => ({ f, gauge: f.gauge, spd: spdNow(f) }));
  const out: Fighter[] = [];
  if (b.current !== null) out.push(b.heroes[b.current]);
  for (let i = 0; out.length < n && live.length && i < n * 4; i++) {
    let best = live[0];
    for (const x of live) if (x.gauge / x.spd < best.gauge / best.spd) best = x;
    const t = best.gauge / best.spd;
    for (const x of live) x.gauge -= t * x.spd;
    out.push(best.f);
    best.gauge = TRACK;
  }
  return out.slice(0, n);
}

/* ---------- Hits, heals and breaks ---------- */

function damage(b: Battle, from: Fighter, to: Fighter, mult: number, guardHit: number): number {
  if (to.down || b.result) return 0;
  const a = atkNow(from);
  const d = defNow(to);
  let dmg = a * mult * (1 - d / (d + from.atk * 3));
  if (to.broken) dmg *= 1.1;
  if (from.trait === 'finisher' && to.hp < to.maxHp / 2) dmg *= 1.3;
  const crit = rand(b) < from.crit;
  if (crit) dmg *= 1.5;
  dmg = Math.max(1, Math.round(dmg * (0.95 + rand(b) * 0.1)));
  let left = dmg;
  if (to.shield > 0) {
    const soak = Math.min(to.shield, left);
    to.shield -= soak;
    left -= soak;
  }
  to.hp = Math.max(0, to.hp - left);
  log(b, 'dmg', to.key, `${from.name} hits ${to.name} for ${dmg}`, { amount: dmg, crit });
  if (to.side === 'hero') to.energy = Math.min(to.ultCost, to.energy + 10);
  if (from.side === 'hero' && from.element && to.weak.includes(from.element) && !to.broken && to.guard > 0 && guardHit > 0) {
    to.guard -= guardHit * (from.trait === 'breaker' ? 1.5 : 1);
    if (to.guard <= 0 && to.hp > 0) breakGuard(b, from, to);
  }
  if (to.hp <= 0) fall(b, from, to);
  else if (to.boss && !to.enraged && to.hp < to.maxHp / 2) {
    to.enraged = true;
    to.buffs.push({ stat: 'spd', amount: 0.15, turns: 999 });
    log(b, 'text', to.key, `${to.name} is enraged and moves faster!`);
  }
  return dmg;
}

function breakGuard(b: Battle, from: Fighter, to: Fighter) {
  const el = from.element!;
  to.guard = 0;
  to.broken = true;
  to.gauge += TRACK * 0.25;
  const info = ELEMENT_INFO[el];
  log(b, 'break', to.key, `${to.name}'s guard breaks! It ${info.breakText}.`);
  const extra = Math.round(from.atk * 1.2 * (1 - defNow(to) / (defNow(to) + from.atk * 3)));
  to.hp = Math.max(0, to.hp - extra);
  log(b, 'dmg', to.key, `Break damage: ${extra}`, { amount: extra });
  if (el === 'ember') to.dots.push({ kind: 'burn', dmg: Math.round(from.atk * 0.5), turns: 2 });
  if (el === 'spark') to.dots.push({ kind: 'shock', dmg: Math.round(from.atk * 0.45), turns: 2 });
  if (el === 'tide') to.frozen = true;
  if (el === 'gale') to.gauge += TRACK * 0.2;
  if (el === 'stone') to.buffs.push({ stat: 'def', amount: -0.3, turns: 2 });
  if (el === 'dusk') to.buffs.push({ stat: 'spd', amount: -0.25, turns: 2 });
  if (to.charging && to.pattern) {
    to.charging = false;
    // Skip the slam it was gathering for.
    if (to.pattern[to.step % to.pattern.length] === 'slam') to.step += 1;
    log(b, 'text', to.key, `${to.name}'s slam is stopped!`);
  }
  if (to.hp <= 0) fall(b, from, to);
}

function fall(b: Battle, from: Fighter | null, to: Fighter) {
  if (to.down) return;
  to.down = true;
  to.hp = 0;
  to.shield = 0;
  to.dots = [];
  log(b, 'down', to.key, to.side === 'hero' ? `${to.name} falls!` : `${to.name} is defeated.`);
  if (from && from.side === 'hero' && !from.down) from.energy = Math.min(from.ultCost, from.energy + 10);
}

function heal(b: Battle, to: Fighter, amount: number, by: Fighter) {
  if (to.down) return;
  const n = Math.round(amount * (by.trait === 'steady' ? 1.2 : 1));
  const was = to.hp;
  to.hp = Math.min(to.maxHp, to.hp + n);
  log(b, 'heal', to.key, `${to.name} heals ${to.hp - was}`, { amount: to.hp - was });
}

function shieldOn(b: Battle, to: Fighter, amount: number, turns: number, by: Fighter) {
  if (to.down) return;
  const n = Math.round(amount * (by.trait === 'steady' ? 1.2 : 1));
  to.shield = Math.max(to.shield, n);
  to.shieldTurns = Math.max(to.shieldTurns, turns);
  log(b, 'shield', to.key, `${to.name} is shielded for ${n}`, { amount: n });
}

function buff(b: Battle, to: Fighter, stat: StatName, amount: number, turns: number, text: string) {
  if (to.down) return;
  to.buffs.push({ stat, amount, turns });
  log(b, 'buff', to.key, text);
}

/* ---------- Whose turn ---------- */

const liveHeroes = (b: Battle) => b.heroes.filter(isUp);
const liveFoes = (b: Battle) => b.foes.filter(isUp);

/** After anything happens: the next wave comes in, or the fight ends. */
function settle(b: Battle) {
  if (b.result) return;
  if (liveHeroes(b).length === 0) {
    b.result = 'lost';
    b.current = null;
    log(b, 'text', null, 'Your squad has fallen.');
    return;
  }
  if (liveFoes(b).length === 0) {
    const next = b.waves.shift();
    if (!next) {
      b.result = 'won';
      b.current = null;
      log(b, 'text', null, 'Floor cleared!');
      return;
    }
    b.wave += 1;
    b.foes = next.map((spec) => foeFighter(b, spec));
    log(b, 'wave', null, `Wave ${b.wave} of ${b.waveCount}`);
  }
}

/** The start of someone's turn: burns and shocks bite, shields wear off, a broken guard comes back. Returns false if the turn is lost. */
function turnStart(b: Battle, f: Fighter): boolean {
  for (const d of f.dots) {
    const n = Math.max(1, Math.round(d.dmg * (1 - defNow(f) / (defNow(f) + d.dmg * 6))));
    f.hp = Math.max(0, f.hp - n);
    log(b, 'dmg', f.key, `${f.name} takes ${n} from ${d.kind === 'burn' ? 'its burn' : 'the shock'}`, { amount: n });
    d.turns -= 1;
  }
  f.dots = f.dots.filter((d) => d.turns > 0);
  if (f.hp <= 0) {
    fall(b, null, f);
    settle(b);
    return false;
  }
  if (f.shieldTurns > 0) {
    f.shieldTurns -= 1;
    if (f.shieldTurns === 0) f.shield = 0;
  }
  if (f.broken) {
    f.broken = false;
    f.guard = f.maxGuard;
    if (f.frozen) {
      f.frozen = false;
      log(b, 'text', f.key, `${f.name} is frozen and loses its turn.`);
      return false;
    }
  }
  return true;
}

function turnEnd(f: Fighter) {
  for (const x of f.buffs) x.turns -= 1;
  f.buffs = f.buffs.filter((x) => x.turns > 0);
  f.gauge = TRACK;
}

/**
 * Move the fight on to the next turn. A monster's turn plays out here and returns 'foe';
 * a hero's turn returns 'hero' and waits for `act` (or `autoTurn`). Returns 'done' once
 * the fight is over, and 'hero' again while a hero is still choosing.
 */
export function step(b: Battle): 'hero' | 'foe' | 'done' {
  if (b.result) return 'done';
  if (b.current !== null) return 'hero';
  const live = [...b.heroes, ...b.foes].filter(isUp);
  let next = live[0];
  for (const f of live) if (f.gauge / spdNow(f) < next.gauge / spdNow(next)) next = f;
  const t = next.gauge / spdNow(next);
  for (const f of live) f.gauge = Math.max(0, f.gauge - t * spdNow(f));
  next.gauge = 0;
  b.turns += 1;
  if (!turnStart(b, next)) {
    turnEnd(next);
    return b.result ? 'done' : next.side;
  }
  if (next.side === 'hero') {
    b.current = b.heroes.indexOf(next);
    return 'hero';
  }
  foeTurn(b, next);
  turnEnd(next);
  settle(b);
  return 'foe';
}

/* ---------- Monsters' turns ---------- */

function pickHero(b: Battle): Fighter {
  const live = liveHeroes(b);
  const weights = live.map((h) => (h.role === 'warden' ? 3 : 1));
  let r = rand(b) * weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < live.length; i++) {
    r -= weights[i];
    if (r <= 0) return live[i];
  }
  return live[live.length - 1];
}

function hitAll(b: Battle, from: Fighter, mult: number) {
  for (const h of liveHeroes(b)) damage(b, from, h, mult, 0);
}

function foeTurn(b: Battle, f: Fighter) {
  f.step += 1;
  if (f.pattern) return bossTurn(b, f);
  const odd = f.step % 2 === 1;
  switch (f.behavior) {
    case 'cleave':
      if (!odd) {
        log(b, 'text', f.key, `${f.name} lashes out at everyone!`);
        hitAll(b, f, 0.6);
      } else damage(b, f, pickHero(b), 1, 0);
      break;
    case 'rally':
      if (odd) {
        for (const x of liveFoes(b)) buff(b, x, 'atk', 0.25, 2, `${x.name} is powered up`);
      } else damage(b, f, pickHero(b), 1, 0);
      break;
    case 'drain': {
      const n = damage(b, f, pickHero(b), 0.9, 0);
      heal(b, f, n * 0.4, f);
      break;
    }
    case 'sap': {
      const h = pickHero(b);
      damage(b, f, h, 0.85, 0);
      if (!h.down) {
        h.energy = Math.max(0, h.energy - 15);
        log(b, 'text', h.key, `${h.name}'s charge is drained`);
      }
      break;
    }
    default:
      damage(b, f, pickHero(b), 1, 0);
  }
}

/** The move a boss makes on its next turn. */
export const nextBossMove = (f: Fighter): BossMove | null => (f.pattern ? f.pattern[f.step % f.pattern.length] : null);

function bossTurn(b: Battle, f: Fighter) {
  const pattern = f.pattern!;
  const move = pattern[(f.step - 1) % pattern.length];
  switch (move) {
    case 'hit':
      damage(b, f, pickHero(b), 1.5, 0);
      break;
    case 'sweep':
      log(b, 'text', f.key, `${f.name} sweeps the squad!`);
      hitAll(b, f, 0.8);
      break;
    case 'charge':
      f.charging = true;
      log(b, 'text', f.key, `${f.name} gathers power… break its guard to stop it!`);
      break;
    case 'slam':
      log(b, 'text', f.key, `${f.name} slams down!`);
      hitAll(b, f, f.charging ? 1.8 : 1);
      f.charging = false;
      break;
    case 'call':
      if (liveFoes(b).length < 4) {
        const id = f.minions[Math.floor(f.step / pattern.length) % f.minions.length];
        const m = foeFighter(b, { kind: 'monster', id });
        m.gauge = TRACK;
        b.foes.splice(b.foes.indexOf(f), 0, m);
        log(b, 'text', f.key, `${f.name} calls a ${m.name}!`);
      } else hitAll(b, f, 0.6);
      break;
  }
}

/* ---------- Heroes' moves ---------- */

export type Move = 'basic' | 'skill';

/** Does this move need a monster picked? */
export const movePicksFoe = (role: Role | null, move: Move | 'ult') => move === 'basic' || role === 'striker' || role === 'sweeper' || role === 'hexer';

export const canSkill = (b: Battle) => b.sp >= 1;
export const canUlt = (b: Battle, i: number) => !b.result && !!b.heroes[i] && !b.heroes[i].down && b.heroes[i].energy >= b.heroes[i].ultCost && liveFoes(b).length > 0;

function foeAt(b: Battle, i: number): Fighter {
  const f = b.foes[i];
  return f && !f.down ? f : liveFoes(b)[0];
}

function neighbors(b: Battle, i: number): Fighter[] {
  const out: Fighter[] = [];
  for (let j = i - 1; j >= 0; j--)
    if (!b.foes[j].down) {
      out.push(b.foes[j]);
      break;
    }
  for (let j = i + 1; j < b.foes.length; j++)
    if (!b.foes[j].down) {
      out.push(b.foes[j]);
      break;
    }
  return out;
}

/** The ally a herald powers up: the strongest hitter other than itself. */
function strongestAlly(b: Battle, me: Fighter): Fighter {
  const others = liveHeroes(b).filter((h) => h !== me);
  if (!others.length) return me;
  return others.reduce((a, h) => (atkNow(h) > atkNow(a) ? h : a));
}

function skill(b: Battle, me: Fighter, target: number) {
  const foe = foeAt(b, target);
  switch (me.role) {
    case 'striker':
      damage(b, me, foe, 2, 20);
      break;
    case 'sweeper': {
      const side = neighbors(b, b.foes.indexOf(foe));
      damage(b, me, foe, 1.2, 20);
      for (const n of side) damage(b, me, n, 0.6, 10);
      break;
    }
    case 'warden':
      for (const h of liveHeroes(b)) shieldOn(b, h, me.maxHp * 0.1 + me.def * 0.8, 2, me);
      break;
    case 'mender': {
      const low = liveHeroes(b).reduce((a, h) => (h.hp / h.maxHp < a.hp / a.maxHp ? h : a));
      heal(b, low, me.maxHp * 0.12 + atkNow(me) * 0.8, me);
      break;
    }
    case 'herald': {
      const ally = strongestAlly(b, me);
      buff(b, ally, 'atk', 0.3, 2, `${ally.name} is powered up`);
      if (ally !== me) {
        ally.gauge = Math.max(0, ally.gauge - TRACK * 0.25);
        log(b, 'text', ally.key, `${ally.name} moves up the line`);
      }
      break;
    }
    case 'hexer':
      damage(b, me, foe, 1, 20);
      if (!foe.down) buff(b, foe, 'def', -0.25, 2, `${foe.name}'s armor cracks`);
      break;
  }
}

function ultimate(b: Battle, me: Fighter, target: number) {
  const foe = foeAt(b, target);
  log(b, 'ult', me.key, `${me.name}'s ultimate!`);
  switch (me.role) {
    case 'striker':
      damage(b, me, foe, 3.6, 30);
      break;
    case 'sweeper':
      for (const f of liveFoes(b)) damage(b, me, f, 1.5, 20);
      break;
    case 'warden':
      for (const h of liveHeroes(b)) {
        shieldOn(b, h, (me.maxHp * 0.1 + me.def * 0.8) * 2, 3, me);
        buff(b, h, 'def', 0.3, 2, `${h.name}'s armor toughens`);
      }
      break;
    case 'mender':
      for (const h of liveHeroes(b)) {
        heal(b, h, me.maxHp * 0.1 + atkNow(me) * 0.7, me);
        h.dots = [];
      }
      break;
    case 'herald':
      for (const h of liveHeroes(b)) {
        buff(b, h, 'atk', 0.25, 2, `${h.name} is powered up`);
        if (h !== me) h.gauge = Math.max(0, h.gauge - TRACK * 0.25);
      }
      log(b, 'text', me.key, 'The squad surges forward!');
      break;
    case 'hexer':
      for (const f of liveFoes(b)) {
        damage(b, me, f, 1, 20);
        if (!f.down) buff(b, f, 'def', -0.25, 2, `${f.name}'s armor cracks`);
      }
      break;
  }
}

/** The current hero makes a move on a monster (by index; ignored for moves that pick no monster). */
export function act(b: Battle, move: Move, target: number): boolean {
  if (b.result || b.current === null) return false;
  const me = b.heroes[b.current];
  if (move === 'skill' && !canSkill(b)) return false;
  if (move === 'basic') {
    damage(b, me, foeAt(b, target), 1, 10);
    b.sp = Math.min(MAX_SP, b.sp + 1);
    me.energy = Math.min(me.ultCost, me.energy + 20);
  } else {
    b.sp -= 1;
    skill(b, me, target);
    me.energy = Math.min(me.ultCost, me.energy + 30 + (me.trait === 'flow' ? 15 : 0));
  }
  turnEnd(me);
  b.current = null;
  settle(b);
  return true;
}

/** A hero with a full charge cuts in with an ultimate, right now. */
export function ult(b: Battle, i: number, target: number): boolean {
  if (!canUlt(b, i)) return false;
  const me = b.heroes[i];
  me.energy = 0;
  ultimate(b, me, target);
  me.energy = Math.min(me.ultCost, 5);
  settle(b);
  return true;
}

/* ---------- The Auto button ---------- */

/** The monster worth hitting for this hero: one whose guard it can crack (a gathering boss first), else the weakest. */
export function bestTarget(b: Battle, me: Fighter): number {
  let best = -1;
  let score = -Infinity;
  b.foes.forEach((f, i) => {
    if (f.down) return;
    let s = -f.hp / Math.max(1, f.maxHp);
    if (me.element && f.weak.includes(me.element) && !f.broken) s += 2 - f.guard / Math.max(1, f.maxGuard);
    if (f.charging && me.element && f.weak.includes(me.element)) s += 5;
    if (f.boss) s += 0.3;
    if (s > score) {
      score = s;
      best = i;
    }
  });
  return Math.max(0, best);
}

/** Whether Auto would fire this hero's ultimate now. */
function ultWorthIt(b: Battle, me: Fighter): boolean {
  const heroes = liveHeroes(b);
  if (me.role === 'mender') return heroes.some((h) => h.hp < h.maxHp * 0.6 || h.dots.length > 0);
  if (me.role === 'warden') return heroes.some((h) => h.hp < h.maxHp * 0.75);
  return true;
}

/** Auto: fire any worthwhile ultimates, then make the current hero's move. */
export function autoTurn(b: Battle): void {
  for (let i = 0; i < b.heroes.length && !b.result; i++) {
    const h = b.heroes[i];
    if (canUlt(b, i) && ultWorthIt(b, h)) ult(b, i, bestTarget(b, h));
  }
  if (b.result || b.current === null) return;
  const me = b.heroes[b.current];
  const target = bestTarget(b, me);
  const heroes = liveHeroes(b);
  let move: Move = 'basic';
  switch (me.role) {
    case 'mender':
      if (b.sp >= 1 && heroes.some((h) => h.hp < h.maxHp * 0.55)) move = 'skill';
      break;
    case 'warden':
      if (b.sp >= 1 && heroes.every((h) => h.shield === 0) && heroes.some((h) => h.hp < h.maxHp * 0.85)) move = 'skill';
      break;
    case 'herald':
      if (b.sp >= 2) move = 'skill';
      break;
    case 'hexer': {
      const f = b.foes[target];
      if (b.sp >= 2 && !f.buffs.some((x) => x.stat === 'def' && x.amount < 0)) move = 'skill';
      break;
    }
    default: {
      const f = b.foes[target];
      const cracks = me.element && f.weak.includes(me.element) && !f.broken;
      if (b.sp >= 2 || (b.sp >= 1 && (cracks || f.charging))) move = 'skill';
    }
  }
  act(b, move, target);
}

/** Play a whole fight on Auto, for tests and balancing. */
export function autoBattle(b: Battle, maxTurns = 2000): Battle {
  for (let i = 0; i < maxTurns && !b.result; i++) {
    if (step(b) === 'hero') autoTurn(b);
  }
  return b;
}

/* ---------- Words for the page ---------- */

export function foeIntent(f: Fighter): string {
  if (f.pattern) return BOSS_MOVE_INFO[nextBossMove(f)!];
  return f.behavior ? BEHAVIOR_INFO[f.behavior] : '';
}
