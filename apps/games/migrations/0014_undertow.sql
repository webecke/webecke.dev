-- Undertow: each game's join code, and everyone's results.
--
-- Each game itself lives in its own Durable Object (worker/undertow/object.ts), named by
-- its code; this table is that game's row, written when its phase or players change, so
-- only real codes get a WebSocket and a host can't run too many games at once. A code
-- nobody has used for two days can start a new game, which replaces the row (newer
-- created_at wins; within one game, the higher version). No names are kept here.
create table undertow_games (
  code text primary key,
  host_id text not null,
  phase text not null check (phase in ('lobby', 'reveal', 'play', 'meeting', 'over', 'cancelled')),
  players integer not null,
  version integer not null,
  created_at text not null,
  updated_at text not null
);
create index undertow_games_host on undertow_games (host_id, phase, updated_at);

-- One row per player per finished game, keyed by user_id, never email, and no names.
create table undertow_records (
  -- '<code>:<game created at>:<round>': written twice, recorded once.
  game text not null,
  user_id text not null,
  role text not null check (role in ('diver', 'mimic')),
  won integer not null check (won in (0, 1)),
  survived integer not null check (survived in (0, 1)),
  finished_at text not null,
  primary key (game, user_id)
);
create index undertow_records_user on undertow_records (user_id);
