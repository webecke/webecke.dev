/**
 * Lowstar's world: the six elements, the hero roles, every hero you can summon, and the
 * tower's monsters and bosses. All names and characters are Lowstar's own. No React.
 */

export const ELEMENTS = ['ember', 'tide', 'spark', 'gale', 'stone', 'dusk'] as const;
export type Element = (typeof ELEMENTS)[number];

/** Each element's name, color, and what breaking a monster's guard with it does. */
export const ELEMENT_INFO: Record<Element, { name: string; color: string; dark: string; breakName: string; breakText: string }> = {
  ember: { name: 'Ember', color: '#f2683c', dark: '#9c2f12', breakName: 'Burn', breakText: 'burns for 2 turns' },
  tide: { name: 'Tide', color: '#3aa0e8', dark: '#145a8c', breakName: 'Freeze', breakText: 'is frozen and loses its next turn' },
  spark: { name: 'Spark', color: '#f2c230', dark: '#8a6500', breakName: 'Shock', breakText: 'is shocked for 2 turns' },
  gale: { name: 'Gale', color: '#3fc79a', dark: '#11704f', breakName: 'Gust', breakText: 'is blown far back in line' },
  stone: { name: 'Stone', color: '#b58a58', dark: '#664422', breakName: 'Crush', breakText: 'has its armor cracked for 2 turns' },
  dusk: { name: 'Dusk', color: '#9a6cf2', dark: '#4b2a99', breakName: 'Hush', breakText: 'is slowed for 2 turns' },
};

export const ROLES = ['striker', 'sweeper', 'warden', 'mender', 'herald', 'hexer'] as const;
export type Role = (typeof ROLES)[number];

/** What each role does with its three moves. The battle rules (battle.ts) carry them out. */
export const ROLE_INFO: Record<Role, { name: string; basic: string; skill: string; ult: string; ultCost: number }> = {
  striker: { name: 'Striker', basic: 'Strike one foe.', skill: 'A heavy blow to one foe.', ult: 'A huge blow to one foe.', ultCost: 120 },
  sweeper: { name: 'Sweeper', basic: 'Strike one foe.', skill: 'Hit a foe and splash the ones beside it.', ult: 'Hit every foe.', ultCost: 120 },
  warden: { name: 'Warden', basic: 'Strike one foe.', skill: 'Shield the whole squad. Foes aim at wardens more.', ult: 'A big shield for everyone, and tougher armor for 2 turns.', ultCost: 110 },
  mender: { name: 'Mender', basic: 'Strike one foe.', skill: 'Heal the most hurt ally.', ult: 'Heal the whole squad and clear burns and shocks.', ultCost: 100 },
  herald: { name: 'Herald', basic: 'Strike one foe.', skill: 'Power up the strongest ally and push them forward in line.', ult: 'Power up the squad and push everyone forward.', ultCost: 110 },
  hexer: { name: 'Hexer', basic: 'Strike one foe.', skill: 'Hit a foe and crack its armor for 2 turns.', ult: 'Hit every foe and crack all their armor.', ultCost: 110 },
};

/** Starting stats for a level 1, 1-star hero of each role. */
export const ROLE_STATS: Record<Role, { hp: number; atk: number; def: number; spd: number }> = {
  striker: { hp: 120, atk: 32, def: 14, spd: 102 },
  sweeper: { hp: 116, atk: 28, def: 14, spd: 98 },
  warden: { hp: 168, atk: 20, def: 26, spd: 96 },
  mender: { hp: 132, atk: 22, def: 16, spd: 104 },
  herald: { hp: 122, atk: 22, def: 15, spd: 112 },
  hexer: { hp: 118, atk: 26, def: 14, spd: 106 },
};

