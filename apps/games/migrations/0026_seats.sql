-- Seats for every online game where people take turns (shared/seats.ts, worker/seats.ts):
-- who is in each game and whether it's their move, for the front page's "Your games".
-- Each game writes its rows every time it saves; a write lands only if it's newer (a
-- later created_at, or the same and a higher version). No names are kept here.
create table seats (
  game text not null,
  -- The game's own id for it: a table's join code, a Tack game's id.
  ref text not null,
  user_id text not null,
  phase text not null check (phase in ('waiting', 'playing', 'over', 'cancelled')),
  your_move integer not null check (your_move in (0, 1)),
  -- Everyone in the game, computer players included.
  players integer not null check (players >= 1),
  version integer not null,
  created_at text not null,
  updated_at text not null,
  primary key (game, ref, user_id)
);
create index seats_user on seats (user_id, phase, updated_at);

-- The table games' seats move here (table_seats is no longer written; a later migration
-- can drop it).
insert into seats (game, ref, user_id, phase, your_move, players, version, created_at, updated_at)
select s.game, s.code, s.user_id, case s.phase when 'lobby' then 'waiting' else s.phase end, s.your_move, g.players, s.version, s.created_at, s.updated_at
from table_seats s join table_games g on g.code = s.code and g.created_at = s.created_at;

-- Tack's open games: a row for each player, X and O.
insert into seats (game, ref, user_id, phase, your_move, players, version, created_at, updated_at)
select 'tack', id, x_id, case status when 'active' then 'playing' else 'waiting' end, status = 'active' and turn = 'X',
  (x_id is not null) + (o_id is not null), version, created_at, updated_at
from tack_games where status in ('waiting', 'active') and x_id is not null;
insert into seats (game, ref, user_id, phase, your_move, players, version, created_at, updated_at)
select 'tack', id, o_id, case status when 'active' then 'playing' else 'waiting' end, status = 'active' and turn = 'O',
  (x_id is not null) + (o_id is not null), version, created_at, updated_at
from tack_games where status in ('waiting', 'active') and o_id is not null;
