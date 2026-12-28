/**
 * Games: little games for phones, with no ads. Each game runs in the browser and
 * keeps its progress on the phone; Waddles' leaderboards live in the app's database.
 *
 * Pages:  /  the list of games
 *         /waddles  Waddles' levels;  /waddles/<n>  level n;  /waddles/today  today's puzzle
 *         /waddles/leaderbird…   Waddles' leader birds, its leaderboards (see LeaderboardPage.tsx)
 *         /birdle  Birdle's page;  /birdle/today  today's word;  /birdle/practice  practice words;
 *         /birdle/leaderbird(/wins)  Birdle's leaderboards
 *         /tack  Tack (tic-tac-toe, classic and ultimate);  /tack/new…  starting a game, step by step;
 *         /tack/play/<board>/<who>  a game on this phone;  /tack/g/<id>  an online game;  /tack/records  your Tack records
 *         /chess/g/<id>  a chess game from before Chess moved to the table
 *         /mafia  Mafia: host (a party room with Mafia picked) or join a game;  /mafia/<CODE>(/tv)  an old game's link: forwards to its code
 *         /mafia/practice(/<role>)  practise a role against the computer
 *         /undertow  Undertow: host (a party room), join or practise;  /undertow/<CODE>(/tv)  an old game's link, forwarded to wherever its code is now
 *         /undertow/practice/<diver|mimic|any>(/<map>)  a game against the computer
 *         /party  Webecke Party: start one or join;  /party/<CODE>  a room;  /party/<CODE>/tv  it on a TV
 *         /tuned  Tuned In: how to play, and Start a party with it picked;  /tuned/<CODE>(/tv)  an old game's link, forwarded to where its code is now
 *         /penpals, /penpals/<id>, /penpals/<id>/sketchbook  Pen Pals: drawing for each other, two people to a book
 *         /conartists  Con Artists: how to play, and Start a party (it's played only in a party room)
 *         /quips  Clash of Quips: how to play, and Start a party (it's played only in a party room)
 *         /quest  Webecke Quest: how to play, and Start a party (it's played only in a party room, with a TV)
 *         /chess, /runes, /orbit, /tidepool, /skyfleet, /heist, /crowns, /mahjong, /connect4, /filler, /dots  the table games (Chess, Rune Duel, Orbit Artillery, Tidepool, Skyfleet, Heist Night, Four Crowns, Mahjong, Connect 4, Filler, Dots and Boxes): /<game>/<CODE>  a table online;
 *         /<game>/play/computer/<foes>/<level>  against the computer;  /<game>/play/friends/<n>  friends passing one phone
 *         /maki  Maki Loop's levels;  /maki/<n>  level n;  /maki/today  today's rush;
 *               /maki/leaderboard  farthest level;  /maki/leaderboard/level/<n>, /maki/leaderboard/today  fastest clears
 *         /rounds  Rounds' cases;  /rounds/case/<id>  one case;  /rounds/shift  a shift of three;  /rounds/write  write a case
 *         /sumo  Goat Sumo;  /sumo/play/<friend|easy|medium|hard>  a match on this phone
 *         /royale  Goat Royale;  /royale/play/<foes>/<level>  a brawl on this screen;
 *                  /royale/<CODE>(/tv)  an old party mode link: goes to wherever the code is now
 *         /rangriot  Rang Riot;  /rangriot/play  a match on this screen;  /rangriot/<CODE>(/tv)  old party mode links, forwarded
 *         /weave  Spellweave's map of levels;  /weave/<n>  level n;  /weave/leaderboard(/stars|/score)  its leaderboards
 *         /conductor             Conductor's maps;  /conductor/<map>  playing one;  /conductor/<map>/leaderboard(/today)
 *         /dash, /parry, /slinger, /tiles, /buzzybee, /turkeytrot  the arcade games: Dungeon Dash, Parry, Spell Slinger, Tiles, Buzzy Bee, Turkey Trot;
 *         /<game>/leaderboard(/today)  their leaderboards, all time and today (/best is all time too)
 *         /questions  36 Questions: the packs and your game so far;  /questions/make  make your own deck;
 *                     /questions/play  the game on this phone
 *         /twenty  20 Questions;  /twenty/play  with friends on this phone;  /twenty/phone  the phone guesses;
 *                  /twenty/solo  the phone thinks of something
 *         /skullking  Skull King's score tracker;  /skullking/new  set up a game;
 *                  /skullking/play  the game being scored (final standings once it's over);
 *                  /skullking/cards  how every card works;
 *                  /skullking/<CODE>  watch someone's score live
 *         /ember  Emberwild: a new game or the one you're playing;  /ember/play  the game, on this phone
 *         /chalice  Chalice: pick 3D, 4D or 5D chess and who you play;  /chalice/play  the game, on this phone
 *         /pulse  Pulse: pick a song and a level;  /pulse/play/<song>/<level>  play it;
 *                 /pulse/timing  tap along to set your timing
 *         /starslice  Star Slice's levels;  /starslice/<n>  level n;  /starslice/leaderboard  its leaderboard
 *         /beacon  Beacon: Campaign or Endless, your loadout;  /beacon/play  an Endless run;
 *                  /beacon/campaign  its campaign levels;  /beacon/level/<n>  level n;
 *                  /beacon/armory  gear and loadout;  /beacon/workshop  upgrades
 *         /gatecrash  Gatecrash's levels and upgrades;  /gatecrash/<n>  level n
 *         /nightshift  Night Shift: your record and how to play;  /nightshift/play  a run, tower after tower
 *         /puppatch  Puppy Patch's levels;  /puppatch/<n>  level n;  /puppatch/leaderboard(/today)
 *         /bannerfall  Bannerfall;  /bannerfall/campaign  its 12 battles;  /bannerfall/campaign/<n>  battle n;
 *                  /bannerfall/battle  against the computer;  /bannerfall/together  people on one device;
 *                  /bannerfall/troops  loadout and forge;  /bannerfall/<CODE>  an old online battle's link, forwarded
 *         /solnox  Sol & Nox;  /solnox/play/<n>  level n on one keyboard, or a phone;  /solnox/<CODE>  an old room's link: forwards to its code
 *         /lowstar  Lowstar's tower and squad;  /lowstar/summon  summoning;
 *                  /lowstar/heroes  every hero you have;  /lowstar/heroes/<id>  one hero;
 *                  /lowstar/floor/<n>  a fight on floor n
 *         /gambit  Gambit Grove: coaches, lessons, puzzles;  /gambit/play/<coach>  a game against a coach;
 *               /gambit/lessons/<id>  a lesson;  /gambit/today  today's puzzle;  /gambit/puzzles(/<theme>)  the puzzle trainer
 *         /gemnook  Gem Nook's pictures;  /gemnook/<n>  picture n
 *         /wordwood  Wordwood's levels;  /wordwood/<n>  level n;  /wordwood/today  today's search;
 *                  /wordwood/leaderboard…  its leaderboards (see WordwoodLeaderboard.tsx)
 *         /sudoku  Sudoku (its id is `ninefold`);  /sudoku/<n>  level n;  /sudoku/today  today's puzzle;
 *                  /sudoku/quick/<difficulty>  a 6×6;  /sudoku/classic/<difficulty>  a 9×9;
 *                  /sudoku/leaderboard…  its leaderboards (see NinefoldLeaderboard.tsx)
 *
 * Old links still work: the game was Floes (/floes…), then Waddle (/waddle…), and leader
 * birds were leaderboards. Only the bird games (Waddles and Birdle) have leader birds;
 * the arcade games' and Star Slice's were /<game>/leaderbird at first, and are leaderboards.
 */
