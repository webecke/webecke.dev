-- Sol & Nox: each room's join code.
--
-- Each room lives in its own venue (a GameVenue Durable Object, worker/venue/), named by
-- its code; this row says the code is real, so only real codes get a WebSocket. A code
-- can be used again a day after it was opened, which replaces the row. Nothing about the
-- play itself is kept, and no names.
create table solnox_games (
  code text primary key,
  host_id text not null,
  created_at text not null
);
create index solnox_games_host on solnox_games (host_id, created_at);
