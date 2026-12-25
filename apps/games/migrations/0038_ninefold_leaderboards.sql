-- Ninefold's leaderboards, kept the way Wordwood's are: how far each signed-in person
-- has got through the levels, and every finish of every level and day. Keyed by
-- user.id, no names.
--
-- Each finish is a try, numbered by when it was played. solve_id names the phone's
-- finish, so one sent twice (its answer lost on the way back) is kept once.
create table ninefold_progress (
  user_id text primary key,
  -- The highest level finished.
  solved integer not null check (solved between 1 and 100000),
  -- When they first got that far: breaks ties.
  reached_at text not null
);

create table ninefold_solves (
  user_id text not null,
  round text not null,
  solve_id text not null,
  seconds integer not null check (seconds >= 1),
  -- Hints taken: only a finish with none gets a time on the boards.
  hints integer not null check (hints >= 0),
  -- Wrong numbers put in: they cost stars, not the time.
  mistakes integer not null check (mistakes >= 0),
  -- When it was finished, by the phone's clock: the order of a person's tries.
  played_at text not null,
  -- When it arrived: breaks ties.
  solved_at text not null,
  primary key (user_id, round, solve_id)
);
create index ninefold_solves_round on ninefold_solves (round, user_id);
