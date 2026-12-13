/**
 * The rules, as code. Used by the Worker (to check picks) and the page (to score them).
 *
 * One game, scored like football:
 * - Right winner: a touchdown, 6. Plus the extra point (1) if your margin was within 7,
 *   or a two-point conversion (2) if it was within 3.
 * - Wrong winner but your margin was within 7 of the real one: a field goal, 3.
 *
 * Brackets add two more:
 * - The belt: if the team you picked is knocked out earlier, the team that beat them
 *   carries your pick. If they win this game, 3.
 * - The safety: a pick made (or changed) after a game above it in the bracket kicked
 *   off is worth 2 if it wins, and nothing else. Swapping to the other team counts too.
 *
 * Every point in a round is multiplied by that round's multiplier (contests.ts).
 */
import { MAX_MARGIN, MIN_MARGIN, multOf } from './contests';
import type { ContestId, Game, Pick, PickView, Side } from './types';
import { isHidden } from './types';

export const POINTS = { touchdown: 6, twoPoint: 2, extraPoint: 1, fieldGoal: 3, belt: 3, safety: 2 } as const;
/** "Close" for the extra point and the field goal; "very close" for the two-point conversion. */
export const CLOSE = 7;
export const VERY_CLOSE = 3;

export type GameMap = Record<string, Game>;

export const byId = (games: Game[]): GameMap => Object.fromEntries(games.map((g) => [g.id, g]));

const ms = (iso: string) => Date.parse(iso);

// ---------- a game's teams ----------

/** The winner's margin, once it's final. */
export function marginOf(g: Game): number | null {
  if (g.status !== 'final' || g.aScore == null || g.bScore == null) return null;
  return Math.abs(g.aScore - g.bScore);
}

/** The team on one side of a game: set, or the winner of the game it comes from. */
export function sideTeam(s: Side, games: GameMap): string | null {
  if (s.team) return s.team;
  if (!s.from) return null;
  const feeder = games[s.from];
  return feeder ? winnerOf(feeder, games) : null;
}

/** The winner, once the game is final. */
export function winnerOf(g: Game, games: GameMap): string | null {
  if (g.status !== 'final' || g.aScore == null || g.bScore == null || g.aScore === g.bScore) return null;
  return g.aScore > g.bScore ? sideTeam(g.a, games) : sideTeam(g.b, games);
}

export const teamsOf = (g: Game, games: GameMap): [string | null, string | null] => [sideTeam(g.a, games), sideTeam(g.b, games)];

/** The seed on one side: set, or carried up from the game it comes from. */
export function sideSeed(s: Side, games: GameMap): number | null {
  if (s.seed != null || !s.from) return s.seed;
  const feeder = games[s.from];
  if (!feeder) return null;
  const w = winnerOf(feeder, games);
  if (!w) return null;
  return sideTeam(feeder.a, games) === w ? sideSeed(feeder.a, games) : sideSeed(feeder.b, games);
}

/** Every team that could still be on this side. */
export function sideOptions(s: Side, games: GameMap): string[] {
  const known = sideTeam(s, games);
  if (known) return [known];
  const feeder = s.from ? games[s.from] : undefined;
  return feeder ? gameOptions(feeder, games) : [];
}

/** Every team that could still win this game (both sides' options). */
export const gameOptions = (g: Game, games: GameMap): string[] => [...sideOptions(g.a, games), ...sideOptions(g.b, games)];

/** Every team that started anywhere below this game, knocked out or not. */
export function everyTeam(s: Side, games: GameMap): string[] {
  if (s.team) return [s.team];
  const feeder = s.from ? games[s.from] : undefined;
  return feeder ? [...everyTeam(feeder.a, games), ...everyTeam(feeder.b, games)] : [];
}

/** The games above this one in the bracket (those it comes from), all the way up. */
export function ancestors(g: Game, games: GameMap): Game[] {
  const out: Game[] = [];
  for (const s of [g.a, g.b]) {
    const f = s.from ? games[s.from] : undefined;
    if (f) out.push(f, ...ancestors(f, games));
  }
  return out;
}

