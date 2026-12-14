-- Goat Royale: each room's join code.
--
-- Each room lives in its own Durable Object (worker/royale/object.ts), named by its code;
-- this row says the code is real, so only real codes get a WebSocket. A code can be used
-- again a day after it was opened, which replaces the row. Nothing about the game itself
-- is kept: it's played live and not recorded. No names are kept here.
create table royale_rooms (
  code text primary key,
  host_id text not null,
  created_at text not null
);
create index royale_rooms_host on royale_rooms (host_id, created_at);