import { ButtonLink, Container } from '@webecke/ui';
import { useKnownUser } from '@webecke/sdk/react';
import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { OfflineNote } from './components/OfflineNote';
import { CodeForward } from './components/CodeForward';
import { SAVE_ADOPTED } from './saves';
import { useSaveSync } from './useSaveSync';
import { Header } from './components/Header';
import type { MapChoice } from '../shared/undertow/maps';
import { themeFor } from './games';
import { BirdleHome } from './games/birdle/BirdleHome';
import { BirdleLeaderboardPage } from './games/birdle/Leaderboard';
import { WaddleHome } from './games/waddle/WaddleHome';
import { WaddlePlay } from './games/waddle/WaddlePlay';
import { LeaderboardPage } from './games/waddle/LeaderboardPage';
import { isDay, today } from '../shared/boards';
import { dailyRound, levelRound } from './games/waddle/levels';
import { loadProgress } from './games/waddle/storage';
import { CONDUCTOR_MAPS, conductorGame, type ArcadeGame } from '../shared/arcade';
import { levelAt } from '../shared/weave-levels';
import { isLevelNumber as gemnookLevel } from '../shared/gemnook-levels';
import { isBotId as gambitBot, isTheme as gambitTheme } from '../shared/gambit/names';
import { isLevelNumber as wordwoodLevel } from '../shared/wordwood';
import { parseRound as wordwoodRound } from '../shared/wordwood-board';
import { isDifficulty as ninefoldDifficulty, isLevelNumber as ninefoldLevel } from '../shared/ninefold';
import { parseRound as ninefoldRound } from '../shared/ninefold-board';
import { ArcadeLeaderboardPage } from './games/arcade/Leaderboard';
import { Hub } from './Hub';
import { Link, navigate, usePath } from './router';
import { showsTutorial } from './tutorial/steps';
import { useFreshSignIn } from './session';
import type { Period } from '../shared/plays';
import { isCode } from '../shared/venue';

