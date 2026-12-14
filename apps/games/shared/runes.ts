/**
 * Rune Duel's rules (no React): wizards casting at once. Two wizards duel; three or four
 * fight a melee, every wizard for themself.
 *
 * Each round every wizard still standing secretly picks one rune and, for an attack, who
 * it's aimed at. When the last pick is in, every rune goes off at the same moment:
 *
 * | Rune   | Mana | What it does |
 * | ------ | ---- | ------------ |
 * | Spark  | 1    | 3 damage. |
 * | Frost  | 2    | 2 damage, and the target is chilled: 2 less mana next round. |
 * | Storm  | 4    | 6 damage. Breaks a Ward (still 3 damage); a Mirror throws it back at its caster. |
 * | Ward   | 1    | Blocks every Spark and Frost aimed at you this round. |
 * | Mirror | 2    | Throws every Storm aimed at you back at whoever cast it. Sparks and Frost go through. |
 * | Mend   | 2    | Heal 4 (up to your starting health). |
 * | Focus  | 0    | 3 more mana next round, but every hit on you this round does 1 more damage. |
 *
 * Everyone starts with 20 health and 3 mana, gains 2 mana a round (up to 10), and a rune
 * costs its mana when it's cast. From round 12 the arena itself bites: 1 damage to every
 * wizard, 2 the round after, and so on, so no duel lasts forever. A wizard at 0 health is
 * out; the last one standing wins. Wizards who fall in the same round share their place,
 * and if the last of them fall together, they share the win.
 *
 * Online tables may have a round clock: when it runs out, anyone who hasn't picked Focuses.
 */
import type { BotLevel, Ctx, TableRules } from './table/rules';

export const RUNE_IDS = ['spark', 'frost', 'storm', 'ward', 'mirror', 'mend', 'focus'] as const;
export type RuneId = (typeof RUNE_IDS)[number];
export const isRune = (v: unknown): v is RuneId => RUNE_IDS.includes(v as RuneId);

export interface RuneInfo {
  name: string;
  cost: number;
  /** Aimed at another wizard. */
  attack: boolean;
  /** One line for the rune's card. */
  text: string;
}

export const RUNES: Record<RuneId, RuneInfo> = {
  spark: { name: 'Spark', cost: 1, attack: true, text: '3 damage.' },
  frost: { name: 'Frost', cost: 2, attack: true, text: '2 damage. Chills: 2 less mana next round.' },
  storm: { name: 'Storm', cost: 4, attack: true, text: '6 damage. Breaks a Ward. A Mirror throws it back.' },
  ward: { name: 'Ward', cost: 1, attack: false, text: 'Blocks Sparks and Frost this round.' },
  mirror: { name: 'Mirror', cost: 2, attack: false, text: 'Throws Storms back at their caster.' },
  mend: { name: 'Mend', cost: 2, attack: false, text: 'Heal 4.' },
  focus: { name: 'Focus', cost: 0, attack: false, text: '+3 mana next round. Hits on you do 1 more.' },
};

export const MAX_HP = 20;
export const START_MANA = 3;
export const MANA_PER_ROUND = 2;
export const MAX_MANA = 10;
export const FOCUS_MANA = 3;
export const CHILL = 2;
export const MEND = 4;
export const DAMAGE = { spark: 3, frost: 2, storm: 6 } as const;
/** A Storm that breaks a Ward still does this much. */
export const STORM_THROUGH_WARD = 3;
/** The round the arena starts to bite. */
export const DECAY_FROM = 12;
/** Round clocks an online table may pick, in seconds (0: none). */
export const CLOCKS = [0, 20, 45] as const;
export type Clock = (typeof CLOCKS)[number];

export interface Pick {
  rune: RuneId;
  /** The wizard an attack is aimed at; null for any other rune. */
  target: number | null;
}

export interface Wizard {
  hp: number;
  mana: number;
  /** Mana lost next round to Frost. */
  chill: number;
  /** The round they fell in, or null while they stand. */
  fell: number | null;
}

/** What happened to one wizard in a round. */
export interface Hit {
  from: number;
  to: number;
  rune: 'spark' | 'frost' | 'storm';
  damage: number;
  /** blocked: a Ward stopped it; broke: a Storm broke a Ward; reflected: a Mirror threw it back at `from`. */
  how: 'hit' | 'blocked' | 'broke' | 'reflected';
}

export interface RoundLog {
  round: number;
  picks: Pick[];
  /** Null for a wizard who was already out. */
  cast: (RuneId | null)[];
  hits: Hit[];
  healed: number[];
  /** Damage from the arena this round, to everyone standing. */
  decay: number;
  /** Health after the round. */
  hp: number[];
  fell: number[];
}

export interface Options {
  /** Seconds to pick each round online; 0 for no clock. */
  clock: Clock;
}

