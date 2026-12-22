/** A Tuned In game in a venue (worker/venue/): its host (host.ts), and how long a game keeps its code. */
import { CODE_REUSE_MS } from '../../shared/tuned/online';
import type { GameData } from '../../shared/tuned/game';
import { acceptPerson, personSocket, type Kind, type PersonSocket, type VenueTools } from '../venue/wire';
import { TunedHost, type StartGame } from './host';

export function tunedKind(tools: VenueTools): Kind<PersonSocket> {
  const host = new TunedHost({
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