/** A hero's trait, which wakes up once the hero reaches 3 stars. */
export const TRAITS = ['breaker', 'quick', 'tough', 'keen', 'charged', 'finisher', 'steady', 'flow'] as const;
export type Trait = (typeof TRAITS)[number];
export const TRAIT_INFO: Record<Trait, { name: string; text: string }> = {
  breaker: { name: 'Guardbreaker', text: 'Cracks guards 50% faster.' },
  quick: { name: 'Quick Start', text: 'Starts each fight a third of the way up the line.' },
  tough: { name: 'Tough', text: '15% more health.' },
  keen: { name: 'Keen Eye', text: '15% more chance to land a critical hit.' },
  charged: { name: 'Charged', text: 'Starts each fight with half a charge.' },
  finisher: { name: 'Finisher', text: '30% more damage to foes under half health.' },
  steady: { name: 'Steady Hands', text: 'Heals and shields 20% stronger.' },
  flow: { name: 'Flow', text: 'Skills charge the ultimate 15 more.' },
};
/** The star rank a hero's trait wakes up at. */
export const TRAIT_STARS = 3;

export type Stars = 1 | 2 | 3 | 4 | 5;

/** How a hero's portrait is drawn: skin, hair color, hair style (0–5), eye color, accessory (0–5). */
export interface Look {
  skin: string;
  hair: string;
  style: number;
  eyes: string;
  acc: number;
}

export interface HeroDef {
  id: string;
  name: string;
  title: string;
  element: Element;
  role: Role;
  /** The star rank it's summoned at. Any hero can be promoted to 5 stars. */
  base: Stars;
  trait: Trait;
  /** Small differences from its role's stats, as fractions (0.1 = 10% more). */
  tweak?: Partial<Record<'hp' | 'atk' | 'def' | 'spd', number>>;
  look: Look;
}

const SKIN = ['#f6d7bd', '#eec39c', '#d9a57c', '#b9805a', '#8f5c3e', '#ffe3cf'];
const HAIR = ['#2b2230', '#6b3f22', '#c98a3a', '#f0d27a', '#d7dbe6', '#c0392b', '#3b6fd6', '#2e9d77', '#8e5bd6', '#f08fb8', '#1c1c24', '#9aa3ad'];
const EYES = ['#3a6ea5', '#5a3a22', '#2e8b57', '#8e44ad', '#c0392b', '#d4a017', '#1f2937'];
const look = (s: number, h: number, style: number, e: number, acc: number): Look => ({ skin: SKIN[s], hair: HAIR[h], style, eyes: EYES[e], acc });

