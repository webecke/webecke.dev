-- Bannerfall online: one row per game opened (its join code), so a made-up code never
-- wakes a venue, and so every game's codes stay apart (worker/venue/codes.ts).
create table bannerfall_games (
  code text primary key,
  host_id text not null,
  created_at text not null
);
create index bannerfall_games_host on bannerfall_games (host_id, created_at);
