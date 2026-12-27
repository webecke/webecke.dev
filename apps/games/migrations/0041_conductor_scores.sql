-- Conductor's leaderboard: each signed-in person's best run on each day, the same shape
-- as the other arcade games' (arcade_scores). That table only takes the games it names,
-- and letting another in means making it again, so Conductor gets a table of its own.
-- `game` is the map (conductor-meadow, conductor-mesa…): each has its own leaderboard, and a
-- new map needs no migration.
-- Nothing already saved changes.
create table conductor_scores (
  user_id text not null,
  game text not null check (game like 'conductor-%'),
  day text not null,
  score integer not null check (score >= 0),
  reached integer not null check (reached >= 0),
  seconds integer not null check (seconds > 0),
  played_at text not null,
  solved_at text not null,
  primary key (user_id, game, day)
);
create index conductor_scores_by_day on conductor_scores (game, day, score desc);
create index conductor_scores_by_game on conductor_scores (game, user_id, score desc);