/** Every hero, weakest first. Order matters only for the roster's sort. */
export const HEROES: HeroDef[] = [
  // 1 star: the ones nobody wants, at first.
  { id: 'pip', name: 'Pip Ashby', title: 'the Kitchen Hand', element: 'ember', role: 'striker', base: 1, trait: 'finisher', look: look(0, 5, 0, 1, 0) },
  { id: 'bram', name: 'Bram Holloway', title: 'the Gate Watch', element: 'stone', role: 'warden', base: 1, trait: 'tough', look: look(3, 1, 1, 1, 1) },
  { id: 'wren', name: 'Wren Calder', title: 'the Ferry Nurse', element: 'tide', role: 'mender', base: 1, trait: 'steady', look: look(1, 2, 2, 0, 0) },
  { id: 'nell', name: 'Nell Fenwick', title: 'the Shepherd', element: 'gale', role: 'sweeper', base: 1, trait: 'breaker', look: look(0, 3, 3, 2, 2) },
  { id: 'tobin', name: 'Tobin Reeve', title: 'the Lamplighter', element: 'spark', role: 'striker', base: 1, trait: 'keen', tweak: { spd: 0.04 }, look: look(2, 0, 4, 5, 1) },
  { id: 'marlo', name: 'Marlo Quince', title: 'the Card Sharp', element: 'dusk', role: 'hexer', base: 1, trait: 'quick', look: look(4, 10, 5, 3, 5) },
  { id: 'hettie', name: 'Hettie Brisk', title: 'the Courier', element: 'gale', role: 'herald', base: 1, trait: 'quick', tweak: { spd: 0.05 }, look: look(1, 9, 2, 2, 1) },
  { id: 'oswin', name: 'Oswin Tull', title: 'the Quarryman', element: 'stone', role: 'sweeper', base: 1, trait: 'tough', tweak: { hp: 0.08, spd: -0.04 }, look: look(3, 11, 1, 6, 0) },
  // 2 stars.
  { id: 'juniper', name: 'Juniper Vale', title: 'the Tide Singer', element: 'tide', role: 'herald', base: 2, trait: 'flow', look: look(5, 6, 3, 0, 3) },
  { id: 'cass', name: 'Cass Morrow', title: 'the Firework Maker', element: 'ember', role: 'sweeper', base: 2, trait: 'charged', look: look(1, 5, 4, 5, 5) },
  { id: 'dorian', name: 'Dorian Pike', title: 'the Bell Ringer', element: 'spark', role: 'warden', base: 2, trait: 'steady', look: look(0, 3, 1, 0, 0) },
  { id: 'fern', name: 'Fern Ashgrove', title: 'the Herbalist', element: 'gale', role: 'mender', base: 2, trait: 'flow', look: look(2, 7, 2, 2, 2) },
  { id: 'rook', name: 'Rook Talbot', title: 'the Night Porter', element: 'dusk', role: 'striker', base: 2, trait: 'finisher', tweak: { atk: 0.05 }, look: look(4, 0, 0, 4, 2) },
  { id: 'ines', name: 'Ines Corbel', title: 'the Cartographer', element: 'stone', role: 'hexer', base: 2, trait: 'keen', look: look(1, 1, 3, 1, 5) },
  { id: 'lio', name: 'Lio Sato', title: 'the Storm Chaser', element: 'spark', role: 'sweeper', base: 2, trait: 'breaker', tweak: { spd: 0.04 }, look: look(0, 10, 4, 5, 0) },
  // 3 stars.
  { id: 'seren', name: 'Seren Vask', title: 'the Ice Fencer', element: 'tide', role: 'striker', base: 3, trait: 'keen', tweak: { spd: 0.03 }, look: look(5, 4, 2, 0, 3) },
  { id: 'aldric', name: 'Aldric Brand', title: 'the Forge Knight', element: 'ember', role: 'warden', base: 3, trait: 'tough', look: look(2, 5, 1, 4, 1) },
  { id: 'mira', name: 'Mira Solenne', title: 'the Moon Cleric', element: 'dusk', role: 'mender', base: 3, trait: 'steady', look: look(0, 4, 3, 3, 3) },
  { id: 'kael', name: 'Kael Dunmore', title: 'the Sky Lancer', element: 'gale', role: 'striker', base: 3, trait: 'breaker', tweak: { spd: 0.05 }, look: look(3, 7, 0, 2, 0) },
  { id: 'yara', name: 'Yara Quill', title: 'the Runewright', element: 'spark', role: 'hexer', base: 3, trait: 'flow', look: look(4, 8, 2, 5, 5) },
  { id: 'tamsin', name: 'Tamsin Oake', title: 'the Drummer', element: 'stone', role: 'herald', base: 3, trait: 'charged', look: look(1, 2, 4, 1, 1) },
  // 4 stars.
  { id: 'isolde', name: 'Isolde Hart', title: 'the Phoenix Blade', element: 'ember', role: 'striker', base: 4, trait: 'charged', tweak: { atk: 0.05 }, look: look(0, 5, 2, 5, 3) },
  { id: 'corvin', name: 'Corvin Ash', title: 'the Crow King', element: 'dusk', role: 'sweeper', base: 4, trait: 'finisher', look: look(5, 10, 5, 4, 3) },
  { id: 'liora', name: 'Liora Wynd', title: 'the Wind Dancer', element: 'gale', role: 'herald', base: 4, trait: 'quick', tweak: { spd: 0.06 }, look: look(1, 3, 3, 2, 2) },
  { id: 'bastian', name: 'Bastian Krell', title: 'the Mountain Shield', element: 'stone', role: 'warden', base: 4, trait: 'steady', tweak: { hp: 0.06 }, look: look(3, 11, 1, 6, 1) },
  { id: 'nyx', name: 'Nyx Aurel', title: 'the Pearl Oracle', element: 'tide', role: 'hexer', base: 4, trait: 'keen', look: look(5, 9, 2, 3, 3) },
  // 5 stars.
  { id: 'astra', name: 'Astra Vey', title: 'the Star Thief', element: 'spark', role: 'striker', base: 5, trait: 'keen', tweak: { spd: 0.05, atk: 0.05 }, look: look(0, 4, 4, 5, 2) },
  { id: 'orrin', name: 'Orrin Thale', title: 'the Saint of Tides', element: 'tide', role: 'mender', base: 5, trait: 'steady', tweak: { hp: 0.05 }, look: look(2, 6, 1, 0, 3) },
  { id: 'valka', name: 'Valka Embersong', title: 'the Sun Breaker', element: 'ember', role: 'sweeper', base: 5, trait: 'breaker', tweak: { atk: 0.05 }, look: look(1, 5, 3, 4, 3) },
  { id: 'eamon', name: 'Eamon Grey', title: 'the Last Gate', element: 'dusk', role: 'warden', base: 5, trait: 'tough', tweak: { def: 0.06 }, look: look(4, 4, 0, 3, 1) },
];

