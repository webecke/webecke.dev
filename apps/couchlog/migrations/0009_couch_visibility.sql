-- Who can find a couch. People in a group with the owner can see couches set to
-- 'invite' (they ask to join, and the owner says yes) or 'open' (they join in one tap).
-- 'private' couches are seen only by the people on them. Every couch starts private.
alter table couches add column visibility text not null default 'private' check (visibility in ('private', 'invite', 'open'));

-- Each person's webecke.dev groups as of the last time they opened Couch Log (the
-- Worker only learns someone's groups from their own requests). Used to work out whose
-- couches a person may find: the owner's groups here, against the finder's current ones.
create table person_groups (
  user_id text not null,
  group_name text not null,
  primary key (user_id, group_name)
);
create index person_groups_group on person_groups (group_name);

-- People asking to join an 'invite' couch. The owner says yes (they join) or no (the
-- request goes). Going private drops them.
create table couch_requests (
  couch_id text not null references couches (id) on delete cascade,
  user_id text not null,
  created_at text not null,
  primary key (couch_id, user_id)
);
create index couch_requests_user on couch_requests (user_id);
