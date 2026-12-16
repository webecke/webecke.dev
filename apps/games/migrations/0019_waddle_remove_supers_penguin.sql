-- Supers Penguin (asterisks on the squares where the penguins go) is taken out, and every
-- solve that used it comes off the leader birds.
--
-- First the furthest board: a person whose highest level was reached only by a Supers
-- Penguin solve goes back to the highest level they solved without it, reached when they
-- first solved that one. Someone with no other solved level comes off the board.
delete from waddle_progress
where exists (select 1 from waddle_solves s
              where s.user_id = waddle_progress.user_id and s.round = 'level:' || waddle_progress.solved and s.supers = 1)
  and not exists (select 1 from waddle_solves s
                  where s.user_id = waddle_progress.user_id and s.round like 'level:%' and s.supers = 0);

update waddle_progress
set solved = (select max(cast(substr(s.round, 7) as integer)) from waddle_solves s
              where s.user_id = waddle_progress.user_id and s.round like 'level:%' and s.supers = 0),
    reached_at = (select min(s.solved_at) from waddle_solves s
                  where s.user_id = waddle_progress.user_id and s.supers = 0
                    and s.round = 'level:' || (select max(cast(substr(t.round, 7) as integer)) from waddle_solves t
                                               where t.user_id = waddle_progress.user_id and t.round like 'level:%' and t.supers = 0))
where exists (select 1 from waddle_solves s
              where s.user_id = waddle_progress.user_id and s.round = 'level:' || waddle_progress.solved and s.supers = 1)
  and not exists (select 1 from waddle_solves s
                  where s.user_id = waddle_progress.user_id and s.round = 'level:' || waddle_progress.solved and s.supers = 0);

-- Then the solves themselves, on every level and day.
delete from waddle_solves where supers = 1;

alter table waddle_solves drop column supers;
