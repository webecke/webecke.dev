-- Spellweave joins the arcade games' leader birds. SQLite can't change a check, so the
-- table is made again with 'weave' allowed, keeping every row and both indexes.
create table arcade_scores_new (
  user_id text not null,
  game text not null check (game in ('dash', 'parry', 'slinger', 'tiles', 'weave')),
  day text not null,
  score integer not null check (score >= 0),
  reached integer not null check (reached >= 0),
  seconds integer not null check (seconds > 0),
  played_at text not null,
  solved_at text not null,
  primary key (user_id, game, day)
);
insert into arcade_scores_new (user_id, game, day, score, reached, seconds, played_at, solved_at)
  select user_id, game, day, score, reached, seconds, played_at, solved_at from arcade_scores;
drop table arcade_scores;
alter table arcade_scores_new rename to arcade_scores;
create index arcade_scores_by_day on arcade_scores (game, day, score desc);
create index arcade_scores_by_game on arcade_scores (game, user_id, score desc);
