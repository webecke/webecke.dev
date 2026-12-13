-- Birdle's leader birds: each signed-in person's first finished result for each day's
-- word. The server works out won and tries from the guesses, so a page can't claim them.
-- seconds is from the first letter typed to the last guess, by the phone's clock (empty
-- when the phone didn't time it). solved_at is when it arrived, and breaks ties.
create table birdle_results (
  user_id text not null,
  day text not null,
  won integer not null check (won in (0, 1)),
  tries integer not null check (tries between 1 and 6),
  seconds integer check (seconds > 0),
  played_at text not null,
  solved_at text not null,
  primary key (user_id, day)
);
create index birdle_results_by_day on birdle_results (day);
