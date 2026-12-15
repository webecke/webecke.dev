/**
 * An Undertow game in a venue (worker/venue/): its host (host.ts), which keeps the game
 * in memory and runs a clock ten times a second while a game is on, and how long a game
 * keeps its code.
 */
import { CODE_REUSE_MS } from '../../shared/undertow/online';
import type { GameData, Seat } from '../../shared/undertow/game';
import { acceptPerson, personSocket, type Kind, type PersonSocket, type VenueTools } from '../venue/wire';
import { UndertowHost } from './host';

export function undertowKind(tools: VenueTools): Kind<PersonSocket> {
  const host = new UndertowHost({
    load: () => tools.load<GameData>(),
    save: (d) => tools.save(d),
    sockets: () => tools.sockets<PersonSocket>(),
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
    accept: acceptPerson,
    socket: personSocket,
    welcome: (s) => host.welcome(s),
    message: (s, raw) => host.message(s, raw),
    left: () => host.left(),
    alarm: () => host.alarm(),
  };
}
