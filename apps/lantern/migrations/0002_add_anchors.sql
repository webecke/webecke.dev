-- Short passages someone reads out loud each day. One with several passages takes turns.
create table anchors (
  id text primary key,
  user_id text not null,
  position integer not null,        -- reading order; gaps and ties are fine
  passages text not null,           -- JSON list of { text, source }, at least one
  aside integer not null default 0, -- put away for now, not part of the reading
  created_at text not null
);
create index anchors_user on anchors (user_id, aside, position);

-- The days someone read them. The page is only told how many days, and the latest.
create table anchor_reads (
  user_id text not null,
  day text not null,                -- the person's local date
  primary key (user_id, day)
);
