-- One row per game. Players are keyed by user_id (the signed-in person's stable id),
-- never by email. Only a first name and the goat picture are kept for showing on the
-- board, since the app is public. Add new files for later changes (0002_….sql); the
-- deploy applies them before the new code goes live.
create table games (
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
  updated_at text not null
);
create index games_status on games (status, updated_at);
create index games_white on games (white_id, status);
create index games_black on games (black_id, status);
