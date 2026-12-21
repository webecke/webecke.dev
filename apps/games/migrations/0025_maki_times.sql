-- Maki Loop's time leaderboards: each signed-in person's fastest clear of each round
-- ("level:12" or "daily:2026-12-15"). Keyed by user.id, no names. The Worker replays a
-- clear's taps to time it, so `ticks` is the round's own time (TICK_MS a tick, whatever
-- speed it was played at). cleared_at is when that best was set, and breaks ties; it
-- moves only when ticks goes down. Nothing already saved changes.
create table maki_times (
  user_id text not null,
  round text not null,
  ticks integer not null check (ticks between 1 and 24000),
  cleared_at text not null,
  primary key (user_id, round)
);

create index maki_times_board on maki_times (round, ticks, cleared_at);
