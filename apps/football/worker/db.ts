/** Reading and writing the app's tables. */
import type { ContestId, Game, Pick, Player, Team } from '../shared/types';

interface TeamRow {
  id: string;
  league: 'ncaa' | 'nfl';
  espn_id: string;
  name: string;
  nickname: string;
  abbr: string;
  color: string;
  logo: string;
  logo_dark: string;
  record: string;
  conference: string;
}

interface GameRow {
  id: string;
  contest: ContestId;
  round: number;
  sort: number;
  name: string;
  a_team: string | null;
  a_from: string | null;
  a_seed: number | null;
  b_team: string | null;
  b_from: string | null;
  b_seed: number | null;
  kickoff: string;
  espn_id: string | null;
  a_score: number | null;
  b_score: number | null;
  status: Game['status'];
  clock: string | null;
  manual: number;
}

interface PickRow {
  player: string;
  game_id: string;
  team: string;
  margin: number | null;
  picked_at: string;
  swap_team: string | null;
  swap_at: string | null;
}

const toTeam = (r: TeamRow): Team => ({
  id: r.id,
  league: r.league,
  espnId: r.espn_id,
  name: r.name,
  nickname: r.nickname,
  abbr: r.abbr,
  color: r.color,
  logo: r.logo,
  logoDark: r.logo_dark,
  record: r.record,
  conference: r.conference,
});

export const toGame = (r: GameRow): Game => ({
  id: r.id,
  contest: r.contest,
  round: r.round,
  sort: r.sort,
  name: r.name,
  a: { team: r.a_team, from: r.a_from, seed: r.a_seed },
  b: { team: r.b_team, from: r.b_from, seed: r.b_seed },
  kickoff: r.kickoff,
  espnId: r.espn_id,
  aScore: r.a_score,
  bScore: r.b_score,
  status: r.status,
  clock: r.clock,
  manual: r.manual === 1,
});

const toPick = (r: PickRow): Pick => ({ team: r.team, margin: r.margin, pickedAt: r.picked_at, swapTeam: r.swap_team, swapAt: r.swap_at });

export async function loadTeams(db: D1Database): Promise<Team[]> {
  const { results } = await db.prepare('select * from teams order by name').all<TeamRow>();
  return results.map(toTeam);
}

export async function loadGames(db: D1Database): Promise<Game[]> {
  const { results } = await db.prepare('select * from games order by contest, round, sort, kickoff').all<GameRow>();
  return results.map(toGame);
}

/** Everyone's picks: player → game → pick. */
export async function loadPicks(db: D1Database): Promise<Record<string, Record<string, Pick>>> {
  const { results } = await db.prepare('select * from picks').all<PickRow>();
  const out: Record<string, Record<string, Pick>> = {};
  for (const r of results) (out[r.player] ??= {})[r.game_id] = toPick(r);
  return out;
}

export async function loadPlayerPicks(db: D1Database, player: string): Promise<Record<string, Pick>> {
  const { results } = await db.prepare('select * from picks where player = ?').bind(player).all<PickRow>();
  return Object.fromEntries(results.map((r) => [r.game_id, toPick(r)]));
}

export async function loadPlayers(db: D1Database, ids: string[]): Promise<Player[]> {
  const { results } = await db.prepare('select id, name from guests where claimed_by is null').all<{ id: string; name: string }>();
  const guests = new Map(results.map((g) => [`guest:${g.id}`, g.name]));
  return ids.map((id) => ({ id, guestName: guests.get(id) ?? null }));
}

export const savePickStatement = (db: D1Database, player: string, gameId: string, p: Pick) =>
  db
    .prepare(
      `insert into picks (player, game_id, team, margin, picked_at, swap_team, swap_at) values (?, ?, ?, ?, ?, ?, ?)
       on conflict (player, game_id) do update set team = excluded.team, margin = excluded.margin, picked_at = excluded.picked_at,
         swap_team = excluded.swap_team, swap_at = excluded.swap_at`,
    )
    .bind(player, gameId, p.team, p.margin, p.pickedAt, p.swapTeam, p.swapAt);

export const upsertTeamStatement = (db: D1Database, t: Team) =>
  db
    .prepare(
      `insert into teams (id, league, espn_id, name, nickname, abbr, color, logo, logo_dark, record, conference) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       on conflict (id) do update set name = excluded.name, nickname = excluded.nickname, abbr = excluded.abbr,
         color = excluded.color, logo = excluded.logo, logo_dark = excluded.logo_dark,
         record = coalesce(nullif(excluded.record, ''), teams.record),
         conference = coalesce(nullif(excluded.conference, ''), teams.conference)`,
    )
    .bind(t.id, t.league, t.espnId, t.name, t.nickname, t.abbr, t.color, t.logo, t.logoDark, t.record, t.conference);

/** Keeps a team's record (and conference) current; blanks from ESPN never erase what's known. */
export const updateTeamDetailsStatement = (db: D1Database, t: Team) =>
  db
    .prepare(
      `update teams set record = coalesce(nullif(?, ''), record), conference = coalesce(nullif(?, ''), conference)
       where id = ? and (record != coalesce(nullif(?, ''), record) or conference != coalesce(nullif(?, ''), conference))`,
    )
    .bind(t.record, t.conference, t.id, t.record, t.conference);
