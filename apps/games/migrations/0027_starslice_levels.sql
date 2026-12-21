-- Star Slice's leaderboard: levels keep coming, so a count can go past the old cap of
-- 100. The old table stays as it is, with every row. Counts past 100 go in this new
-- table. The board reads both.
create table starslice_progress_far (
  user_id text primary key,
  levels_done integer not null check (levels_done > 100 and levels_done <= 100000),
  reached_at text not null
);
