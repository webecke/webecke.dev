-- The Slick theme's watchlist, star ratings, and hours watched.

-- A show queued on the couch's watchlist, to start later. "Start watching" sets it back
-- to 0 and puts it on the shelf. (Movies not watched yet are already the watchlist.)
alter table couch_shows add column queued integer not null default 0;

-- A show's episode length in minutes, from TVmaze; null for shows typed in by hand (the
-- stats count those as 30 minutes an episode). Filled when a show is added from TVmaze,
-- and for older TVmaze shows the first time a couch with them opens its history.
alter table shows add column runtime integer;

-- Each person's stars for a show or movie on a couch, in half stars: 1 is ½, 10 is 5.
create table ratings (
  couch_id text not null references couches (id) on delete cascade,
  kind text not null check (kind in ('show', 'movie')),
  item_id text not null,
  user_id text not null,
  stars integer not null check (stars between 1 and 10),
  at text not null,
  primary key (couch_id, kind, item_id, user_id)
);
