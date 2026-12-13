/** The data the Worker and the page share. */

export type ContestId = 'bowls' | 'cfp' | 'nfl';
export type League = 'ncaa' | 'nfl';
export type GameStatus = 'scheduled' | 'live' | 'final';

export interface Team {
  id: string; // 'ncaa-252', 'nfl-12'
  league: League;
  espnId: string;
  name: string; // 'BYU'
  nickname: string; // 'Cougars'
  abbr: string; // 'BYU'
  color: string; // hex without '#'
  logo: string;
  logoDark: string;
  record: string; // '10-2', or '' when unknown
  conference: string; // 'Big 12', or ''
}

/** One side of a game: a set team, or the winner of an earlier game. */
export interface Side {
  team: string | null;
  from: string | null;
  seed: number | null;
}

export interface Game {
  id: string;
  contest: ContestId;
  round: number;
  sort: number;
  name: string;
  a: Side;
  b: Side;
  kickoff: string; // ISO, UTC
  espnId: string | null;
  aScore: number | null;
  bScore: number | null;
  status: GameStatus;
  clock: string | null; // '3rd 4:12' while it's live
  manual: boolean; // an admin set the score; the ESPN sync leaves it alone
}

/** Someone's pick for one game. */
export interface Pick {
  team: string;
  margin: number | null;
  pickedAt: string;
  /** A swap made after the bracket above this game started: a safety. */
  swapTeam: string | null;
  swapAt: string | null;
}

/** Someone else's pick before it's shown: they picked, but not what. */
export interface HiddenPick {
  hidden: true;
}

export type PickView = Pick | HiddenPick;

export const isHidden = (p: PickView | undefined): p is HiddenPick => !!p && 'hidden' in p;

export interface Player {
  id: string; // a user id, or 'guest:<id>' for an imported entry nobody has claimed yet
  guestName: string | null;
}

/** GET /api/board: everything the page shows. */
export interface Board {
  now: string;
  me: { id: string; admin: boolean } | null;
  teams: Team[];
  games: Game[];
  players: Player[];
  picks: Record<string, Record<string, PickView>>; // player → game → pick
}
