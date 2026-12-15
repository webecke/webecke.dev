-- Goat Royale's TV-and-phones mode is "party mode" now, and what it opens is a game,
-- like every other game with a code: royale_rooms becomes royale_games.
alter table royale_rooms rename to royale_games;
drop index royale_rooms_host;
create index royale_games_host on royale_games (host_id, created_at);
