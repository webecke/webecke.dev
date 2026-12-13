-- The Slick theme's episode ratings: each person's stars for an episode they've watched,
-- in half stars (1 is ½, 10 is 5). A show's own stars (in `ratings`) wait until the couch
-- has watched every episode; until then the show is known by its episodes' average.
-- Unmarking an episode takes its ratings with it.
create table episode_ratings (
  couch_id text not null references couches (id) on delete cascade,
  show_id text not null,
  season integer not null,
  episode integer not null,
  user_id text not null,
  stars integer not null check (stars between 1 and 10),
  at text not null,
  primary key (couch_id, show_id, season, episode, user_id)
);
