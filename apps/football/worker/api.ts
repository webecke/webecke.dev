/**
 * The API under /api/*.
 *
 * Anyone can read the board (games, scores, and everyone's picks once they're locked
 * in). Making picks needs a sign-in; admins (user.role) also manage games and scores.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { isContestId } from '../shared/contests';
import { applyPick, byId, checkPick, descendants, hasStarted, lockAt, revealAt, type GameMap } from '../shared/scoring';
import type { Board, Game, Pick, PickView } from '../shared/types';
import { loadGames, loadPicks, loadPlayerPicks, loadPlayers, loadTeams, savePickStatement, upsertTeamStatement } from './db';
import type { Env } from './env';
import { espnDay, fetchGame, fetchScoreboard, type Fetch } from './espn';
import { syncScores } from './sync';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const fail = (error: string, status = 400) => json({ error }, status);

async function body(request: Request): Promise<Record<string, unknown>> {
  const b = await request.json().catch(() => null);
  return b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
}

export interface ApiDeps {
  /** For ESPN and the old pick page; tests swap it. */
  fetch: Fetch;
  now: () => number;
}

const defaultDeps: ApiDeps = { fetch: (url) => fetch(url, { headers: { accept: 'application/json' } }), now: () => Date.now() };

export async function handleApi(request: Request, env: Env, user: WebeckeUser | null, deps: ApiDeps = defaultDeps): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const method = request.method;

  if (pathname === '/api/board' && method === 'GET') return json(await board(env.DB, user, deps.now()));

  if (!user) return fail('Sign in to play.', 401);

  const pick = pathname.match(/^\/api\/picks\/([\w-]{1,64})$/);
  if (pick && method === 'PUT') return putPick(env.DB, user.id, pick[1], await body(request), deps.now());
  const swap = pathname.match(/^\/api\/picks\/([\w-]{1,64})\/swap$/);
  if (swap && method === 'DELETE') return undoSwap(env.DB, user.id, swap[1], deps.now());

  if (pathname.startsWith('/api/admin/')) {
    if (user.role !== 'admin') return fail('Only admins can do that.', 403);
    return admin(request, env, pathname, searchParams, deps);
  }
  return fail('Not found', 404);
}

// ---------- the board ----------

/** Everyone's picks, with picks that could still be copied hidden from everyone but their owner. */
export function maskPicks(all: Record<string, Record<string, Pick>>, games: GameMap, viewer: string | null, now: number) {
  const out: Record<string, Record<string, PickView>> = {};
  for (const [player, picks] of Object.entries(all)) {
    out[player] = {};
    for (const [gameId, p] of Object.entries(picks)) {
      const g = games[gameId];
      if (!g) continue;
      out[player][gameId] = player === viewer || now >= revealAt(g, games) ? p : { hidden: true };
    }
  }
  return out;
}

async function board(db: D1Database, user: WebeckeUser | null, now: number): Promise<Board> {
  const [teams, games, picks] = await Promise.all([loadTeams(db), loadGames(db), loadPicks(db)]);
  const players = await loadPlayers(db, Object.keys(picks));
  return {
    now: new Date(now).toISOString(),
    me: user ? { id: user.id, admin: user.role === 'admin' } : null,
    teams,
    games,
    players,
    picks: maskPicks(picks, byId(games), user?.id ?? null, now),
  };
}

// ---------- picks ----------

async function putPick(db: D1Database, player: string, gameId: string, b: Record<string, unknown>, now: number): Promise<Response> {
  const games = await loadGames(db);
  const map = byId(games);
  const g = map[gameId];
  if (!g) return fail('No such game.', 404);
  const check = checkPick(g, b.team, b.margin, now, map);
  if (!check.ok) return fail(check.error, 409);
  const mine = await loadPlayerPicks(db, player);
  const nowIso = new Date(now).toISOString();
  const existing = mine[gameId] ?? null;
  const next = applyPick(existing, b.team as string, check, nowIso, g, map);
  const statements = [savePickStatement(db, player, gameId, next)];

  // Changing a winner on time moves that team's later picks to the new one, so the
  // bracket stays whole. Later picks that are already locked keep their belt instead.
  const before = existing?.team;
  if (!check.late && before && before !== next.team) {
    for (const d of descendants(g, games)) {
      const p = mine[d.id];
      if (p && p.team === before && !p.swapTeam && now < lockAt(d, map) && !hasStarted(d, now)) {
        statements.push(savePickStatement(db, player, d.id, { ...p, team: next.team, pickedAt: nowIso }));
      }
    }
  }
  await db.batch(statements);
  return json({ picks: await loadPlayerPicks(db, player) });
}