export interface State {
  round: number;
  wizards: Wizard[];
  /** This round's picks so far: hidden from everyone but their owner until the round resolves. */
  picks: (Pick | null)[];
  /** Every round so far, newest last. */
  log: RoundLog[];
  /** When this round's clock runs out, or null for no clock. */
  deadline: number | null;
  clock: Clock;
  /** Each wizard's place once the game is over. */
  places: number[] | null;
}

export interface WizardView extends Wizard {
  /** Has picked this round (but not what). */
  picked: boolean;
}

export interface View {
  round: number;
  wizards: WizardView[];
  /** Your own pick this round, or null. */
  yourPick: Pick | null;
  log: RoundLog[];
  /** Milliseconds left on the round's clock, as of when this was made, or null. */
  timeLeft: number | null;
  places: number[] | null;
}

export function canCast(w: Wizard, rune: RuneId): boolean {
  return w.fell === null && w.mana >= RUNES[rune].cost;
}

export function newGame(seats: number, options: Options = { clock: 0 }, now = 0): State {
  return {
    round: 1,
    wizards: Array.from({ length: seats }, () => ({ hp: MAX_HP, mana: START_MANA, chill: 0, fell: null })),
    picks: Array.from({ length: seats }, () => null),
    log: [],
    deadline: options.clock ? now + options.clock * 1000 : null,
    clock: options.clock,
    places: null,
  };
}

/** Who's still standing. */
export const standing = (s: State) => s.wizards.flatMap((w, i) => (w.fell === null ? [i] : []));

export function checkPick(s: State, seat: number, p: Pick): string | null {
  const w = s.wizards[seat];
  if (!w || w.fell !== null) return 'You’re out of this one.';
  if (!canCast(w, p.rune)) return `Not enough mana for ${RUNES[p.rune].name}.`;
  if (RUNES[p.rune].attack) {
    if (p.target === null || p.target === seat) return 'Pick someone to aim at.';
    const t = s.wizards[p.target];
    if (!t || t.fell !== null) return 'They’re out already.';
  } else if (p.target !== null) return 'That rune isn’t aimed.';
  return null;
}

/** Takes one wizard's pick; the round goes off once everyone standing has picked. */
export function pick(s: State, seat: number, p: Pick, now = 0): State | { error: string } {
  if (s.places) return { error: 'The duel is over.' };
  const err = checkPick(s, seat, p);
  if (err) return { error: err };
  if (s.picks[seat]) return { error: 'You’ve picked this round already.' };
  const picks = s.picks.map((x, i) => (i === seat ? p : x));
  const next = { ...s, picks };
  return standing(next).every((i) => picks[i]) ? resolve(next, now) : next;
}

/** Everyone standing has picked (or the clock ran out): every rune goes off. */
export function resolve(s: State, now = 0): State {
  const n = s.wizards.length;
  const picks: Pick[] = s.picks.map((p) => p ?? { rune: 'focus', target: null });
  const live = (i: number) => s.wizards[i]!.fell === null;
  const cast = picks.map((p, i) => (live(i) ? p.rune : null));
  const hp = s.wizards.map((w) => w.hp);
  const hits: Hit[] = [];
  const has = (i: number, rune: RuneId) => cast[i] === rune;
  const exposed = (i: number) => (has(i, 'focus') ? 1 : 0);

  for (let from = 0; from < n; from++) {
    const rune = cast[from];
    if (rune !== 'spark' && rune !== 'frost' && rune !== 'storm') continue;
    const to = picks[from]!.target!;
    if (rune === 'storm' && has(to, 'mirror')) {
      // Thrown back at the caster, whatever they're doing.
      hits.push({ from, to, rune, damage: DAMAGE.storm + exposed(from), how: 'reflected' });
    } else if (rune === 'storm' && has(to, 'ward')) {
      hits.push({ from, to, rune, damage: STORM_THROUGH_WARD + exposed(to), how: 'broke' });
    } else if (rune !== 'storm' && has(to, 'ward')) {
      hits.push({ from, to, rune, damage: 0, how: 'blocked' });
    } else {
      hits.push({ from, to, rune, damage: DAMAGE[rune] + exposed(to), how: 'hit' });
    }
  }
  for (const h of hits) hp[h.how === 'reflected' ? h.from : h.to]! -= h.damage;
  const healed = hp.map((_, i) => (has(i, 'mend') ? Math.min(MEND, MAX_HP - hp[i]!) : 0)).map((x) => Math.max(0, x));
  for (let i = 0; i < n; i++) hp[i]! += healed[i]!;
  const decay = s.round >= DECAY_FROM ? s.round - DECAY_FROM + 1 : 0;
  for (let i = 0; i < n; i++) if (live(i)) hp[i]! -= decay;

  const chill = Array.from({ length: n }, () => 0);
  for (const h of hits) if (h.rune === 'frost' && h.how === 'hit') chill[h.to] = CHILL;
  const fell: number[] = [];
  const wizards = s.wizards.map((w, i): Wizard => {
    if (w.fell !== null) return w;
    const left = Math.max(0, hp[i]!);
    if (left === 0) fell.push(i);
    const spent = RUNES[picks[i]!.rune].cost;
    const gain = MANA_PER_ROUND + (has(i, 'focus') ? FOCUS_MANA : 0) - w.chill;
    return {
      hp: left,
      mana: Math.min(MAX_MANA, Math.max(0, w.mana - spent + gain)),
      chill: chill[i]!,
      fell: left === 0 ? s.round : null,
    };
  });
  const log: RoundLog = { round: s.round, picks, cast, hits, healed, decay, hp: wizards.map((w) => w.hp), fell };
  const next: State = {
    ...s,
    round: s.round + 1,
    wizards,
    picks: Array.from({ length: n }, () => null),
    log: [...s.log, log],
    deadline: s.clock ? now + s.clock * 1000 : null,
  };
  return { ...next, places: placesOf(next) };
}

