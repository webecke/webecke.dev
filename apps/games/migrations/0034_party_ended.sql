-- Webecke Party: when the host ended the party, or null while it's going. An ended party's
-- code is free again at once, and it no longer counts toward its opener's open rooms.
alter table party_rooms add column ended_at text;
