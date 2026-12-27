-- Whistle Stop's leaderboard: each signed-in person's best run on each day, the same shape
-- as the other arcade games' (arcade_scores). That table only takes the games it names,
-- and letting another in means making it again, so Whistle Stop gets a table of its own.
-- Nothing already saved changes.
create table whistlestop_scores (
  user_id text not null,
  game text not null check (game in ('whistlestop')),
  day text not null,
  score integer not null check (score >= 0),
  reached integer not null check (reached >= 0),
  seconds integer not null check (seconds > 0),
  played_at text not null,
  solved_at text not null,
  primary key (user_id, game, day)
);
create index whistlestop_scores_by_day on whistlestop_scores (game, day, score desc);
create index whistlestop_scores_by_game on whistlestop_scores (game, user_id, score desc);
