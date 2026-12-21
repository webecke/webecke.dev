/**
 * An Undertow game in a venue (worker/venue/): its host (host.ts), which keeps the game
 * in memory and runs a clock ten times a second while a game is on, and how long a game
 * keeps its code. A page the Worker marks with TV_HEADER is a TV (/undertow/<CODE>/tv):
 * nobody, and shown only what the whole room may see.
 */
import { CODE_REUSE_MS } from '../../shared/undertow/online';
import type { GameData, Seat } from '../../shared/undertow/game';
import { PLAYER_HEADER, readPerson, type Kind, type VenueTools } from '../venue/wire';
import { UndertowHost, type Socket } from './host';

/** Set by the Worker (worker/undertow/api.ts) on a TV's socket; never comes from the page. */
export const TV_HEADER = 'x-undertow-tv';

/** A TV is nobody, whatever else the request says. */
export function acceptUndertow(request: Request): { attachment: { user: Seat | null; tv: boolean } } {
  const tv = request.headers.get(TV_HEADER) === '1';
  return { attachment: { user: tv ? null : readPerson(request.headers.get(PLAYER_HEADER)), tv } };
}

export function undertowSocket(attachment: unknown, send: (message: string) => void): Socket {
  const a = attachment as { user?: Seat | null; tv?: boolean } | null;
  return a?.tv ? { user: null, tv: true, send } : { user: a?.user ?? null, send };
}

export function undertowKind(tools: VenueTools): Kind<Socket> {
  const host = new UndertowHost({
    load: () => tools.load<GameData>(),
    save: (d) => tools.save(d),
    sockets: () => tools.sockets<Socket>(),
    db: tools.db,
    alarmAt: (when) => tools.alarmAt(when),
    now: () => Date.now(),
    rand: () => tools.rand(),
    every: (ms, fn) => tools.every(ms, fn),
  });
  return {
    create: (input) => host.create(input as { code: string; host: Seat }),
    holdsUntil: () => {
      const d = tools.load<GameData>();
      return d ? Date.parse(d.updatedAt) + CODE_REUSE_MS : null;
    },
    accept: acceptUndertow,
    socket: undertowSocket,
    welcome: (s) => host.welcome(s),
    message: (s, raw) => host.message(s, raw),
    left: () => host.left(),
    alarm: () => host.alarm(),
  };
}
