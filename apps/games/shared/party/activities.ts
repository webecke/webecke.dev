/**
 * Every game a Webecke Party room can play (its shelf), by id. A new one is an activity
 * (shared/party/activity.ts) listed here, plus its screens in src/party/activities.tsx.
 */
import { bannerfallActivity } from '../bannerfall/activity';
import { mafiaActivity } from '../mafia/activity';
import { riotActivity } from '../rangriot/activity';
import { royaleActivity } from '../royale-activity';
import { questActivity } from '../quest/activity';
import { quipsActivity } from '../quips/activity';
import { conartistsActivity } from '../conartists/activity';
import { solnoxActivity } from '../solnox/activity';
import { tunedActivity } from '../tuned/activity';
import { undertowActivity } from '../undertow/activity';
import type { Activity } from './activity';

export const ACTIVITY_IDS = ['tuned', 'mafia', 'undertow', 'royale', 'quips', 'conartists', 'rangriot', 'solnox', 'bannerfall', 'quest'] as const;
export type ActivityId = (typeof ACTIVITY_IDS)[number];

export const ACTIVITIES: Record<ActivityId, Activity<any, any, any>> = {
  tuned: tunedActivity,
  mafia: mafiaActivity,
  undertow: undertowActivity,
  royale: royaleActivity,
  quips: quipsActivity,
  conartists: conartistsActivity,
  rangriot: riotActivity,
  solnox: solnoxActivity,
  bannerfall: bannerfallActivity,
  quest: questActivity,
};
