-- Each person's profile: the name apps show (null = their Google name), and whether
-- people outside their groups can find them in apps' people search. Everyone starts
-- public, existing accounts included.
alter table "user" add column "displayName" text;
alter table "user" add column "visibility" text not null default 'public' check ("visibility" in ('public', 'private'));
