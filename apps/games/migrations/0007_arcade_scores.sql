-- The arcade games' leader birds (Dungeon Dash, Parry, Spell Slinger): each signed-in
-- person's best run of each game on each day. A better run that day replaces it; a worse
-- one changes nothing. reached is the floor, parries or wave. seconds is how long the run
-- lasted, and played_at when it ended, by the phone's clock. solved_at is when it
-- arrived, and breaks ties.
create table arcade_scores (
  user_id text not null,
  game text not null check (game in ('dash', 'parry', 'slinger')),
  day text not null,
  score integer not null check (score >= 0),
  reached integer not null check (reached >= 0),
  seconds integer not null check (seconds > 0),
  played_at text not null,
  solved_at text not null,
  primary key (user_id, game, day)
);
create index arcade_scores_by_day on arcade_scores (game, day, score desc);
create index arcade_scores_by_game on arcade_scores (game, user_id, score desc);
