/**
 * Con Artists as a Webecke Party activity (shared/party/activity.ts): draw pieces for
 * ridiculous patrons, then bluff about what the patron asked for (docs/conartists.md).
 * Played only in a room. The rules are game.ts. Seats that aren't playing vote with the
 * audience. While people draw, their phones stream the pad now and then (`hear`): kept
 * quietly, so a phone that dies still has an ad to show.
 */
import type { Activity } from '../party/activity';
import { parseSketch } from '../sketch';
import { applyMessage, createGame, draft, leave, result, timeout, view, type ConArtistsData } from './game';
import { DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS, parseClientMessage, parseSettings, type ClientMessage, type Settings } from './online';

export const conartistsActivity: Activity<ConArtistsData, Settings, ClientMessage> = {
  id: 'conartists',
  name: 'Con Artists',
  players: { min: MIN_PLAYERS, max: MAX_PLAYERS },
  needsTv: false,
  joinMidway: false,
  runsOn: 'server',
  // A drawing is bigger than any other game's message.
  bigActs: true,
  settings: { initial: DEFAULT_SETTINGS, parse: parseSettings },
  start: ({ code, players, settings }, ctx) => createGame({ code, players, settings }, ctx),
  parse: parseClientMessage,
  apply: applyMessage,
  join: () => ({ error: 'This game is under way. You can vote with the audience.' }),
  leave,
  deadline: (d) => (d.phase === 'over' ? null : d.deadline),
  timeout,
  view,
  result,
  stream: {
    player: { parse: parseSketch, to: null },
    hear: (d, seat, m) => {
      const data = draft(d, seat, m as NonNullable<ReturnType<typeof parseSketch>>);
      return data === d ? null : { data, quiet: true };
    },
  },
};
