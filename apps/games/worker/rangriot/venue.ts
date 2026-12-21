/**
 * A Rang Riot party mode game in a venue (worker/venue/): its host (host.ts), how a page connects
 * (as the TV or a phone, in ROLE_HEADER, with a phone's own id in PAD_HEADER and the
 * signed-in person in PLAYER_HEADER), and how long a game keeps its code (a day).
 */
import { GAME_FOR_MS, isPadId } from '../../shared/rangriot/online';
import { readPerson, PLAYER_HEADER, type Kind, type VenueTools } from '../venue/wire';
import { RiotHost, type Person, type RiotData, type Socket } from './host';

export { PLAYER_HEADER as PERSON_HEADER, readPerson } from '../venue/wire';
export const ROLE_HEADER = 'x-rangriot-role';
export const PAD_HEADER = 'x-rangriot-pad';

interface Attachment {
  role: 'tv' | 'pad';
  pad: string | null;
  person: Person | null;
}

export function rangriotKind(tools: VenueTools): Kind<Socket> {
  const host = new RiotHost({
    load: () => tools.load<RiotData>(),
    save: (d) => tools.save(d),
    sockets: () => tools.sockets<Socket>(),
    now: () => Date.now(),
  });
  return {
    create: (input) => host.create(input as { code: string; hostId: string }),
    holdsUntil: () => {
      const d = tools.load<RiotData>();
      return d ? d.createdAt + GAME_FOR_MS : null;
    },
    accept(request) {
      const person = readPerson(request.headers.get(PLAYER_HEADER));
      const role = request.headers.get(ROLE_HEADER) === 'tv' ? 'tv' : 'pad';
      const padHeader = request.headers.get(PAD_HEADER);
      const pad = role === 'pad' && isPadId(padHeader) ? padHeader : null;
      if (!host.allows(role, person)) return { refuse: new Response('Not allowed', { status: 403 }) };
      return { attachment: { role, pad, person } satisfies Attachment };
    },
    socket: (attachment, send) => ({ ...((attachment as Attachment | null) ?? { role: 'pad', pad: null, person: null }), send }),
    welcome: (s) => host.welcome(s),
    message: (s, raw) => host.message(s, raw),
    left: () => host.left(),
    alarm: () => {},
  };
}
