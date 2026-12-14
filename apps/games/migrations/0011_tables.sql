-- Table games (Rune Duel and the others played at a shared table: shared/table/).
--
-- Each table lives in its own Durable Object (worker/table/object.ts), named by its join
-- code; these rows are written by the table after every change. A code nobody has used
-- for a month can open a new table, which replaces the rows (newer created_at wins;
-- within one table, the higher version). No names are kept here.
create table table_games (
  code text primary key,
  game text not null,
  host_id text not null,
  phase text not null check (phase in ('lobby', 'playing', 'over', 'cancelled')),
  players integer not null,
  version integer not null,
  created_at text not null,
  updated_at text not null
);
create index table_games_host on table_games (host_id, game, phase, updated_at);

-- Who sits at each table, for each person's "Continue" list, and whether it's their move.
create table table_seats (
  code text not null,
  user_id text not null,
  game text not null,
  phase text not null check (phase in ('lobby', 'playing', 'over', 'cancelled')),
  your_move integer not null check (your_move in (0, 1)),
  version integer not null,
  created_at text not null,
  updated_at text not null,
  primary key (code, user_id)
);
create index table_seats_user on table_seats (user_id, game, phase, updated_at);

-- One row per person per finished game, keyed by user_id, never email, and no names.
create table table_records (
  -- '<code>:<table created at>:<round>': written twice, recorded once.
  game_key text not null,
  user_id text not null,
  game text not null,
  -- 1 is the winner; people who tie share a place.
  place integer not null check (place >= 1),
  seats integer not null check (seats between 2 and 8),
  -- How many seats were computer players.
  bots integer not null check (bots >= 0),
  finished_at text not null,
  primary key (game_key, user_id)
);
create index table_records_user on table_records (user_id, game);
