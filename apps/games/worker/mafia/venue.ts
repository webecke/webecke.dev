/** A Mafia game in a venue (worker/venue/): its host (host.ts), and how long a game keeps its code. */
import { CODE_REUSE_MS } from '../../shared/mafia/online';
import type { RoomData } from '../../shared/mafia/room';
import { acceptPerson, personSocket, type Kind, type PersonSocket, type VenueTools } from '../venue/wire';
import { MafiaHost, type StartGame } from './host';

export function mafiaKind(tools: VenueTools): Kind<PersonSocket> {
  const host = new MafiaHost({
    load: () => tools.load<RoomData>(),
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
      const d = tools.load<RoomData>();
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
