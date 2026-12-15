-- Every game joined by a code now lives in one Durable Object class, GameVenue
-- (worker/venue/object.ts), one per code. The classes before it (TableGame, MafiaGame,
-- UndertowGame, RoyaleRoom) are deleted with their storage (wrangler.jsonc, migration
-- v6). Any game still unfinished in their rows has no game behind it now, so it's marked
-- cancelled and leaves people's "Your tables" lists. Records are kept as they are.
update table_games set phase = 'cancelled' where phase in ('lobby', 'playing');
update table_seats set phase = 'cancelled', your_move = 0 where phase in ('lobby', 'playing');
update mafia_games set phase = 'cancelled' where phase not in ('over', 'cancelled');
update undertow_games set phase = 'cancelled' where phase not in ('over', 'cancelled');
