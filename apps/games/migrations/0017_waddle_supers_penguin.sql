-- Supers Penguin: a button, only for people whose first name is Edmund, that puts an
-- asterisk on each square of the answer. A solve that used it gets a time like a super
-- penguin run (super = 1, so it's left out of organic boards) and is marked as Supers
-- Penguin on the boards.
alter table waddle_times add column supers integer not null default 0 check (supers in (0, 1));
