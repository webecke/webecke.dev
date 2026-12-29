-- A quote someone shared has a public page at /q/<code>, which anyone with the link can
-- open. No row, no page: turning the link off deletes the row, and removing the quote
-- does too. Sharing again after that makes a new code, so an old link stays dead.
create table share_links (
  code text primary key,
  quote_id text not null unique references quotes (id) on delete cascade,
  shared_by text not null,
  created_at text not null
);
