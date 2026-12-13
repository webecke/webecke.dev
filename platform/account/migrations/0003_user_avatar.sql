-- Each person's goat (src/avatars.ts), stored so people can switch it. New accounts get
-- a random one at sign-up. Existing accounts keep the goat they had: the one picked from
-- their id (legacyAvatar), computed here with the same FNV-1a hash.
alter table "user" add column "avatar" text;

-- FNV-1a over the id's characters (ids are ASCII), one character per step; SQLite has
-- no XOR, so a ^ b is (a | b) - (a & b). The goats are listed in AVATARS order.
with recursive
  "hash" ("id", "i", "h") as (
    select "id", 1, 2166136261 from "user" where "avatar" is null
    union all
    select "id", "i" + 1,
      ((("h" | unicode(substr("id", "i", 1))) - ("h" & unicode(substr("id", "i", 1)))) * 16777619) % 4294967296
    from "hash" where "i" <= length("id")
  ),
  "goats" ("n", "name") as (
    values (0, 'coder'), (1, 'scholar'), (2, 'gamer'), (3, 'coffee'), (4, 'detective'),
      (5, 'artist'), (6, 'musician'), (7, 'adventurer'), (8, 'wizard'), (9, 'astronaut'),
      (10, 'gardener'), (11, 'christmas'), (12, 'hacker'), (13, 'chill'), (14, 'engineer'),
      (15, 'royal'), (16, 'debugger'), (17, 'thinker'), (18, 'celebrator'), (19, 'sleepy')
  )
update "user" set "avatar" = (
  select g."name" from "hash" h join "goats" g on g."n" = h."h" % 20
  where h."id" = "user"."id" and h."i" = length("user"."id") + 1
)
where "avatar" is null;