/** Once one wizard (or none) is left: places by when each fell, last to fall best. */
function placesOf(s: State): number[] | null {
  const up = standing(s);
  if (up.length > 1) return null;
  // Standing wizards fell "never"; rank by that, sharing a place with anyone who fell the same round.
  const when = s.wizards.map((w) => w.fell ?? Infinity);
  return when.map((t) => 1 + when.filter((u) => u > t).length);
}

export function viewFor(s: State, seat: number | null, now: number): View {
  const over = !!s.places;
  return {
    round: s.round,
    wizards: s.wizards.map((w, i) => ({ ...w, picked: !!s.picks[i] })),
    yourPick: seat !== null && !over ? (s.picks[seat] ?? null) : null,
    log: s.log,
    timeLeft: s.deadline !== null && !over ? Math.max(0, s.deadline - now) : null,
    places: s.places,
  };
}

// ---------------------------------------------------------------------------------------
// The computer wizards.

/** Every rune a wizard could cast now, with each target for an attack. */
export function choices(s: State, seat: number): Pick[] {
  const w = s.wizards[seat]!;
  const foes = standing(s).filter((i) => i !== seat);
  return RUNE_IDS.filter((r) => canCast(w, r)).flatMap((rune): Pick[] => (RUNES[rune].attack ? foes.map((target) => ({ rune, target })) : [{ rune, target: null }]));
}

/**
 * Easy picks at random. Medium and hard guess what each foe will do from what they can
 * afford and what they've done before, then pick the rune that does best against those
 * guesses (hard looks at every foe's likely runes; medium at the likeliest only, and
 * sometimes just goes with its gut).
 */
