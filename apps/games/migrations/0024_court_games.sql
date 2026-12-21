-- Kangaroo Court: each game's join code.
--
-- Each game lives in a venue (worker/venue/object.ts), the Durable Object named by its
-- code; this table is that game's row, written after every change, so only real codes
-- get a WebSocket, the join boxes can find the game, and a host can't run too many at
-- once. A code nobody has used for two days can start a new game, which replaces the row
-- (newer created_at wins; within one game, the higher version). Nothing about the game
-- itself is kept: no answers, scores or names.
create table court_games (
  code text primary key,
  host_id text not null,
  phase text not null check (phase in ('lobby', 'write', 'vote', 'reveal', 'scores', 'over', 'cancelled')),
  players integer not null,
  version integer not null,
  created_at text not null,
  updated_at text not null
);
create index court_games_host on court_games (host_id, phase, updated_at);
