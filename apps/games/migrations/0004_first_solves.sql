-- Only each person's first solve of a round counts now: one with super penguin, one
-- organic (without it). waddle_times keeps every first solve, Relaxed and hinted ones
-- too (they use up that turn but get no time), and never replaces one with a later run.
-- Rows already here were all 3-lives rounds without a hint; when they were played on the
-- phone and the lives left weren't kept, so played_at and lives are empty for them.
alter table waddle_times add column mode text not null default 'lives' check (mode in ('lives', 'relaxed'));
alter table waddle_times add column hinted integer not null default 0 check (hinted in (0, 1));
-- When it was solved, by the phone's clock: which of someone's two solves came first.
alter table waddle_times add column played_at text;
-- Lives left at the end, for a 3-lives round (empty for Relaxed, and for rows from before).
alter table waddle_times add column lives integer check (lives between 1 and 3);
