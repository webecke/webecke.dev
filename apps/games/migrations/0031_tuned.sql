-- Tuned In: each game's join code.
--
-- Each game itself lives in a venue (worker/venue/, the GameVenue Durable Object), named
-- by its code; this table is that game's row, written after every change, so only real
-- codes get a WebSocket and a host can't run too many games at once. A code nobody has
-- used for two days can start a new game, which replaces the row (newer created_at wins;
-- within one game, the higher version). No names are kept here, and no records.
create table tuned_games (
  code text primary key,
  host_id text not null,
  phase text not null check (phase in ('lobby', 'clue', 'guess', 'reveal', 'over', 'cancelled')),
  players integer not null,
  version integer not null,
  created_at text not null,
  updated_at text not null
);
create index tuned_games_host on tuned_games (host_id, phase, updated_at);
