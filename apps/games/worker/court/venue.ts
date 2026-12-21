/**
 * A Kangaroo Court game in a venue (worker/venue/): its host (host.ts), and how long a
 * game keeps its code. A page connects as the signed-in person, as a guest phone (the
 * Worker makes the guest's id from the phone's own, api.ts), or as nobody (a TV).
 */
import { CODE_REUSE_MS } from '../../shared/court/online';
import type { GameData } from '../../shared/court/game';
import { acceptPerson, personSocket, type Kind, type PersonSocket, type VenueTools } from '../venue/wire';
import { CourtHost, type StartGame } from './host';

export function courtKind(tools: VenueTools): Kind<PersonSocket> {
  const host = new CourtHost({
    load: () => tools.load<GameData>(),
    save: (d) => tools.save(d),
    sockets: () => tools.sockets<PersonSocket>(),
    db: tools.db,
    alarmAt: (when) => tools.alarmAt(when),
    now: () => new Date(),
    rand: () => tools.rand(),
  });
  return {
    create: (input) => host.create(input as StartGame),
    holdsUntil: () => {
      const d = tools.load<GameData>();
      return d ? Date.parse(d.updatedAt) + CODE_REUSE_MS : null;
    },
    accept: acceptPerson,
    socket: personSocket,
    welcome: (s) => host.welcome(s),
    message: (s, raw) => host.message(s, raw),
    left: () => host.left(),
    alarm: () => host.tick(),
  };
}
