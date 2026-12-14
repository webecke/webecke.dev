import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import type { Board } from '../shared/types';
import { handleApi, OLD_PICKS_URL, type ApiDeps } from '../worker/api';
import type { Env } from '../worker/env';
import { upsertTeamStatement } from '../worker/db';
import { parseScoreboard, parseSummary } from '../worker/espn';
import worker from '../worker/index';
import { syncScores } from '../worker/sync';
import { testDb } from './d1';
import cfbScoreboard from './fixtures/espn-cfb-scoreboard.json';
import nflScoreboard from './fixtures/espn-nfl-scoreboard.json';
import summaryFinal from './fixtures/espn-summary-final.json';

const FIXTURES: Record<string, unknown> = {
  'espn-cfb-scoreboard.json': cfbScoreboard,
  'espn-nfl-scoreboard.json': nflScoreboard,
  'espn-summary-final.json': summaryFinal,
};
/** A fresh copy each time, so a test can change it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fixture = (name: string): any => structuredClone(FIXTURES[name]);

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;

const sam: WebeckeUser = { id: 'u-sam', email: 'sam@example.com', name: 'Sam Example', picture: null, groups: ['family'], role: 'member' };
const alex: WebeckeUser = { ...sam, id: 'u-alex', email: 'alex@example.com', name: 'Alex Example' };
const boss: WebeckeUser = { ...sam, id: 'u-boss', email: 'boss@example.com', name: 'Admin Example', role: 'admin' };

/** Before the first CFP game (Fri Dec 18, 8 PM ET). */
const BEFORE = Date.parse('2026-12-18T12:00:00Z');
/** After BYU–Indiana kicked off, before the other first-round games. */
const FRIDAY_NIGHT = Date.parse('2026-12-19T02:00:00Z');

function setup() {
  const env = { DB: testDb(), ASSETS: assets } as unknown as Env;
  const fetched: string[] = [];
  let responder: (url: string) => unknown = () => ({});
  const deps = (now: number): ApiDeps => ({
    now: () => now,
    fetch: async (url) => {
      fetched.push(url);
      return new Response(JSON.stringify(responder(url)), { headers: { 'content-type': 'application/json' } });
    },
  });
  const api = async (user: WebeckeUser | null, method: string, path: string, body?: unknown, now = BEFORE) => {
    const init: RequestInit = { method, headers: { 'content-type': 'application/json' } };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await handleApi(new Request(`https://football.webecke.dev${path}`, init), env, user, deps(now));
    return { status: res.status, body: (await res.json()) as Record<string, unknown> & Board };
  };
  return { env, api, deps, fetched, respond: (fn: (url: string) => unknown) => (responder = fn) };
}

describe('the Worker', () => {
  it('serves the board to anyone, signed in or not, and only takes picks from people signed in', async () => {
    const env = { DB: testDb(), ASSETS: assets } as unknown as Env;
    const anon = await worker.fetch!(new Request('https://football.webecke.dev/api/board') as Request<unknown, IncomingRequestCfProperties>, env, ctx);
    expect(anon.status).toBe(200);
    const board = (await anon.json()) as Board;
    expect(board.me).toBeNull();
    expect(board.games.length).toBeGreaterThan(10);
    // The Bowl Bowl: championship weekend and ten bowls in kickoff order, every team known with its record.
    const bowls = board.games.filter((g) => g.contest === 'bowls');
    expect(bowls.filter((g) => g.name.endsWith(' Bowl'))).toHaveLength(10);
    expect(bowls.map((g) => g.kickoff)).toEqual(bowls.map((g) => g.kickoff).sort());
    const teams = new Map(board.teams.map((t) => [t.id, t]));
    for (const g of bowls) for (const id of [g.a.team, g.b.team]) expect(teams.get(id!)?.record).toMatch(/^\d+-\d+$/);
    const put = await worker.fetch!(
      new Request('https://football.webecke.dev/api/picks/cfp-r1-8v9', { method: 'PUT', body: '{}' }) as Request<unknown, IncomingRequestCfProperties>,
      env,
      ctx,
    );
    expect(put.status).toBe(401);
  });

  it('lets the page load ESPN logos and nothing else new', async () => {
    const env = { DB: testDb(), ASSETS: assets } as unknown as Env;
    const res = await worker.fetch!(new Request('https://football.webecke.dev/') as Request<unknown, IncomingRequestCfProperties>, env, ctx);
    const csp = res.headers.get('content-security-policy')!;
    expect(csp).toContain("img-src 'self' data: https://account.webecke.dev https://a.espncdn.com");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
  });
});

