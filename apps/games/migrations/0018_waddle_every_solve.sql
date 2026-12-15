-- Every solve of a round is kept now, not only the first, so a person can play a level
-- again for a better time. Each solve is an attempt, numbered by when it was played,
-- with super penguin or without. A board shows each person's first attempt or their
-- best one, and which attempt that was.
--
-- solve_id names the phone's solve, so one sent twice (its answer lost on the way back)
-- is kept once. The Worker makes it from when the phone says it was played (ms), its
-- seconds and whether it was a super penguin run. Rows moved here from waddle_times get
-- the same where played_at is known; rows from before 0004 get "old:<super>".
create table waddle_solves (
  user_id text not null,
  round text not null,
  solve_id text not null,
  super integer not null default 0 check (super in (0, 1)),
  supers integer not null default 0 check (supers in (0, 1)),
  seconds integer not null check (seconds >= 1),
  mode text not null check (mode in ('lives', 'relaxed')),
  hinted integer not null default 0 check (hinted in (0, 1)),
  -- Lives left at the end, for a 3-lives round (empty for Relaxed, and for rows from before 0004).
  lives integer check (lives between 1 and 3),
  -- When it was solved, by the phone's clock: the order of a person's attempts.
  played_at text,
  -- When it arrived: breaks ties.
  solved_at text not null,
  primary key (user_id, round, solve_id)
);
create index waddle_solves_round on waddle_solves (round, user_id);

insert into waddle_solves (user_id, round, solve_id, super, supers, seconds, mode, hinted, lives, played_at, solved_at)
  select user_id, round,
         case when played_at is null then 'old:' || super
              else (cast(strftime('%s', played_at) as integer) * 1000 + cast(substr(played_at, 21, 3) as integer)) || ':' || seconds || ':' || super
         end,
         super, supers, seconds, mode, hinted, lives, played_at, solved_at
  from waddle_times;
drop table waddle_times;
