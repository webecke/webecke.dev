/**
 * Webecke Quest as a party room's game (shared/party/activity.ts; docs/quest.md): its
 * rules are rules.ts, run on the server. A minigame inside it runs where it says
 * (`runsNow`), so the room can hand one that runs on the TV to the lead TV. It opens as
 * soon as the host chooses it (`opensEarly`): people pick teams and pieces as they arrive,
 * and the host starts the board.
 */
import type { Activity } from '../party/activity';
import { MINIGAMES } from './minigames/index';
import { DEFAULT_SETTINGS, MAX_PIECES, apply, deadline, fromRunner, join, leave, parseMessage, parseSettings, result, start, timeout, upgrade, view, type QuestData, type QuestMessage, type QuestSettings } from './rules';

export const questActivity: Activity<QuestData, QuestSettings, QuestMessage> = {
  id: 'quest',
  name: 'Webecke Quest',
  // Up to 8 pieces: 8 people solo, or 24 in threes.
  players: { min: 2, max: MAX_PIECES * 3 },
  needsTv: true,
  joinMidway: true,
  opensEarly: true,
  runsOn: 'server',
  runsNow: (d) => {
    const u = upgrade(d);
    return u.phase === 'minigame' && u.mg ? MINIGAMES[u.mg.id].runsOn : 'server';
  },
  settings: { initial: DEFAULT_SETTINGS, parse: parseSettings },
  settingsNow: (d) => d.settings,
  start: ({ players, settings }, ctx) => start(players, settings, ctx),
  parse: parseMessage,
  // Saved data may be from an older version (`upgrade`): each way in reads it as it is now.
  apply: (d, from, msg, ctx) => apply(upgrade(d), from.seat, from.host, msg, ctx, from.tvs),
  join: (d, seat, ctx) => join(upgrade(d), seat, ctx),
  leave: (d, seat, ctx) => ({ data: leave(upgrade(d), seat, ctx) }),
  deadline: (d) => deadline(upgrade(d)),
  timeout: (d, ctx) => {
    const next = timeout(upgrade(d), ctx);
    return next ? { data: next } : null;
  },
  // A minigame that runs on the TV (Saucer Attack): what the lead TV says of it.
  runner: (d, raw, ctx) => fromRunner(upgrade(d), raw, ctx),
  view: (d, looking) => view(upgrade(d), looking),
  result: (d) => result(upgrade(d)),
  // A minigame's live moves (where each bee is, ten times a second), from a player to the
  // TVs, tagged with the minigame's id: never saved, and the rules don't need them.
  // From the lead TV running one (shared/quest/kits/live.ts), where everyone is, for the other TVs.
  stream: { player: { parse: (raw) => parseStream(raw, STREAM_BYTES), to: 'tvs' }, runner: { parse: (raw) => parseStream(raw, RUNNER_BYTES), to: 'tvs' } },
};

/** How big one can be: a few numbers. */
const STREAM_BYTES = 200;
/** And the lead TV's: a spot each for 24 people. */
const RUNNER_BYTES = 800;

function parseStream(raw: unknown, most: number): unknown | null {
  const o = raw as { mg?: unknown; m?: unknown };
  if (typeof o?.mg !== 'string' || !Object.hasOwn(MINIGAMES, o.mg) || o.m === undefined) return null;
  return JSON.stringify(o).length <= most ? { mg: o.mg, m: o.m } : null;
}
