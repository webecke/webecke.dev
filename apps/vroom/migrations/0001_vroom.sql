-- Vroom: cars, the people who share them, fill-ups, gas stations and maintenance.
-- People are only ever stored as user ids (the signed-in person's stable id), never
-- names or emails: the page looks names up with the SDK's people search.
-- Add new files for later changes (0002_….sql); the deploy applies them first.

create table cars (
  id text primary key,
  name text not null,
  color text not null,              -- '#rrggbb', one of shared/limits.ts CAR_COLORS
  owner_id text not null,
  created_at text not null
);

-- Everyone who can see and log for a car, the owner included (role 'owner').
create table car_members (
  car_id text not null references cars (id) on delete cascade,
  user_id text not null,
  role text not null check (role in ('owner', 'member')),
  added_at text not null,
  primary key (car_id, user_id)
);
create index car_members_user on car_members (user_id);

-- A gas station someone named, and where it is. Ids are made on the phone, so a
-- station named while offline keeps its id when it's sent later. Someone sees a station
-- if they named it, or if it's on a fill-up of a car they share.
create table stations (
  id text primary key,
  name text not null,
  lat real not null,
  lng real not null,
  created_by text not null,
  created_at text not null
);
create index stations_created_by on stations (created_by);

-- Ids are made on the phone too: sending the same fill-up twice saves it once.
create table fillups (
  id text primary key,
  car_id text not null references cars (id) on delete cascade,
  at text not null,                 -- when they filled up (ISO, UTC)
  odometer real not null,           -- miles
  gallons real not null,
  cost_cents integer not null,
  station_id text references stations (id),
  added_by text not null,
  created_at text not null,
  updated_at text not null
);
create index fillups_car on fillups (car_id, at);
create index fillups_station on fillups (station_id);

create table services (
  id text primary key,
  car_id text not null references cars (id) on delete cascade,
  kind text not null check (kind in ('oil', 'tires', 'rotation', 'other')),
  at text not null,
  odometer real,
  cost_cents integer,
  notes text not null default '',
  added_by text not null,
  created_at text not null,
  updated_at text not null
);
create index services_car on services (car_id, at);

-- How often a car's oil, tire rotations and tires are due. No row: the defaults in
-- shared/reminders.ts. A null is "don't count this" (both null: no reminder).
create table car_reminders (
  car_id text not null references cars (id) on delete cascade,
  kind text not null check (kind in ('oil', 'rotation', 'tires')),
  every_miles integer,
  every_months integer,
  primary key (car_id, kind)
);
