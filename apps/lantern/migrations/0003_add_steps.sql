-- The concrete things under a week's focus: do it once, or a few times. All optional.
create table steps (
  id text primary key,
  user_id text not null,
  focus_id text not null references focuses (id) on delete cascade,
  position integer not null,
  body text not null,
  times integer not null check (times between 1 and 7), -- how many they planned
  done text not null default '[]'   -- JSON list of the person's local dates, one per time done
);
create index steps_user on steps (user_id, focus_id, position);
create index steps_focus on steps (focus_id); -- for the cascade