describe('picks', () => {
  it('saves a pick with its margin, and closes the game at kickoff', async () => {
    const { api } = setup();
    expect((await api(sam, 'PUT', '/api/picks/cfp-r1-8v9', { team: 'ncaa-252', margin: 7 })).status).toBe(200);
    const { body } = await api(sam, 'GET', '/api/board');
    expect(body.picks['u-sam']['cfp-r1-8v9']).toMatchObject({ team: 'ncaa-252', margin: 7, swapTeam: null });
    const late = await api(sam, 'PUT', '/api/picks/cfp-r1-8v9', { team: 'ncaa-84', margin: 3 }, FRIDAY_NIGHT);
    expect(late.status).toBe(409);
  });

  it('turns away a missing margin, a team not in the game, and an unknown game', async () => {
    const { api } = setup();
    expect((await api(sam, 'PUT', '/api/picks/cfp-r1-8v9', { team: 'ncaa-252' })).status).toBe(409);
    expect((await api(sam, 'PUT', '/api/picks/cfp-r1-8v9', { team: 'ncaa-61', margin: 3 })).status).toBe(409);
    expect((await api(sam, 'PUT', '/api/picks/nope', { team: 'ncaa-61', margin: 3 })).status).toBe(404);
  });

  it('hides other people’s picks until they lock, but always shows your own', async () => {
    const { api } = setup();
    await api(sam, 'PUT', '/api/picks/cfp-r1-8v9', { team: 'ncaa-252', margin: 7 });
    await api(sam, 'PUT', '/api/picks/cfp-qf-rose', { team: 'ncaa-154', margin: 10 });
    const before = (await api(alex, 'GET', '/api/board')).body;
    expect(before.picks['u-sam']).toEqual({ 'cfp-r1-8v9': { hidden: true }, 'cfp-qf-rose': { hidden: true } });
    expect((await api(null, 'GET', '/api/board')).body.picks['u-sam']['cfp-r1-8v9']).toEqual({ hidden: true });
    // Friday night: BYU–IU has kicked off (shown); the Rose Bowl's bracket hasn't (still hidden).
    const friday = (await api(alex, 'GET', '/api/board', undefined, FRIDAY_NIGHT)).body;
    expect(friday.picks['u-sam']['cfp-r1-8v9']).toMatchObject({ team: 'ncaa-252' });
    expect(friday.picks['u-sam']['cfp-qf-rose']).toEqual({ hidden: true });
  });

  it('makes a pick after the bracket above it started a safety, kept as a swap you can undo', async () => {
    const { api } = setup();
    await api(sam, 'PUT', '/api/picks/cfp-qf-peach', { team: 'ncaa-252', margin: 7 });
    const swap = await api(sam, 'PUT', '/api/picks/cfp-qf-peach', { team: 'ncaa-61', margin: 7 }, FRIDAY_NIGHT);
    expect(swap.status).toBe(200);
    expect(swap.body.picks).toMatchObject({ 'cfp-qf-peach': { team: 'ncaa-252', margin: 7, swapTeam: 'ncaa-61' } });
    const undo = await api(sam, 'DELETE', '/api/picks/cfp-qf-peach/swap', undefined, FRIDAY_NIGHT);
    expect(undo.body.picks).toMatchObject({ 'cfp-qf-peach': { team: 'ncaa-252', swapTeam: null } });
    // Someone picking it for the first time now gets a late pick with no margin.
    const first = await api(alex, 'PUT', '/api/picks/cfp-qf-peach', { team: 'ncaa-61', margin: 7 }, FRIDAY_NIGHT);
    expect(first.body.picks).toMatchObject({ 'cfp-qf-peach': { team: 'ncaa-61', margin: null, swapTeam: null } });
  });

  it('moves later picks along when you change a winner on time', async () => {
    const { api } = setup();
    await api(sam, 'PUT', '/api/picks/cfp-r1-8v9', { team: 'ncaa-252', margin: 7 });
    await api(sam, 'PUT', '/api/picks/cfp-qf-peach', { team: 'ncaa-252', margin: 3 });
    await api(sam, 'PUT', '/api/picks/cfp-sf-1', { team: 'ncaa-252', margin: 3 });
    await api(sam, 'PUT', '/api/picks/cfp-sf-2', { team: 'ncaa-254', margin: 3 });
    const { body } = await api(sam, 'PUT', '/api/picks/cfp-r1-8v9', { team: 'ncaa-84', margin: 4 });
    expect(body.picks).toMatchObject({
      'cfp-r1-8v9': { team: 'ncaa-84', margin: 4 },
      'cfp-qf-peach': { team: 'ncaa-84', margin: 3 },
      'cfp-sf-1': { team: 'ncaa-84' },
      'cfp-sf-2': { team: 'ncaa-254' },
    });
  });

  it('leaves locked later picks alone, so their belt still counts', async () => {
    const { api } = setup();
    await api(sam, 'PUT', '/api/picks/cfp-r1-6v11', { team: 'ncaa-2633', margin: 7 });
    await api(sam, 'PUT', '/api/picks/cfp-qf-cotton', { team: 'ncaa-2633', margin: 3 });
    await api(sam, 'PUT', '/api/picks/cfp-final', { team: 'ncaa-2633', margin: 3 });
    // Friday night the final is locked (BYU–IU, above it, started); Tennessee–Iowa and
    // the Cotton Bowl's side of the bracket haven't.
    const { body } = await api(sam, 'PUT', '/api/picks/cfp-r1-6v11', { team: 'ncaa-2294', margin: 3 }, FRIDAY_NIGHT);
    expect(body.picks).toMatchObject({
      'cfp-r1-6v11': { team: 'ncaa-2294' },
      'cfp-qf-cotton': { team: 'ncaa-2294' },
      'cfp-final': { team: 'ncaa-2633', swapTeam: null },
    });
  });
});

