-- Seven more bowls for the Bowl Bowl, for ten in all. Teams, kickoffs and ESPN ids are
-- from ESPN; records are going into the bowls. Anything already here (a team, or a game an
-- admin added from ESPN) is left as it is.

insert into teams (id, league, espn_id, name, nickname, abbr, color, logo, logo_dark, record, conference) values
  ('ncaa-290', 'ncaa', '290', 'Georgia Southern', 'Eagles', 'GASO', '041e42', 'https://a.espncdn.com/i/teamlogos/ncaa/500/290.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/290.png', '9-4', 'Sun Belt'),
  ('ncaa-2649', 'ncaa', '2649', 'Toledo', 'Rockets', 'TOL', '0b2240', 'https://a.espncdn.com/i/teamlogos/ncaa/500/2649.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/2649.png', '11-2', 'MAC'),
  ('ncaa-12', 'ncaa', '12', 'Arizona', 'Wildcats', 'ARIZ', 'cc0033', 'https://a.espncdn.com/i/teamlogos/ncaa/500/12.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/12.png', '9-3', 'Big 12'),
  ('ncaa-150', 'ncaa', '150', 'Duke', 'Blue Devils', 'DUKE', '00539b', 'https://a.espncdn.com/i/teamlogos/ncaa/500/150.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/150.png', '7-5', 'ACC'),
  ('ncaa-2', 'ncaa', '2', 'Auburn', 'Tigers', 'AUB', '002b5c', 'https://a.espncdn.com/i/teamlogos/ncaa/500/2.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/2.png', '8-4', 'SEC'),
  ('ncaa-97', 'ncaa', '97', 'Louisville', 'Cardinals', 'LOU', 'c9001f', 'https://a.espncdn.com/i/teamlogos/ncaa/500/97.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/97.png', '8-4', 'ACC'),
  ('ncaa-96', 'ncaa', '96', 'Kentucky', 'Wildcats', 'UK', '0033a0', 'https://a.espncdn.com/i/teamlogos/ncaa/500/96.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/96.png', '8-4', 'SEC'),
  ('ncaa-213', 'ncaa', '213', 'Penn State', 'Nittany Lions', 'PSU', '061440', 'https://a.espncdn.com/i/teamlogos/ncaa/500/213.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/213.png', '7-5', 'Big Ten'),
  ('ncaa-158', 'ncaa', '158', 'Nebraska', 'Cornhuskers', 'NEB', 'e31937', 'https://a.espncdn.com/i/teamlogos/ncaa/500/158.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/158.png', '7-5', 'Big Ten'),
  ('ncaa-57', 'ncaa', '57', 'Florida', 'Gators', 'FLA', '0021a5', 'https://a.espncdn.com/i/teamlogos/ncaa/500/57.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/57.png', '8-4', 'SEC'),
  ('ncaa-26', 'ncaa', '26', 'UCLA', 'Bruins', 'UCLA', '2774ae', 'https://a.espncdn.com/i/teamlogos/ncaa/500/26.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/26.png', '10-3', 'Big Ten'),
  ('ncaa-2567', 'ncaa', '2567', 'SMU', 'Mustangs', 'SMU', 'a80000', 'https://a.espncdn.com/i/teamlogos/ncaa/500/2567.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/2567.png', '7-5', 'ACC'),
  ('ncaa-145', 'ncaa', '145', 'Ole Miss', 'Rebels', 'MISS', '13294b', 'https://a.espncdn.com/i/teamlogos/ncaa/500/145.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/145.png', '8-4', 'SEC'),
  ('ncaa-30', 'ncaa', '30', 'USC', 'Trojans', 'USC', '9d2235', 'https://a.espncdn.com/i/teamlogos/ncaa/500/30.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/30.png', '9-3', 'Big Ten')
on conflict (id) do nothing;

-- Side a is the visiting team, b the home team, as ESPN lists them.
insert into games (id, contest, round, sort, name, a_team, b_team, kickoff, espn_id) values
  ('bowl-cure', 'bowls', 1, 10, 'Cure Bowl', 'ncaa-2649', 'ncaa-290', '2026-12-22T22:00:00.000Z', '401874410'),
  ('bowl-holiday', 'bowls', 1, 11, 'Holiday Bowl', 'ncaa-150', 'ncaa-12', '2026-12-28T22:00:00.000Z', '401915453'),
  ('bowl-gator', 'bowls', 1, 14, 'Gator Bowl', 'ncaa-97', 'ncaa-2', '2026-12-30T16:30:00.000Z', '401874427'),
  ('bowl-musiccity', 'bowls', 1, 15, 'Music City Bowl', 'ncaa-213', 'ncaa-96', '2026-12-30T20:00:00.000Z', '401874428'),
  ('bowl-reliaquest', 'bowls', 1, 16, 'ReliaQuest Bowl', 'ncaa-57', 'ncaa-158', '2026-12-31T17:00:00.000Z', '401874429'),
  ('bowl-sun', 'bowls', 1, 17, 'Sun Bowl', 'ncaa-2567', 'ncaa-26', '2026-12-31T19:00:00.000Z', '401874396'),
  ('bowl-lasvegas', 'bowls', 1, 18, 'Las Vegas Bowl', 'ncaa-30', 'ncaa-145', '2026-12-31T20:45:00.000Z', '401874430')
on conflict do nothing;

-- All ten bowls in kickoff order.
update games set sort = 12 where id = 'bowl-poptarts';
update games set sort = 13 where id = 'bowl-alamo';
update games set sort = 19 where id = 'bowl-citrus';
