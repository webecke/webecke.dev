-- The game is called Waddle now (it was Floes): its tables follow. Every row stays.
-- SQLite can't rename an index, so each is made again under its new name.
alter table floes_progress rename to waddle_progress;
drop index floes_progress_rank;
create index waddle_progress_rank on waddle_progress (solved desc, reached_at);

alter table floes_times rename to waddle_times;
drop index floes_times_rank;
create index waddle_times_rank on waddle_times (round, super, seconds, solved_at);
