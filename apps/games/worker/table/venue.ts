/** A table in a venue (worker/venue/): the table's host (host.ts), and how long a table keeps its code. */
import { CODE_REUSE_MS } from '../../shared/table/online';
import type { TableData } from '../../shared/table/table';
import { acceptPerson, personSocket, type Kind, type PersonSocket, type VenueTools } from '../venue/wire';
import { TableHost, type OpenTable } from './host';

export function tableKind(tools: VenueTools): Kind<PersonSocket> {
  const host = new TableHost({
    load: () => tools.load<TableData>(),
    save: (d) => tools.save(d),
    sockets: () => tools.sockets<PersonSocket>(),
    db: tools.db,
    alarmAt: (when) => tools.alarmAt(when),
    now: () => new Date(),
    rand: () => tools.rand(),
    notify: (n) => tools.notify(n),
  });
  return {
    create: (input) => host.create(input as OpenTable),
    holdsUntil: () => {
      const d = tools.load<TableData>();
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
