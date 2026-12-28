-- Everything here is one person's own, keyed by user_id (their stable id, never email).
-- Dates are plain 'YYYY-MM-DD' in the person's own time zone; weeks start on Monday.

-- A direction for a year, a quarter or a month. Levels nest by the calendar (Q1 2027 is
-- inside 2027), so there's no parent column.
create table themes (
  id text primary key,
  user_id text not null,
  level text not null check (level in ('year', 'quarter', 'month')),
  period text not null,             -- '2027', '2027-Q1' or '2027-01'
  name text not null,
  why text not null default '',
  signs text not null default '[]', -- JSON list of text: how they'll know it's working
  started_on text not null,         -- can be before the period, for one set up early
  ends_on text not null,            -- the period's last day
  closed_on text,                   -- set when they wrap it up, early or on time
  learned text not null default '',
  created_at text not null
);
create index themes_user on themes (user_id, ends_on);
-- One open theme per period.
create unique index themes_one_open on themes (user_id, period) where closed_on is null;

-- A week exists only if the person opened it: there are no rows for weeks away.
create table weeks (
  user_id text not null,
  start text not null,              -- the Monday
  win text not null default '',
  note text not null default '',
  checked_in_at text,
  created_at text not null,
  primary key (user_id, start)
);

create table focuses (
  id text primary key,
  user_id text not null,
  week_start text not null,
  position integer not null check (position between 0 and 2), -- 0 is the main one
  body text not null,
  plan text not null default '',    -- when and where
  off_theme integer not null default 0,
  touched integer not null default 0, -- "did some", tapped midweek
  passes integer not null default 0,  -- weeks in a row it was kept after "not this week"
  outcome text check (outcome in ('yes', 'some', 'no')),
  decision text check (decision in ('keep', 'change', 'drop')),
  foreign key (user_id, week_start) references weeks (user_id, start) on delete cascade
);
create index focuses_week on focuses (user_id, week_start, position);

-- The one weekly reminder. No row means it's off.
create table reminders (
  user_id text primary key,
  day integer not null check (day between 0 and 6),   -- 0 is Sunday
  hour integer not null check (hour between 0 and 23),
  time_zone text not null,
  last_sent_on text                 -- the person's local date
);
