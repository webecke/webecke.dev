-- Shows added from TVmaze remember which TVmaze show they came from, so the same show
-- isn't added twice and adding it again finds the catalog's copy. Null for shows typed in.
alter table shows add column tvmaze_id integer;
create unique index shows_tvmaze_id on shows (tvmaze_id) where tvmaze_id is not null;
