// Every game and its game type (shared/games.ts), and each game's own API address. The page's list
// (src/games/index.ts) is keyed by game id, so TypeScript checks it has every game.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { GAME_IDS, GAME_TYPES, gamesOfType, isGameId } from '../shared/games';
import type { Env } from '../worker/env';
import { GAME_APIS, routeApi } from '../worker/games';
import { testDb } from './d1';

const ann = { id: 'dev:ann@example.com', name: 'ann', email: 'ann@example.com', picture: null, groups: [], role: 'member' } as unknown as WebeckeUser;

describe('the games', () => {
  it('gives every game a type', () => {
    expect(gamesOfType('puzzle')).toEqual(['waddle', 'birdle', 'maki', 'rounds', 'weave', 'gemnook', 'wordwood', 'ninefold']);
    expect(gamesOfType('arcade')).toEqual(['dash', 'parry', 'slinger', 'tiles', 'pulse', 'starslice', 'buzzybee', 'beacon', 'gatecrash', 'nightshift', 'puppatch', 'turkeytrot', 'conductor']);
    expect(gamesOfType('turn-based')).toEqual(['chess', 'tack', 'tidepool', 'skyfleet', 'runes', 'orbit', 'heist', 'crowns', 'mahjong', 'connect4', 'filler', 'dots', 'penpals', 'ember', 'chalice', 'gambit', 'lowstar']);
    expect(gamesOfType('brawl')).toEqual(['sumo', 'royale', 'rangriot', 'bannerfall', 'solnox']);
    expect(gamesOfType('party')).toEqual(['mafia', 'undertow', 'tuned', 'quips', 'conartists', 'quest']);
    expect(gamesOfType('talk')).toEqual(['questions', 'twenty']);
    expect(gamesOfType('scores')).toEqual(['skullking']);
    expect(GAME_TYPES.flatMap(gamesOfType).sort()).toEqual([...GAME_IDS].sort());
  });

  it('knows its own ids, and nothing else', () => {
    expect(GAME_IDS.every(isGameId)).toBe(true);
    for (const id of ['waddles', 'arcade', 'floes', 'toString', '', undefined]) expect(isGameId(id)).toBe(false);
  });

  it('gives every game an API', () => {
    expect(Object.keys(GAME_APIS).sort()).toEqual([...GAME_IDS].sort());
  });
});

describe('addresses', () => {
  const env = () => ({ DB: testDb().db }) as unknown as Env;
  const call = async (path: string, user: WebeckeUser | null = ann) => {
    const res = await routeApi(new Request(`https://games.webecke.dev${path}`), env(), user);
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };

  it('sends each game’s requests to its own API', async () => {
    expect(await call('/api/waddle/boards/furthest')).toMatchObject({ status: 200, body: { board: 'furthest' } });
    expect(await call('/api/wordwood/boards/furthest')).toMatchObject({ status: 200, body: { board: 'furthest' } });
    expect(await call('/api/birdle/boards/wins')).toMatchObject({ status: 200, body: { board: 'wins' } });
    for (const game of gamesOfType('arcade').filter((g) => g !== 'pulse' && g !== 'starslice' && g !== 'beacon' && g !== 'gatecrash' && g !== 'nightshift' && g !== 'conductor')) expect(await call(`/api/${game}/boards/best`)).toMatchObject({ status: 200, body: { board: 'best' } });
    expect(await call('/api/conductor/meadow/boards/best')).toMatchObject({ status: 200, body: { board: 'best' } });
    expect((await call('/api/chess/games')).status).toBe(200);
    expect((await call('/api/tack/records')).status).toBe(200);
    expect((await call('/api/mafia/records')).status).toBe(200);
    expect((await call('/api/runes/records')).status).toBe(200);
    expect((await call('/api/orbit/records')).status).toBe(200);
    expect((await call('/api/tidepool/records')).status).toBe(200);
    expect((await call('/api/skyfleet/records')).status).toBe(200);
    expect((await call('/api/heist/records')).status).toBe(200);
    expect((await call('/api/crowns/records')).status).toBe(200);
    expect((await call('/api/mahjong/records')).status).toBe(200);
    expect((await call('/api/connect4/records')).status).toBe(200);
    expect((await call('/api/filler/records')).status).toBe(200);
    expect((await call('/api/dots/records')).status).toBe(200);
    expect((await call('/api/penpals/books')).status).toBe(200);
    expect((await call('/api/royale/games/BCDF')).status).toBe(404);
    expect((await call('/api/rangriot/games/BCDF')).status).toBe(404);
    expect((await call('/api/undertow/records')).status).toBe(200);
    // Pulse keeps everything on the phone.
    expect((await call('/api/pulse/boards/best')).status).toBe(404);
    expect((await call('/api/beacon/boards/best')).status).toBe(404);
    // So does Gatecrash.
    expect((await call('/api/gatecrash/boards/best')).status).toBe(404);
    expect((await call('/api/nightshift/boards/best')).status).toBe(404);
    expect((await call('/api/bannerfall/games/BBBB')).status).toBe(404);
    expect((await call('/api/lowstar/boards/best')).status).toBe(404);
    expect((await call('/api/gemnook/boards/best')).status).toBe(404);
    expect(await call('/api/starslice/boards/levels')).toMatchObject({ status: 200, body: { board: 'levels' } });
  });

  it('has nothing for a game that doesn’t exist, signed in or not', async () => {
    for (const path of ['/api/', '/api/tetris/boards/best', '/api/waddles/boards/furthest', '/api/boards/furthest', '/api/toString/x', '/api/floes/boards/furthest', '/api/arcade/boards/dash/best']) {
      expect(await call(path), path).toEqual({ status: 404, body: { error: 'Not found' } });
      expect((await call(path, null)).status, path).toBe(404);
    }
  });
});
