/**
 * Every game in the app and its game type, for the page and the Worker alike. No React.
 *
 * A game's id is the name its code, storage and API use: its API is `/api/<id>/…`. It's
 * the same as the page's address except for Waddles, whose code says `waddle`.
 * The page's list (src/games/index.ts) adds each game's name, icon, player count and
 * look; the Worker's (worker/games.ts) adds its API.
 */

/**
 * What kind of game it is: think or react, alone or together. The front page has a
 * section for each, in this order.
 *
 * - puzzle: think, alone. A puzzle each day (Waddles, Maki Loop, Wordwood and Sudoku have levels too);
 *   Rounds is cases to solve, one decision at a time; Spellweave is a map of levels.
 * - arcade: react, alone. Endless runs for the best score; one handler and
 *   table for all. Pulse, the rhythm game, keeps its best scores on the phone instead,
 *   and Star Slice is levels, with a leaderboard of how many each person has finished.
 *   Beacon keeps its runs on the phone too: sparks from each run buy upgrades for the next.
 *   Night Shift keeps each person's best score and furthest tower on the phone (an account save).
 * - turn-based: think, together. Take turns, or pick in secret and reveal at once. Chess,
 *   Tack and Pen Pals (drawing for each other) have their own code; the rest sit at the shared table (shared/table/):
 *   online by a join code, against computer players, or passing one phone. Gambit Grove
 *   is chess against coaches who teach as you play, with lessons and a daily puzzle.
 * - brawl: react, together. Live fights on one screen (goats shoving, critters throwing
 *   boomerangs): one phone or laptop, or a TV with phones as controllers. Bannerfall is a
 *   live battle of knights: against the computer, on one phone or tablet, or online by a
 *   join code. Sol & Nox is a co-op platformer: pairs race the same level online, or two
 *   share one keyboard, or one person on a phone plays both.
 * - party: a room of people, each on their own phone, by a join code, with a host.
 *   Clash of Quips and Con Artists are played only in a Webecke Party room.
 * - talk: games you play by talking, on one phone: questions that go a little deeper as
 *   you take turns, or twenty yes-or-no questions to guess what someone's thinking of.
 * - scores: score trackers for games played with real cards at a real table. The phone does
 *   the math and keeps the scorecard, and others can watch it live by a room's code; Skull King is the first.
 */
export const GAME_TYPES = ['puzzle', 'arcade', 'turn-based', 'brawl', 'party', 'talk', 'scores'] as const;
export type GameType = (typeof GAME_TYPES)[number];

/** What the front page says about each game type. */
export const GAME_TYPE_INFO: Record<GameType, { name: string; blurb: string }> = {
  puzzle: { name: 'Puzzle', blurb: 'Take your time: a puzzle a day, and more when you want them.' },
  arcade: { name: 'Arcade', blurb: 'Quick hands: one run at a time, for the best score ever.' },
  'turn-based': { name: 'Turn based', blurb: 'Outthink each other: online, against the computer, or passing one phone.' },
  brawl: { name: 'Brawl', blurb: 'Live and together: shove goats, throw boomerangs, storm a keep or race a level in pairs, on one screen or online.' },
  party: { name: 'Party', blurb: 'A whole room, everyone on their own phone.' },
  talk: { name: 'Talk', blurb: 'Games you play out loud, passing one phone: questions to get closer, or to guess.' },
  scores: { name: 'Score tracker', blurb: 'Playing with real cards? One phone keeps score, and everyone can watch.' },
};

/**
 * Every game, by id, and its type. Adding a game starts here. The front page shows each
 * type's games by how many can play, fewest first; this order breaks ties.
 */
export const GAME_TYPE_OF = {
  waddle: 'puzzle',
  birdle: 'puzzle',
  maki: 'puzzle',
  rounds: 'puzzle',
  weave: 'puzzle',
  gemnook: 'puzzle',
  wordwood: 'puzzle',
  ninefold: 'puzzle',
  dash: 'arcade',
  parry: 'arcade',
  slinger: 'arcade',
  tiles: 'arcade',
  pulse: 'arcade',
  starslice: 'arcade',
  buzzybee: 'arcade',
  beacon: 'arcade',
  gatecrash: 'arcade',
  nightshift: 'arcade',
  puppatch: 'arcade',
  turkeytrot: 'arcade',
  conductor: 'arcade',
  chess: 'turn-based',
  tack: 'turn-based',
  tidepool: 'turn-based',
  skyfleet: 'turn-based',
  runes: 'turn-based',
  orbit: 'turn-based',
  heist: 'turn-based',
  crowns: 'turn-based',
  mahjong: 'turn-based',
  connect4: 'turn-based',
  filler: 'turn-based',
  dots: 'turn-based',
  penpals: 'turn-based',
  ember: 'turn-based',
  chalice: 'turn-based',
  gambit: 'turn-based',
  lowstar: 'turn-based',
  sumo: 'brawl',
  royale: 'brawl',
  rangriot: 'brawl',
  bannerfall: 'brawl',
  solnox: 'brawl',
  mafia: 'party',
  undertow: 'party',
  tuned: 'party',
  quips: 'party',
  conartists: 'party',
  quest: 'party',
  questions: 'talk',
  twenty: 'talk',
  skullking: 'scores',
} as const satisfies Record<string, GameType>;

export type GameId = keyof typeof GAME_TYPE_OF;
export const GAME_IDS = Object.keys(GAME_TYPE_OF) as GameId[];

export function isGameId(id: unknown): id is GameId {
  return typeof id === 'string' && Object.hasOwn(GAME_TYPE_OF, id);
}

/** The games of a type, in the order above. */
export function gamesOfType(type: GameType): GameId[] {
  return GAME_IDS.filter((id) => GAME_TYPE_OF[id] === type);
}
