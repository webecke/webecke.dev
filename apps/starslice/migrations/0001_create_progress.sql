-- How far each person has got. user_id is the signed-in person's id, never a
-- name or an email. updated_at changes only when levels_done goes up, so a tie
-- on the leaderboard goes to whoever got there first.
create table progress (
  user_id text primary key,
  levels_done integer not null default 0,
  updated_at text not null
);
