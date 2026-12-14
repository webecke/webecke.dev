-- Tack online and everyone's Tack records.
--
-- Each online game itself lives in its own Durable Object (worker/tack/object.ts); this
-- table is the lobby's copy, which the game writes after every change. `version` is the
-- game's change count, so a slow write never overwrites a newer one. Like Chess, it
-- keeps each player's first name and goat picture, so people who aren't signed in can
-- see who's playing.
create table tack_games (
  id text primary key,
  variant text not null check (variant in ('classic', 'ultimate')),
  -- waiting: one player, open to join; active: being played; finished: a round ended
  -- (a rematch makes it active again); cancelled.
  status text not null check (status in ('waiting', 'active', 'finished', 'cancelled')),
  host_id text not null,
  -- This round's players: the host and whoever joined, by mark (they swap each rematch).
  x_id text,
  x_name text,
  x_picture text,
  o_id text,
  o_name text,
  o_picture text,
  -- Whose turn it is while active.
  turn text check (turn in ('X', 'O')),
  moves integer not null default 0,
  round integer not null default 1,
  version integer not null,
  created_at text not null,
  updated_at text not null
);
create index tack_games_status on tack_games (status, updated_at);
create index tack_games_x on tack_games (x_id, status);
create index tack_games_o on tack_games (o_id, status);

-- One row per person per finished game: online rounds (a row for each player) and games
-- against the computer (sent by the page, checked by replaying the moves). Keyed by
-- user_id, never email, and no names: the page looks them up.
create table tack_records (
  -- 'online:<game id>:<round>' or 'computer:<id the page made>': sending one twice records it once.
  game text not null,
  user_id text not null,
  kind text not null check (kind in ('online', 'computer')),
  variant text not null check (variant in ('classic', 'ultimate')),
  -- The computer's level, for games against it.
  level text check (level in ('easy', 'medium', 'hard')),
  -- The other player, for online games.
  opponent_id text,
  outcome text not null check (outcome in ('win', 'loss', 'draw')),
  mark text not null check (mark in ('X', 'O')),
  moves integer not null,
  finished_at text not null,
  primary key (game, user_id),
  check ((kind = 'computer') = (level is not null)),
  check ((kind = 'online') = (opponent_id is not null))
);
create index tack_records_user on tack_records (user_id, kind, variant);
