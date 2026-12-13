-- 0003 left alone a Gravity Falls someone had already added by hand unless it had exactly
-- two 20-episode seasons, so the hand-added one stayed without episode titles. This gives
-- every Gravity Falls in the catalog the full episode list, keeping its id, so couches that
-- have it keep it.
--
-- Progress is stored by season and episode number, so a copy with any episodes marked
-- watched is left alone: reshaping its seasons would move what people have watched.
update shows
set title = 'Gravity Falls',
    year = 2012,
    seasons = '[{"episodes":["Tourist Trapped","The Legend of the Gobblewonker","Headhunters","The Hand That Rocks the Mabel","The Inconveniencing","Dipper vs. Manliness","Double Dipper","Irrational Treasure","The Time Traveler''s Pig","Fight Fighters","Little Dipper","Summerween","Boss Mabel","Bottomless Pit!","The Deep End","Carpet Diem","Boyz Crazy","Land Before Swine","Dreamscaperers","Gideon Rises"]},{"episodes":["Scary-oke","Into the Bunker","The Golf War","Sock Opera","Soos and the Real Girl","Little Gift Shop of Horrors","Society of the Blind Eye","Blendin''s Game","The Love God","Northwest Mansion Mystery","Not What He Seems","A Tale of Two Stans","Dungeons, Dungeons, and More Dungeons","The Stanchurian Candidate","The Last Mabelcorn","Roadside Attraction","Dipper and Mabel vs. the Future","Weirdmageddon Part 1","Weirdmageddon 2: Escape from Reality","Weirdmageddon 3: Take Back The Falls"]}]',
    episode_count = 40,
    updated_at = '2026-12-13T00:00:00.000Z'
where title_key = 'gravityfalls'
  and not exists (select 1 from watched w where w.show_id = shows.id);