// Birdle's word lists and Chess's rules (chess.js) are big, so they load only when
// someone opens them.
const BirdlePlay = lazy(() => import('./games/birdle/BirdlePlay').then((m) => ({ default: m.BirdlePlay })));
const ChessGame = lazy(() => import('./games/chess/ChessPages').then((m) => ({ default: m.ChessGame })));
const TackHome = lazy(() => import('./games/tack/TackPages').then((m) => ({ default: m.TackHome })));
const TackLocal = lazy(() => import('./games/tack/TackPages').then((m) => ({ default: m.LocalPlay })));
const TackOnline = lazy(() => import('./games/tack/TackPages').then((m) => ({ default: m.OnlinePlay })));
const TackNew = lazy(() => import('./games/tack/TackPages').then((m) => ({ default: m.NewGame })));
const TackRecords = lazy(() => import('./games/tack/TackPages').then((m) => ({ default: m.TackRecords })));
const MafiaHome = lazy(() => import('./games/mafia/MafiaPages').then((m) => ({ default: m.MafiaHome })));
const MafiaPractice = lazy(() => import('./games/mafia/MafiaPages').then((m) => ({ default: m.MafiaPractice })));
const PracticePicker = lazy(() => import('./games/mafia/MafiaPages').then((m) => ({ default: m.PracticePicker })));
const UndertowHome = lazy(() => import('./games/undertow/UndertowPages').then((m) => ({ default: m.UndertowHome })));
const UndertowPractice = lazy(() => import('./games/undertow/UndertowPages').then((m) => ({ default: m.UndertowPractice })));
const TunedHome = lazy(() => import('./games/tuned/TunedPages').then((m) => ({ default: m.TunedHome })));
const ConArtistsHome = lazy(() => import('./games/conartists/ConArtistsPages').then((m) => ({ default: m.ConArtistsHome })));
const QuipsHome = lazy(() => import('./games/quips/QuipsPages').then((m) => ({ default: m.QuipsHome })));
const QuestHome = lazy(() => import('./games/quest/QuestPages').then((m) => ({ default: m.QuestHome })));
const PartyHome = lazy(() => import('./party/PartyPages').then((m) => ({ default: m.PartyHome })));
const PartyRoom = lazy(() => import('./party/PartyPages').then((m) => ({ default: m.PartyRoom })));
const PartyTv = lazy(() => import('./party/PartyPages').then((m) => ({ default: m.PartyTv })));
const PenPalsPages = lazy(() => import('./games/penpals/PenPalsPages').then((m) => ({ default: m.PenPalsPages })));
// Table games (shared/table/): each game's pages load with it.
const TABLE_GAME_PAGES = {
  chess: lazy(() => import('./games/chess/ChessPages').then((m) => ({ default: m.ChessPages }))),
  runes: lazy(() => import('./games/runes/RunesPages').then((m) => ({ default: m.RunesPages }))),
  orbit: lazy(() => import('./games/orbit/OrbitPages').then((m) => ({ default: m.OrbitPages }))),
  tidepool: lazy(() => import('./games/tidepool/TidepoolPages').then((m) => ({ default: m.TidepoolPages }))),
  skyfleet: lazy(() => import('./games/skyfleet/SkyfleetPages').then((m) => ({ default: m.SkyfleetPages }))),
  heist: lazy(() => import('./games/heist/HeistPages').then((m) => ({ default: m.HeistPages }))),
  crowns: lazy(() => import('./games/crowns/CrownsPages').then((m) => ({ default: m.CrownsPages }))),
  mahjong: lazy(() => import('./games/mahjong/MahjongPages').then((m) => ({ default: m.MahjongPages }))),
  connect4: lazy(() => import('./games/connect4/Connect4Pages').then((m) => ({ default: m.Connect4Pages }))),
  filler: lazy(() => import('./games/filler/FillerPages').then((m) => ({ default: m.FillerPages }))),
  dots: lazy(() => import('./games/dots/DotsPages').then((m) => ({ default: m.DotsPages }))),
};
const RoundsHome = lazy(() => import('./games/rounds/RoundsPages').then((m) => ({ default: m.RoundsHome })));
const RoundsCase = lazy(() => import('./games/rounds/RoundsPages').then((m) => ({ default: m.RoundsCaseRoute })));
const RoundsShift = lazy(() => import('./games/rounds/RoundsPages').then((m) => ({ default: m.RoundsShiftRoute })));
const RoundsWrite = lazy(() => import('./games/rounds/RoundsPages').then((m) => ({ default: m.RoundsWrite })));
const MakiHome = lazy(() => import('./games/maki/MakiPages').then((m) => ({ default: m.MakiHome })));
const MakiRound = lazy(() => import('./games/maki/MakiPages').then((m) => ({ default: m.MakiRound })));
const MakiLeaderboard = lazy(() => import('./games/maki/MakiPages').then((m) => ({ default: m.MakiLeaderboardPage })));
const SumoHome = lazy(() => import('./games/sumo/SumoPages').then((m) => ({ default: m.SumoHome })));
const SumoPlay = lazy(() => import('./games/sumo/SumoPages').then((m) => ({ default: m.SumoPlay })));
const QuestionsHome = lazy(() => import('./games/questions/QuestionsPages').then((m) => ({ default: m.QuestionsHome })));
const QuestionsMake = lazy(() => import('./games/questions/QuestionsPages').then((m) => ({ default: m.QuestionsMake })));
const QuestionsPlay = lazy(() => import('./games/questions/QuestionsPages').then((m) => ({ default: m.QuestionsPlay })));
const TwentyHome = lazy(() => import('./games/twenty/TwentyPages').then((m) => ({ default: m.TwentyHome })));
const TwentyPlay = lazy(() => import('./games/twenty/TwentyPages').then((m) => ({ default: m.TwentyPlay })));
const TwentyPhone = lazy(() => import('./games/twenty/TwentyPages').then((m) => ({ default: m.TwentyPhone })));
const TwentySolo = lazy(() => import('./games/twenty/TwentyPages').then((m) => ({ default: m.TwentySolo })));
const SkullKingHome = lazy(() => import('./games/skullking/SkullKingPages').then((m) => ({ default: m.SkullKingHome })));
const SkullKingNew = lazy(() => import('./games/skullking/SkullKingPages').then((m) => ({ default: m.SkullKingNew })));
const SkullKingCards = lazy(() => import('./games/skullking/Cards').then((m) => ({ default: m.SkullKingCards })));
const SkullKingWatch = lazy(() => import('./games/skullking/Watch').then((m) => ({ default: m.SkullKingWatch })));
const SkullKingPlay = lazy(() => import('./games/skullking/SkullKingPages').then((m) => ({ default: m.SkullKingPlay })));
const EmberHome = lazy(() => import('./games/ember/EmberPages').then((m) => ({ default: m.EmberHome })));
const EmberPlay = lazy(() => import('./games/ember/EmberPages').then((m) => ({ default: m.EmberPlay })));
const ChaliceHome = lazy(() => import('./games/chalice/ChalicePages').then((m) => ({ default: m.ChaliceHome })));
const ChalicePlay = lazy(() => import('./games/chalice/ChalicePages').then((m) => ({ default: m.ChalicePlay })));
const PulseHome = lazy(() => import('./games/pulse/PulsePages').then((m) => ({ default: m.PulseHome })));
const PulsePlay = lazy(() => import('./games/pulse/PulsePages').then((m) => ({ default: m.PulsePlay })));
const StarsliceHome = lazy(() => import('./games/starslice/StarslicePages').then((m) => ({ default: m.StarsliceHome })));
const StarslicePlay = lazy(() => import('./games/starslice/StarslicePages').then((m) => ({ default: m.StarslicePlay })));
const StarsliceLeaderboard = lazy(() => import('./games/starslice/StarslicePages').then((m) => ({ default: m.StarsliceLeaderboardPage })));
const PulseTiming = lazy(() => import('./games/pulse/PulsePages').then((m) => ({ default: m.PulseTiming })));
const RoyaleHome = lazy(() => import('./games/royale/RoyalePages').then((m) => ({ default: m.RoyaleHome })));
const RoyaleLocal = lazy(() => import('./games/royale/RoyalePages').then((m) => ({ default: m.RoyaleLocal })));
const RiotHome = lazy(() => import('./games/rangriot/RiotPages').then((m) => ({ default: m.RiotHome })));
const RiotLocal = lazy(() => import('./games/rangriot/RiotPages').then((m) => ({ default: m.RiotLocal })));
const BeaconHome = lazy(() => import('./games/beacon/BeaconPages').then((m) => ({ default: m.BeaconHome })));
const BeaconArmory = lazy(() => import('./games/beacon/BeaconPages').then((m) => ({ default: m.BeaconArmory })));
const BeaconWorkshop = lazy(() => import('./games/beacon/BeaconPages').then((m) => ({ default: m.BeaconWorkshop })));
const BeaconCampaign = lazy(() => import('./games/beacon/BeaconPages').then((m) => ({ default: m.BeaconCampaign })));
const BeaconPlay = lazy(() => import('./games/beacon/BeaconPlay').then((m) => ({ default: m.BeaconPlay })));
const GatecrashHome = lazy(() => import('./games/gatecrash/GatecrashPages').then((m) => ({ default: m.GatecrashHome })));
const GatecrashPlay = lazy(() => import('./games/gatecrash/GatecrashPages').then((m) => ({ default: m.GatecrashPlay })));
const NightShiftHome = lazy(() => import('./games/nightshift/NightShiftPages').then((m) => ({ default: m.NightShiftHome })));
const NightShiftPlay = lazy(() => import('./games/nightshift/NightShiftPages').then((m) => ({ default: m.NightShiftPlay })));
const BannerfallHome = lazy(() => import('./games/bannerfall/BannerfallPages').then((m) => ({ default: m.BannerfallHome })));
const BannerfallCampaign = lazy(() => import('./games/bannerfall/BannerfallPages').then((m) => ({ default: m.BannerfallCampaign })));
const BannerfallCampaignBattle = lazy(() => import('./games/bannerfall/BannerfallPages').then((m) => ({ default: m.BannerfallCampaignBattle })));
const BannerfallSetup = lazy(() => import('./games/bannerfall/BannerfallPages').then((m) => ({ default: m.BannerfallSetup })));
const BannerfallTroops = lazy(() => import('./games/bannerfall/BannerfallPages').then((m) => ({ default: m.BannerfallTroops })));
const SolnoxHome = lazy(() => import('./games/solnox/SolnoxPages').then((m) => ({ default: m.SolnoxHome })));
const SolnoxLocal = lazy(() => import('./games/solnox/SolnoxPages').then((m) => ({ default: m.SolnoxLocal })));
const LowstarHome = lazy(() => import('./games/lowstar/LowstarPages').then((m) => ({ default: m.LowstarHome })));
const LowstarSummon = lazy(() => import('./games/lowstar/LowstarPages').then((m) => ({ default: m.LowstarSummon })));
const LowstarHeroes = lazy(() => import('./games/lowstar/LowstarPages').then((m) => ({ default: m.LowstarHeroes })));
const LowstarHero = lazy(() => import('./games/lowstar/LowstarPages').then((m) => ({ default: m.LowstarHero })));
const LowstarFight = lazy(() => import('./games/lowstar/LowstarFight').then((m) => ({ default: m.LowstarFight })));
const BuzzyBeePlay = lazy(() => import('./games/buzzybee/BuzzyBeePlay').then((m) => ({ default: m.BuzzyBeePlay })));
const ConductorPlay = lazy(() => import('./games/conductor/ConductorPlay').then((m) => ({ default: m.ConductorPlay })));
const ConductorMaps = lazy(() => import('./games/conductor/ConductorMaps').then((m) => ({ default: m.ConductorMaps })));
const TurkeyTrotPlay = lazy(() => import('./games/turkeytrot/TurkeyTrotPlay').then((m) => ({ default: m.TurkeyTrotPlay })));
const PuppatchHome = lazy(() => import('./games/puppatch/PuppatchPages').then((m) => ({ default: m.PuppatchHome })));
const PuppatchPlay = lazy(() => import('./games/puppatch/PuppatchPages').then((m) => ({ default: m.PuppatchPlay })));
const DashPlay = lazy(() => import('./games/dash/DashPlay').then((m) => ({ default: m.DashPlay })));
const ParryPlay = lazy(() => import('./games/parry/ParryPlay').then((m) => ({ default: m.ParryPlay })));
const SlingerPlay = lazy(() => import('./games/slinger/SlingerPlay').then((m) => ({ default: m.SlingerPlay })));
const TilesPlay = lazy(() => import('./games/tiles/TilesPlay').then((m) => ({ default: m.TilesPlay })));
const WeaveMap = lazy(() => import('./games/weave/WeaveMap').then((m) => ({ default: m.WeaveMap })));
// The tutorial card's pictures load only on a game's pages.
const Tutorial = lazy(() => import('./tutorial/Tutorial').then((m) => ({ default: m.Tutorial })));
const WeaveLeaderboard = lazy(() => import('./games/weave/WeaveLeaderboard').then((m) => ({ default: m.WeaveLeaderboardPage })));
const WeavePlay = lazy(() => import('./games/weave/WeavePlay').then((m) => ({ default: m.WeavePlay })));
const GambitHome = lazy(() => import('./games/gambit/Home').then((m) => ({ default: m.GambitHome })));
const GambitPlay = lazy(() => import('./games/gambit/PlayPage').then((m) => ({ default: m.GambitPlay })));
const GambitLesson = lazy(() => import('./games/gambit/LessonPage').then((m) => ({ default: m.GambitLesson })));
const GambitDaily = lazy(() => import('./games/gambit/PuzzlePage').then((m) => ({ default: m.GambitDaily })));
const GambitTrainer = lazy(() => import('./games/gambit/PuzzlePage').then((m) => ({ default: m.GambitTrainer })));
const GemnookHome = lazy(() => import('./games/gemnook/GemPages').then((m) => ({ default: m.GemnookHome })));
const StatsPage = lazy(() => import('./StatsPage').then((m) => ({ default: m.StatsPage })));
const GemnookPlay = lazy(() => import('./games/gemnook/GemPages').then((m) => ({ default: m.GemnookPlay })));
const WordwoodLeaderboard = lazy(() => import('./games/wordwood/WordwoodLeaderboard').then((m) => ({ default: m.WordwoodLeaderboardPage })));
const WordwoodHome = lazy(() => import('./games/wordwood/WordwoodPages').then((m) => ({ default: m.WordwoodHome })));
const WordwoodLevel = lazy(() => import('./games/wordwood/WordwoodPages').then((m) => ({ default: m.WordwoodLevel })));
const WordwoodToday = lazy(() => import('./games/wordwood/WordwoodPages').then((m) => ({ default: m.WordwoodToday })));
const NinefoldLeaderboard = lazy(() => import('./games/ninefold/NinefoldLeaderboard').then((m) => ({ default: m.NinefoldLeaderboardPage })));
const NinefoldHome = lazy(() => import('./games/ninefold/NinefoldPages').then((m) => ({ default: m.NinefoldHome })));
const NinefoldLevel = lazy(() => import('./games/ninefold/NinefoldPages').then((m) => ({ default: m.NinefoldLevel })));
const NinefoldToday = lazy(() => import('./games/ninefold/NinefoldPages').then((m) => ({ default: m.NinefoldToday })));
const NinefoldPlay = lazy(() => import('./games/ninefold/NinefoldPages').then((m) => ({ default: m.NinefoldPlay })));

