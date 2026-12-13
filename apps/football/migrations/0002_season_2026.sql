-- The 2026 season: teams, championship weekend (already played), three bowls, and the
-- College Football Playoff bracket. Kickoffs and ESPN ids are from ESPN's scoreboard.
-- Admins add more games (and the NFL playoffs) on the admin page.

insert into teams (id, league, espn_id, name, nickname, abbr, color, logo, logo_dark) values
  ('ncaa-254', 'ncaa', '254', 'Utah', 'Utes', 'UTAH', 'be0000', 'https://a.espncdn.com/i/teamlogos/ncaa/500/254.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/254.png'),
  ('ncaa-2641', 'ncaa', '2641', 'Texas Tech', 'Red Raiders', 'TTU', 'da291c', 'https://a.espncdn.com/i/teamlogos/ncaa/500/2641.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/2641.png'),
  ('ncaa-2390', 'ncaa', '2390', 'Miami', 'Hurricanes', 'MIA', 'f47423', 'https://a.espncdn.com/i/teamlogos/ncaa/500/2390.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/2390.png'),
  ('ncaa-154', 'ncaa', '154', 'Wake Forest', 'Demon Deacons', 'WAKE', '2c2a29', 'https://a.espncdn.com/i/teamlogos/ncaa/500/154.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/154.png'),
  ('ncaa-61', 'ncaa', '61', 'Georgia', 'Bulldogs', 'UGA', 'ba0c2f', 'https://a.espncdn.com/i/teamlogos/ncaa/500/61.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/61.png'),
  ('ncaa-251', 'ncaa', '251', 'Texas', 'Longhorns', 'TEX', 'af5c37', 'https://a.espncdn.com/i/teamlogos/ncaa/500/251.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/251.png'),
  ('ncaa-84', 'ncaa', '84', 'Indiana', 'Hoosiers', 'IU', '970310', 'https://a.espncdn.com/i/teamlogos/ncaa/500/84.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/84.png'),
  ('ncaa-26', 'ncaa', '26', 'UCLA', 'Bruins', 'UCLA', '2774ae', 'https://a.espncdn.com/i/teamlogos/ncaa/500/26.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/26.png'),
  ('ncaa-87', 'ncaa', '87', 'Notre Dame', 'Fighting Irish', 'ND', '062340', 'https://a.espncdn.com/i/teamlogos/ncaa/500/87.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/87.png'),
  ('ncaa-2633', 'ncaa', '2633', 'Tennessee', 'Volunteers', 'TENN', 'ff8200', 'https://a.espncdn.com/i/teamlogos/ncaa/500/2633.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/2633.png'),
  ('ncaa-252', 'ncaa', '252', 'BYU', 'Cougars', 'BYU', '0047ba', 'https://a.espncdn.com/i/teamlogos/ncaa/500/252.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/252.png'),
  ('ncaa-2294', 'ncaa', '2294', 'Iowa', 'Hawkeyes', 'IOWA', '231f20', 'https://a.espncdn.com/i/teamlogos/ncaa/500/2294.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/2294.png'),
  ('ncaa-68', 'ncaa', '68', 'Boise State', 'Broncos', 'BOIS', '0033a0', 'https://a.espncdn.com/i/teamlogos/ncaa/500/68.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/68.png'),
  ('ncaa-228', 'ncaa', '228', 'Clemson', 'Tigers', 'CLEM', 'f56600', 'https://a.espncdn.com/i/teamlogos/ncaa/500/228.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/228.png'),
  ('ncaa-197', 'ncaa', '197', 'Oklahoma State', 'Cowboys', 'OKST', 'fe5c00', 'https://a.espncdn.com/i/teamlogos/ncaa/500/197.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/197.png'),
  ('ncaa-2483', 'ncaa', '2483', 'Oregon', 'Ducks', 'ORE', '00934b', 'https://a.espncdn.com/i/teamlogos/ncaa/500/2483.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/2483.png'),
  ('ncaa-248', 'ncaa', '248', 'Houston', 'Cougars', 'HOU', 'c8102e', 'https://a.espncdn.com/i/teamlogos/ncaa/500/248.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/248.png'),
  ('ncaa-201', 'ncaa', '201', 'Oklahoma', 'Sooners', 'OU', '990000', 'https://a.espncdn.com/i/teamlogos/ncaa/500/201.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/201.png'),
  ('ncaa-275', 'ncaa', '275', 'Wisconsin', 'Badgers', 'WIS', 'a00000', 'https://a.espncdn.com/i/teamlogos/ncaa/500/275.png', 'https://a.espncdn.com/i/teamlogos/ncaa/500-dark/275.png');

