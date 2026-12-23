-- Who said a quote is now one or more entries in a shared list of people, and a quote
-- can have the date it was said.
--
-- A person is either someone with a webecke.dev account (user_id; their name is looked
-- up when shown, never stored) or just a name, for someone without one.
create table people (
  id text primary key,
  user_id text unique,
  name text,
  added_by text not null,
  created_at text not null,
  check ((user_id is null) <> (name is null))
);
create unique index people_name on people (name collate nocase) where name is not null;

create table quote_people (
  quote_id text not null references quotes (id) on delete cascade,
  person_id text not null references people (id),
  position integer not null,
  primary key (quote_id, person_id)
);
create index quote_people_person on quote_people (person_id);

-- The day it was said, YYYY-MM-DD. Null when nobody knows, and for quotes from before this.
alter table quotes add column said_on text;

-- Each name typed so far becomes a person, added by whoever first used it (SQLite takes
-- the other columns from the row with the min).
insert into people (id, name, added_by, created_at)
  select lower(hex(randomblob(16))), said_by, created_by, min(created_at)
  from quotes group by said_by collate nocase;
insert into quote_people (quote_id, person_id, position)
  select q.id, p.id, 0 from quotes q join people p on p.name = q.said_by collate nocase;

-- quotes.said_by stays: the old code still runs for a moment after this. The new code
-- writes '' there, and reads it only for a quote with no people (one pinned in that moment).
