/**
 * Each game on a Webecke Party room's shelf, as its card: name, a few words, its look, how
 * many play and where it runs. Small, and always here: the list of games and the lobby
 * need only this, so they download none of the games' rules or screens (those are
 * activities.tsx). tests/party-shelf.test.ts checks each card agrees with the game's rules
 * (shared/party/activities.ts).
 */
import type { Activity } from '../../shared/party/activity';
import type { ActivityId } from '../../shared/party/activities';

export interface ShelfCard {
  name: string;
  /** A few words for the list of games. Its icon is the game's own (`Icon` in src/games/index.ts). */
  blurb: string;
  /** The look its screens wear (`data-theme`), like its own pages. */
  theme: string;
  players: { min: number; max: number };
  needsTv: boolean;
  runsOn: Activity<unknown, unknown, unknown>['runsOn'];
}

export const SHELF: Record<ActivityId, ShelfCard> = {
  tuned: {
    name: 'Tuned In',
    blurb: 'Give a clue, everyone tunes their dial to it.',
    theme: 'tuned',
    players: { min: 2, max: 16 },
    needsTv: false,
    runsOn: 'server',
  },
  mafia: {
    name: 'Mafia',
    blurb: 'The town sleeps. Find the killers among you.',
    theme: 'noir',
    players: { min: 4, max: 20 },
    needsTv: false,
    runsOn: 'server',
  },
  undertow: {
    name: 'Undertow',
    blurb: 'Fix the deep-sea station. Some divers aren’t divers.',
    theme: 'abyss',
    players: { min: 4, max: 12 },
    needsTv: false,
    runsOn: 'server',
  },
  royale: {
    name: 'Goat Royale',
    blurb: 'Ram the other goats off a floating island. Needs a TV.',
    theme: 'skyland',
    players: { min: 1, max: 4 },
    needsTv: true,
    runsOn: 'tv',
  },
  quips: {
    name: 'Clash of Quips',
    blurb: 'Two answers duel, everyone votes for the better one.',
    theme: 'quips',
    players: { min: 3, max: 16 },
    needsTv: false,
    runsOn: 'server',
  },
  conartists: {
    name: 'Con Artists',
    blurb: 'Draw art for ridiculous patrons, then bluff about what they asked for.',
    theme: 'conartists',
    players: { min: 3, max: 8 },
    needsTv: false,
    runsOn: 'server',
  },
  rangriot: {
    name: 'Rang Riot',
    blurb: 'Throw your boomerang, catch it, and dodge everyone else’s. Needs a TV.',
    theme: 'riot',
    players: { min: 1, max: 6 },
    needsTv: true,
    runsOn: 'tv',
  },
  solnox: {
    name: 'Sol & Nox',
    blurb: 'Teams of two race through a level: Sol by day, Nox by night.',
    theme: 'solnox',
    players: { min: 2, max: 8 },
    needsTv: false,
    runsOn: 'server',
  },
  bannerfall: {
    name: 'Bannerfall',
    blurb: 'Send knights down the roads and bring down the other keep.',
    theme: 'bannerfall',
    players: { min: 1, max: 4 },
    needsTv: false,
    runsOn: 'page',
  },
  quest: {
    name: 'Webecke Quest',
    blurb: 'A board game on the TV, a minigame every round. Collect marbles, buy Boxes.',
    theme: 'quest',
    players: { min: 2, max: 24 },
    needsTv: true,
    runsOn: 'server',
  },
};

/** The games on the shelf, in the shelf's order. */
export const SHELF_IDS = Object.keys(SHELF) as ActivityId[];