export function App() {
  const path = usePath().replace(/\/+$/, '') || '/';
  useFreshSignIn();
  useTheme(path);
  const pageKey = useProgressKey(path);
  // A party's TV screen fills the screen, with no header (and nobody's picture in it).
  const tv = /^\/party\/(?:[a-zA-Z]{2}){2,3}\/tv$/.test(path);
  return (
    <div className="flex min-h-svh flex-col">
      {/* The games list, Tack's and Mafia's pages use a desktop's room, so the header lines up with them. */}
      {!tv && (
        <Header
          appName="Webecke Games"
          wide={path === '/' || /^\/stats(\/|$)/.test(path) || path === '/tack' || path.startsWith('/tack/') || path.startsWith('/mafia') || path.startsWith('/undertow') || path.startsWith('/tuned') || path === '/quips' || path === '/conartists' || path === '/quest' || path.startsWith('/party') || /^\/(runes|orbit|tidepool|skyfleet|heist|crowns|mahjong|connect4|filler|dots|penpals)(\/|$)/.test(path) || path === '/sumo' || path.startsWith('/royale') || path.startsWith('/rangriot') || /^\/rounds(\/|$)/.test(path) || path === '/questions' || path === '/questions/make' || path === '/twenty' || /^\/skullking(\/|$)/.test(path) || /^\/(ember|chalice|gambit)(\/|$)/.test(path) || path === '/pulse' || path === '/pulse/timing' || path === '/starslice' || /^\/beacon(\/(armory|workshop|campaign))?$/.test(path) || path === '/gatecrash' || path === '/nightshift' || path === '/puppatch' || path.startsWith('/puppatch/') || /^\/bannerfall(\/(campaign|battle|together|troops|(?:[A-Z]{2}){2,3}))?$/.test(path) || /^\/solnox(\/|$)/.test(path) || /^\/lowstar(\/(summon|heroes|floor\/[1-9]\d*))?$/.test(path)}
        />
      )}
      {!tv && <OfflineNote />}
      <Page key={pageKey} path={path} />
      {showsTutorial(path) && (
        <Suspense fallback={null}>
          <Tutorial path={path} />
        </Suspense>
      )}
    </div>
  );
}

/**
 * Keeps progress saves in step with the account (src/saves.ts), and gives the page a key
 * that changes when what it shows may have: someone signed in (their progress, not the
 * guest's), or the account's copy of a save came in while a game's front page or the
 * games list was open. A page where a game is being played is never started over: it
 * picks the new copy up next time, and merges with it if it saves first.
 */
function useProgressKey(path: string): string {
  const known = useKnownUser();
  useSaveSync(known?.id ?? null);
  const [owner, setOwner] = useState(known?.id ?? null);
  // Only a sign-in (or someone else's) changes it: a pass running out mid-game doesn't.
  useEffect(() => {
    if (known?.id) setOwner(known.id);
  }, [known?.id]);
  const [adopted, setAdopted] = useState(0);
  const front = /^\/[a-z]*$/.test(path);
  useEffect(() => {
    if (!front) return;
    const bump = () => setAdopted((n) => n + 1);
    window.addEventListener(SAVE_ADOPTED, bump);
    return () => window.removeEventListener(SAVE_ADOPTED, bump);
  }, [front]);
  return `${owner ?? 'guest'}:${adopted}`;
}

