/**
 * Every game in the app, as the page shows it. To add one: give it an id and a game type in
 * shared/games.ts, make src/games/<slug>/, give it a page, add it here, and add its
 * routes in src/App.tsx.
 */
import type { ComponentType } from 'react';
import { ClipboardList, Dices, Gamepad2, MessagesSquare, PartyPopper, Puzzle, Swords, type LucideIcon } from 'lucide-react';
import { GAME_IDS, type GameId, type GameType } from '../../shared/games';
import { today } from '../../shared/boards';
import { loadProgress as waddleProgress } from './waddle/storage';
import { loadDay as birdleDay } from './birdle/storage';
import { BirdleIcon } from './birdle/Bird';
import { ChessIcon } from './chess/ChessIcon';
import { DashIcon } from './dash/Sprites';
import { MafiaIcon } from './mafia/MafiaIcon';
import { MakiIcon } from './maki/Sushi';
import { OrbitIcon } from './orbit/OrbitIcon';
import { HeistIcon } from './heist/art';
import { CrownsIcon } from './crowns/art';
import { MahjongIcon } from './mahjong/MahjongIcon';
import { RoyaleIcon } from './royale/art';
import { RangRiotIcon } from './rangriot/art';
import { Connect4Icon } from './connect4/Connect4Icon';
import { FillerIcon } from './filler/FillerIcon';
import { DotsIcon } from './dots/DotsIcon';
import { PenPalsIcon } from './penpals/art';
import { SkyfleetIcon } from './skyfleet/SkyfleetIcon';
import { TidepoolIcon } from './tidepool/TidepoolIcon';
import { ParryIcon } from './parry/ParryIcon';
import { RoundsIcon } from './rounds/art';
import { RunesIcon } from './runes/art';
import { SumoIcon } from './sumo/SumoIcon';
import { SlingerIcon } from './slinger/SlingerIcon';
import { TackIcon } from './tack/TackIcon';
import { TilesIcon } from './tiles/TilesIcon';
import { WeaveIcon } from './weave/Art';
import { UndertowIcon } from './undertow/art';
import { TunedIcon } from './tuned/art';
import { QuestIcon } from './quest/art';
import { QuipsIcon } from './quips/art';
import { ConArtistsIcon } from './conartists/art';
import { WaddleIcon } from './waddle/WaddleIcon';
import { QuestionsIcon } from './questions/art';
import { TwentyIcon } from './twenty/art';
import { EmberIcon } from './ember/art';
import { ChaliceIcon } from './chalice/art';
import { GambitIcon } from './gambit/art';
import { PulseIcon } from './pulse/art';
import { StarsliceIcon } from './starslice/art';
import { BuzzyBeeIcon } from './buzzybee/BuzzyBeeIcon';
import { BeaconIcon } from './beacon/art';
import { GatecrashIcon } from './gatecrash/art';
import { NightShiftIcon } from './nightshift/art';
import { PuppatchIcon } from './puppatch/art';
import { TurkeyTrotIcon } from './turkeytrot/TurkeyTrotIcon';
import { ConductorIcon } from './conductor/ConductorIcon';
import { BannerfallIcon } from './bannerfall/art';
import { SolnoxIcon } from './solnox/art';
import { LowstarIcon } from './lowstar/art';
import { GemnookIcon } from './gemnook/art';
import { WordwoodIcon } from './wordwood/art';
import { NinefoldIcon } from './ninefold/art';
import { SkullKingIcon } from './skullking/art';
import type { Players } from './players';

export interface Game {
  /** The name its code and API use (shared/games.ts): `/api/<id>/…`. */
  id: GameId;
  /** Its address: `/<slug>`. The same as `id`, except Waddles and Sudoku. */
  slug: string;
  name: string;
  tagline: string;
  /** A few words for its tile on the front page, under the name. */
  hook: string;
  Icon: ComponentType<{ className?: string }>;
  /**
   * How many can play at once, and whether computer players can join a real game (as
   * opponents or crewmates; practice against them doesn't count). `min` is 1 when one
   * person can play against or with the computer. The front page shows it on the
   * game's card, and lists each type's games by `max` (src/games/players.ts).
   */
  players: Players;
  /**
   * The game's own look on its pages: a `data-theme` name, styled in src/styles.css
   * (`:root[data-theme='…']`), and the phone's browser-bar color to go with it (the
   * theme's --brand). Leave it out and the game wears the app's carnival look.
   */
  theme?: { name: string; color: string };
  /**
   * A puzzle everyone gets each day, for the front page's "Today": where it is, what to
   * call it, and whether this person has finished today's (read from the game's own
   * storage; a game whose storage isn't already in the main bundle loads it here lazily).
   */
  daily?: Daily;
}

