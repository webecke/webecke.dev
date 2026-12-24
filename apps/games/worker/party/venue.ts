/**
 * A Webecke Party room in a venue (worker/venue/): its host (host.ts), how long a room
 * keeps its code, and who a page is. The Worker names the page's own id (SEAT_HEADER) and
 * whether it's a TV (TV_HEADER), with whoever is signed in (PLAYER_HEADER).
 */
import { ROOM_FOR_MS, isSeatSecret } from '../../shared/party/online';
import type { RoomData } from '../../shared/party/room';
import { PLAYER_HEADER, readPerson, type Kind, type VenueTools } from '../venue/wire';
import { PartyHost, type OpenRoom, type PartySocket } from './host';

/** The page's own id for its seat. */
export const SEAT_HEADER = 'x-party-seat';
/** Present when the page is a TV. */
export const TV_HEADER = 'x-party-tv';

interface Attachment {
  secret: string | null;
  user: ReturnType<typeof readPerson>;
  tv: boolean;
}

export function partyKind(tools: VenueTools): Kind<PartySocket> {
  const host = new PartyHost({
    load: () => tools.load<RoomData>(),
    save: (d) => tools.save(d),
    sockets: () => tools.sockets<PartySocket>(),
    db: tools.db,
    alarmAt: (when) => tools.alarmAt(when),
    now: () => new Date(),
    rand: () => tools.rand(),
    every: (ms, fn) => tools.every(ms, fn),
  });
  return {
    create: (input) => host.create(input as OpenRoom),
    holdsUntil: () => {
      const d = tools.load<RoomData>();
      // An ended party lets its code go at once.
      return d ? (d.endedAt ? Date.parse(d.endedAt) : Date.parse(d.updatedAt) + ROOM_FOR_MS) : null;
    },
    accept: (request) => {
      const secret = request.headers.get(SEAT_HEADER);
      const attachment: Attachment = {
        secret: isSeatSecret(secret) ? secret : null,
        user: readPerson(request.headers.get(PLAYER_HEADER)),
        tv: request.headers.has(TV_HEADER),
      };
      return { attachment };
    },
    socket: (attachment, send) => {
      const a = attachment as Attachment;
      return { who: { secret: a.tv ? null : a.secret, user: a.user, tv: a.tv }, send };
    },
    welcome: (s) => host.welcome(s),
    message: (s, raw) => host.message(s, raw),
    left: () => host.left(),
    alarm: () => host.tick(),
  };
}
