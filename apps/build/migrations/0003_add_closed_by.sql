-- Who closed a request without shipping it (status 'cancelled'): the builder who asked,
-- or a webecke admin. An account id, never an email. Null for requests closed before
-- this column existed, and for requests that weren't closed.
alter table requests add column closed_by text;
