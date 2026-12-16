/**
 * Emberwild's pieces (no React): the land, what grows on it, what can be built, the
 * units, the techs, the tribes and what a city gets as it grows.
 */

export type Terrain = 'field' | 'forest' | 'hill' | 'mountain' | 'shallow' | 'deep';
export type Resource = 'fruit' | 'crop' | 'game' | 'ore' | 'fish';
export type Build = 'gather' | 'hunt' | 'fish' | 'farm' | 'mine' | 'lumber' | 'market' | 'shrine';
export type UnitKind = 'spear' | 'bow' | 'rider' | 'warden' | 'blade' | 'trebuchet' | 'lancer';
export type TechId =
  | 'hunting'
  | 'riding'
  | 'fishing'
  | 'climbing'
  | 'archery'
  | 'forestry'
  | 'shields'
  | 'commerce'
  | 'sailing'
  | 'farming'
  | 'mining'
  | 'lore'
  | 'engineering'
  | 'chivalry'
  | 'navigation'
  | 'smithing';

export const isWater = (t: Terrain) => t === 'shallow' || t === 'deep';

export const TERRAIN: Record<Terrain, { name: string; /** Defense ×, for a unit standing on it. */ defense: number }> = {
  field: { name: 'Field', defense: 1 },
  forest: { name: 'Forest', defense: 1.5 },
  hill: { name: 'Hill', defense: 1.5 },
  mountain: { name: 'Mountain', defense: 2 },
  shallow: { name: 'Shallows', defense: 1 },
  deep: { name: 'Open sea', defense: 1 },
};

export const RESOURCE: Record<Resource, { name: string; on: Terrain }> = {
  fruit: { name: 'Wild berries', on: 'field' },
  crop: { name: 'Wild grain', on: 'field' },
  game: { name: 'Deer', on: 'forest' },
  ore: { name: 'Ore', on: 'hill' },
  fish: { name: 'Fish', on: 'shallow' },
};

export interface BuildInfo {
  name: string;
  /** What the button says. */
  verb: string;
  cost: number;
  /** People it adds to the city whose land it's on. */
  pop: number;
  tech: TechId | null;
  /** The resource it uses up, or the bare land it goes on. */
  on: { res: Resource } | { terrain: Terrain[] };
  /** Points it adds to the score, beyond the people. */
  score?: number;
  /** Stars it adds to the city's income each turn. */
  income?: number;
}

export const BUILDS: Record<Build, BuildInfo> = {
  gather: { name: 'Berries picked', verb: 'Pick berries', cost: 2, pop: 1, tech: null, on: { res: 'fruit' } },
  hunt: { name: 'Hunted', verb: 'Hunt', cost: 2, pop: 1, tech: 'hunting', on: { res: 'game' } },
  fish: { name: 'Fished', verb: 'Fish', cost: 2, pop: 1, tech: 'fishing', on: { res: 'fish' } },
  farm: { name: 'Farm', verb: 'Build a farm', cost: 5, pop: 2, tech: 'farming', on: { res: 'crop' } },
  mine: { name: 'Mine', verb: 'Dig a mine', cost: 5, pop: 2, tech: 'mining', on: { res: 'ore' } },
  lumber: { name: 'Lumber camp', verb: 'Build a lumber camp', cost: 3, pop: 1, tech: 'forestry', on: { terrain: ['forest'] } },
  market: { name: 'Market', verb: 'Build a market', cost: 6, pop: 0, tech: 'commerce', on: { terrain: ['field'] }, income: 1 },
  shrine: { name: 'Shrine', verb: 'Raise a shrine', cost: 8, pop: 0, tech: 'lore', on: { terrain: ['field', 'hill', 'mountain', 'forest'] }, score: 150 },
};
export const BUILD_ORDER: Build[] = ['gather', 'hunt', 'fish', 'farm', 'mine', 'lumber', 'market', 'shrine'];

export interface UnitInfo {
  name: string;
  cost: number;
  hp: number;
  attack: number;
  defense: number;
  move: number;
  range: number;
  tech: TechId | null;
  /** Can't move and attack in the same turn. */
  heavy?: boolean;
  blurb: string;
}

