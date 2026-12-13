-- Chess clocks. A game without a clock keeps clock_minutes null. white_ms and black_ms
-- are the time each side had left when clock_since was stamped; the side to move has
-- been using its time since clock_since. clock_since is null while no clock runs (before
-- white's first move, and once the game is over).
alter table games add column clock_minutes integer;
alter table games add column clock_increment integer not null default 0;
alter table games add column white_ms integer;
alter table games add column black_ms integer;
alter table games add column clock_since text;