async function undoSwap(db: D1Database, player: string, gameId: string, now: number): Promise<Response> {
  const games = await loadGames(db);
  const g = games.find((x) => x.id === gameId);
  if (!g) return fail('No such game.', 404);
  if (hasStarted(g, now)) return fail('That game has already kicked off.', 409);
  await db.prepare('update picks set swap_team = null, swap_at = null where player = ? and game_id = ?').bind(player, gameId).run();
  return json({ picks: await loadPlayerPicks(db, player) });
}

// ---------- admin ----------

const SCORE = (v: unknown) => (v === null ? null : Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 200 ? (v as number) : undefined);
const SEED = (v: unknown) => (v == null || v === '' ? null : Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 16 ? Number(v) : undefined);
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : undefined);
const isoTime = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : undefined);

async function admin(request: Request, env: Env, pathname: string, params: URLSearchParams, deps: ApiDeps): Promise<Response> {
  const db = env.DB;
  const method = request.method;

  if (pathname === '/api/admin/sync' && method === 'POST') return json(await syncScores(db, deps.fetch, deps.now()));

  const one = pathname.match(/^\/api\/admin\/games\/([\w-]{1,64})$/);
  if (one && method === 'PATCH') return patchGame(db, one[1], await body(request));
  if (one && method === 'DELETE') {
    const used = await db
      .prepare('select (select count(*) from picks where game_id = ?1) + (select count(*) from games where a_from = ?1 or b_from = ?1) as n')
      .bind(one[1])
      .first<{ n: number }>();
    if (used && used.n > 0) return fail('People have picked this game, or another game comes from it.', 409);
    await db.prepare('delete from games where id = ?').bind(one[1]).run();
    return json({ ok: true });
  }

  if (pathname === '/api/admin/games' && method === 'POST') return addSlot(db, await body(request));

  if (pathname === '/api/admin/espn' && method === 'GET') {
    const league = params.get('league') === 'nfl' ? 'nfl' : 'ncaa';
    const day = params.get('day') ?? '';
    if (day && !/^\d{8}$/.test(day)) return fail('Pick a day.');
    try {
      return json({ events: await fetchScoreboard(deps.fetch, league, day || undefined) });
    } catch {
      return fail("ESPN didn't answer. Try again in a minute.", 502);
    }
  }
  if (pathname === '/api/admin/espn' && method === 'POST') return addFromEspn(db, await body(request), deps);

  if (pathname === '/api/admin/import' && method === 'POST') return importChampionship(db, deps);

  const claim = pathname.match(/^\/api\/admin\/guests\/([\w-]{1,64})\/claim$/);
  if (claim && method === 'POST') {
    const b = await body(request);
    const userId = text(b.userId, 200);
    if (!userId || userId.startsWith('guest:')) return fail('Pick who this is.');
    const guest = `guest:${claim[1]}`;
    await db.batch([
      // Their own picks win where both picked the same game.
      db
        .prepare(
          'insert or ignore into picks (player, game_id, team, margin, picked_at, swap_team, swap_at) select ?, game_id, team, margin, picked_at, swap_team, swap_at from picks where player = ?',
        )
        .bind(userId, guest),
      db.prepare('delete from picks where player = ?').bind(guest),
      // The guest row stays (marked), so importing again doesn't bring them back.
      db.prepare('update guests set claimed_by = ? where id = ?').bind(userId, claim[1]),
    ]);
    return json({ ok: true });
  }

  return fail('Not found', 404);
}