export const UNITS: Record<UnitKind, UnitInfo> = {
  spear: { name: 'Spear', cost: 2, hp: 10, attack: 2, defense: 2, move: 1, range: 1, tech: null, blurb: 'Cheap and steady. Your first fighters.' },
  bow: { name: 'Bow', cost: 3, hp: 10, attack: 2, defense: 1, move: 1, range: 2, tech: 'archery', blurb: 'Shoots two tiles away; nothing close can hit back.' },
  rider: { name: 'Rider', cost: 3, hp: 10, attack: 2, defense: 1, move: 2, range: 1, tech: 'riding', blurb: 'Moves two tiles. Good for grabbing villages.' },
  warden: { name: 'Warden', cost: 3, hp: 15, attack: 1, defense: 3, move: 1, range: 1, tech: 'shields', blurb: 'A wall of shields. Park one in a city.' },
  blade: { name: 'Blade', cost: 5, hp: 15, attack: 3, defense: 3, move: 1, range: 1, tech: 'smithing', blurb: 'Strong at everything, slow at nothing.' },
  trebuchet: { name: 'Trebuchet', cost: 8, hp: 10, attack: 4, defense: 0, move: 1, range: 3, tech: 'engineering', heavy: true, blurb: 'Hits hard from three tiles. Moves or shoots, not both.' },
  lancer: { name: 'Lancer', cost: 8, hp: 15, attack: 3.5, defense: 1, move: 3, range: 1, tech: 'chivalry', blurb: 'Fast and fierce. Breaks a line in one charge.' },
};
export const UNIT_ORDER: UnitKind[] = ['spear', 'bow', 'rider', 'warden', 'blade', 'trebuchet', 'lancer'];

/** A unit on water fights as a raft (Sailing) or a longship (Navigation). */
export const RAFT = { name: 'Raft', attack: 1, defense: 1, move: 2, range: 1 };
export const LONGSHIP = { name: 'Longship', attack: 2, defense: 2, move: 3, range: 2 };

export interface TechInfo {
  name: string;
  tier: 1 | 2 | 3;
  needs: TechId | null;
  /** What it lets you do, in a few words. */
  gives: string;
}

export const TECHS: Record<TechId, TechInfo> = {
  hunting: { name: 'Hunting', tier: 1, needs: null, gives: 'Hunt deer in the forest' },
  riding: { name: 'Riding', tier: 1, needs: null, gives: 'Train Riders' },
  fishing: { name: 'Fishing', tier: 1, needs: null, gives: 'Fish the shallows' },
  climbing: { name: 'Climbing', tier: 1, needs: null, gives: 'Cross mountains' },
  archery: { name: 'Archery', tier: 2, needs: 'hunting', gives: 'Train Bows' },
  forestry: { name: 'Forestry', tier: 2, needs: 'hunting', gives: 'Build lumber camps' },
  shields: { name: 'Shields', tier: 2, needs: 'riding', gives: 'Train Wardens' },
  commerce: { name: 'Commerce', tier: 2, needs: 'riding', gives: 'Build markets (+1 star a turn)' },
  sailing: { name: 'Sailing', tier: 2, needs: 'fishing', gives: 'Sail the shallows by raft' },
  farming: { name: 'Farming', tier: 2, needs: 'fishing', gives: 'Farm wild grain' },
  mining: { name: 'Mining', tier: 2, needs: 'climbing', gives: 'Mine ore in the hills' },
  lore: { name: 'Lore', tier: 2, needs: 'climbing', gives: 'Raise shrines (score)' },
  engineering: { name: 'Engineering', tier: 3, needs: 'archery', gives: 'Train Trebuchets' },
  chivalry: { name: 'Chivalry', tier: 3, needs: 'shields', gives: 'Train Lancers' },
  navigation: { name: 'Navigation', tier: 3, needs: 'sailing', gives: 'Cross open sea by longship' },
  smithing: { name: 'Smithing', tier: 3, needs: 'mining', gives: 'Train Blades' },
};
export const TECH_ORDER = Object.keys(TECHS) as TechId[];