describe('admin', () => {
  it('is for admins only', async () => {
    const { api } = setup();
    expect((await api(sam, 'POST', '/api/admin/sync')).status).toBe(403);
    expect((await api(sam, 'PATCH', '/api/admin/games/bowl-alamo', { aScore: 1 })).status).toBe(403);
    expect((await api(null, 'POST', '/api/admin/sync')).status).toBe(401);
  });

  it('sets a score by hand', async () => {
    const { api } = setup();
    const r = await api(boss, 'PATCH', '/api/admin/games/bowl-alamo', { aScore: 21, bScore: 28, status: 'final', manual: true });
    expect(r.status).toBe(200);
    const g = (await api(sam, 'GET', '/api/board')).body.games.find((x) => x.id === 'bowl-alamo');
    expect(g).toMatchObject({ aScore: 21, bScore: 28, status: 'final', manual: true });
    expect((await api(boss, 'PATCH', '/api/admin/games/bowl-alamo', { aScore: -1 })).status).toBe(400);
    expect((await api(boss, 'PATCH', '/api/admin/games/bowl-alamo', { aScore: 7, bScore: 7, status: 'final' })).status).toBe(400);
  });

  it('adds a bracket slot from earlier games, and won’t delete a game others come from', async () => {
    const { api } = setup();
    const r = await api(boss, 'POST', '/api/admin/games', {
      contest: 'nfl',
      round: 4,
      name: 'Super Bowl',
      kickoff: '2027-02-08T23:30:00Z',
      a: { from: 'cfp-sf-1' },
      b: { from: 'cfp-sf-2' },
    });
    expect(r.status).toBe(201);
    expect((await api(boss, 'POST', '/api/admin/games', { contest: 'nfl', round: 4, name: 'X', kickoff: '2027-02-08T23:30:00Z', a: {}, b: {} })).status).toBe(
      400,
    );
    expect((await api(boss, 'DELETE', '/api/admin/games/cfp-sf-1')).status).toBe(409);
    expect((await api(boss, 'DELETE', `/api/admin/games/${r.body.id}`)).status).toBe(200);
  });

  it('imports championship weekend as guests, once, and moves a guest’s picks to their account', async () => {
    const { api, respond, fetched } = setup();
    respond(() => ({
      entries: [
        { name: 'Pat', games: { acc: { team: 'wake', margin: 3 }, sec: { team: 'uga', margin: 10 }, b12: { team: 'bogus', margin: 3 } } },
        { name: 'Robin', games: { b10: { team: 'iu', margin: 6 } } },
        { name: '', games: { b10: { team: 'iu', margin: 6 } } },
      ],
    }));
    expect((await api(boss, 'POST', '/api/admin/import')).body).toEqual({ imported: 2 });
    expect(fetched).toEqual([OLD_PICKS_URL]);
    expect((await api(boss, 'POST', '/api/admin/import')).body).toEqual({ imported: 0 });

    const board = (await api(sam, 'GET', '/api/board')).body;
    const pat = board.players.find((p) => p.guestName === 'Pat')!;
    expect(Object.keys(board.picks[pat.id]).sort()).toEqual(['cw-acc', 'cw-sec']);

    await api(sam, 'PUT', '/api/picks/bowl-alamo', { team: 'ncaa-2483', margin: 7 });
    await api(boss, 'POST', `/api/admin/guests/${pat.id.slice('guest:'.length)}/claim`, { userId: 'u-sam' });
    const after = (await api(sam, 'GET', '/api/board')).body;
    expect(after.players.some((p) => p.guestName === 'Pat')).toBe(false);
    expect(Object.keys(after.picks['u-sam']).sort()).toEqual(['bowl-alamo', 'cw-acc', 'cw-sec']);
    // Importing again doesn't bring Pat back.
    expect((await api(boss, 'POST', '/api/admin/import')).body).toEqual({ imported: 0 });

    // An admin can claim a guest as themselves ("This is me": search never finds yourself).
    const robin = after.players.find((p) => p.guestName === 'Robin')!;
    await api(boss, 'POST', `/api/admin/guests/${robin.id.slice('guest:'.length)}/claim`, { userId: boss.id });
    const mine = (await api(boss, 'GET', '/api/board')).body;
    expect(Object.keys(mine.picks[boss.id])).toEqual(['cw-b10']);
    expect(mine.players.some((p) => p.guestName)).toBe(false);
  });
});

