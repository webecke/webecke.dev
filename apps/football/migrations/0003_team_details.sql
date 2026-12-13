-- Each team's record and conference, shown when picking. The sync keeps records up to
-- date from ESPN's scoreboard; these are the records going into the bowls.

alter table teams add column record text not null default '';      -- '10-2'
alter table teams add column conference text not null default '';  -- 'Big 12'

update teams set record = '13-0', conference = 'Big 12' where id = 'ncaa-254';
update teams set record = '11-2', conference = 'Big 12' where id = 'ncaa-2641';
update teams set record = '11-2', conference = 'ACC' where id = 'ncaa-2390';
update teams set record = '12-1', conference = 'ACC' where id = 'ncaa-154';
update teams set record = '12-1', conference = 'SEC' where id = 'ncaa-61';
update teams set record = '10-3', conference = 'SEC' where id = 'ncaa-251';
update teams set record = '11-2', conference = 'Big Ten' where id = 'ncaa-84';
update teams set record = '10-3', conference = 'Big Ten' where id = 'ncaa-26';
update teams set record = '11-1', conference = 'Independent' where id = 'ncaa-87';
update teams set record = '10-2', conference = 'SEC' where id = 'ncaa-2633';
update teams set record = '10-2', conference = 'Big 12' where id = 'ncaa-252';
update teams set record = '10-2', conference = 'Big Ten' where id = 'ncaa-2294';
update teams set record = '11-2', conference = 'Pac-12' where id = 'ncaa-68';
update teams set record = '8-4', conference = 'ACC' where id = 'ncaa-228';
update teams set record = '8-4', conference = 'Big 12' where id = 'ncaa-197';
update teams set record = '8-4', conference = 'Big Ten' where id = 'ncaa-2483';
update teams set record = '9-3', conference = 'Big 12' where id = 'ncaa-248';
update teams set record = '8-4', conference = 'SEC' where id = 'ncaa-201';
update teams set record = '8-4', conference = 'Big Ten' where id = 'ncaa-275';
