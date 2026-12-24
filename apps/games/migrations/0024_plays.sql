-- Play counts for the stats page (/stats, admins only): a row for each go at a game (a
-- level, a run, a match), which every game reports with trackPlay (src/plays.ts). `player` is who played:
-- `u:<user id>` when signed in, `d:<a random id the phone made>` when not, so different
-- people can be counted without names. `day` is the day in Utah (shared/plays.ts).
-- Rows older than about a year are deleted when the stats page loads.
create table plays (
  day text not null,
  game text not null,
  player text not null,
  registered integer not null check (registered in (0, 1)),
  played_at text not null
);
-- The stats page: every play in a range of days.
create index plays_by_day on plays (day, game);
-- The daily cap per person and game.
create index plays_by_player on plays (player, day, game);