export interface Daily {
  label: string;
  href: string;
  done: () => Promise<boolean>;
}

/** Each game type's icon on the front page (lucide.dev). */
export const TYPE_ICONS: Record<GameType, LucideIcon> = {
  puzzle: Puzzle,
  arcade: Gamepad2,
  'turn-based': Dices,
  brawl: Swords,
  party: PartyPopper,
  talk: MessagesSquare,
  scores: ClipboardList,
};

/** The app's own look, for the games list and any game without a theme of its own. */
export const CARNIVAL = { name: 'carnival', color: '#b3122e' };

/** Which look a page wears: the game whose pages these are, or the carnival. */
export function themeFor(path: string): { name: string; color: string } {
  const slug = path.split('/')[1];
  return GAMES.find((g) => g.slug === slug)?.theme ?? CARNIVAL;
}

/** What the page shows of each game. Every game in shared/games.ts has to be here. */
const PAGES: Record<GameId, Omit<Game, 'id'>> = {
  waddle: {
    slug: 'waddles',
    daily: {
      label: 'Today’s puzzle',
      href: '/waddles/today',
      done: async () => waddleProgress().best[`daily:${today()}`] !== undefined,
    },
    name: 'Waddles',
    hook: 'Penguin logic puzzle',
    tagline: 'A logic puzzle: one penguin per row, column and color of ice.',
    Icon: WaddleIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'polar', color: '#0b4f6c' },
  },
  birdle: {
    slug: 'birdle',
    daily: {
      label: 'Today’s word',
      href: '/birdle/today',
      done: async () => birdleDay(today()).result !== 'playing',
    },
    name: 'Birdle',
    hook: 'Daily five-letter word',
    tagline: 'A word game: hatch the hidden five-letter word in six tries.',
    Icon: BirdleIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'meadow', color: '#2e6b34' },
  },
  maki: {
    slug: 'maki',
    daily: {
      label: 'Today’s rush',
      href: '/maki/today',
      done: () => import('./maki/storage').then((m) => m.loadProgress().best[`daily:${today()}`] !== undefined),
    },
    name: 'Maki Loop',
    hook: 'Sushi sorting puzzle',
    tagline: 'A sorting puzzle: send sushi round the belt until every bento box holds one kind.',
    Icon: MakiIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'kaiten', color: '#1d3557' },
  },
  rounds: {
    slug: 'rounds',
    name: 'Rounds',
    hook: 'ER calls, case by case',
    tagline: 'Swipe through medical emergencies one call at a time, then learn why each call was right or wrong.',
    Icon: RoundsIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'ward', color: '#145c74' },
  },
  dash: {
    slug: 'dash',
    name: 'Dungeon Dash',
    hook: 'How deep can you go?',
    tagline: 'A quick dungeon crawl: fight your way down, floor after floor. How deep can you go?',
    Icon: DashIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'dungeon', color: '#3a3631' },
  },
  parry: {
    slug: 'parry',
    name: 'Parry',
    hook: 'Block every hit in time',
    tagline: 'Block every attack right on time. It only gets faster.',
    Icon: ParryIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'arena', color: '#27324d' },
  },
  slinger: {
    slug: 'slinger',
    name: 'Spell Slinger',
    hook: 'Draw runes, blast waves',
    tagline: 'Draw runes to blast the creatures marching at you, wave after wave.',
    Icon: SlingerIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'arcane', color: '#5b2a86' },
  },
  tiles: {
    slug: 'tiles',
    name: 'Tiles',
    hook: 'Tap the dark keys',
    tagline: 'Tap the dark piano keys as they scroll down. They keep getting faster.',
    Icon: TilesIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'recital', color: '#1d1a2b' },
  },
  weave: {
    slug: 'weave',
    name: 'Spellweave',
    hook: 'Match gems, cast spells',
    tagline: 'Match gems to cast spells, level by level along a map. Bigger matches make charged gems.',
    Icon: WeaveIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'grimoire', color: '#1e5b45' },
  },
  chess: {
    slug: 'chess',
    name: 'Chess',
    hook: 'Computer, friend or online',
    tagline: 'Play the computer, a friend on this phone, or anyone online, with a clock or without.',
    Icon: ChessIcon,
    players: { min: 1, max: 2, computer: true },
    theme: { name: 'club', color: '#1c1a17' },
  },
  mafia: {
    slug: 'mafia',
    name: 'Mafia',
    hook: 'Find the killers first',
    tagline: 'The party game of lies: find the killers before they find you. 4 to 20 players, each on their phone.',
    Icon: MafiaIcon,
    players: { min: 4, max: 20 },
    theme: { name: 'noir', color: '#3f0a14' },
  },
  undertow: {
    slug: 'undertow',
    name: 'Undertow',
    hook: 'Find the fake divers',
    tagline: 'Divers fix a deep-sea station. Some of them aren’t divers. 4 to 12 players, each on their phone.',
    Icon: UndertowIcon,
    players: { min: 4, max: 12 },
    theme: { name: 'abyss', color: '#06263d' },
  },
  tuned: {
    slug: 'tuned',
    name: 'Tuned In',
    hook: 'Tune in to each other',
    tagline: 'A space radio party game: one clue, a hidden signal, and everyone tunes their own dial. 2 to 16 players, each on their phone.',
    Icon: TunedIcon,
    players: { min: 2, max: 16 },
    theme: { name: 'tuned', color: '#16123f' },
  },
  quips: {
    slug: 'quips',
    name: 'Clash of Quips',
    hook: 'A medieval duel of wits',
    tagline: 'Two players answer the same prompt, and everyone else votes for the better answer. 3 to 16 players, in a Webecke Party.',
    Icon: QuipsIcon,
    players: { min: 3, max: 16 },
    theme: { name: 'quips', color: '#4a2a7a' },
  },
  conartists: {
    slug: 'conartists',
    name: 'Con Artists',
    hook: 'Draw the art, fake the prompt',
    tagline: 'Draw art for ridiculous patrons, then bluff about what they really asked for. 3 to 8 players, in a Webecke Party.',
    Icon: ConArtistsIcon,
    players: { min: 3, max: 8 },
    theme: { name: 'conartists', color: '#6e1a2b' },
  },
  quest: {
    slug: 'quest',
    name: 'Webecke Quest',
    hook: 'Win all the marbles',
    tagline: 'A board game on the TV with a minigame every round: collect marbles, buy Boxes, and the most Boxes wins. Up to 8 pieces, solo or in teams, in a Webecke Party.',
    Icon: QuestIcon,
    players: { min: 2, max: 24 },
    theme: { name: 'quest', color: '#1e3a5f' },
  },
  tack: {
    slug: 'tack',
    name: 'Tack',
    hook: 'Tic-tac-toe, and ultimate',
    tagline: 'Tic-tac-toe and ultimate tic-tac-toe: play the computer, a friend, or anyone online.',
    Icon: TackIcon,
    players: { min: 1, max: 2, computer: true },
    theme: { name: 'chalkboard', color: '#5e4029' },
  },
  runes: {
    slug: 'runes',
    name: 'Rune Duel',
    hook: 'Bluff, block and blast',
    tagline: 'Wizards cast at once: bluff, block and blast. Duel one rival or brawl with four, online or on one phone.',
    Icon: RunesIcon,
    players: { min: 1, max: 4, computer: true },
    theme: { name: 'sanctum', color: '#3a1608' },
  },
  sumo: {
    slug: 'sumo',
    name: 'Goat Sumo',
    hook: 'Shove them out the ring',
    tagline: 'Two goats, one ring, one phone between you. Wind up, charge, shove them out.',
    Icon: SumoIcon,
    players: { min: 1, max: 2, computer: true },
    theme: { name: 'dohyo', color: '#7a3b1e' },
  },
  orbit: {
    slug: 'orbit',
    name: 'Orbit Artillery',
    hook: 'Bend shots round planets',
    tagline: 'Aim in secret, fire together, and bend your shots round the planets. 2 to 4 gunners.',
    Icon: OrbitIcon,
    players: { min: 1, max: 4, computer: true },
    theme: { name: 'cosmos', color: '#0b1030' },
  },
  tidepool: {
    slug: 'tidepool',
    name: 'Tidepool',
    hook: 'Shove shells into the sea',
    tagline: 'Line up your shells and shove the other side’s into the sea. 2 players.',
    Icon: TidepoolIcon,
    players: { min: 1, max: 2, computer: true },
    theme: { name: 'tidepool', color: '#0f5e5b' },
  },
  skyfleet: {
    slug: 'skyfleet',
    name: 'Skyfleet',
    hook: 'Airships in the fog',
    tagline: 'Airships hunting each other through fog and cloud. 2 captains, a turn whenever you like.',
    Icon: SkyfleetIcon,
    players: { min: 1, max: 2, computer: true },
    theme: { name: 'aether', color: '#2c3f73' },
  },
  heist: {
    slug: 'heist',
    name: 'Heist Night',
    hook: 'Crack the vault together',
    tagline: 'A crew of thieves, each seeing a different part of the plan. Crack the vault together.',
    Icon: HeistIcon,
    players: { min: 1, max: 4, computer: true },
    theme: { name: 'gallery', color: '#1b1714' },
  },
  crowns: {
    slug: 'crowns',
    name: 'Four Crowns',
    hook: 'Secret orders, all at once',
    tagline: 'Kingdoms write their orders in secret, then march all at once. Hold the most crowns.',
    Icon: CrownsIcon,
    players: { min: 1, max: 4, computer: true },
    theme: { name: 'heraldry', color: '#5a1530' },
  },
  mahjong: {
    slug: 'mahjong',
    name: 'Mahjong',
    hook: 'Four winds, one table',
    tagline: 'Hong Kong Mahjong for four: draw, throw, claim, and race to four sets and a pair. Friends online, computers fill the seats.',
    Icon: MahjongIcon,
    players: { min: 1, max: 4, computer: true },
    theme: { name: 'jade', color: '#0e4f3a' },
  },
  connect4: {
    slug: 'connect4',
    name: 'Connect 4',
    hook: 'Line up four in a row',
    tagline: 'Drop discs and be first to line up four. 2 players, a move whenever you like.',
    Icon: Connect4Icon,
    players: { min: 1, max: 2, computer: true },
    theme: { name: 'connect4', color: '#1d3fae' },
  },
  filler: {
    slug: 'filler',
    name: 'Filler',
    hook: 'Spread your color',
    tagline: 'Pick a color, flood outward from your corner, and own more of the board. 2 players.',
    Icon: FillerIcon,
    players: { min: 1, max: 2, computer: true },
    theme: { name: 'filler', color: '#3b2a63' },
  },
  dots: {
    slug: 'dots',
    name: 'Dots and Boxes',
    hook: 'Close a box, go again',
    tagline: 'Draw a line, close a box, go again. Own the most boxes. 2 players.',
    Icon: DotsIcon,
    players: { min: 1, max: 2, computer: true },
    theme: { name: 'dots', color: '#1f4e5f' },
  },
  penpals: {
    slug: 'penpals',
    name: 'Pen Pals',
    hook: 'Draw for each other',
    tagline: 'Draw a word, they guess it, then swap. Keep every drawing in a sketchbook for two.',
    Icon: PenPalsIcon,
    players: { min: 2, max: 2 },
    theme: { name: 'penpals', color: '#2f4f75' },
  },
  royale: {
    slug: 'royale',
    name: 'Goat Royale',
    hook: 'TV brawl, phones as pads',
    tagline: 'A live brawl on a floating island: the TV shows it, your phones are the controllers.',
    Icon: RoyaleIcon,
    players: { min: 1, max: 4, computer: true },
    theme: { name: 'skyland', color: '#2f80c9' },
  },
  rangriot: {
    slug: 'rangriot',
    name: 'Rang Riot',
    hook: 'Boomerangs, portals, chaos',
    tagline: 'A boomerang brawl for up to six in big arenas with portals: on one screen, or a TV with phones as controllers.',
    Icon: RangRiotIcon,
    players: { min: 1, max: 6, computer: true },
    theme: { name: 'riot', color: '#0f4c5c' },
  },
  questions: {
    slug: 'questions',
    name: '36 Questions',
    hook: 'Questions that go deeper',
    tagline: 'Take turns asking questions that go a little deeper each round. Pick a pack, or make your own deck.',
    Icon: QuestionsIcon,
    players: { min: 2, max: 2 },
    theme: { name: 'fireside', color: '#8e2c48' },
  },
  twenty: {
    slug: 'twenty',
    name: '20 Questions',
    hook: 'Guess what I’m thinking',
    tagline: 'Think of something; everyone else has twenty yes-or-no questions to guess it. Or try to stump the phone.',
    Icon: TwentyIcon,
    players: { min: 1, max: 8 },
    theme: { name: 'mystery', color: '#233a5e' },
  },
  ember: {
    slug: 'ember',
    name: 'Emberwild',
    hook: 'Grow a tribe into cities',
    tagline: 'Explore a wild map, grow villages into cities, learn new skills and beat the rival tribes.',
    Icon: EmberIcon,
    players: { min: 1, max: 1, computer: true },
    theme: { name: 'embers', color: '#3a2a20' },
  },
  chalice: {
    slug: 'chalice',
    name: 'Chalice',
    hook: 'Real chess in more dimensions',
    tagline: 'Real chess in 3, 4 or 5 dimensions, starting from 1907’s Raumschach: boards inside boards.',
    Icon: ChaliceIcon,
    players: { min: 1, max: 2, computer: true },
    theme: { name: 'chalice', color: '#3b1f4a' },
  },
  gambit: {
    slug: 'gambit',
    daily: {
      label: 'Today’s chess puzzle',
      href: '/gambit/today',
      done: () => import('./gambit/storage').then((m) => m.loadSave().days.includes(today())),
    },
    name: 'Gambit Grove',
    hook: 'Chess coaches that teach',
    tagline: 'Play chess against six woodland coaches who explain every move: what was good, what slipped and what was better. Lessons on tactics and plans, a puzzle trainer and a puzzle a day.',
    Icon: GambitIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'grove', color: '#4a2f1b' },
  },
  pulse: {
    slug: 'pulse',
    name: 'Pulse',
    hook: 'Tap to the beat',
    tagline: 'A rhythm game: tap the ring of pads as the notes fly out to the beat. Three songs, four levels each.',
    Icon: PulseIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'neon', color: '#120e24' },
  },
  starslice: {
    slug: 'starslice',
    name: 'Star Slice',
    hook: 'Slice stars, skip rocks',
    tagline: 'Slice the stars as they fly up into the night sky, and leave the grumpy rocks alone. Levels keep coming.',
    Icon: StarsliceIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'nightsky', color: '#1a1458' },
  },
  buzzybee: {
    slug: 'buzzybee',
    name: 'Buzzy Bee',
    hook: 'Flap between the trees',
    tagline: 'Tap to flap a chubby little bee between flowery tree trunks. How far can she buzz?',
    Icon: BuzzyBeeIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'honey', color: '#b8741a' },
  },
  beacon: {
    slug: 'beacon',
    name: 'Beacon',
    hook: 'Lighthouse vs the storm',
    tagline: 'A lighthouse in a storm shoots down the shades that come for it. Pick lenses, abilities and augments that fight beside it, play a campaign whose levels keep coming or go Endless, and spend your sparks between runs.',
    Icon: BeaconIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'beacon', color: '#0c1d2e' },
  },
  gatecrash: {
    slug: 'gatecrash',
    name: 'Gatecrash',
    hook: 'Grow an army, crash gates',
    tagline: 'March a band of archers down the road, pick the gates that make it bigger, and crash through the Gatekeeper. Levels keep coming, with upgrades between runs.',
    Icon: GatecrashIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'banner', color: '#2563c9' },
  },
  nightshift: {
    slug: 'nightshift',
    name: 'Night Shift',
    hook: 'Elevator heist, tower by tower',
    tagline: 'A fox burglar works down a tower by elevator, grabbing blueprints and dodging watchbots. Every tower is new, and taller than the last.',
    Icon: NightShiftIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'nightshift', color: '#23306b' },
  },
  puppatch: {
    slug: 'puppatch',
    name: 'Puppy Patch',
    hook: 'Merge pups, guard the doghouse',
    tagline: 'Baby puppies guard backyard meadows, one short level at a time. Merge matching pups, rescue friends from locked baskets, and keep the pests off the Cozy Doghouse.',
    Icon: PuppatchIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'puppatch', color: '#c4843a' },
  },
  turkeytrot: {
    slug: 'turkeytrot',
    name: 'Turkey Trot',
    hook: 'Run, Fred, run!',
    tagline: 'Fred the turkey runs across the farm. Jump the hay bales, fences and pumpkins, dodge the hawks, and see how far he gets.',
    Icon: TurkeyTrotIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'harvest', color: '#a8461f' },
  },
  conductor: {
    slug: 'conductor',
    name: 'Conductor',
    hook: 'Stop the trains, skip the crash',
    tagline: 'Train tracks crossing every which way. Tap a train to stop it, swipe to speed it up, and get as many across as you can without a crash. Five maps, with bridges, tunnels and a spiral.',
    Icon: ConductorIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'railway', color: '#1d6b45' },
  },
  bannerfall: {
    slug: 'bannerfall',
    name: 'Bannerfall',
    hook: 'Knights storm the enemy keep',
    tagline: 'Two keeps and a river between. Build a deck of squires, knights and rams, send each over the bridge nearest where you drop it, give one troop an order and bring down the towers, then the banner: a campaign, the computer, friends on one device, or online.',
    Icon: BannerfallIcon,
    players: { min: 1, max: 4, computer: true },
    theme: { name: 'bannerfall', color: '#2f4f8f' },
  },
  solnox: {
    slug: 'solnox',
    name: 'Sol & Nox',
    hook: 'Day and night, side by side',
    tagline: 'A platformer for pairs: Sol walks through sunlight, Nox through shadow. Get both to their doors, on your phone or a keyboard, or in teams online on the same map.',
    Icon: SolnoxIcon,
    players: { min: 2, max: 8 },
    theme: { name: 'solnox', color: '#1b2050' },
  },
  lowstar: {
    slug: 'lowstar',
    name: 'Lowstar',
    hook: 'Climb a tower of floors',
    tagline: 'Summon a squad of star-blessed heroes and climb a tower whose floors keep coming, in turn-based fights. Even the 1-star heroes nobody wants can become legends.',
    Icon: LowstarIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'starwell', color: '#a3245f' },
  },
  gemnook: {
    slug: 'gemnook',
    name: 'Gem Nook',
    hook: 'Sort gems by color',
    tagline: 'Sort the gems into the matching colors.',
    Icon: GemnookIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'gemnook', color: '#3b2458' },
  },
  wordwood: {
    slug: 'wordwood',
    daily: {
      label: 'Today’s search',
      href: '/wordwood/today',
      done: () => import('./wordwood/storage').then((m) => m.loadProgress().best[`daily:${today()}`] !== undefined),
    },
    name: 'Wordwood',
    hook: 'Word search that grows',
    tagline: 'A word search, level by level: bigger grids, more words, longer words, and new ways for them to hide.',
    Icon: WordwoodIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'wordwood', color: '#1f5c4c' },
  },
  ninefold: {
    slug: 'sudoku',
    daily: {
      label: 'Today’s puzzle',
      href: '/sudoku/today',
      done: () => import('./ninefold/storage').then((m) => m.loadProgress().best[`daily:${today()}`] !== undefined),
    },
    name: 'Sudoku',
    hook: 'Quick or classic, new every day',
    tagline: 'Made fresh every time: quick 6×6 minis, classic 9×9s from easy to expert, endless levels and a puzzle a day. Notes, hints and a mistake limit you can turn off.',
    Icon: NinefoldIcon,
    players: { min: 1, max: 1 },
    theme: { name: 'ninefold', color: '#2549b8' },
  },
  skullking: {
    slug: 'skullking',
    name: 'Skull King',
    hook: 'Score the card game',
    tagline: 'Keep score for Skull King at the table: enter bids and tricks, tap in the bonuses, and everyone can watch the score.',
    Icon: SkullKingIcon,
    players: { min: 2, max: 12 },
    theme: { name: 'skullking', color: '#14505c' },
  },
};

/** Every game, in the order shared/games.ts lists them. */
export const GAMES: Game[] = GAME_IDS.map((id) => ({ id, ...PAGES[id] }));

/** One game, by its id. */
export const gameOf = (id: GameId): Game => ({ id, ...PAGES[id] });
