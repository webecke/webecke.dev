-- Every game that had its own online lobby now plays in Webecke Party rooms, so their
-- code lists go, with their indexes. An old code still out stops counting as taken; its
-- game is gone either way. The records (mafia_records, undertow_records) stay.
drop table if exists mafia_games;
drop table if exists undertow_games;
drop table if exists tuned_games;
drop table if exists royale_games;
drop table if exists rangriot_games;
drop table if exists bannerfall_games;
drop table if exists solnox_games;