async function patchGame(db: D1Database, id: string, b: Record<string, unknown>): Promise<Response> {
  const sets: Record<string, string | number | null> = {};
  if ('name' in b) {
    const v = text(b.name, 60);
    if (!v) return fail('Give it a name (up to 60 characters).');
    sets.name = v;
  }
  if ('kickoff' in b) {
    const v = isoTime(b.kickoff);
    if (!v) return fail('That kickoff time doesn’t look right.');
    sets.kickoff = v;
  }
  for (const [k, col] of [
    ['aScore', 'a_score'],
    ['bScore', 'b_score'],
  ] as const) {
    if (!(k in b)) continue;
    const v = SCORE(b[k]);
    if (v === undefined) return fail('Scores are whole numbers from 0 to 200.');
    sets[col] = v;
  }
  for (const [k, col] of [
    ['aSeed', 'a_seed'],
    ['bSeed', 'b_seed'],
  ] as const) {
    if (!(k in b)) continue;
    const v = SEED(b[k]);
    if (v === undefined) return fail('Seeds go from 1 to 16.');
    sets[col] = v;
  }
  if ('status' in b) {
    if (b.status !== 'scheduled' && b.status !== 'live' && b.status !== 'final') return fail('Unknown status.');
    sets.status = b.status;
    if (b.status !== 'live') sets.clock = null;
  }
  if ('manual' in b) sets.manual = b.manual ? 1 : 0;
  if ('espnId' in b) {
    if (b.espnId !== null && !(typeof b.espnId === 'string' && /^\d{1,12}$/.test(b.espnId))) return fail('ESPN ids are numbers.');
    sets.espn_id = b.espnId as string | null;
  }
  const cols = Object.keys(sets);
  if (!cols.length) return fail('Nothing to change.');
  if (sets.status === 'final' && ('a_score' in sets || 'b_score' in sets) && sets.a_score === sets.b_score) return fail('A final can’t be a tie.');
  const r = await db
    .prepare(`update games set ${cols.map((c) => `${c} = ?`).join(', ')}, updated_at = ? where id = ?`)
    .bind(...cols.map((c) => sets[c]), new Date().toISOString(), id)
    .run();
  if (!r.meta.changes) return fail('No such game.', 404);
  return json({ ok: true });
}

const newGameId = (contest: string) => `${contest}-${crypto.randomUUID().slice(0, 8)}`;

