-- Screenshots from builders too, to show the bot what's wrong. A builder's screenshot
-- belongs to the message it was sent with; the bot's stand on their own (message_id null).
alter table screenshots add column author text not null default 'bot';
alter table screenshots add column message_id text references messages (id);
