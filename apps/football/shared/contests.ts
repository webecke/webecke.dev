/** The three contests, their rounds, and what each round is worth. */
import type { ContestId } from './types';

export interface RoundInfo {
  name: string;
  /** Every point in this round counts this many times. */
  mult: number;
}

export interface Contest {
  id: ContestId;
  name: string;
  tagline: string;
  /** 'bracket': later games come from earlier ones, with belts and safeties. */
  kind: 'pickem' | 'bracket';
  rounds: Record<number, RoundInfo>;
  /** Shown before any games are set. */
  waiting?: string;
}

export const SEASON = 2026;

/**
 * This season's college conference champions, by team id, from ESPN's results for
 * championship weekend. Update it each December.
 */
export const CHAMPIONS: Record<string, string> = {
  'ncaa-254': 'Big 12', // Utah
  'ncaa-154': 'ACC', // Wake Forest
  'ncaa-61': 'SEC', // Georgia
  'ncaa-84': 'Big Ten', // Indiana
  'ncaa-68': 'Pac-12', // Boise State
  'ncaa-2636': 'American', // UTSA
  'ncaa-55': 'CUSA', // Jacksonville State
  'ncaa-2649': 'MAC', // Toledo
  'ncaa-167': 'Mountain West', // New Mexico
  'ncaa-290': 'Sun Belt', // Georgia Southern
};

export const CONTESTS: Record<ContestId, Contest> = {
  bowls: {
    id: 'bowls',
    name: 'Bowl Bowl',
    tagline: 'Championship weekend and the bowls worth watching.',
    kind: 'pickem',
    rounds: { 1: { name: 'Games', mult: 1 } },
  },
  cfp: {
    id: 'cfp',
    name: 'CFP Bracket',
    tagline: 'Twelve teams, one trophy. Fill in the whole bracket.',
    kind: 'bracket',
    rounds: {
      1: { name: 'First round', mult: 1 },
      2: { name: 'Quarterfinals', mult: 1 },
      3: { name: 'Semifinals', mult: 2 },
      4: { name: 'Championship', mult: 4 },
    },
  },
  nfl: {
    id: 'nfl',
    name: 'NFL Playoffs',
    tagline: 'Pick the wild cards, then the bracket after the reshuffle.',
    kind: 'bracket',
    rounds: {
      1: { name: 'Wild Card', mult: 1 },
      2: { name: 'Divisional', mult: 1 },
      3: { name: 'Conference', mult: 2 },
      4: { name: 'Super Bowl', mult: 4 },
    },
    waiting: 'Opens when the NFL regular season ends in early January.',
  },
};

export const CONTEST_IDS = Object.keys(CONTESTS) as ContestId[];

export const isContestId = (v: unknown): v is ContestId => typeof v === 'string' && v in CONTESTS;

export const multOf = (contest: ContestId, round: number): number => CONTESTS[contest].rounds[round]?.mult ?? 1;

export const roundName = (contest: ContestId, round: number): string => CONTESTS[contest].rounds[round]?.name ?? `Round ${round}`;

/** The biggest and smallest margins anyone can pick. */
export const MIN_MARGIN = 1;
export const MAX_MARGIN = 60;
