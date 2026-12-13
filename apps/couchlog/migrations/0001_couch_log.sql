-- Couch Log. People are keyed by user_id (the signed-in person's stable id); email is
-- kept only to match couch invites. Add new files for later changes (0002_….sql); the
-- deploy applies them before the new code goes live.

-- The shared catalog: one row per show, usable by every couch. seasons is JSON:
-- [{ "label"?: "A Year in the Life", "episodes": ["Pilot", "", …] }, …]
create table shows (
  id text primary key,
  title text not null,
  title_key text not null,          -- lowercased, letters and digits only: for search and duplicates
  year integer,
  seasons text not null,
  episode_count integer not null,
  created_by text,                  -- user_id; null for shows loaded by a migration
  created_at text not null,
  updated_at text not null
);
create index shows_title_key on shows (title_key);

-- A couch is a room of people watching together. Everyone starts with their own.
create table couches (
  id text primary key,
  name text not null,
  owner_id text not null,
  current_show_id text,             -- "what we're watching now": anyone on the couch picks it
  created_at text not null
);

create table couch_members (
  couch_id text not null references couches (id) on delete cascade,
  user_id text not null,
  name text not null,               -- refreshed from the sign-in whenever they open the couch
  picture text,
  role text not null check (role in ('owner', 'member')),
  joined_at text not null,
  primary key (couch_id, user_id)
);
create index couch_members_user on couch_members (user_id);

-- The owner adds people by email. Nothing is sent: they join the next time they sign in
-- with that email.
create table couch_invites (
  couch_id text not null references couches (id) on delete cascade,
  email text not null,              -- lowercased
  invited_by text not null,
  created_at text not null,
  primary key (couch_id, email)
);
create index couch_invites_email on couch_invites (email);

-- A show on a couch: its color and watch plan (JSON or null).
create table couch_shows (
  couch_id text not null references couches (id) on delete cascade,
  show_id text not null references shows (id),
  color text not null,
  plan text,
  added_by text not null,
  added_at text not null,
  primary key (couch_id, show_id)
);

-- One row per watched episode, so two people tapping at once never undo each other.
-- season and episode are 1-based.
create table watched (
  couch_id text not null,
  show_id text not null,
  season integer not null,
  episode integer not null,
  by_user text not null,
  at text not null,
  primary key (couch_id, show_id, season, episode),
  foreign key (couch_id, show_id) references couch_shows (couch_id, show_id) on delete cascade
);
