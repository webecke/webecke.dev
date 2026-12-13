-- Football Picks. Teams and games come from ESPN (or an admin); picks are each person's.

create table teams (
  id text primary key,                 -- 'ncaa-252' (league + ESPN's team id)
  league text not null check (league in ('ncaa', 'nfl')),
  espn_id text not null,
  name text not null,                  -- 'BYU'
  nickname text not null default '',   -- 'Cougars'
  abbr text not null,
  color text not null default '555555',
  logo text not null default '',
  logo_dark text not null default '',
  unique (league, espn_id)
);

-- A game, or a bracket slot whose teams come from earlier games (a_from / b_from).
create table games (
  id text primary key,
  contest text not null check (contest in ('bowls', 'cfp', 'nfl')),
  round integer not null default 1,
  sort integer not null default 0,
  name text not null,
  a_team text references teams (id),
  a_from text references games (id),
  a_seed integer,
  b_team text references teams (id),
  b_from text references games (id),
  b_seed integer,
  kickoff text not null,               -- ISO, UTC
  espn_id text unique,
  a_score integer,
  b_score integer,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'final')),
  clock text,
  manual integer not null default 0,   -- 1: an admin set the score, so the ESPN sync leaves it alone
  updated_at text
);
create index games_contest on games (contest, round, sort);

-- Entries imported from the old championship-weekend page, by the name people typed,
-- until an admin matches them to an account.
create table guests (
  id text primary key,
  name text not null,
  name_key text not null unique,       -- lower-case name, so importing twice doesn't duplicate
  claimed_by text,                     -- the user id an admin matched them to (their picks moved there)
  created_at text not null
);

-- Someone's pick for one game. `player` is a user id, or 'guest:<id>'.
create table picks (
  player text not null,
  game_id text not null references games (id),
  team text not null references teams (id),
  margin integer,                      -- null for a safety (late) pick
  picked_at text not null,
  swap_team text references teams (id),-- a late swap: a safety; the original stays for the record
  swap_at text,
  primary key (player, game_id)
);
create index picks_game on picks (game_id);
