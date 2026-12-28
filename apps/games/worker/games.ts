/**
 * Every game's API, by its id (shared/games.ts): each game answers at /api/<id>/…, and
 * routeApi sends a request there. The arcade games share one handler, each at its own
 * address. The list has to have every game, so a new game can't be left out.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { CONDUCTOR_MAPS, conductorGame } from '../shared/arcade';
import { isGameId, type GameId } from '../shared/games';
import { handleArcade } from './arcade';
import { handleBirdle } from './birdle';
import { handleChess } from './chess';
import type { Env } from './env';
import { fail } from './http';
import { handleSkullKing } from './skullking/api';
import { handleMafia } from './mafia/api';
import { handleMaki } from './maki';
import { handleWeave } from './weave';
import { handleStarslice } from './starslice';
import { handleTable } from './table/api';
import { handleTack } from './tack/api';
import { handleUndertow } from './undertow/api';
import { handleParty } from './party/api';
import { handlePenPals } from './penpals/api';
import { handlePlays } from './plays';
import { handleSaves } from './saves';
import { handleSeats } from './seats';
import { handleBuild } from './build';
import { handleCodes } from './venue/codes';
import { handleWaddle } from './waddle';
import { handleWordwood } from './wordwood';
import { handleNinefold } from './ninefold';

/** Answers a request under /api/<id>/. `now` is for tests. */
export type GameApi = (request: Request, env: Env, user: WebeckeUser | null, now?: Date) => Promise<Response>;

