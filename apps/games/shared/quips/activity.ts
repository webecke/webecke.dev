/**
 * Clash of Quips as a Webecke Party activity (shared/party/activity.ts): a medieval quip
 * duel, played only in a room (docs/quips.md). The rules are game.ts; the room does the
 * joining, the lobby, Play again and ending. Seats in the room that aren't playing vote
 * with the audience, so people who join mid-game watch and vote until the next one.
 */
import type { Activity } from '../party/activity';
import { applyMessage, createGame, leave, result, timeout, view, type QuipsData } from './game';
import { DEFAULT_SETTINGS, MAX_PLAYERS, MIN_PLAYERS, parseClientMessage, parseSettings, type ClientMessage, type Settings } from './online';

export const quipsActivity: Activity<QuipsData, Settings, ClientMessage> = {
  id: 'quips',
  name: 'Clash of Quips',
  players: { min: MIN_PLAYERS, max: MAX_PLAYERS },
  needsTv: false,
  joinMidway: false,
  runsOn: 'server',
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
};
