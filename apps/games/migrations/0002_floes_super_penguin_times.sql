-- Super penguin times count too, kept apart from the rest so a board can show every run
-- or only runs without super penguin. Each person now has up to two best times per
-- round: one with super penguin (super = 1) and one without (super = 0).
--
-- SQLite can't change a primary key, so the table is rebuilt. Every time already here
-- was set without super penguin (those didn't count before this).
create table floes_times_next (
  user_id text not null,
  round text not null,
  super integer not null default 0 check (super in (0, 1)),
  seconds integer not null check (seconds >= 1),
  -- When they set this time: earlier wins a tie.
  solved_at text not null,
  primary key (user_id, round, super)
);
insert into floes_times_next (user_id, round, super, seconds, solved_at)
  select user_id, round, 0, seconds, solved_at from floes_times;
drop table floes_times;
alter table floes_times_next rename to floes_times;
create index floes_times_rank on floes_times (round, super, seconds, solved_at);