/** A bracket slot: each side is a team that's already in, or the winner of another game. */
async function addSlot(db: D1Database, b: Record<string, unknown>): Promise<Response> {
  if (!isContestId(b.contest)) return fail('Pick a contest.');
  const round = Number(b.round);
  if (!Number.isInteger(round) || round < 1 || round > 6) return fail('Pick a round.');
  const name = text(b.name, 60);
  if (!name) return fail('Give it a name.');
  const kickoff = isoTime(b.kickoff);
  if (!kickoff) return fail('Set a kickoff time.');
  const games = byId(await loadGames(db));
  const side = (raw: unknown) => {
    const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const from = typeof s.from === 'string' && games[s.from] ? s.from : null;
    const team = typeof s.team === 'string' && !from ? s.team : null;
    const seed = SEED(s.seed);
    return { from, team, seed: seed ?? null };
  };
  const a = side(b.a);
  const z = side(b.b);
  if ((!a.from && !a.team) || (!z.from && !z.team)) return fail('Each side needs a team or an earlier game.');
  if (a.from && a.from === z.from) return fail('The two sides need different games.');
  const sort = Number.isInteger(b.sort) ? (b.sort as number) : 0;
  const id = newGameId(b.contest);
  await db
    .prepare(
      'insert into games (id, contest, round, sort, name, a_team, a_from, a_seed, b_team, b_from, b_seed, kickoff) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(id, b.contest, round, sort, name, a.team, a.from, a.seed, z.team, z.from, z.seed, kickoff)
    .run();
  return json({ id }, 201);
}

/** A game straight from ESPN: its teams, kickoff and id, looked up here rather than trusted from the page. */
async function addFromEspn(db: D1Database, b: Record<string, unknown>, deps: ApiDeps): Promise<Response> {
  if (!isContestId(b.contest)) return fail('Pick a contest.');
  const round = Number(b.round ?? 1);
  if (!Number.isInteger(round) || round < 1 || round > 6) return fail('Pick a round.');
  if (typeof b.espnId !== 'string' || !/^\d{1,12}$/.test(b.espnId)) return fail('Pick a game.');
  const league = b.contest === 'nfl' ? 'nfl' : 'ncaa';
  let e;
  try {
    e = await fetchGame(deps.fetch, league, b.espnId);
  } catch {
    return fail("ESPN didn't answer. Try again in a minute.", 502);
  }
  if (!e || !e.home.team || !e.away.team) return fail('ESPN doesn’t know both teams for that game yet.');
  const exists = await db.prepare('select id from games where espn_id = ?').bind(e.espnId).first();
  if (exists) return fail('That game is already here.', 409);
  const aSeed = SEED(b.aSeed) ?? null;
  const bSeed = SEED(b.bSeed) ?? null;
  const name = text(b.name, 60) ?? e.title;
  const sort = Number.isInteger(b.sort) ? (b.sort as number) : Math.floor(Date.parse(e.date) / 60_000) % 1_000_000;
  const id = newGameId(b.contest);
  await db.batch([
    upsertTeamStatement(db, e.away.team),
    upsertTeamStatement(db, e.home.team),
    db
      .prepare('insert into games (id, contest, round, sort, name, a_team, a_seed, b_team, b_seed, kickoff, espn_id) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, b.contest, round, sort, name, e.away.team.id, aSeed, e.home.team.id, bSeed, e.date, e.espnId),
  ]);
  return json({ id, league, day: espnDay(e.date) }, 201);
}

// ---------- the old championship-weekend page ----------

/** Where the temporary page kept its picks, and how its ids map to this app's. */
export const OLD_PICKS_URL = 'https://webecke.dev/api/football/picks';
const OLD_GAMES: Record<string, string> = { b12: 'cw-b12', acc: 'cw-acc', sec: 'cw-sec', b10: 'cw-b10' };
const OLD_TEAMS: Record<string, string> = {
  utah: 'ncaa-254',
  ttu: 'ncaa-2641',
  mia: 'ncaa-2390',
  wake: 'ncaa-154',
  uga: 'ncaa-61',
  tex: 'ncaa-251',
  iu: 'ncaa-84',
  ucla: 'ncaa-26',
};

/**
 * Copies everyone's championship-weekend picks in, as guests named what they typed.
 * An admin then matches each guest to their account. Importing again skips names
 * already here (or already matched).
 */
async function importChampionship(db: D1Database, deps: ApiDeps): Promise<Response> {
  let data: unknown;
  try {
    const res = await deps.fetch(OLD_PICKS_URL);
    if (!res.ok) throw new Error(String(res.status));
    data = await res.json();
  } catch {
    return fail("Couldn't read the old picks page.", 502);
  }
  const entries = Array.isArray((data as { entries?: unknown })?.entries) ? (data as { entries: unknown[] }).entries : [];
  const { results: existing } = await db.prepare('select name_key from guests').all<{ name_key: string }>();
  const seen = new Set(existing.map((r) => r.name_key));
  const games = byId(await loadGames(db));
  const now = new Date(deps.now()).toISOString();
  const statements: D1PreparedStatement[] = [];
  let imported = 0;
  for (const raw of entries.slice(0, 200)) {
    const e = (raw && typeof raw === 'object' ? raw : {}) as { name?: unknown; games?: unknown };
    const name = typeof e.name === 'string' ? e.name.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
    if (!name || seen.has(name.toLowerCase())) continue;
    const picks = Object.entries((e.games && typeof e.games === 'object' ? e.games : {}) as Record<string, { team?: unknown; margin?: unknown }>).flatMap(
      ([oldId, p]) => {
        const gameId = OLD_GAMES[oldId];
        const team = typeof p?.team === 'string' ? OLD_TEAMS[p.team] : undefined;
        const margin = Number(p?.margin);
        const g: Game | undefined = gameId ? games[gameId] : undefined;
        if (!g || !team || !Number.isInteger(margin) || margin < 1 || margin > 99) return [];
        if (team !== g.a.team && team !== g.b.team) return [];
        return [{ gameId, team, margin }];
      },
    );
    if (!picks.length) continue;
    seen.add(name.toLowerCase());
    const id = crypto.randomUUID().slice(0, 12);
    statements.push(db.prepare('insert into guests (id, name, name_key, created_at) values (?, ?, ?, ?)').bind(id, name, name.toLowerCase(), now));
    for (const p of picks) {
      // Picked before kickoff on the old page; dated just before it here.
      const at = new Date(Date.parse(games[p.gameId].kickoff) - 60_000).toISOString();
      statements.push(savePickStatement(db, `guest:${id}`, p.gameId, { team: p.team, margin: p.margin, pickedAt: at, swapTeam: null, swapAt: null }));
    }
    imported += 1;
  }
  if (statements.length) await db.batch(statements);
  return json({ imported });
}
