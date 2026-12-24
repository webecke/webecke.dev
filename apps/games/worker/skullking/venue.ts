/**
 * A room for watching a Skull King score, in a venue (worker/venue/): its rules for the
 * shared VenueHost, the code's row (skullking_rooms), and how long it keeps its code. The
 * room itself is shared/skullking-room.ts.
 */
import { ROOM_FOR_MS, applyMessage, createRoom, parseMessage, viewFor, type RoomData, type RoomMessage } from '../../shared/skullking-room';
import type { Person } from '../../shared/venue';
import { VenueHost, type HostDeps, type VenueRules } from '../venue/host';
import { acceptPerson, personSocket, type Kind, type PersonSocket, type VenueTools } from '../venue/wire';

export interface OpenRoom {
  code: string;
  host: Person;
}

const rules: VenueRules<RoomData, RoomMessage, Date, OpenRoom> = {
  label: 'Skull King room',
  ctx: (now) => now,
  reuseAfterMs: () => ROOM_FOR_MS,
  create: (input, now) => createRoom(input.code, input.host, now),
  parse: parseMessage,
  apply: applyMessage,
  timeout: () => null,
  deadline: () => null,
  view: (d, userId, _online, watching) => viewFor(d, userId, watching),
  playing: (d, userId) => userId === d.host.id,
  rows: (db, d) => [
    db
      .prepare(
        `insert into skullking_rooms (code, host_id, version, created_at, updated_at, ended_at)
         values (?, ?, ?, ?, ?, ?)
         on conflict (code) do update set host_id = excluded.host_id, version = excluded.version,
           created_at = excluded.created_at, updated_at = excluded.updated_at, ended_at = excluded.ended_at
         where excluded.created_at > skullking_rooms.created_at
            or (excluded.created_at = skullking_rooms.created_at and excluded.version > skullking_rooms.version)`,
      )
      .bind(d.code, d.host.id, d.version, d.createdAt, d.updatedAt, d.endedAt),
  ],
  recordKey: () => '',
};

export class SkullKingHost extends VenueHost<RoomData, RoomMessage, Date, OpenRoom> {
  constructor(deps: HostDeps<RoomData>) {
    super(rules, deps);
  }
}

export function skullkingKind(tools: VenueTools): Kind<PersonSocket> {
  const host = new SkullKingHost({
    load: () => tools.load<RoomData>(),
    save: (d) => tools.save(d),
    sockets: () => tools.sockets<PersonSocket>(),
    db: tools.db,
    alarmAt: (when) => tools.alarmAt(when),
    now: () => new Date(),
    rand: () => tools.rand(),
  });
  return {
    create: (input) => host.create(input as OpenRoom),
    holdsUntil: () => {
      const d = tools.load<RoomData>();
      // A closed room lets its code go at once.
      return d ? (d.endedAt ? Date.parse(d.endedAt) : Date.parse(d.updatedAt) + ROOM_FOR_MS) : null;
    },
    accept: acceptPerson,
    socket: personSocket,
    welcome: (s) => host.welcome(s),
    message: (s, raw) => host.message(s, raw),
    left: () => host.left(),
    alarm: () => host.tick(),
  };
}