-- Bowl Bowl. Side a is the visiting team, b the home team, as ESPN lists them.
insert into games (id, contest, round, sort, name, a_team, b_team, kickoff, espn_id, a_score, b_score, status, updated_at) values
  ('cw-b12', 'bowls', 1, 1, 'Big 12 Championship', 'ncaa-254', 'ncaa-2641', '2026-12-05T01:00:00.000Z', null, 34, 33, 'final', '2026-12-13T00:00:00.000Z'),
  ('cw-acc', 'bowls', 1, 2, 'ACC Championship', 'ncaa-154', 'ncaa-2390', '2026-12-05T17:00:00.000Z', '401858318', 34, 31, 'final', '2026-12-13T00:00:00.000Z'),
  ('cw-sec', 'bowls', 1, 3, 'SEC Championship', 'ncaa-61', 'ncaa-251', '2026-12-05T21:00:00.000Z', '401869545', 34, 17, 'final', '2026-12-13T00:00:00.000Z'),
  ('cw-b10', 'bowls', 1, 4, 'Big Ten Championship', 'ncaa-84', 'ncaa-26', '2026-12-06T01:00:00.000Z', '401869534', 31, 21, 'final', '2026-12-13T00:00:00.000Z');

insert into games (id, contest, round, sort, name, a_team, b_team, kickoff, espn_id) values
  ('bowl-poptarts', 'bowls', 1, 10, 'Pop-Tarts Bowl', 'ncaa-197', 'ncaa-228', '2026-12-29T22:30:00.000Z', '401874425'),
  ('bowl-alamo', 'bowls', 1, 11, 'Alamo Bowl', 'ncaa-248', 'ncaa-2483', '2026-12-30T02:00:00.000Z', '401874426'),
  ('bowl-citrus', 'bowls', 1, 12, 'Citrus Bowl', 'ncaa-201', 'ncaa-275', '2027-01-02T17:00:00.000Z', '401874432');

-- The CFP bracket. Side a is the better seed. Quarterfinals: the top four seeds wait
-- for a first-round winner. Semifinals: the 1/4 side and the 2/3 side; ESPN hasn't said
-- which bowl hosts which, so the sync names them once it matches the teams.
insert into games (id, contest, round, sort, name, a_team, a_seed, b_team, b_seed, kickoff, espn_id) values
  ('cfp-r1-8v9', 'cfp', 1, 1, 'First round', 'ncaa-252', 8, 'ncaa-84', 9, '2026-12-19T01:00:00.000Z', '401874295'),
  ('cfp-r1-5v12', 'cfp', 1, 2, 'First round', 'ncaa-251', 5, 'ncaa-68', 12, '2026-12-19T20:30:00.000Z', '401874297'),
  ('cfp-r1-7v10', 'cfp', 1, 3, 'First round', 'ncaa-2390', 7, 'ncaa-2641', 10, '2026-12-20T00:30:00.000Z', '401874298'),
  ('cfp-r1-6v11', 'cfp', 1, 4, 'First round', 'ncaa-2633', 6, 'ncaa-2294', 11, '2026-12-19T17:00:00.000Z', '401874296');

insert into games (id, contest, round, sort, name, a_team, a_seed, b_from, kickoff, espn_id) values
  ('cfp-qf-peach', 'cfp', 2, 1, 'Peach Bowl', 'ncaa-61', 1, 'cfp-r1-8v9', '2027-01-01T21:00:00.000Z', '401874342'),
  ('cfp-qf-rose', 'cfp', 2, 2, 'Rose Bowl', 'ncaa-154', 4, 'cfp-r1-5v12', '2027-01-02T01:00:00.000Z', '401874321'),
  ('cfp-qf-fiesta', 'cfp', 2, 3, 'Fiesta Bowl', 'ncaa-254', 2, 'cfp-r1-7v10', '2026-12-31T00:30:00.000Z', '401874299'),
  ('cfp-qf-cotton', 'cfp', 2, 4, 'Cotton Bowl', 'ncaa-87', 3, 'cfp-r1-6v11', '2027-01-01T17:00:00.000Z', '401874320');

insert into games (id, contest, round, sort, name, a_from, b_from, kickoff, espn_id) values
  ('cfp-sf-1', 'cfp', 3, 1, 'Semifinal', 'cfp-qf-peach', 'cfp-qf-rose', '2027-01-15T00:30:00.000Z', null),
  ('cfp-sf-2', 'cfp', 3, 2, 'Semifinal', 'cfp-qf-fiesta', 'cfp-qf-cotton', '2027-01-16T00:30:00.000Z', null),
  ('cfp-final', 'cfp', 4, 1, 'National Championship', 'cfp-sf-1', 'cfp-sf-2', '2027-01-26T00:30:00.000Z', '401874322');
