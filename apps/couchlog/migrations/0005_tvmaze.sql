-- Shows from TVmaze. tvmaze_id says which TVmaze show a catalog show came from, so the
-- same show isn't added twice and adding it again finds the catalog's copy. poster is the
-- path of its TVmaze poster ("2/6140.jpg", under static.tvmaze.com's medium_portrait
-- images), which the Worker serves at /api/posters/<path>. Both are null for shows typed
-- in by hand.
alter table shows add column tvmaze_id integer;
alter table shows add column poster text;
create unique index shows_tvmaze_id on shows (tvmaze_id) where tvmaze_id is not null;

-- The shows loaded by migrations are TVmaze's Gilmore Girls (525) and Gravity Falls (396).
-- One row each, in case someone also typed one in by hand.
update shows set tvmaze_id = 525, poster = '4/11308.jpg'
where id = (select id from shows where title_key = 'gilmoregirls' order by id = 'gilmore-girls' desc, created_at limit 1);
update shows set tvmaze_id = 396, poster = '2/6140.jpg'
where id = (select id from shows where title_key = 'gravityfalls' and year = 2012 order by id = 'gravity-falls' desc, created_at limit 1);
