/**
 * Keeps scores up to date from ESPN. Runs on a schedule (wrangler.jsonc "triggers"),
 * and when an admin taps "Check scores now".
 *
 * - Games kicking off soon or in progress are looked up on ESPN's current scoreboard.
 * - A game with no ESPN id yet (a bracket slot whose teams were just decided) is
 *   matched by its two teams.
 * - Scores an admin entered by hand (manual) are left alone.
 * - Teams' records (and conferences) follow what the scoreboard says.
 */
import { byId, sideTeam } from '../shared/scoring';
import type { Game, GameStatus, League, Team } from '../shared/types';
import { loadGames, loadTeams, updateTeamDetailsStatement } from './db';
import { fetchGame, fetchScoreboard, type EspnGame, type Fetch } from './espn';

const DAY = 86_400_000;

export const leagueOf = (g: Game): League => (g.contest === 'nfl' ? 'nfl' : 'ncaa');

const pairKey = (x: string | null, y: string | null) => (x && y ? [x, y].sort().join('|') : null);

export interface SyncResult {
  checked: number;
  updated: number;
  errors: string[];
}

export async function syncScores(db: D1Database, fetcher: Fetch, now = Date.now()): Promise<SyncResult> {
  const games = await loadGames(db);
  const map = byId(games);
  const active = games.filter((g) => {
    const k = Date.parse(g.kickoff);
    return g.status !== 'final' && k > now - 3 * DAY && k < now + 21 * DAY;
  });
  const result: SyncResult = { checked: 0, updated: 0, errors: [] };
  if (!active.length) return result;

  // One look at each league's current scoreboard covers nearly everything.
  const events = new Map<string, EspnGame>();
  const byPair = new Map<string, EspnGame>();
  for (const league of new Set(active.map(leagueOf))) {
    try {
      for (const e of await fetchScoreboard(fetcher, league)) {
        events.set(e.espnId, e);
        const key = pairKey(e.home.team?.id ?? null, e.away.team?.id ?? null);
        if (key) byPair.set(key, e);
      }
    } catch (err) {
      result.errors.push(String(err));
    }
  }

  const statements: D1PreparedStatement[] = [];
  for (const g of active) {
    const a = sideTeam(g.a, map);
    const b = sideTeam(g.b, map);
    let event = (g.espnId && events.get(g.espnId)) || (!g.espnId && byPair.get(pairKey(a, b) ?? '')) || null;
    // Started but not on this week's scoreboard: ask for the game itself.
    if (!event && g.espnId && Date.parse(g.kickoff) <= now) {
      try {
        event = await fetchGame(fetcher, leagueOf(g), g.espnId);
        if (event) events.set(event.espnId, event);
      } catch (err) {
        result.errors.push(String(err));
      }
    }
    if (!event) continue;
    result.checked += 1;
    const change = changesFor(g, event, a, b, now);
    if (!Object.keys(change).length) continue;
    const cols = Object.keys(change);
    statements.push(
      db
        .prepare(`update games set ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ? where id = ?`)
        .bind(...cols.map((c) => change[c]), new Date(now).toISOString(), g.id),
    );
  }
  result.updated = statements.length;

  // Records change as teams play; keep ours in step with the scoreboard.
  const teams = new Map((await loadTeams(db)).map((t) => [t.id, t]));
  const fresh = new Map<string, Team>();
  for (const e of events.values()) for (const t of [e.home.team, e.away.team]) if (t) fresh.set(t.id, t);
  for (const t of fresh.values()) {
    const known = teams.get(t.id);
    if (known && ((t.record && t.record !== known.record) || (t.conference && t.conference !== known.conference))) {
      statements.push(updateTeamDetailsStatement(db, t));
    }
  }
  if (statements.length) await db.batch(statements);
  return result;
}

/** The columns to change for one game, given what ESPN says about it. */
export function changesFor(g: Game, e: EspnGame, a: string | null, b: string | null, now: number): Record<string, string | number | null> {
  const out: Record<string, string | number | null> = {};
  if (!g.espnId) out.espn_id = e.espnId;
  const started = Date.parse(g.kickoff) <= now || g.status !== 'scheduled';
  if (e.state === 'pre' && !started && e.date !== g.kickoff) out.kickoff = e.date;
  // ESPN names the semifinal bowls once it knows who's playing.
  const bowl = e.title.match(/\b(Orange|Sugar|Rose|Fiesta|Peach|Cotton) Bowl\b/);
  if (g.name === 'Semifinal' && bowl) out.name = `${bowl[1]} Bowl`;
  if (g.manual || !a || !b) return out;

  const sideFor = (team: string) => (e.home.team?.id === team ? e.home : e.away.team?.id === team ? e.away : null);
  const sa = sideFor(a);
  const sb = sideFor(b);
  if (!sa || !sb) return out; // ESPN has other teams in this game; leave it for an admin.
  const status: GameStatus = e.state === 'in' ? 'live' : e.state === 'post' && e.completed ? 'final' : 'scheduled';
  if (status === 'scheduled') return out;
  if (status !== g.status) out.status = status;
  if (sa.score !== g.aScore) out.a_score = sa.score;
  if (sb.score !== g.bScore) out.b_score = sb.score;
  const clock = status === 'live' ? e.clock : null;
  if (clock !== g.clock) out.clock = clock;
  return out;
}
