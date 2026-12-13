-- Chess, moved in from its own app (chess.webecke.dev): one row per game, as its
-- migrations 0001 and 0002 left them, in one table. Players are keyed by user_id (the
-- signed-in person's stable id), never by email. Only a first name and the goat picture
-- are kept for showing on the board, since the app is public.
create table chess_games (
  id text primary key,
  -- waiting: one player, open to join; active: being played; finished; cancelled.
  status text not null check (status in ('waiting', 'active', 'finished', 'cancelled')),
  creator_id text not null,
  white_id text,
  white_name text,
  white_picture text,
  black_id text,
  black_name text,
  black_picture text,
  -- Every move so far, in UCI ("e2e4 e7e5 g1f3"), so the rules (repetition included)
  -- can be replayed; fen is the position now, for quick reads.
  moves text not null default '',
  fen text not null,
  -- Moves played. Each move is accepted only if the client saw this same number, so two
  -- moves can't both land.
  ply integer not null default 0,
  -- '1-0', '0-1' or '1/2-1/2', and why (checkmate, resignation, stalemate…).
  result text,
  reason text,
  created_at text not null,
  updated_at text not null,
  -- Chess clocks. A game without a clock keeps clock_minutes null. white_ms and black_ms
  -- are the time each side had left when clock_since was stamped; the side to move has
  -- been using its time since clock_since. clock_since is null while no clock runs (before
  -- white's first move, and once the game is over).
  clock_minutes integer,
  clock_increment integer not null default 0,
  white_ms integer,
  black_ms integer,
  clock_since text
);
create index chess_games_status on chess_games (status, updated_at);
create index chess_games_white on chess_games (white_id, status);
create index chess_games_black on chess_games (black_id, status);