describe('scores from ESPN', () => {
  it('reads ESPN’s scoreboard and game summaries', () => {
    const games = parseScoreboard(fixture('espn-cfb-scoreboard.json'), 'ncaa');
    const pop = games.find((g) => g.espnId === '401874425')!;
    expect(pop).toMatchObject({ title: 'Pop-Tarts Bowl', state: 'pre', date: '2026-12-29T22:30:00.000Z' });
    expect(pop.home.team).toMatchObject({
      id: 'ncaa-228',
      name: 'Clemson',
      abbr: 'CLEM',
      logo: 'https://a.espncdn.com/i/teamlogos/ncaa/500/228.png',
      record: '8-4',
      conference: 'ACC',
    });
    expect(pop.home.score).toBeNull();
    // A quarterfinal still waiting on its opponent.
    expect(games.find((g) => g.espnId === '401874299')!.away.team).toBeNull();

    const acc = parseSummary(fixture('espn-summary-final.json'), 'ncaa')!;
    expect(acc).toMatchObject({ espnId: '401858318', state: 'post', completed: true });
    expect([acc.away.team?.abbr, acc.away.score, acc.home.team?.abbr, acc.home.score]).toEqual(['WAKE', 34, 'MIA', 31]);
    // A summary keeps the record and conference in other places than the scoreboard.
    expect(acc.home.team).toMatchObject({ record: '11-2', conference: 'ACC' });

    const nfl = parseScoreboard(fixture('espn-nfl-scoreboard.json'), 'nfl');
    expect(nfl[0]).toMatchObject({ state: 'in' });
    expect(nfl[0].clock).toBeTruthy();
    expect(nfl[0].home.team!.conference).toBe('');
    expect(nfl[0].home.team!.logo).toMatch(/^https:\/\/a\.espncdn\.com\/i\/teamlogos\/nfl\/500\/[a-z]+\.png$/);
  });

  it('ignores junk', () => {
    expect(parseScoreboard(null, 'ncaa')).toEqual([]);
    expect(parseScoreboard({ events: [{ id: 'x' }, 5, null] }, 'ncaa')).toEqual([]);
    expect(parseSummary({ header: { id: '1', competitions: [{ date: 'nope' }] } }, 'ncaa')).toBeNull();
  });

  it('updates games in progress and finished, and leaves hand-entered scores alone', async () => {
    const { env, deps } = setup();
    const live = fixture('espn-cfb-scoreboard.json');
    // Pretend the Pop-Tarts Bowl is in the 3rd quarter.
    const ev = live.events.find((e: { id: string }) => e.id === '401874425');
    ev.status = ev.competitions[0].status = { type: { state: 'in', completed: false, shortDetail: '3rd 4:12' } };
    for (const c of ev.competitions[0].competitors) c.score = c.homeAway === 'home' ? '17' : '10';
    const now = Date.parse('2026-12-29T23:45:00Z');
    const fetch = deps(now).fetch;
    const urls: string[] = [];
    const r = await syncScores(env.DB, async (url) => (urls.push(url), url.includes('college-football/scoreboard') ? Response.json(live) : fetch(url)), now);
    expect(r.errors).toEqual([]);
    const g = await env.DB.prepare("select * from games where id = 'bowl-poptarts'").first<Record<string, unknown>>();
    // Side a is Oklahoma State (away), b is Clemson (home).
    expect(g).toMatchObject({ status: 'live', a_score: 10, b_score: 17, clock: '3rd 4:12' });

    await env.DB.prepare("update games set manual = 1, a_score = 0, b_score = 0 where id = 'bowl-poptarts'").run();
    await syncScores(env.DB, async () => Response.json(live), now);
    expect(await env.DB.prepare("select a_score from games where id = 'bowl-poptarts'").first('a_score')).toBe(0);
  });

  it('finds a bracket game on ESPN by its teams once they’re known, and names the semifinal', async () => {
    const { env } = setup();
    // UGA and Wake Forest won their quarterfinals.
    await env.DB.batch([
      env.DB.prepare("update games set a_score = 30, b_score = 20, status = 'final' where id in ('cfp-r1-8v9', 'cfp-qf-peach', 'cfp-qf-rose')"),
    ]);
    const board = {
      events: [
        {
          id: '401874300',
          date: '2027-01-15T00:30Z',
          status: { type: { state: 'pre', completed: false } },
          competitions: [
            {
              date: '2027-01-15T00:30Z',
              notes: [{ headline: 'College Football Playoff Semifinal at the Capital One Orange Bowl' }],
              competitors: [
                { homeAway: 'home', score: '0', team: { id: '61', location: 'Georgia', abbreviation: 'UGA' } },
                { homeAway: 'away', score: '0', team: { id: '154', location: 'Wake Forest', abbreviation: 'WAKE' } },
              ],
            },
          ],
        },
      ],
    };
    await syncScores(env.DB, async () => Response.json(board), Date.parse('2027-01-03T00:00:00Z'));
    const g = await env.DB.prepare("select * from games where id = 'cfp-sf-1'").first<Record<string, unknown>>();
    expect(g).toMatchObject({ espn_id: '401874300', name: 'Orange Bowl', status: 'scheduled' });
  });

  it('serves each team’s record and conference, and keeps records current from the scoreboard', async () => {
    const { env, api } = setup();
    const { body } = await api(null, 'GET', '/api/board');
    expect(body.teams.find((t) => t.id === 'ncaa-252')).toMatchObject({ record: '10-2', conference: 'Big 12' });

    // Adding a game from ESPN with no record for a team we know keeps what we know.
    const byu = body.teams.find((t) => t.id === 'ncaa-252')!;
    await upsertTeamStatement(env.DB, { ...byu, record: '', conference: '' }).run();
    expect(await env.DB.prepare("select record, conference from teams where id = 'ncaa-252'").first()).toEqual({ record: '10-2', conference: 'Big 12' });

    // BYU won its first-round game; the scoreboard now says 11-2. Odd or missing records change nothing.
    const board = fixture('espn-cfb-scoreboard.json');
    for (const e of board.events) {
      for (const c of e.competitions[0].competitors) {
        if (c.team.id === '252') c.records = [{ type: 'total', summary: '11-2' }];
        if (c.team.id === '84') c.records = [{ type: 'total', summary: 'lots' }];
        if (c.team.id === '228') delete c.records;
      }
    }
    await syncScores(env.DB, async () => Response.json(board), BEFORE);
    const rows = await env.DB.prepare("select id, record, conference from teams where id in ('ncaa-252', 'ncaa-84', 'ncaa-228') order by id").all();
    expect(rows.results).toEqual([
      { id: 'ncaa-228', record: '8-4', conference: 'ACC' },
      { id: 'ncaa-252', record: '11-2', conference: 'Big 12' },
      { id: 'ncaa-84', record: '11-2', conference: 'Big Ten' },
    ]);
  });

  it('asks ESPN nothing when no games are coming up', async () => {
    const { env } = setup();
    const urls: string[] = [];
    await syncScores(env.DB, async (url) => (urls.push(url), Response.json({})), Date.parse('2027-06-01T00:00:00Z'));
    expect(urls).toEqual([]);
  });
});
