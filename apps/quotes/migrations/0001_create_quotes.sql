-- Family quote board: sticky notes anyone in the family can read. Rows are keyed
-- by created_by (the signed-in person's stable id), never by email. Add new files
-- for later changes (0002_….sql); the deploy applies them before the new code goes live.
create table quotes (
  id text primary key,
  quote text not null,
  said_by text not null,
  color text not null default 'yellow',
  created_by text not null,
  created_at text not null
);
create index quotes_created_at on quotes (created_at);
