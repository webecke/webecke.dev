-- Who wrote each person's message (an account id, never an email): the builder who asked,
-- or a webecke admin writing on their request. Null for the bot's messages. Messages from
-- before this column were all the asker's, so they get the asker's id.
alter table messages add column user_id text;
update messages set user_id = (select requests.user_id from requests where requests.id = messages.request_id) where author = 'person';
-- An admin's first name as it was when they wrote, for the bot only: its door has no
-- sign-in, so it can't look names up the way the page does. Null for everyone else's
-- messages, the asker's included: the bot never learns builders' names.
alter table messages add column sender_name text;
