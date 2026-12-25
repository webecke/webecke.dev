-- Waddles' levels from 50 got new boards (mixed sizes from 8×8 to 11×11, and hard
-- levels: src/games/waddle/levels.ts), so everyone past level 50 starts again from 50,
-- and the times on levels 50 and up go: they were for boards that are gone. This is the
-- wipe 'level-50-2026-12' in shared/waddle-save.ts, which does the same to the progress
-- people keep (on their phones and in game_saves) as it's read, and turns away solves of
-- these levels sent by pages from before.
--
-- The furthest board: anyone past level 49 has solved 49 now, reached when they first
-- solved level 49 (or when they reached their furthest, if that solve isn't kept).
update waddle_progress
set solved = 49,
    reached_at = coalesce((select min(s.solved_at) from waddle_solves s
                           where s.user_id = waddle_progress.user_id and s.round = 'level:49'),
                          reached_at)
where solved > 49;

-- Every solve of level 50 and up, on every board.
delete from waddle_solves
where round like 'level:%' and cast(substr(round, 7) as integer) >= 50;
