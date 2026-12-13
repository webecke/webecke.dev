-- Floes leaderboards. Rows are keyed by the person's account id (user.id), never email;
-- names are looked up when a board is shown.

-- How far each person has got: the highest level they've solved.
create table floes_progress (
  user_id text primary key,
  solved integer not null check (solved >= 1),
  -- When they first solved that level: earlier wins a tie.
  reached_at text not null
);
create index floes_progress_rank on floes_progress (solved desc, reached_at);

-- Each person's best time per round ("level:12" or "daily:2026-12-13"). Only 3-lives
-- rounds without a hint count.
create table floes_times (
  user_id text not null,
  round text not null,
  seconds integer not null check (seconds >= 1),
  -- When they set this time: earlier wins a tie.
  solved_at text not null,
  primary key (user_id, round)
);
create index floes_times_rank on floes_times (round, seconds, solved_at);