/** Games that come (directly or not) from this one. */
export function descendants(g: Game, all: Game[]): Game[] {
  const map = byId(all);
  return all.filter((d) => ancestors(d, map).some((a) => a.id === g.id));
}

/**
 * When picks for this game stop being worth full points: the first kickoff of any game it
 * comes from. Infinity for a game that comes from none (its picks just close at kickoff).
 */
export function lockAt(g: Game, games: GameMap): number {
  return Math.min(Infinity, ...ancestors(g, games).map((a) => ms(a.kickoff)));
}

/** When everyone can see everyone's picks for this game: once nobody can pick it for full points. */
export const revealAt = (g: Game, games: GameMap): number => Math.min(ms(g.kickoff), lockAt(g, games));

export const hasStarted = (g: Game, now: number) => now >= ms(g.kickoff) || g.status !== 'scheduled';

/**
 * The team that holds a pick in this game: the picked team if it got here, or else
 * whoever knocked it out along the way (the belt). Null until that side is decided.
 */
export function holderOf(g: Game, team: string, games: GameMap): string | null {
  for (const s of [g.a, g.b]) {
    if (everyTeam(s, games).includes(team)) return sideTeam(s, games);
  }
  return null;
}

// ---------- scoring one pick ----------

export type ScoreKind = 'touchdown' | 'fieldGoal' | 'belt' | 'safety' | 'miss';

export interface PickScore {
  /** 'pending' until the game is final. */
  done: boolean;
  kind: ScoreKind | null;
  /** Before the round multiplier: touchdown 6, the margin bonus, and so on. */
  base: number;
  bonus: number;
  mult: number;
  points: number;
  /** How far the margin was off, when it counted. Lowest total breaks ties. */
  off: number | null;
  /** The team the pick is for now (the swap, if there was one). */
  team: string;
  /** Who holds it in this game: the team itself, or the team carrying its belt. */
  holder: string | null;
  /** Made after a game above it kicked off: worth a safety at most. */
  late: boolean;
  swapped: boolean;
}

export function marginBonus(off: number): number {
  if (off <= VERY_CLOSE) return POINTS.twoPoint;
  if (off <= CLOSE) return POINTS.extraPoint;
  return 0;
}

export function scorePick(g: Game, pick: Pick, games: GameMap): PickScore {
  const team = pick.swapTeam ?? pick.team;
  const at = ms(pick.swapAt ?? pick.pickedAt);
  const late = at >= lockAt(g, games);
  const holder = holderOf(g, team, games);
  const mult = multOf(g.contest, g.round);
  const base: PickScore = { done: false, kind: null, base: 0, bonus: 0, mult, points: 0, off: null, team, holder, late, swapped: pick.swapTeam != null };
  const winner = winnerOf(g, games);
  const margin = marginOf(g);
  if (!winner || margin == null) return base;

  const result = (kind: ScoreKind, pts: number, bonus = 0, off: number | null = null): PickScore => ({
    ...base,
    done: true,
    kind,
    base: pts,
    bonus,
    off,
    points: (pts + bonus) * mult,
  });

  if (holder === team) {
    // The team itself played this game.
    if (late) return result(winner === team ? 'safety' : 'miss', winner === team ? POINTS.safety : 0);
    const off = pick.margin != null ? Math.abs(pick.margin - margin) : null;
    if (winner === team) return result('touchdown', POINTS.touchdown, off != null ? marginBonus(off) : 0, off);
    if (off != null && off <= CLOSE) return result('fieldGoal', POINTS.fieldGoal, 0, off);
    return result('miss', 0, 0, off);
  }
  // Knocked out earlier: whoever beat them carries the belt.
  if (holder === winner) return result(late ? 'safety' : 'belt', late ? POINTS.safety : POINTS.belt);
  return result('miss', 0);
}

/** The most a pick could still earn, for "still alive" counts. */
export function maxFor(g: Game, late: boolean, belt: boolean): number {
  const top = late ? POINTS.safety : belt ? POINTS.belt : POINTS.touchdown + POINTS.twoPoint;
  return top * multOf(g.contest, g.round);
}

// ---------- standings ----------

export interface StandingRow {
  player: string;
  rank: number;
  points: number;
  off: number;
  /** Games scored so far, and how many of those had the right winner. */
  scored: number;
  right: number;
  scores: Record<string, PickScore>;
}

