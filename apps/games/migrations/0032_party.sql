-- Webecke Party: each room's join code.
--
-- A room lives in a venue (worker/venue/, the GameVenue Durable Object), named by its
-- code; this is its row, written after every change, so only real codes get a WebSocket
-- and one person can't keep too many rooms open. A code nobody has used for a day can
-- open a new room, which replaces the row (newer created_at wins; within one room, the
-- higher version). No names are kept here, and no records.
create table party_rooms (
  code text primary key,
  opener_id text not null,
  seats integer not null,
  -- The game being played, or null between games.
  activity text,
  version integer not null,
  created_at text not null,
  updated_at text not null
);
create index party_rooms_opener on party_rooms (opener_id, updated_at);
