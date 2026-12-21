/**
 * A Sol & Nox room in a venue (worker/venue/): its host (host.ts), how a page connects
 * (with its own made-up id in PAGE_HEADER and the signed-in person in PLAYER_HEADER), and
 * how long a room keeps its code (a day).
 */
import { GAME_FOR_MS, isPageId } from '../../shared/solnox/online';
import { readPerson, PLAYER_HEADER, type Kind, type VenueTools } from '../venue/wire';
import { SolnoxHost, type Person, type Socket, type SolnoxData } from './host';

export const PAGE_HEADER = 'x-solnox-page';

interface Attachment {
  page: string;
  person: Person | null;
  host: boolean;
}

export function solnoxKind(tools: VenueTools): Kind<Socket> {
  const host = new SolnoxHost({
    load: () => tools.load<SolnoxData>(),
    save: (d) => tools.save(d),
    sockets: () => tools.sockets<Socket>(),
    now: () => Date.now(),
  });
  return {
    create: (input) => host.create(input as { code: string; hostId: string }),
    holdsUntil: () => {
      const d = tools.load<SolnoxData>();
      return d ? d.createdAt + GAME_FOR_MS : null;
    },
    accept(request) {
      const person = readPerson(request.headers.get(PLAYER_HEADER));
      const page = request.headers.get(PAGE_HEADER);
      if (!isPageId(page) || !host.exists()) return { refuse: new Response('Not allowed', { status: 403 }) };
      return { attachment: { page, person, host: host.isHost(person) } satisfies Attachment };
    },
    socket: (attachment, send) => ({ ...((attachment as Attachment | null) ?? { page: '', person: null, host: false }), send }),
    welcome: (s) => host.welcome(s),
    message: (s, raw) => host.message(s, raw),
    left: () => host.left(),
    alarm: () => {},
  };
}
