-- Rang Riot: each party mode game's join code.
--
-- Each game lives in its own venue (a GameVenue Durable Object, worker/venue/), named by
-- its code; this row says the code is real, so only real codes get a WebSocket. A code
-- can be used again a day after it was opened, which replaces the row. Nothing about the
-- game itself is kept: it's played live and not recorded. No names are kept here.
create table rangriot_games (
  code text primary key,
  host_id text not null,
  created_at text not null
);
create index rangriot_games_host on rangriot_games (host_id, created_at);
