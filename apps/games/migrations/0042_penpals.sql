-- Pen Pals (shared/penpals/game.ts): books, each two people's, and the drawings in them.
-- Only account ids are kept, never names. worker/penpals/store.ts does all the reading and
-- writing; whose turn it is also goes in `seats`, as every turn-based game's does.
create table penpals_books (
  -- Random and long: it's the invite link while nobody has joined.
  id text primary key,
  a_id text not null,
  -- Null while the link waits for someone.
  b_id text,
  streak integer not null default 0,
  best integer not null default 0,
  points integer not null default 0,
  version integer not null,
  -- Which change made this version, so a change that lost a race writes nothing.
  stamp text not null,
  created_at text not null,
  updated_at text not null,
  check (b_id is null or b_id <> a_id)
);
-- Two people share one book, whoever opened it.
create unique index penpals_pair on penpals_books (min(a_id, b_id), max(a_id, b_id)) where b_id is not null;
-- One link waiting at a time.
create unique index penpals_waiting on penpals_books (a_id) where b_id is null;
create index penpals_a on penpals_books (a_id);
create index penpals_b on penpals_books (b_id);

create table penpals_drawings (
  book_id text not null references penpals_books (id),
  n integer not null,
  artist_id text not null,
  phase text not null check (phase in ('pick', 'draw', 'guess', 'solved', 'gaveup')),
  -- The three words offered (JSON), and the place of the one picked.
  words text not null,
  pick integer,
  -- The drawing's strokes (JSON, shared/sketch.ts), once it's sent.
  sketch text not null default '[]',
  guesses text not null default '[]',
  hints integer not null default 0,
  created_at text not null,
  done_at text,
  primary key (book_id, n)
);