export function standings(contest: ContestId, games: Game[], picks: Record<string, Record<string, PickView>>): StandingRow[] {
  const map = byId(games);
  const mine = games.filter((g) => g.contest === contest);
  const rows: StandingRow[] = [];
  for (const [player, theirs] of Object.entries(picks)) {
    if (!mine.some((g) => theirs[g.id])) continue;
    const row: StandingRow = { player, rank: 0, points: 0, off: 0, scored: 0, right: 0, scores: {} };
    for (const g of mine) {
      const p = theirs[g.id];
      if (!p || isHidden(p)) continue;
      const s = scorePick(g, p, map);
      row.scores[g.id] = s;
      if (!s.done) continue;
      row.points += s.points;
      row.off += s.off ?? 0;
      row.scored += 1;
      if (s.kind !== 'miss' && s.kind !== 'fieldGoal') row.right += 1;
    }
    rows.push(row);
  }
  rows.sort((x, y) => y.points - x.points || x.off - y.off || x.player.localeCompare(y.player));
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.rank = prev && prev.points === r.points && prev.off === r.off ? prev.rank : i + 1;
  });
  return rows;
}

export interface AllAroundRow {
  player: string;
  rank: number;
  total: number;
  /** Each contest: your points as a share of that contest's leader, out of 100. */
  parts: Partial<Record<ContestId, number>>;
}

/**
 * All-Around: each contest's leader gets 100, everyone else their share of the leader's
 * points (half the leader's points = 50). Added up across the contests.
 */
export function allAround(tables: Partial<Record<ContestId, StandingRow[]>>): AllAroundRow[] {
  const totals = new Map<string, AllAroundRow>();
  for (const [contest, rows] of Object.entries(tables) as [ContestId, StandingRow[]][]) {
    const top = Math.max(0, ...rows.map((r) => r.points));
    for (const r of rows) {
      const row = totals.get(r.player) ?? { player: r.player, rank: 0, total: 0, parts: {} };
      const part = top > 0 ? Math.round((r.points / top) * 1000) / 10 : 0;
      row.parts[contest] = part;
      row.total = Math.round((row.total + part) * 10) / 10;
      totals.set(r.player, row);
    }
  }
  const rows = [...totals.values()].sort((x, y) => y.total - x.total || x.player.localeCompare(y.player));
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.rank = prev && prev.total === r.total ? prev.rank : i + 1;
  });
  return rows;
}

// ---------- making a pick ----------

export type PickCheck = { ok: true; late: boolean; margin: number | null } | { ok: false; error: string };

/** Whether this pick can be made now, and whether it'd be a safety. */
export function checkPick(g: Game, team: unknown, margin: unknown, now: number, games: GameMap): PickCheck {
  if (hasStarted(g, now)) return { ok: false, error: 'That game has already kicked off.' };
  if (typeof team !== 'string' || !gameOptions(g, games).includes(team)) return { ok: false, error: "That team can't win this game any more." };
  const late = now >= lockAt(g, games);
  if (late) return { ok: true, late, margin: null };
  const m = Number(margin);
  if (!Number.isInteger(m) || m < MIN_MARGIN || m > MAX_MARGIN) return { ok: false, error: `Pick a margin from ${MIN_MARGIN} to ${MAX_MARGIN}.` };
  return { ok: true, late, margin: m };
}

/**
 * The stored pick after someone picks `team` now. On time: it replaces the pick. Late,
 * over an on-time pick: kept as a swap, so the original can be put back before kickoff.
 */
export function applyPick(existing: Pick | null, team: string, check: { late: boolean; margin: number | null }, nowIso: string, g: Game, games: GameMap): Pick {
  const lock = lockAt(g, games);
  const originalOnTime = existing && ms(existing.pickedAt) < lock;
  if (check.late && existing && originalOnTime) {
    if (team === existing.team) return { ...existing, swapTeam: null, swapAt: null };
    return { ...existing, swapTeam: team, swapAt: nowIso };
  }
  return { team, margin: check.margin, pickedAt: nowIso, swapTeam: null, swapAt: null };
}