export const HERO_BY_ID: Record<string, HeroDef> = Object.fromEntries(HEROES.map((h) => [h.id, h]));

/** The four heroes everyone starts with: a scrappy squad of 1-stars. */
export const STARTERS = ['pip', 'bram', 'wren', 'nell'] as const;

/* ---------- Monsters ---------- */

/** How a monster is drawn (art.tsx). */
export const SHAPES = ['blob', 'winged', 'beast', 'golem', 'eye', 'imp', 'jelly', 'crab', 'mushroom', 'wyrm', 'knight', 'star'] as const;
export type Shape = (typeof SHAPES)[number];

/** What a monster does on its turn. */
export type Behavior = 'hit' | 'cleave' | 'rally' | 'drain' | 'sap';

export interface MonsterDef {
  id: string;
  name: string;
  shape: Shape;
  color: string;
  /** Its stats against a plain monster's (1 = plain). */
  hp: number;
  atk: number;
  def: number;
  spd: number;
  /** The elements that crack its guard. */
  weak: Element[];
  /** How many hits from its weak elements it takes to break, roughly. */
  guard: number;
  behavior: Behavior;
}

export const BEHAVIOR_INFO: Record<Behavior, string> = {
  hit: 'Hits one hero.',
  cleave: 'Every other turn, hits the whole squad.',
  rally: 'Takes turns hitting and powering up its friends.',
  drain: 'Hits one hero and heals itself.',
  sap: 'Hits one hero and drains their charge.',
};

