-- The group that may use the database reader (db.webecke.dev; see src/dbreader.ts).
-- Admins may use it without being in it.
insert or ignore into "groups" ("name", "createdAt") values ('dev', 0);