/**
 * Dresses the page for where you are: the games list in the app's carnival look, each
 * game in its own (`theme` in src/games/index.ts). Set before the browser paints, so a
 * game's page never flashes the carnival first.
 */
function useTheme(path: string) {
  // Old Waddles links (/floes…, /waddle…) are Waddles too, before they forward.
  const { name, color } = themeFor(path.replace(/^\/(floes|waddle)(?=\/|$)/, '/waddles'));
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = name;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  }, [name, color]);
}

function Page({ path: asked }: { path: string }) {
  // The game was Floes, then Waddles, and the leaderboards' pages were /waddles/leaderboard at first;
  // old links (and home-screen shortcuts) still land in the right place.
  const path = asked.replace(/^\/(floes|waddle)(?=\/|$)/, '/waddles').replace(/^\/waddles\/leaderboard(?=\/|$)/, '/waddles/leaderbird')
    // Only bird games have leader birds: the others' were /<game>/leaderbird at first.
    .replace(/^\/(dash|parry|slinger|tiles|starslice)\/leaderbird(?=\/|$)/, '/$1/leaderboard')
    // Mafia's, Goat Royale's, Bannerfall's, Sol & Nox's, Undertow's and Skull King's codes are capitals; one typed in lowercase still finds its game.
    .replace(/^\/(mafia|undertow|royale|bannerfall|solnox|tuned|party|skullking)\/((?:[b-df-hj-np-tv-xzB-DF-HJ-NP-TV-XZ]{2}){2,3})(\/tv)?$/, (_, game: string, code: string, tv?: string) => `/${game}/${code.toUpperCase()}${tv ?? ''}`)
    .replace(/^\/rangriot\/((?:[b-df-hj-np-tv-xzB-DF-HJ-NP-TV-XZ]{2}){2,3})(\/tv)?$/, (_, code: string, tv?: string) => `/rangriot/${code.toUpperCase()}${tv ?? ''}`)
    // So are table games' codes.
    .replace(/^\/(chess|runes|orbit|tidepool|skyfleet|heist|crowns|mahjong|connect4|filler|dots)\/((?:[b-df-hj-np-tv-xzB-DF-HJ-NP-TV-XZ]{2}){2,3})$/, (_, game: string, code: string) => `/${game}/${code.toUpperCase()}`);
  useEffect(() => {
    if (path !== asked) navigate(path, true);
  }, [path, asked]);
  if (path === '/') return <Hub />;
  // Play stats, for admins (src/StatsPage.tsx).
  const stats = path.match(/^\/stats(?:\/(day|week|month)(?:\/(\d{4}-\d{2}-\d{2}))?)?$/);
  if (stats && (!stats[2] || isDay(stats[2])))
    return (
      <Loading>
        <StatsPage period={(stats[1] as Period | undefined) ?? 'week'} day={stats[2] ?? null} />
      </Loading>
    );
  if (path === '/waddles') return <WaddleHome />;
  if (path === '/birdle') return <BirdleHome />;
  if (path === '/birdle/leaderbird') return <BirdleLeaderboardPage board="today" />;
  if (path === '/birdle/leaderbird/wins') return <BirdleLeaderboardPage board="wins" />;
  if (path === '/birdle/today' || path === '/birdle/practice') {
    const kind = path === '/birdle/today' ? 'daily' : 'practice';
    return (
      <Loading>
        <BirdlePlay key={kind} kind={kind} />
      </Loading>
    );
  }
  if (path === '/tack')
    return (
      <Loading>
        <TackHome />
      </Loading>
    );
  if (path === '/tack/records')
    return (
      <Loading>
        <TackRecords />
      </Loading>
    );
  const tackNew = path.match(/^\/tack\/new(?:\/(classic|ultimate)(?:\/(computer|online))?)?$/);
  if (tackNew)
    return (
      <Loading>
        <TackNew key={path} variant={tackNew[1] as 'classic' | 'ultimate' | undefined} step={tackNew[2] as 'computer' | 'online' | undefined} />
      </Loading>
    );
  const tackLocal = path.match(/^\/tack\/play\/(classic|ultimate)\/(friend|easy|medium|hard)$/);
  if (tackLocal)
    return (
      <Loading>
        <TackLocal key={path} variant={tackLocal[1] as 'classic' | 'ultimate'} opponent={tackLocal[2] as 'friend' | 'easy' | 'medium' | 'hard'} />
      </Loading>
    );
  const tackOnline = path.match(/^\/tack\/g\/([a-z2-9]{10})$/);
  if (tackOnline)
    return (
      <Loading>
        <TackOnline key={tackOnline[1]} id={tackOnline[1]!} />
      </Loading>
    );
  if (path === '/mafia')
    return (
      <Loading>
        <MafiaHome />
      </Loading>
    );
  if (path === '/mafia/practice')
    return (
      <Loading>
        <PracticePicker />
      </Loading>
    );
  const practice = path.match(/^\/mafia\/practice\/([a-z]+)$/);
  if (practice)
    return (
      <Loading>
        <MafiaPractice key={practice[1]} role={practice[1]!} />
      </Loading>
    );
  // Mafia plays in party rooms now: an old game's link goes to wherever its code is.
  const mafia = path.match(/^\/mafia\/((?:[A-Z]{2}){2,3})(?:\/tv)?$/);
  if (mafia) return <CodeForward key={mafia[1]} code={mafia[1]!} back="/mafia" />;
  if (path === '/party')
    return (
      <Loading>
        <PartyHome />
      </Loading>
    );
  const party = path.match(/^\/party\/((?:[A-Z]{2}){2,3})$/);
  if (party)
    return (
      <Loading>
        <PartyRoom key={party[1]} code={party[1]!} />
      </Loading>
    );
  const partyTv = path.match(/^\/party\/((?:[A-Z]{2}){2,3})\/tv$/);
  if (partyTv)
    return (
      <Loading>
        <PartyTv key={partyTv[1]} code={partyTv[1]!} />
      </Loading>
    );
  if (path === '/conartists')
    return (
      <Loading>
        <ConArtistsHome />
      </Loading>
    );
  if (path === '/quips')
    return (
      <Loading>
        <QuipsHome />
      </Loading>
    );
  if (path === '/quest')
    return (
      <Loading>
        <QuestHome />
      </Loading>
    );
  if (path === '/tuned')
    return (
      <Loading>
        <TunedHome />
      </Loading>
    );
  // Tuned In's old game links (and their TV screens) go to wherever the code is now.
  const tuned = path.match(/^\/tuned\/((?:[A-Z]{2}){2,3})(?:\/tv)?$/);
  if (tuned) return <CodeForward key={tuned[1]} code={tuned[1]!} back="/tuned" />;
  if (path === '/undertow')
    return (
      <Loading>
        <UndertowHome />
      </Loading>
    );
  const undertowPractice = path.match(/^\/undertow\/practice\/(diver|mimic|any)(?:\/(station|wreck|vents|random))?$/);
  if (undertowPractice)
    return (
      <Loading>
        <UndertowPractice key={path} role={undertowPractice[1] as 'diver' | 'mimic' | 'any'} map={undertowPractice[2] as MapChoice | undefined} />
      </Loading>
    );
  // Undertow plays in party rooms now: an old game's link (or its TV's) goes to wherever its code is.
  const undertow = path.match(/^\/undertow\/((?:[A-Z]{2}){2,3})(?:\/tv)?$/);
  if (undertow) return <CodeForward key={undertow[1]} code={undertow[1]!} back="/undertow" />;
  // Chess games from before it moved to the table.
  const oldChess = path.match(/^\/chess\/g\/([0-9a-f-]{36})$/);
  if (oldChess)
    return (
      <Loading>
        <ChessGame id={oldChess[1]!} />
      </Loading>
    );
  const tableGame = path.match(/^\/(chess|runes|orbit|tidepool|skyfleet|heist|crowns|mahjong|connect4|filler|dots)(?=\/|$)/);
  if (tableGame) {
    const Pages = TABLE_GAME_PAGES[tableGame[1] as keyof typeof TABLE_GAME_PAGES];
    return (
      <Loading>
        <Pages path={path} />
      </Loading>
    );
  }
  if (/^\/penpals(\/|$)/.test(path))
    return (
      <Loading>
        <PenPalsPages path={path} />
      </Loading>
    );
  if (path === '/rounds')
    return (
      <Loading>
        <RoundsHome />
      </Loading>
    );
  if (path === '/rounds/shift')
    return (
      <Loading>
        <RoundsShift />
      </Loading>
    );
  if (path === '/rounds/write')
    return (
      <Loading>
        <RoundsWrite />
      </Loading>
    );
  const roundsCase = path.match(/^\/rounds\/case\/([^/]+)$/);
  if (roundsCase)
    return (
      <Loading>
        <RoundsCase key={path} id={safeDecode(roundsCase[1]!)} />
      </Loading>
    );
  if (path === '/maki')
    return (
      <Loading>
        <MakiHome />
      </Loading>
    );
  const makiBoard = path.match(/^\/maki\/leaderboard(?:\/level\/([1-9]\d{0,4})|\/(today))?$/);
  if (makiBoard)
    return (
      <Loading>
        <MakiLeaderboard key={path} board={makiBoard[1] ? `level:${makiBoard[1]}` : makiBoard[2] ? `daily:${today()}` : 'levels'} />
      </Loading>
    );
  const maki = path.match(/^\/maki\/(today|[1-9]\d{0,4})$/);
  if (maki)
    return (
      <Loading>
        <MakiRound key={path} level={maki[1] === 'today' ? 'today' : Number(maki[1])} />
      </Loading>
    );
  if (path === '/sumo')
    return (
      <Loading>
        <SumoHome />
      </Loading>
    );
  const sumo = path.match(/^\/sumo\/play\/(friend|easy|medium|hard)$/);
  if (sumo)
    return (
      <Loading>
        <SumoPlay key={path} opponent={sumo[1] as 'friend' | 'easy' | 'medium' | 'hard'} />
      </Loading>
    );
  if (path === '/questions')
    return (
      <Loading>
        <QuestionsHome />
      </Loading>
    );
  if (path === '/questions/make')
    return (
      <Loading>
        <QuestionsMake />
      </Loading>
    );
  if (path === '/questions/play')
    return (
      <Loading>
        <QuestionsPlay />
      </Loading>
    );
  if (path === '/twenty')
    return (
      <Loading>
        <TwentyHome />
      </Loading>
    );
  if (path === '/twenty/play')
    return (
      <Loading>
        <TwentyPlay />
      </Loading>
    );
  if (path === '/twenty/phone')
    return (
      <Loading>
        <TwentyPhone />
      </Loading>
    );
  if (path === '/twenty/solo')
    return (
      <Loading>
        <TwentySolo />
      </Loading>
    );
  if (path === '/skullking')
    return (
      <Loading>
        <SkullKingHome />
      </Loading>
    );
  if (path === '/skullking/new')
    return (
      <Loading>
        <SkullKingNew />
      </Loading>
    );
  if (path === '/skullking/play')
    return (
      <Loading>
        <SkullKingPlay />
      </Loading>
    );
  if (path === '/skullking/cards')
    return (
      <Loading>
        <SkullKingCards />
      </Loading>
    );
  const scoreRoom = path.match(/^\/skullking\/((?:[A-Z]{2}){2,3})$/);
  if (scoreRoom && isCode(scoreRoom[1]!))
    return (
      <Loading>
        <SkullKingWatch key={path} code={scoreRoom[1]!} />
      </Loading>
    );
  if (path === '/ember')
    return (
      <Loading>
        <EmberHome />
      </Loading>
    );
  if (path === '/ember/play')
    return (
      <Loading>
        <EmberPlay />
      </Loading>
    );
  if (path === '/chalice')
    return (
      <Loading>
        <ChaliceHome />
      </Loading>
    );
  if (path === '/chalice/play')
    return (
      <Loading>
        <ChalicePlay />
      </Loading>
    );
  if (path === '/pulse')
    return (
      <Loading>
        <PulseHome />
      </Loading>
    );
  if (path === '/pulse/timing')
    return (
      <Loading>
        <PulseTiming />
      </Loading>
    );
  const pulse = path.match(/^\/pulse\/play\/([a-z]+)\/([a-z]+)$/);
  if (pulse)
    return (
      <Loading>
        <PulsePlay key={path} songId={pulse[1]!} difficulty={pulse[2]!} />
      </Loading>
    );
  if (path === '/starslice')
    return (
      <Loading>
        <StarsliceHome />
      </Loading>
    );
  if (path === '/starslice/leaderboard')
    return (
      <Loading>
        <StarsliceLeaderboard />
      </Loading>
    );
  const starslice = path.match(/^\/starslice\/([1-9]\d{0,5})$/);
  if (starslice)
    return (
      <Loading>
        <StarslicePlay key={path} level={Number(starslice[1])} />
      </Loading>
    );
  if (path === '/beacon')
    return (
      <Loading>
        <BeaconHome />
      </Loading>
    );
  if (path === '/beacon/play')
    return (
      <Loading>
        <BeaconPlay key={path} />
      </Loading>
    );
  if (path === '/beacon/armory')
    return (
      <Loading>
        <BeaconArmory />
      </Loading>
    );
  if (path === '/beacon/workshop')
    return (
      <Loading>
        <BeaconWorkshop />
      </Loading>
    );
  if (path === '/beacon/campaign')
    return (
      <Loading>
        <BeaconCampaign />
      </Loading>
    );
  const beaconLevel = path.match(/^\/beacon\/level\/([1-9]\d{0,5})$/);
  if (beaconLevel)
    return (
      <Loading>
        <BeaconPlay key={path} level={Number(beaconLevel[1])} />
      </Loading>
    );
  if (path === '/gatecrash')
    return (
      <Loading>
        <GatecrashHome />
      </Loading>
    );
  const gatecrash = path.match(/^\/gatecrash\/([1-9]\d{0,5})$/);
  if (gatecrash)
    return (
      <Loading>
        <GatecrashPlay key={path} level={Number(gatecrash[1])} />
      </Loading>
    );
  if (path === '/bannerfall')
    return (
      <Loading>
        <BannerfallHome />
      </Loading>
    );
  if (path === '/bannerfall/campaign')
    return (
      <Loading>
        <BannerfallCampaign />
      </Loading>
    );
  const bannerBattle = path.match(/^\/bannerfall\/campaign\/(\d{1,2})$/);
  if (bannerBattle)
    return (
      <Loading>
        <BannerfallCampaignBattle key={path} n={Number(bannerBattle[1])} />
      </Loading>
    );
  if (path === '/bannerfall/battle' || path === '/bannerfall/together')
    return (
      <Loading>
        <BannerfallSetup key={path} together={path === '/bannerfall/together'} />
      </Loading>
    );
  if (path === '/bannerfall/troops')
    return (
      <Loading>
        <BannerfallTroops />
      </Loading>
    );
  const bannerCode = path.match(/^\/bannerfall\/((?:[A-Z]{2}){2,3})$/);
  if (bannerCode && isCode(bannerCode[1]!))
    return (
      <Loading>
        <CodeForward key={path} code={bannerCode[1]!} back="/bannerfall" />
      </Loading>
    );
  if (path === '/solnox')
    return (
      <Loading>
        <SolnoxHome />
      </Loading>
    );
  const solnoxLevel = path.match(/^\/solnox\/play\/([1-9]\d{0,2})$/);
  if (solnoxLevel)
    return (
      <Loading>
        <SolnoxLocal key={path} n={Number(solnoxLevel[1])} />
      </Loading>
    );
  const solnoxCode = path.match(/^\/solnox\/((?:[A-Z]{2}){2,3})$/);
  if (solnoxCode && isCode(solnoxCode[1]!)) return <CodeForward key={path} code={solnoxCode[1]!} back="/solnox" />;
  if (path === '/nightshift')
    return (
      <Loading>
        <NightShiftHome />
      </Loading>
    );
  if (path === '/nightshift/play')
    return (
      <Loading>
        <NightShiftPlay />
      </Loading>
    );
  if (path === '/lowstar')
    return (
      <Loading>
        <LowstarHome />
      </Loading>
    );
  if (path === '/lowstar/summon')
    return (
      <Loading>
        <LowstarSummon />
      </Loading>
    );
  if (path === '/lowstar/heroes')
    return (
      <Loading>
        <LowstarHeroes />
      </Loading>
    );
  const lowstarHero = path.match(/^\/lowstar\/heroes\/([a-z]{1,20})$/);
  if (lowstarHero)
    return (
      <Loading>
        <LowstarHero key={path} id={lowstarHero[1]} />
      </Loading>
    );
  const lowstarFloor = path.match(/^\/lowstar\/floor\/([1-9]\d{0,5})$/);
  if (lowstarFloor)
    return (
      <Loading>
        <LowstarFight key={path} floor={Number(lowstarFloor[1])} />
      </Loading>
    );
  if (path === '/royale')
    return (
      <Loading>
        <RoyaleHome />
      </Loading>
    );
  const royale = path.match(/^\/royale\/play\/([1-3])\/(easy|medium|hard)$/);
  if (royale)
    return (
      <Loading>
        <RoyaleLocal key={path} foes={Number(royale[1])} level={royale[2] as 'easy' | 'medium' | 'hard'} />
      </Loading>
    );
  // Goat Royale's party mode is a party room now: an old link goes to wherever its code is.
  const royaleCode = path.match(/^\/royale\/((?:[A-Z]{2}){2,3})(?:\/tv)?$/);
  if (royaleCode) return <CodeForward key={path} code={royaleCode[1]!} back="/royale" />;
  if (path === '/rangriot')
    return (
      <Loading>
        <RiotHome />
      </Loading>
    );
  if (path === '/rangriot/play')
    return (
      <Loading>
        <RiotLocal />
      </Loading>
    );
  const riot = path.match(/^\/rangriot\/((?:[B-DF-HJ-NP-TV-XZ]{2}){2,3})(\/tv)?$/);
  // Party mode is a party room now: old links go to wherever their code is.
  if (riot) return <CodeForward key={path} code={riot[1]!} back="/rangriot" />;
  if (path === '/gambit')
    return (
      <Loading>
        <GambitHome />
      </Loading>
    );
  const gambitPlay = path.match(/^\/gambit\/play\/([a-z]+)$/);
  if (gambitPlay) {
    if (!gambitBot(gambitPlay[1]!)) return <NotFound text="There’s no coach by that name." back="/gambit" />;
    return (
      <Loading>
        <GambitPlay key={gambitPlay[1]} botId={gambitPlay[1]!} />
      </Loading>
    );
  }
  const gambitLesson = path.match(/^\/gambit\/lessons\/([a-z-]+)$/);
  if (gambitLesson) {
    return (
      <Loading>
        <GambitLesson key={gambitLesson[1]} id={gambitLesson[1]!} />
      </Loading>
    );
  }
  if (path === '/gambit/today')
    return (
      <Loading>
        <GambitDaily key={today()} />
      </Loading>
    );
  const gambitTrainer = path.match(/^\/gambit\/puzzles(?:\/([a-z0-9]+))?$/);
  if (gambitTrainer) {
    const theme = gambitTrainer[1] ?? null;
    if (theme && !gambitTheme(theme)) return <NotFound text="There’s no puzzle theme by that name." back="/gambit/puzzles" />;
    return (
      <Loading>
        <GambitTrainer key={theme ?? 'all'} theme={theme} />
      </Loading>
    );
  }
  if (path === '/gemnook')
    return (
      <Loading>
        <GemnookHome />
      </Loading>
    );
  const gemnook = path.match(/^\/gemnook\/([1-9]\d{0,5})$/);
  if (gemnook) {
    const n = Number(gemnook[1]);
    if (!gemnookLevel(n)) return <NotFound text="There’s no picture here." back="/gemnook" />;
    return (
      <Loading>
        <GemnookPlay key={n} n={n} />
      </Loading>
    );
  }
  if (path === '/sudoku')
    return (
      <Loading>
        <NinefoldHome />
      </Loading>
    );
  if (path === '/sudoku/today')
    return (
      <Loading>
        <NinefoldToday key={today()} />
      </Loading>
    );
  const ninefoldBoard = path.match(/^\/sudoku\/leaderboard(?:\/(furthest|level\/[1-9]\d{0,5}|daily\/\d{4}-\d{2}-\d{2}))?$/);
  if (ninefoldBoard) {
    const board = ninefoldBoard[1]?.replace('/', ':') ?? `daily:${today()}`;
    if (board !== 'furthest' && !ninefoldRound(board)) return <NotFound text="There’s no leaderboard here." back="/sudoku/leaderboard" />;
    return (
      <Loading>
        <NinefoldLeaderboard board={board} />
      </Loading>
    );
  }
  const ninefoldMode = path.match(/^\/sudoku\/(quick|classic)\/([a-z]+)$/);
  if (ninefoldMode) {
    const size = ninefoldMode[1] === 'quick' ? 'mini' : 'classic';
    const difficulty = ninefoldMode[2];
    if (!ninefoldDifficulty(size, difficulty)) return <NotFound text="There’s no puzzle here." back="/sudoku" />;
    return (
      <Loading>
        <NinefoldPlay key={`${size}:${difficulty}`} size={size} difficulty={difficulty} />
      </Loading>
    );
  }
  const ninefold = path.match(/^\/sudoku\/([1-9]\d{0,5})$/);
  if (ninefold) {
    const n = Number(ninefold[1]);
    if (!ninefoldLevel(n)) return <NotFound text="There’s no level here." back="/sudoku" />;
    return (
      <Loading>
        <NinefoldLevel key={n} n={n} />
      </Loading>
    );
  }
  if (path === '/wordwood')
    return (
      <Loading>
        <WordwoodHome />
      </Loading>
    );
  if (path === '/wordwood/today')
    return (
      <Loading>
        <WordwoodToday key={today()} />
      </Loading>
    );
  const wordwoodBoard = path.match(/^\/wordwood\/leaderboard(?:\/(furthest|level\/[1-9]\d{0,5}|daily\/\d{4}-\d{2}-\d{2}))?$/);
  if (wordwoodBoard) {
    const board = wordwoodBoard[1]?.replace('/', ':') ?? `daily:${today()}`;
    if (board !== 'furthest' && !wordwoodRound(board)) return <NotFound text="There’s no leaderboard here." back="/wordwood/leaderboard" />;
    return (
      <Loading>
        <WordwoodLeaderboard board={board} />
      </Loading>
    );
  }
  const wordwood = path.match(/^\/wordwood\/([1-9]\d{0,5})$/);
  if (wordwood) {
    const n = Number(wordwood[1]);
    if (!wordwoodLevel(n)) return <NotFound text="There’s no level here." back="/wordwood" />;
    return (
      <Loading>
        <WordwoodLevel key={n} n={n} />
      </Loading>
    );
  }
  if (path === '/weave')
    return (
      <Loading>
        <WeaveMap />
      </Loading>
    );
  const weaveBoard = path.match(/^\/weave\/leaderboard(?:\/(stars|score))?$/);
  if (weaveBoard)
    return (
      <Loading>
        <WeaveLeaderboard key={path} board={(weaveBoard[1] as 'stars' | 'score' | undefined) ?? 'level'} />
      </Loading>
    );
  const weave = path.match(/^\/weave\/([1-9]\d{0,5})$/);
  const weaveLevel = weave ? levelAt(Number(weave[1])) : null;
  if (weaveLevel)
    return (
      <Loading>
        <WeavePlay key={weaveLevel.n} n={weaveLevel.n} level={weaveLevel} />
      </Loading>
    );
  if (path === '/puppatch')
    return (
      <Loading>
        <PuppatchHome />
      </Loading>
    );
  const pupBoard = path.match(/^\/puppatch\/leaderboard(?:\/(best|today))?$/);
  if (pupBoard) return <ArcadeLeaderboardPage key="puppatch" game="puppatch" board={pupBoard[1] === 'today' ? 'today' : 'best'} />;
  const puppatch = path.match(/^\/puppatch\/([1-9]\d{0,5})$/);
  if (puppatch)
    return (
      <Loading>
        <PuppatchPlay key={path} level={Number(puppatch[1])} />
      </Loading>
    );
  if (path === '/conductor')
    return (
      <Loading>
        <ConductorMaps />
      </Loading>
    );
  const conductor = path.match(/^\/conductor\/([a-z]+)(\/leaderboard(?:\/(best|today))?)?$/);
  const railway = CONDUCTOR_MAPS.find((m) => m === conductor?.[1]);
  if (conductor && railway) {
    if (conductor[2]) return <ArcadeLeaderboardPage key={railway} game={conductorGame(railway)} board={conductor[3] === 'today' ? 'today' : 'best'} />;
    return (
      <Loading>
        <ConductorPlay key={railway} map={railway} />
      </Loading>
    );
  }
  const arcade = path.match(/^\/(dash|parry|slinger|tiles|buzzybee|turkeytrot)(\/leaderboard(?:\/(best|today))?)?$/);
  if (arcade) {
    const game = arcade[1] as ArcadeGame;
    if (arcade[2]) return <ArcadeLeaderboardPage key={game} game={game} board={arcade[3] === 'today' ? 'today' : 'best'} />;
    const Play = { dash: DashPlay, parry: ParryPlay, slinger: SlingerPlay, tiles: TilesPlay, buzzybee: BuzzyBeePlay, turkeytrot: TurkeyTrotPlay }[game as Exclude<ArcadeGame, 'weave' | 'puppatch' | `conductor-${string}`>];
    return (
      <Loading>
        <Play key={game} />
      </Loading>
    );
  }
  if (path === '/waddles/today') return <DailyWaddle />;
  if (path === '/waddles/leaderbird') return <LeaderboardPage board={`daily:${today()}`} />;
  if (path === '/waddles/leaderbird/furthest') return <LeaderboardPage board="furthest" />;
  const board = path.match(/^\/waddles\/leaderbird\/(level\/[1-9]\d{0,4}|daily\/\d{4}-\d{2}-\d{2})$/);
  if (board) return <LeaderboardPage board={board[1]!.replace('/', ':')} />;
  const level = path.match(/^\/waddles\/([1-9]\d{0,4})$/);
  if (level) return <LevelWaddle level={Number(level[1])} />;
  return <NotFound />;
}

function DailyWaddle() {
  const round = useMemo(() => dailyRound(), []);
  return <WaddlePlay key={round.key} round={round} />;
}

function LevelWaddle({ level }: { level: number }) {
  const round = useMemo(() => levelRound(level), [level]);
  // Levels open one at a time, by solving the one before.
  if (level > loadProgress().level) return <NotFound text={`Level ${level} isn’t open yet. Solve the levels before it first.`} back="/waddles" />;
  return <WaddlePlay key={round.key} round={round} />;
}

/** A game that's still loading its code. */
/** A path part as written, if it isn't valid percent-encoding. */
function safeDecode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

function Loading({ children }: { children: ReactNode }) {
  return <Suspense fallback={<p className="text-muted-foreground flex-1 py-10 text-center">Loading…</p>}>{children}</Suspense>;
}

function NotFound({ text = 'There’s no page here.', back = '/' }: { text?: string; back?: string }) {
  return (
    <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
      <p className="text-lg">{text}</p>
      <ButtonLink href={back}>Back</ButtonLink>
      <Link href="/" className="text-muted-foreground text-sm underline">
        All games
      </Link>
    </Container>
  );
}
