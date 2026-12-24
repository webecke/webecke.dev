-- Wordwood's leaderboards, kept the way Waddles' are: how far each signed-in person has
-- got, and every finish of every level and day. Keyed by user.id, no names.
--
-- Each finish is a try, numbered by when it was played. solve_id names the phone's
-- finish, so one sent twice (its answer lost on the way back) is kept once.
create table wordwood_progress (
  user_id text primary key,
  -- The highest level finished.
  solved integer not null check (solved between 1 and 100000),
  -- When they first got that far: breaks ties.
  reached_at text not null
);

create table wordwood_solves (
  user_id text not null,
  round text not null,
  solve_id text not null,
  seconds integer not null check (seconds >= 1),
  -- Hints taken: only a finish with none gets a time on the boards.
  hints integer not null check (hints >= 0),
  -- When it was finished, by the phone's clock: the order of a person's tries.
  played_at text not null,
  -- When it arrived: breaks ties.
  solved_at text not null,
  primary key (user_id, round, solve_id)
);
create index wordwood_solves_round on wordwood_solves (round, user_id);

-- Levels finished before there were leaderboards are in people's account saves: they
-- count toward the furthest board. Those finishes' times don't: a save doesn't say
-- whether its best time used a hint, or which try it was.
insert into wordwood_progress (user_id, solved, reached_at)
  select user_id, min(cast(json_extract(data, '$.done') as integer), 100000), saved_at
  from game_saves
  where save_id = 'wordwood' and json_valid(data) and json_type(data, '$.done') = 'integer' and json_extract(data, '$.done') >= 1;
