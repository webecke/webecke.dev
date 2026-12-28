-- Family temperature blankets. Anyone signed in can read and update every project.
-- People are stored as user ids (created_by / updated_by), never names or emails.
-- Add new files for later changes (0002_….sql); the deploy applies them before the
-- new code goes live.

create table projects (
  id text primary key,
  name text not null,
  year integer not null,
  stitches_per_row integer not null default 150,
  rows_per_day integer not null default 1,
  yarn_weight text,
  hook_size text,
  notes text,
  created_by text not null,
  created_at text not null,
  updated_at text not null
);
create index projects_year_name on projects (year, name);

create table yarn_ranges (
  id text primary key,
  project_id text not null references projects(id) on delete cascade,
  min_temp integer,
  max_temp integer,
  yarn_name text not null,
  color_hex text not null,
  sort_order integer not null
);
create index yarn_ranges_project on yarn_ranges (project_id, sort_order);

create table day_entries (
  id text primary key,
  project_id text not null references projects(id) on delete cascade,
  entry_date text not null,
  high_temp integer not null,
  rows_count integer not null,
  crocheted integer not null default 0 check (crocheted in (0, 1)),
  notes text,
  updated_by text not null,
  updated_at text not null,
  unique (project_id, entry_date)
);
create index day_entries_project_date on day_entries (project_id, entry_date);