export const MONSTERS: MonsterDef[] = [
  { id: 'moss', name: 'Moss Slime', shape: 'blob', color: '#7cc35a', hp: 1, atk: 0.85, def: 1, spd: 0.9, weak: ['ember', 'gale'], guard: 2, behavior: 'hit' },
  { id: 'cinder', name: 'Cinder Imp', shape: 'imp', color: '#f07a3c', hp: 0.8, atk: 1.05, def: 0.8, spd: 1.08, weak: ['tide', 'stone'], guard: 2, behavior: 'hit' },
  { id: 'moth', name: 'Frost Moth', shape: 'winged', color: '#9fd8f5', hp: 0.75, atk: 0.9, def: 0.8, spd: 1.12, weak: ['ember', 'spark'], guard: 2, behavior: 'sap' },
  { id: 'boar', name: 'Quill Boar', shape: 'beast', color: '#a1785a', hp: 1.2, atk: 1.1, def: 1.1, spd: 0.95, weak: ['gale', 'dusk'], guard: 3, behavior: 'hit' },
  { id: 'wisp', name: 'Glimmer Wisp', shape: 'eye', color: '#f2e27a', hp: 0.7, atk: 1, def: 0.7, spd: 1.15, weak: ['dusk', 'tide'], guard: 2, behavior: 'cleave' },
  { id: 'golem', name: 'Rust Golem', shape: 'golem', color: '#b36a48', hp: 1.5, atk: 1, def: 1.5, spd: 0.8, weak: ['tide', 'spark'], guard: 4, behavior: 'hit' },
  { id: 'jelly', name: 'Mirror Jelly', shape: 'jelly', color: '#c8a2f0', hp: 1, atk: 0.9, def: 0.9, spd: 1, weak: ['spark', 'stone'], guard: 3, behavior: 'drain' },
  { id: 'crab', name: 'Dune Crab', shape: 'crab', color: '#e0a64e', hp: 1.3, atk: 1, def: 1.4, spd: 0.9, weak: ['tide', 'gale'], guard: 3, behavior: 'hit' },
  { id: 'hound', name: 'Shade Hound', shape: 'beast', color: '#5b4b8a', hp: 1, atk: 1.15, def: 0.9, spd: 1.1, weak: ['ember', 'spark'], guard: 2, behavior: 'hit' },
  { id: 'kite', name: 'Storm Kite', shape: 'winged', color: '#6aa8e0', hp: 0.9, atk: 1, def: 0.9, spd: 1.12, weak: ['stone', 'dusk'], guard: 2, behavior: 'cleave' },
  { id: 'cap', name: 'Spore Cap', shape: 'mushroom', color: '#d65a6a', hp: 1, atk: 0.8, def: 1, spd: 0.95, weak: ['ember', 'gale'], guard: 3, behavior: 'rally' },
  { id: 'sentry', name: 'Clockwork Sentry', shape: 'golem', color: '#8fa3b8', hp: 1.3, atk: 1.1, def: 1.3, spd: 0.9, weak: ['spark', 'dusk'], guard: 4, behavior: 'cleave' },
  { id: 'gremlin', name: 'Ink Gremlin', shape: 'imp', color: '#3d3d5c', hp: 0.9, atk: 1.1, def: 0.9, spd: 1.12, weak: ['stone', 'tide'], guard: 2, behavior: 'sap' },
  { id: 'pinch', name: 'Coral Pincer', shape: 'crab', color: '#f0807a', hp: 1.2, atk: 1.05, def: 1.2, spd: 0.95, weak: ['spark', 'ember'], guard: 3, behavior: 'drain' },
  { id: 'gazer', name: 'Void Gazer', shape: 'eye', color: '#7a4ad6', hp: 1, atk: 1.15, def: 1, spd: 1.05, weak: ['gale', 'stone'], guard: 3, behavior: 'rally' },
];
export const MONSTER_BY_ID: Record<string, MonsterDef> = Object.fromEntries(MONSTERS.map((m) => [m.id, m]));

/** A boss's moves, one per turn, round and round. */
export type BossMove = 'hit' | 'sweep' | 'charge' | 'slam' | 'call';

export const BOSS_MOVE_INFO: Record<BossMove, string> = {
  hit: 'A hard hit on one hero.',
  sweep: 'Hits the whole squad.',
  charge: 'Gathers power for a slam. Break its guard to stop it.',
  slam: 'A huge hit on the whole squad.',
  call: 'Calls a monster to fight beside it.',
};

export interface BossDef {
  id: string;
  name: string;
  shape: Shape;
  color: string;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  weak: Element[];
  guard: number;
  pattern: BossMove[];
  /** The monsters it calls and fights beside. */
  minions: string[];
}

