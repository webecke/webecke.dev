-- Build requests: one per thing a builder asks for, with the conversation between them
-- and the bot (webecke's GitHub App, through /mcp). Rows are keyed by the builder's
-- account id, never email. Add new files for later changes (0002_….sql).
create table requests (
  id text primary key,
  user_id text not null,
  title text not null,
  -- an existing app's slug, or 'new' for a new app
  target text not null,
  status text not null,
  -- 1 when the bot has something to answer: a new request, a reply, Ship it, a cancel
  bot_turn integer not null default 1,
  branch text,
  pr_number integer,
  -- when the builder said Ship it
  approved_at text,
  created_at text not null,
  updated_at text not null
);
create index requests_user on requests (user_id, updated_at);
create index requests_updated on requests (updated_at);
create index requests_bot_turn on requests (bot_turn, updated_at);

create table messages (
  id text primary key,
  request_id text not null references requests (id),
  -- 'person' (the builder) or 'bot'
  author text not null,
  body text not null,
  created_at text not null
);
create index messages_request on messages (request_id, created_at);

-- Pictures the bot posts of its work, taken on its own machine with test data.
create table screenshots (
  id text primary key,
  request_id text not null references requests (id),
  caption text not null,
  content_type text not null,
  bytes blob not null,
  created_at text not null
);
create index screenshots_request on screenshots (request_id, created_at);
