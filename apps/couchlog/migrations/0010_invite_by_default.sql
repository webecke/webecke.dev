-- Invite is every couch's default: people in a group with the owner can see it and ask
-- to join, and the owner says yes or no. This moves every couch that's still private to
-- invite. New couches are made with 'invite' by the Worker (the column's default stays
-- 'private', since SQLite can't change a column's default in place).
update couches set visibility = 'invite' where visibility = 'private';
