/**
 * Every game's API, by its id (shared/games.ts): each game answers at /api/<id>/…, and
 * routeApi sends a request there. The arcade games share one handler, each at its own
 * address. The list has to have every game, so a new game can't be left out.
 */
import type { WebeckeUser } from '@webecke/sdk';
import type { GameId } from '../shared/games';
import { handleArcade, handleOldArcade } from './arcade';
import { handleBirdle } from './birdle';
import { handleChess } from './chess';
import type { Env } from './env';
import { fail } from './http';
import { handleMafia } from './mafia/api';
import { handleTack } from './tack/api';
import { handleWaddle } from './waddle';

/** Answers a request under /api/<id>/. `now` is for tests. */
export type GameApi = (request: Request, env: Env, user: WebeckeUser | null, now?: Date) => Promise<Response>;

export const GAME_APIS: Record<GameId, GameApi> = {
  waddle: handleWaddle,
  birdle: handleBirdle,
  dash: (request, env, user, now) => handleArcade('dash', request, env, user, now),
  parry: (request, env, user, now) => handleArcade('parry', request, env, user, now),
  slinger: (request, env, user, now) => handleArcade('slinger', request, env, user, now),
  tiles: (request, env, user, now) => handleArcade('tiles', request, env, user, now),
  chess: (request, env, user) => handleChess(request, env, user),
  tack: (request, env, user) => handleTack(request, env, user),
  mafia: (request, env, user) => handleMafia(request, env, user),
};

/** Old addresses that still answer, for pages loaded before they moved. */
const OLD_APIS: Record<string, GameApi> = {
  // Waddles was Floes; handleWaddle answers /api/floes/ as /api/waddle/.
  floes: handleWaddle,
  // The arcade games were all under /api/arcade/.
  arcade: handleOldArcade,
};

/** A request for /api/…: to its game's API, or 404 if there's no such game. */
export function routeApi(request: Request, env: Env, user: WebeckeUser | null, now?: Date): Promise<Response> {
  const id = new URL(request.url).pathname.split('/')[2] ?? '';
  const api = Object.hasOwn(GAME_APIS, id) ? GAME_APIS[id as GameId] : Object.hasOwn(OLD_APIS, id) ? OLD_APIS[id] : undefined;
  return api ? api(request, env, user, now) : Promise.resolve(fail('Not found', 404));
}
