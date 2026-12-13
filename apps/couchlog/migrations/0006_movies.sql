-- Movies. Like shows, the catalog (`movies`) is shared by everyone, so a movie is looked
-- up once and anyone can add it to their couch. Each time a couch watches a movie is one
-- `movie_watches` row, so rewatches are kept.

create table movies (
  id text primary key,
  title text not null,
  title_key text not null,          -- lowercased, letters and digits only: for search and duplicates
  year integer,
  runtime integer,                  -- minutes
  poster text,                      -- TMDB poster file ("pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg"), served at /api/movie-posters/<file>
  tmdb_id integer,                  -- the TMDB movie it came from; null for movies typed in by hand
  created_by text,                  -- user_id
  created_at text not null,
  updated_at text not null
);
create index movies_title_key on movies (title_key);
create unique index movies_tmdb_id on movies (tmdb_id) where tmdb_id is not null;

-- A movie on a couch: its watch list.
create table couch_movies (
  couch_id text not null references couches (id) on delete cascade,
  movie_id text not null references movies (id),
  added_by text not null,
  added_at text not null,
  primary key (couch_id, movie_id)
);

-- One row each time the couch watched it.
create table movie_watches (
  id text primary key,
  couch_id text not null,
  movie_id text not null,
  watched_on text not null,         -- YYYY-MM-DD, the day they watched it
  by_user text not null,
  at text not null,
  foreign key (couch_id, movie_id) references couch_movies (couch_id, movie_id) on delete cascade
);
create index movie_watches_couch on movie_watches (couch_id, movie_id);
