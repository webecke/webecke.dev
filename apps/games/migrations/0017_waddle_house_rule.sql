-- Waddles' house rule: anyone whose first name is Edmund goes at the top of every leader
-- bird (with their own real times and levels, ranked among themselves by those). Boards
-- hold no names, so this keeps the ids of people who go by Edmund now; the Worker adds or
-- removes a person each time they use the leader birds, as people can change their names.
create table waddle_house_first (
  user_id text primary key
);
