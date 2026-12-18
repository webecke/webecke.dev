-- Short lines the bot posts while it works ("Running the tests"), so the builder can
-- follow along. They don't hand the turn back, change the status's approval, or count
-- toward the conversation's messages.
create table progress (
  id text primary key,
  request_id text not null references requests (id),
  body text not null,
  created_at text not null
);
create index progress_request on progress (request_id, created_at);
