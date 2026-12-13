-- An example table: each person's own notes. Rows are keyed by user_id (the
-- signed-in person's stable id), never by email. Add new files for later changes
-- (0002_….sql); the deploy applies them before the new code goes live.
create table notes (
  id text primary key,
  user_id text not null,
  body text not null,
  created_at text not null
);
create index notes_user_id on notes (user_id, created_at);
