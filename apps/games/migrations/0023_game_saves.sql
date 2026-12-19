-- Account saves (shared/saves.ts): each game's progress for each signed-in person, so it
-- isn't only on one phone. One row per person and save, keyed by user.id, no names.
-- data is the save as JSON, checked by the save's own rules before it's kept. rev goes
-- up by one with every write: a phone sends the rev its copy grew from, and a write lands
-- only if the row is still at the rev it read (D1 has no transactions).
create table game_saves (
  user_id text not null,
  save_id text not null,
  data text not null,
  rev integer not null check (rev >= 1),
  saved_at text not null,
  primary key (user_id, save_id)
);