export interface TribeInfo {
  name: string;
  /** Their banner, roofs and borders. */
  color: string;
  /** A darker shade, for outlines. */
  dark: string;
  /** The tech they start with. */
  starts: TechId;
  blurb: string;
  cities: string[];
}

export const TRIBES: TribeInfo[] = [
  {
    name: 'Sunhold',
    color: '#e3a72f',
    dark: '#8a5c0c',
    starts: 'riding',
    blurb: 'Plains riders. Start with Riding.',
    cities: ['Sunhold', 'Goldmere', 'Brightford', 'Haymark', 'Dawnreach', 'Lark Hill', 'Amberwell', 'Corngate', 'Saffron', 'Highsun', 'Wheatley', 'Glimmer'],
  },
  {
    name: 'Mossfolk',
    color: '#3f9b5a',
    dark: '#1d5a31',
    starts: 'hunting',
    blurb: 'Forest hunters. Start with Hunting.',
    cities: ['Mossden', 'Fernhollow', 'Oakshade', 'Bramble', 'Thornwick', 'Greenroot', 'Willowby', 'Cedar Rest', 'Hollowell', 'Ivyreach', 'Pinecross', 'Bracken'],
  },
  {
    name: 'Tidekin',
    color: '#2f7fc4',
    dark: '#164a7a',
    starts: 'fishing',
    blurb: 'Shore fishers. Start with Fishing.',
    cities: ['Tidewater', 'Saltmarsh', 'Gullhaven', 'Shellcove', 'Driftmoor', 'Brine', 'Pearlstrand', 'Seaholm', 'Kelpton', 'Mistport', 'Wavecrest', 'Sandbar'],
  },
  {
    name: 'Ashborn',
    color: '#c8443b',
    dark: '#7a1f19',
    starts: 'climbing',
    blurb: 'Mountain folk. Start with Climbing.',
    cities: ['Ashpeak', 'Cinderfall', 'Emberhold', 'Slagrock', 'Flint', 'Coalridge', 'Scorch', 'Basalt', 'Kilnmoor', 'Redcrag', 'Soot', 'Pyreholm'],
  },
];

/** The two things a city may pick from when it reaches a level (5 and up: the last pair). */
export type Reward = 'workshop' | 'stash' | 'walls' | 'recruit' | 'borders' | 'market' | 'champion' | 'park';
export const REWARDS: Reward[][] = [
  ['workshop', 'stash'], // level 2
  ['walls', 'recruit'], // level 3
  ['borders', 'market'], // level 4
  ['champion', 'park'], // level 5 and up
];
export const rewardsFor = (level: number): Reward[] => REWARDS[Math.min(level, 5) - 2]!;

export const REWARD: Record<Reward, { name: string; text: string }> = {
  workshop: { name: 'Workshop', text: '+1 star every turn' },
  stash: { name: 'Stash', text: '+5 stars now' },
  walls: { name: 'Walls', text: 'Units in the city defend much better' },
  recruit: { name: 'Recruit', text: 'A free Warden (or Spear)' },
  borders: { name: 'Wider borders', text: 'The city claims land two tiles out' },
  market: { name: 'Bazaar', text: '+2 stars every turn' },
  champion: { name: 'Champion', text: 'A free veteran fighter' },
  park: { name: 'Gardens', text: '+250 score' },
};

export type Level = 'easy' | 'normal' | 'hard';
export const LEVELS: Level[] = ['easy', 'normal', 'hard'];
export const LEVEL_INFO: Record<Level, { name: string; blurb: string; /** Extra stars a turn for each computer tribe. */ bonus: number; start: number }> = {
  easy: { name: 'Easy', blurb: 'The computer tribes take it slow.', bonus: 0, start: 3 },
  normal: { name: 'Normal', blurb: 'A fair fight.', bonus: 0, start: 5 },
  hard: { name: 'Hard', blurb: 'They grow faster and fight harder.', bonus: 2, start: 7 },
};

/** Turns in a game before the score decides it. */
export const TURN_LIMIT = 30;