export function botPick(s: State, seat: number, level: BotLevel, rand: () => number): Pick {
  const options = choices(s, seat);
  if (level === 'easy' || options.length === 1) return options[Math.floor(rand() * options.length)]!;
  if (level === 'medium' && rand() < 0.25) return options[Math.floor(rand() * options.length)]!;
  const foes = standing(s).filter((i) => i !== seat);
  // Each foe's guessed runes, with how likely each is.
  const guesses = foes.map((f) => ({ f, odds: guess(s, f, seat, level === 'hard' ? 'all' : 'top') }));
  let best = options[0]!;
  let bestScore = -Infinity;
  for (const p of options) {
    let score = 0;
    for (const { f, odds } of guesses) for (const [rune, chance] of odds) score += chance * outcome(s, seat, p, f, rune);
    // A pinch of luck, so a hard wizard can't be read like a book.
    score += rand() * (level === 'hard' ? 0.6 : 1.5);
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

/** How likely foe `f` is to cast each rune this round (aimed at `me`, for attacks). */
function guess(s: State, f: number, me: number, mode: 'all' | 'top'): [RuneId, number][] {
  const w = s.wizards[f]!;
  const meW = s.wizards[me]!;
  const weights = new Map<RuneId, number>();
  for (const r of RUNE_IDS) {
    if (!canCast(w, r)) continue;
    let x = 1;
    if (r === 'storm') x = 2.2;
    if (r === 'spark') x = 1.6;
    if (r === 'mend') x = w.hp <= 10 ? 1.6 : 0.3;
    if (r === 'focus') x = w.mana <= 2 ? 1.8 : 0.5;
    // A wizard about to die defends.
    if ((r === 'ward' || r === 'mirror') && w.hp <= 8) x *= 1.6;
    // Going for the kill.
    if ((r === 'spark' || r === 'storm') && meW.hp <= (r === 'storm' ? 6 : 3)) x *= 2;
    weights.set(r, x);
  }
  // What they've favored before.
  for (const l of s.log.slice(-4)) {
    const r = l.cast[f];
    if (r && weights.has(r)) weights.set(r, weights.get(r)! + 0.6);
  }
  const total = [...weights.values()].reduce((a, b) => a + b, 0) || 1;
  const odds = [...weights].map(([r, x]): [RuneId, number] => [r, x / total]);
  if (mode === 'all') return odds;
  odds.sort((a, b) => b[1] - a[1]);
  return [[odds[0]![0], 1]];
}

/** How good pick `p` is for `me` if foe `f` casts `rune` (at me, if it's an attack): health swing plus a little for mana. */
function outcome(s: State, me: number, p: Pick, f: number, rune: RuneId): number {
  const mine = s.wizards[me]!;
  const theirs = s.wizards[f]!;
  const exposedMe = p.rune === 'focus' ? 1 : 0;
  const exposedThem = rune === 'focus' ? 1 : 0;
  let dealt = 0;
  let taken = 0;
  if (RUNES[p.rune].attack && p.target === f) {
    if (p.rune === 'storm') dealt = rune === 'mirror' ? -(DAMAGE.storm + exposedMe) : rune === 'ward' ? STORM_THROUGH_WARD : DAMAGE.storm + exposedThem;
    else dealt = rune === 'ward' ? 0 : DAMAGE[p.rune as 'spark' | 'frost'] + exposedThem;
    if (dealt < 0) {
      taken += -dealt;
      dealt = 0;
    }
    if (p.rune === 'frost' && rune !== 'ward') dealt += 1.2;
  } else if (RUNES[p.rune].attack) {
    // Aimed at someone else: worth a little less than hitting this foe.
    dealt = 1;
  }
  if (rune === 'spark' || rune === 'frost' || rune === 'storm') {
    if (rune === 'storm') taken += p.rune === 'mirror' ? 0 : p.rune === 'ward' ? STORM_THROUGH_WARD + exposedMe : DAMAGE.storm + exposedMe;
    else taken += p.rune === 'ward' ? 0 : DAMAGE[rune] + exposedMe;
    if (p.rune === 'mirror' && rune === 'storm') dealt += DAMAGE.storm + exposedThem;
  }
  let score = dealt - taken;
  if (p.rune === 'mend') score += Math.min(MEND, MAX_HP - mine.hp) * 0.9;
  if (p.rune === 'focus') score += mine.mana <= 4 ? 2.2 : 0.6;
  // Spending mana now leaves less for later.
  score -= RUNES[p.rune].cost * 0.25;
  // A killing blow is worth a lot.
  if (dealt >= theirs.hp) score += 8;
  if (taken >= mine.hp) score -= 12;
  return score;
}

// ---------------------------------------------------------------------------------------
// As a table game (shared/table/).

export function parseOptions(raw: unknown): Options | null {
  if (!raw || typeof raw !== 'object') return null;
  const clock = (raw as { clock?: unknown }).clock;
  return CLOCKS.includes(clock as Clock) ? { clock: clock as Clock } : null;
}

export function parsePick(raw: unknown): Pick | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!isRune(o.rune)) return null;
  if (o.target !== null && !(Number.isInteger(o.target) && (o.target as number) >= 0 && (o.target as number) < 4)) return null;
  return { rune: o.rune, target: o.target as number | null };
}

export const runeDuel: TableRules<State, Pick, View, Options> = {
  id: 'runes',
  minSeats: 2,
  maxSeats: 4,
  defaultOptions: { clock: 0 },
  parseOptions,
  parseMove: parsePick,
  start: (seats, options, ctx: Ctx) => newGame(seats, options, ctx.now),
  move: (s, seat, p, ctx) => pick(s, seat, p, ctx.now),
  view: viewFor,
  toAct: (s) => (s.places ? [] : standing(s).filter((i) => !s.picks[i])),
  result: (s) => s.places,
  deadline: (s) => (s.places ? null : s.deadline),
  timeout: (s, ctx) => (s.places || s.deadline === null || ctx.now < s.deadline ? null : resolve(s, ctx.now)),
  bot: botPick,
  resign: (s, seat, ctx) => {
    // The wizard falls where they stand.
    const wizards = s.wizards.map((w, i) => (i === seat && w.fell === null ? { ...w, hp: 0, fell: s.round } : w));
    const picks = s.picks.map((p, i) => (i === seat ? null : p));
    const next: State = { ...s, wizards, picks };
    const places = placesOf(next);
    if (places) return { ...next, places };
    // Their leaving may have been the last pick the round waited on.
    return standing(next).every((i) => picks[i]) ? resolve(next, ctx.now) : next;
  },
};
