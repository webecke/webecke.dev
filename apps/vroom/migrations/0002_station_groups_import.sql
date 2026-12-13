-- Vroom 2: gas stations people in your groups can see, stations that don't know where
-- they are yet (imported from a spreadsheet), and fill-ups that follow a missed one.

-- Stations get rebuilt so lat/lng can be empty (SQLite can't loosen a column in place).
-- Fill-ups point at stations, and dropping a table that rows still point at fails even
-- when the new one takes its name. So fill-ups let go of their stations first, and point
-- at them again afterwards: each of those links is checked against the rebuilt table.
alter table fillups add column station_was text;
update fillups set station_was = station_id, station_id = null where station_id is not null;

create table stations_new (
  id text primary key,
  name text not null,
  lat real,                         -- empty until someone picks it at the pump
  lng real,
  created_by text not null,
  created_at text not null,
  check ((lat is null) = (lng is null))
);
insert into stations_new (id, name, lat, lng, created_by, created_at)
  select id, name, lat, lng, created_by, created_at from stations;
drop table stations;
alter table stations_new rename to stations;
create index stations_created_by on stations (created_by);

update fillups set station_id = station_was where station_was is not null;
alter table fillups drop column station_was;

-- The groups of whoever named a station: people in any of them see it. Kept in step
-- with the namer's groups each time they open Vroom (worker/api.ts), since the Worker
-- only ever knows the signed-in person's groups. Stations named before this get theirs
-- the next time their namer opens Vroom.
create table station_groups (
  station_id text not null references stations (id) on delete cascade,
  grp text not null,
  primary key (station_id, grp)
);
create index station_groups_grp on station_groups (grp);

-- 1: a fill-up wasn't logged before this one, so MPG skips the stretch before it.
alter table fillups add column missed_before integer not null default 0;
