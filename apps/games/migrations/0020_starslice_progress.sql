-- Star Slice's leader bird: how many levels each signed-in person has finished. Keyed by
-- user.id, no names. reached_at is when they first got to that many, and breaks ties; it
-- moves only when levels_done goes up.
create table starslice_progress (
  user_id text primary key,
  levels_done integer not null check (levels_done between 1 and 100),
  reached_at text not null
);