export const GAME_APIS: Record<GameId, GameApi> = {
  waddle: handleWaddle,
  birdle: handleBirdle,
  dash: (request, env, user, now) => handleArcade('dash', request, env, user, now),
  parry: (request, env, user, now) => handleArcade('parry', request, env, user, now),
  slinger: (request, env, user, now) => handleArcade('slinger', request, env, user, now),
  tiles: (request, env, user, now) => handleArcade('tiles', request, env, user, now),
  // Spellweave keeps its levels in an account save; its leaderboards read those (and its old arcade board still answers).
  weave: (request, env, user, now) => handleWeave(request, env, user, now),
  buzzybee: (request, env, user, now) => handleArcade('buzzybee', request, env, user, now),
  puppatch: (request, env, user, now) => handleArcade('puppatch', request, env, user, now),
  turkeytrot: (request, env, user, now) => handleArcade('turkeytrot', request, env, user, now),
  // A leaderboard for each map: /api/conductor/<map>/scores and /api/conductor/<map>/boards/<board>.
  conductor: async (request, env, user, now) => {
    const map = CONDUCTOR_MAPS.find((m) => new URL(request.url).pathname.startsWith(`/api/conductor/${m}/`));
    return map ? handleArcade(conductorGame(map), request, env, user, now) : fail('Not found', 404);
  },
  // Chess is a table game; games from before it moved there still play out under /api/chess/games.
  chess: (request, env, user) =>
    /^\/api\/chess\/games(\/|$)/.test(new URL(request.url).pathname) ? handleChess(request, env, user) : handleTable('chess', request, env, user),
  tack: (request, env, user) => handleTack(request, env, user),
  // Mafia plays in Webecke Party rooms; its API is only your record.
  mafia: (request, env, user) => handleMafia(request, env, user),
  runes: (request, env, user) => handleTable('runes', request, env, user),
  // Rounds keeps its progress on the phone: nothing on the server.
  rounds: async () => fail('Not found', 404),
  // Maki Loop keeps its levels on the phone; signed in, the farthest level reached goes on its leaderboard.
  maki: handleMaki,
  // Goat Sumo is played on one phone: it keeps nothing on the server.
  sumo: async () => fail('Not found', 404),
  orbit: (request, env, user) => handleTable('orbit', request, env, user),
  tidepool: (request, env, user) => handleTable('tidepool', request, env, user),
  skyfleet: (request, env, user) => handleTable('skyfleet', request, env, user),
  heist: (request, env, user) => handleTable('heist', request, env, user),
  crowns: (request, env, user) => handleTable('crowns', request, env, user),
  mahjong: (request, env, user) => handleTable('mahjong', request, env, user),
  connect4: (request, env, user) => handleTable('connect4', request, env, user),
  filler: (request, env, user) => handleTable('filler', request, env, user),
  dots: (request, env, user) => handleTable('dots', request, env, user),
  penpals: handlePenPals,
  // Goat Royale's party mode is a Webecke Party room now (/api/party/); a brawl here keeps nothing on the server.
  royale: async () => fail('Not found', 404),
  // Rang Riot's party mode is a Webecke Party room (/api/party/); a match here keeps nothing on the server.
  rangriot: async () => fail('Not found', 404),
  // Bannerfall plays online only in a Webecke Party room (/api/party/): its own online battles are gone.
  bannerfall: async () => fail('Not found', 404),
  // Sol & Nox plays online only in a Webecke Party room (/api/party/): it has no API of its own now.
  solnox: async () => fail('Not found', 404),
  // Undertow plays in Webecke Party rooms: its API keeps only your record.
  undertow: (request, env, user) => handleUndertow(request, env, user),
  // Tuned In is played only in a Webecke Party room (/api/party/): its own lobby has gone.
  tuned: async () => fail('Not found', 404),
  // Clash of Quips is played only in a Webecke Party room (/api/party/): it has no API of its own.
  quips: async () => fail('Not found', 404),
  // Con Artists too.
  conartists: async () => fail('Not found', 404),
  quest: async () => fail('Not found', 404),
  // 36 Questions is played on one phone: it keeps nothing on the server.
  questions: async () => fail('Not found', 404),
  // So is 20 Questions, and the phone's own guessing runs on the phone too.
  twenty: async () => fail('Not found', 404),
  // Skull King keeps score on one phone; its API is only the rooms people watch it in.
  skullking: handleSkullKing,
  // Emberwild is you against the computer on one phone: it keeps nothing on the server.
  ember: async () => fail('Not found', 404),
  // Chalice is played on one phone, against a friend or the computer: nothing on the server.
  chalice: async () => fail('Not found', 404),
  // Gambit Grove thinks on the phone; its progress is an account save, so it has no API.
  gambit: async () => fail('Not found', 404),
  // Pulse keeps your best scores on the phone: nothing on the server.
  pulse: async () => fail('Not found', 404),
  // Star Slice keeps its levels on the phone; signed in, how many you've finished goes on its leaderboard.
  starslice: handleStarslice,
  // Beacon keeps your sparks and upgrades on the phone: nothing on the server.
  beacon: async () => fail('Not found', 404),
  // Gatecrash keeps its levels and upgrades on the phone: nothing on the server.
  gatecrash: async () => fail('Not found', 404),
  // Night Shift keeps your best score on the phone, and in the account save when signed in.
  nightshift: async () => fail('Not found', 404),
  // Lowstar keeps everything on the phone, so it has no API.
  lowstar: async () => fail('Not found', 404),
  // Gem Nook keeps its pictures on the phone, and in the account save when signed in.
  gemnook: async () => fail('Not found', 404),
  // Wordwood keeps its levels in an account save; its API is its leaderboards.
  wordwood: handleWordwood,
  // Sudoku keeps its levels and solves in an account save; its API is its leaderboards.
  ninefold: handleNinefold,
};

/** A request for /api/…: to its game's API, or 404 if there's no such game. */
export function routeApi(request: Request, env: Env, user: WebeckeUser | null, now?: Date): Promise<Response> {
  const id = new URL(request.url).pathname.split('/')[2] ?? '';
  // Which build of the page is live, so a page from before a deploy can reload (worker/build.ts).
  if (id === 'build') return handleBuild(request, env);
  // Join codes belong to every game: /api/codes/<code> says which game has one.
  if (id === 'codes') return handleCodes(request, env, now);
  // Account saves belong to every game: /api/saves (worker/saves.ts).
  if (id === 'saves') return handleSaves(request, env, user, now);
  // Play counts belong to every game too: /api/plays (worker/plays.ts).
  if (id === 'plays') return handlePlays(request, env, user, now);
  // Every online game's seats: /api/seats, your open games across all of them (worker/seats.ts).
  if (id === 'seats') return handleSeats(request, env, user, now);
  // Webecke Party rooms: /api/party/ (worker/party/api.ts). A room isn't a game of its own.
  if (id === 'party') return handleParty(request, env, user, now);
  return isGameId(id) ? GAME_APIS[id](request, env, user, now) : Promise.resolve(fail('Not found', 404));
}
