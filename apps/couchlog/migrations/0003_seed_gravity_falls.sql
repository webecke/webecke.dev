-- Loads Gravity Falls into the shared catalog, episode titles and all, the way
-- 0002 does for Gilmore Girls. Episode titles from Wikipedia's episode list.
--
-- If someone already added Gravity Falls by hand with the same two 20-episode seasons,
-- this fills in its titles in place (progress is stored by season and episode number, so
-- nothing anyone has watched moves). If it's there with any other shape, it's left alone.
update shows
set seasons = '[{"episodes":["Tourist Trapped","The Legend of the Gobblewonker","Headhunters","The Hand That Rocks the Mabel","The Inconveniencing","Dipper vs. Manliness","Double Dipper","Irrational Treasure","The Time Traveler''s Pig","Fight Fighters","Little Dipper","Summerween","Boss Mabel","Bottomless Pit!","The Deep End","Carpet Diem","Boyz Crazy","Land Before Swine","Dreamscaperers","Gideon Rises"]},{"episodes":["Scary-oke","Into the Bunker","The Golf War","Sock Opera","Soos and the Real Girl","Little Gift Shop of Horrors","Society of the Blind Eye","Blendin''s Game","The Love God","Northwest Mansion Mystery","Not What He Seems","A Tale of Two Stans","Dungeons, Dungeons, and More Dungeons","The Stanchurian Candidate","The Last Mabelcorn","Roadside Attraction","Dipper and Mabel vs. the Future","Weirdmageddon Part 1","Weirdmageddon 2: Escape from Reality","Weirdmageddon 3: Take Back The Falls"]}]',
    updated_at = '2026-12-12T00:00:00.000Z'
where title_key = 'gravityfalls'
  and episode_count = 40
  and json_array_length(seasons) = 2
  and json_array_length(seasons, '$[0].episodes') = 20
  and json_array_length(seasons, '$[1].episodes') = 20;

insert into shows (id, title, title_key, year, seasons, episode_count, created_by, created_at, updated_at)
select 'gravity-falls', 'Gravity Falls', 'gravityfalls', 2012,
       '[{"episodes":["Tourist Trapped","The Legend of the Gobblewonker","Headhunters","The Hand That Rocks the Mabel","The Inconveniencing","Dipper vs. Manliness","Double Dipper","Irrational Treasure","The Time Traveler''s Pig","Fight Fighters","Little Dipper","Summerween","Boss Mabel","Bottomless Pit!","The Deep End","Carpet Diem","Boyz Crazy","Land Before Swine","Dreamscaperers","Gideon Rises"]},{"episodes":["Scary-oke","Into the Bunker","The Golf War","Sock Opera","Soos and the Real Girl","Little Gift Shop of Horrors","Society of the Blind Eye","Blendin''s Game","The Love God","Northwest Mansion Mystery","Not What He Seems","A Tale of Two Stans","Dungeons, Dungeons, and More Dungeons","The Stanchurian Candidate","The Last Mabelcorn","Roadside Attraction","Dipper and Mabel vs. the Future","Weirdmageddon Part 1","Weirdmageddon 2: Escape from Reality","Weirdmageddon 3: Take Back The Falls"]}]',
       40, null, '2026-12-12T00:00:00.000Z', '2026-12-12T00:00:00.000Z'
where not exists (select 1 from shows where id = 'gravity-falls' or title_key = 'gravityfalls');
