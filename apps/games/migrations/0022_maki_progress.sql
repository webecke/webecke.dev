-- Maki Loop's leaderboard: the farthest level each signed-in person has reached (the
-- highest level open to them, one past the last they cleared). Keyed by user.id, no names.
-- Levels go on forever, so there's no top; the highest level a link opens is 99999.
-- reached_at is when they first got that far, and breaks ties; it moves only when
-- level_reached goes up. Nothing already saved changes.
create table maki_progress (
  user_id text primary key,
  level_reached integer not null check (level_reached between 2 and 100000),
  reached_at text not null
);