/** One boss guards every tenth floor, in order. */
export const BOSSES: BossDef[] = [
  { id: 'grumblecap', name: 'Old Grumblecap', shape: 'mushroom', color: '#c44a5a', hp: 7, atk: 1.2, def: 1.1, spd: 0.9, weak: ['ember', 'gale'], guard: 6, pattern: ['hit', 'call', 'hit', 'charge', 'slam'], minions: ['cap', 'moss'] },
  { id: 'mothmother', name: 'The Moth Mother', shape: 'winged', color: '#a9e3ff', hp: 7, atk: 1.25, def: 1, spd: 1.05, weak: ['ember', 'spark', 'stone'], guard: 6, pattern: ['sweep', 'hit', 'charge', 'slam', 'call'], minions: ['moth', 'kite'] },
  { id: 'colossus', name: 'Brass Colossus', shape: 'golem', color: '#c9a04a', hp: 9, atk: 1.25, def: 1.6, spd: 0.85, weak: ['tide', 'spark'], guard: 8, pattern: ['hit', 'hit', 'charge', 'slam'], minions: ['sentry', 'golem'] },
  { id: 'tidewyrm', name: 'The Tidewyrm', shape: 'wyrm', color: '#2f8fd0', hp: 8, atk: 1.3, def: 1.2, spd: 1, weak: ['spark', 'stone', 'gale'], guard: 7, pattern: ['sweep', 'hit', 'call', 'charge', 'slam'], minions: ['pinch', 'jelly'] },
  { id: 'lantern', name: 'The Lantern Witch', shape: 'imp', color: '#f2b03c', hp: 8, atk: 1.35, def: 1.1, spd: 1.1, weak: ['tide', 'dusk'], guard: 7, pattern: ['hit', 'sweep', 'charge', 'slam', 'call'], minions: ['cinder', 'wisp'] },
  { id: 'crabking', name: 'King Carapace', shape: 'crab', color: '#e05a3c', hp: 10, atk: 1.3, def: 1.7, spd: 0.9, weak: ['tide', 'gale', 'spark'], guard: 9, pattern: ['hit', 'call', 'hit', 'charge', 'slam'], minions: ['crab', 'pinch'] },
  { id: 'starless', name: 'The Starless Knight', shape: 'knight', color: '#4a4a6a', hp: 9, atk: 1.45, def: 1.4, spd: 1.05, weak: ['ember', 'spark'], guard: 8, pattern: ['hit', 'charge', 'slam', 'sweep', 'hit'], minions: ['hound', 'gremlin'] },
  { id: 'gazemother', name: 'The Thousand Eyes', shape: 'eye', color: '#8a4ae0', hp: 9, atk: 1.45, def: 1.2, spd: 1.1, weak: ['gale', 'stone', 'ember'], guard: 8, pattern: ['sweep', 'call', 'charge', 'slam', 'hit'], minions: ['gazer', 'wisp'] },
  { id: 'emberjaw', name: 'Emberjaw', shape: 'beast', color: '#e0442a', hp: 11, atk: 1.5, def: 1.3, spd: 1, weak: ['tide', 'stone'], guard: 9, pattern: ['hit', 'sweep', 'charge', 'slam', 'hit', 'call'], minions: ['cinder', 'boar'] },
  { id: 'hollowstar', name: 'The Hollow Star', shape: 'star', color: '#ffd76a', hp: 11, atk: 1.6, def: 1.5, spd: 1.1, weak: ['dusk', 'tide', 'gale'], guard: 10, pattern: ['sweep', 'hit', 'charge', 'slam', 'call', 'hit', 'charge', 'slam'], minions: ['gazer', 'sentry', 'hound'] },
];

/** The ten parts of the tower, one for each ten floors. */
export const REGIONS = [
  'The Mossy Stair',
  'The Frost Loft',
  'The Brass Works',
  'The Drowned Halls',
  'The Lantern Market',
  'The Salt Caves',
  'The Starless Keep',
  'The Watching Gallery',
  'The Ember Forge',
  'The Crown of Night',
];
